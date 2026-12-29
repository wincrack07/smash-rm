import { Ray, Vector3 } from 'three';
import { createSimulation } from '../src/physics/simulation.js';
import { buildRoomLayout, spawnSupplyDrop } from '../src/rooms/roomLayouts.js';
import { ROOM_W, ROOM_D } from '../src/rooms/dimensions.js';
import { WEAPON_SPECS } from '../src/weapons/specs.js';
import { ROOM_PRESETS, GAME_MODES } from '../src/utils/i18n.js';
import { InfiltratorSimulation, INFILTRATOR_PHASES } from '../src/gameplay/infiltratorMode.js';
import { CoopShiftSimulation, COOP_PHASES } from '../src/gameplay/coopShiftMode.js';
import { getLevelConfig } from '../src/gameplay/levels.js';
import { blast, collidePlayer, hasWinner, melee, respawnPlayers, spawnPlayer } from './combat.js';
import { MAX_PITCH, ROOM_VARIANTS, cleanText, rounded, OPERATORS, SHIELD_MS, MAX_PLAYERS, MAX_DROPS, COUNTDOWN_MS, ROUND_MS } from '../src/multiplayer/protocol.js';

const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const vector = (v) => [rounded(v.x), rounded(v.y), rounded(v.z)];
const finiteArray = (a, size) => Array.isArray(a) && a.length === size && a.every(Number.isFinite);

export function settingsFor(input) {
  if (!ROOM_PRESETS.some((r) => r.id === input?.roomId) ||
      !GAME_MODES.some((m) => m.id === input?.mode)) return null;
  if (input.variant !== undefined && !ROOM_VARIANTS.includes(input.variant)) return null;
  const seed = cleanText(input.seed, 20).toUpperCase().slice(0, 20) || 'DEMO';
  if (input.variant === 'infiltrator') {
    return { roomId: input.roomId, mode: 'free', seed, combat: false, variant: 'infiltrator' };
  }
  if (input.variant === 'coop_shift') {
    return { roomId: getLevelConfig(1).roomId, mode: 'free', seed, combat: false, variant: 'coop_shift' };
  }
  const combat = input.variant === 'coop' ? false : input.variant === 'duel' ? true : input.combat !== false;
  return { roomId: input.roomId, mode: input.mode, seed, combat };
}

function resetPlayer(player, { roomId, combat }) {
  const office = roomId === 'real_office';
  const x = (office ? 0.6 : 0) + [0, -1.35, 1.35, -2.7, 2.7, -4.05][player.slot];
  Object.assign(player, {
    x, z: office ? 4.55 : 3.6, yaw: office ? 0.24 : 0, pitch: -0.05, weapon: 'bat',
    kos: 0, deaths: 0, hp: 100, respawnAt: 0, shieldUntil: 0, revision: 0,
    score: 0, kills: 0, fury: 0, furyUntil: 0, combo: 0, bestCombo: 0, lastKill: 0,
    readyAt: 0, chargeAt: 0, movedAt: 0,
  });
  if (combat) spawnPlayer(player, player.slot, 0);
}

function publicPlayer(p) {
  const { id, name, slot, x, z, yaw, pitch, weapon, score, kills, fury, furyUntil, bestCombo } = p;
  const { operator, kos, deaths, hp, shieldUntil, respawnAt, revision } = p;
  return {
    id, name, slot, x, z, yaw, pitch, weapon, score, kills, fury, furyUntil, bestCombo,
    operator, kos, deaths, hp, shieldUntil, respawnAt, revision,
  };
}

function propRow(p) {
  return p.destroyed ? [p.id, 0] : [
    p.id, p.hp, ...vector(p.position), ...vector(p.rotation), p.heldBy, p.hissing,
  ];
}

export class Match {
  constructor(settings, saved) {
    this.state = saved?.state ?? {
      ...settings, players: [], nextId: 1, host: null, round: 0, phase: 'lobby',
      startAt: 0, endAt: 0, results: null, drops: [], dropAt: 0,
    };
    this.events = [];
    this.combatEvents = [];
    this.modeEvents = [];
    this.lastRows = [];
    this.lastModeKey = '';
    this.infiltrator = null;
    this.coopShift = null;
    this.world = createSimulation({
      canDamage: (p, owner) => {
        if (!this.infiltrator || !p.vipTarget) return true;
        return this.infiltrator.canDamageProp(owner, p);
      },
      hit: (p, pos, dir, chain, crit) => {
        this.events.push({ id: p.id, actor: p.owner, pos: vector(pos), dir: vector(dir), chain, crit, broken: p.destroyed });
        if (p.destroyed) {
          this.score(p, chain);
          if (this.infiltrator) {
            const infEv = this.infiltrator.onPropDestroyed(p, p.owner, this.now);
            if (infEv) this.modeEvents.push(infEv);
          }
          if (this.coopShift) {
            const res = this.coopShift.registerPropDestroyed(p, pos, {
              playerId: p.owner,
              weaponId: this.player(p.owner)?.weapon || 'bat',
            });
            if (res?.trapTriggered) {
              this.modeEvents.push({ type: 'trapTriggered', propId: p.id, pos: vector(pos) });
            }
          }
        }
      },
      explosion: (pos, actor) => {
        this.events.push({ explosion: true, pos: vector(pos), actor });
        if (this.coopShift) {
          const camEvs = this.coopShift.registerExplosion(pos);
          if (Array.isArray(camEvs) && camEvs.length) this.modeEvents.push(...camEvs);
        }
        blast(this, pos, actor);
      },
      collidePlayer: (pos, velocity, owner, thrown) => collidePlayer(this, pos, velocity, owner, thrown),
    });
    if (saved && this.state.phase !== 'lobby') this.restore(saved);
  }

  get active() { return this.state.players.filter((p) => !p.leftAt); }
  player(id) { return this.state.players.find((p) => p.id === id); }

  join(name, token, now, operator) {
    const s = this.state;
    s.players = s.players.filter((p) => !p.leftAt || now - p.leftAt < 90000);
    const existing = token && s.players.find((p) => p.token === token);
    if (existing) {
      existing.leftAt = 0;
      existing.chargeAt = 0;
      s.host ??= existing.id;
      return existing;
    }
    if (this.active.length >= MAX_PLAYERS) return null;
    // Keep disconnected seats for a short reconnect, but never block a fresh join.
    if (s.players.length >= MAX_PLAYERS) {
      const oldest = s.players.filter((p) => p.leftAt).sort((a, b) => a.leftAt - b.leftAt)[0];
      s.players.splice(s.players.indexOf(oldest), 1);
    }
    let slot = 0;
    while (s.players.some((p) => p.slot === slot)) slot++;
    const base = cleanText(name, 16) || 'Player ' + (slot + 1);
    let unique = base, suffix = 2;
    while (s.players.some((p) => p.name.toLowerCase() === unique.toLowerCase())) {
      unique = base.slice(0, 13) + ' ' + suffix++;
    }
    const player = { id: s.nextId++, name: unique, slot, token: crypto.randomUUID(), leftAt: 0 };
    player.operator = OPERATORS.find((op) => op.id === operator)?.id ?? OPERATORS[slot].id;
    resetPlayer(player, s);
    if (s.combat && s.phase === 'playing' && now >= s.startAt) player.shieldUntil = now + SHIELD_MS;
    s.players.push(player);
    s.host ??= player.id;
    return player;
  }

  leave(id, now, permanent) {
    const s = this.state;
    const p = this.player(id);
    if (!p) return;
    this.world.release(id);
    p.leftAt = now;
    if (this.infiltrator && s.phase === 'playing') {
      const infEv = this.infiltrator.handlePlayerLeave(id, now);
      if (infEv) this.modeEvents.push(infEv);
      if (this.infiltrator.phase === INFILTRATOR_PHASES.ENDED) this.finish(now);
    }
    if (permanent) s.players = s.players.filter((other) => other.id !== id);
    if (s.host === id) s.host = this.active[0]?.id ?? null;
  }

  rolePayloadFor(playerId) {
    return this.infiltrator?.getRolePayload(playerId) ?? null;
  }

  needsContinuousTick() {
    return Boolean(
      this.state.phase === 'playing' && (
        (this.infiltrator && this.infiltrator.phase !== INFILTRATOR_PHASES.ENDED) ||
        (this.coopShift && this.coopShift.phase !== COOP_PHASES.ENDED)
      ),
    );
  }

  start(now) {
    const s = this.state;
    s.round++;
    s.phase = 'playing';
    s.startAt = now + COUNTDOWN_MS;
    s.endAt = 0;
    s.results = null;
    s.drops = [];
    s.dropAt = 0;
    this.events = [];
    this.combatEvents = [];
    this.modeEvents = [];
    this.lastRows = [];
    this.lastModeKey = '';
    this.infiltrator = null;
    this.coopShift = null;
    if (s.variant === 'coop_shift') {
      s.roomId = getLevelConfig(1).roomId;
      for (const p of s.players) resetPlayer(p, s);
      this.world.loadProps(buildRoomLayout(s.roomId, s.seed));
      this.coopShift = new CoopShiftSimulation();
      this.coopShift.startDay(1, { seed: s.seed, players: this.active, props: this.world.props, now: s.startAt });
    } else if (s.variant === 'infiltrator') {
      for (const p of s.players) resetPlayer(p, s);
      this.world.loadProps(buildRoomLayout(s.roomId, s.seed));
      this.infiltrator = new InfiltratorSimulation({
        roomId: s.roomId, seed: s.seed, players: this.active, props: this.world.props, now: s.startAt,
      });
    } else {
      for (const p of s.players) resetPlayer(p, s);
      this.world.loadProps(buildRoomLayout(s.roomId, s.seed));
    }
    this.lastStep = s.startAt;
  }

  get deadline() {
    const s = this.state;
    return s.phase === 'playing' && s.mode === 'timed60' ? s.startAt + ROUND_MS : Infinity;
  }

  finish(now) {
    const s = this.state;
    s.endAt = Math.min(now, this.deadline);
    s.phase = 'ended';
    // The leaderboard belongs to this round even if the host leaves or someone
    // opens the invitation while the others are still reading the results.
    s.results = s.players.filter((p) => !p.leftAt || p.leftAt >= s.startAt).map(publicPlayer);
  }

  canPlay(now) {
    return this.state.phase === 'playing' && now >= this.state.startAt && now < this.deadline;
  }

  score(prop, chain) {
    const player = this.player(prop.owner);
    if (!player) return;
    player.score += prop.value;
    player.kills++;
    player.combo = this.now - player.lastKill <= 2800 ? player.combo + 1 : 1;
    player.bestCombo = Math.max(player.bestCombo, player.combo);
    player.lastKill = this.now;
    if (player.furyUntil <= this.now) {
      player.fury = Math.min(100, player.fury + (prop.value >= 400 ? 18 : 11) + (chain ? 5 : 0));
    }
  }

  pose(p, pose, now) {
    if (!Array.isArray(pose) || pose.length !== 5) return false;
    const [x, z, yaw, pitch, weapon] = pose;
    if (![x, z, yaw, pitch].every(Number.isFinite) || typeof weapon !== 'string' ||
        !Object.hasOwn(WEAPON_SPECS, weapon)) return false;
    const elapsed = Math.max(0, now - (p.movedAt || this.state.startAt)) / 1000;
    const distance = Math.hypot(x - p.x, z - p.z);
    if (distance > elapsed * 11.5 + 1.2) return false;
    p.x = clamp(x, -ROOM_W / 2 + 0.72, ROOM_W / 2 - 0.72);
    p.z = clamp(z, -ROOM_D / 2 + 0.72, ROOM_D / 2 - 0.72);
    p.yaw = yaw % (Math.PI * 2);
    p.pitch = clamp(pitch, -MAX_PITCH, MAX_PITCH);
    p.weapon = weapon;
    p.movedAt = now;
    this.positionHeld(p);
    return true;
  }

  positionHeld(p) {
    const held = this.world.getHeldProp(p.id);
    if (held) {
      const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
      const reach = 1.15 * Math.cos(p.pitch);
      held.position.set(p.x - sin * reach - cos * 0.42, 1.37 + Math.sin(p.pitch) * 1.15, p.z - cos * reach + sin * 0.42);
    }
  }

  // The client supplies inputs only. Damage, reach, cooldowns, ownership and
  // points are resolved once here, in the order the room receives the inputs.
  action(p, msg, now) {
    const s = this.state;
    if (p.leftAt || msg.round !== s.round) return;
    if (msg.type === 'operator' && s.phase === 'lobby' && OPERATORS.some((op) => op.id === msg.operator)) {
      p.operator = msg.operator;
      return 'operator';
    }
    if (msg.type === 'start' && p.id === s.host && (s.phase !== 'playing' || now >= s.startAt)) {
      this.start(now);
      return 'start';
    }
    if (msg.type === 'end' && p.id === s.host && s.phase === 'playing') {
      this.finish(now);
      return 'end';
    }
    if (!this.canPlay(now)) return;
    this.now = now;
    if (msg.type === 'drop' && p.id === s.host && s.mode === 'free' && !this.infiltrator && !this.coopShift && now >= s.dropAt && s.drops.length < MAX_DROPS) {
      const seed = now >>> 0;
      s.drops.push(seed);
      s.dropAt = now + 1500;
      const props = spawnSupplyDrop(s.seed, seed);
      for (const body of props) body.owner = p.id;
      this.world.addProps(props);
      return 'drop';
    }
    if (!p.hp || (s.combat && (msg.revision ?? 0) !== p.revision)) return;
    if (this.coopShift) {
      if (msg.type === 'next_day' && p.id === s.host && this.coopShift.phase === COOP_PHASES.SHOP) {
        const nextDayNum = this.coopShift.day + 1;
        const nextLevel = getLevelConfig(nextDayNum);
        s.roomId = nextLevel.roomId;
        s.drops = [];
        s.dropAt = 0;
        this.lastRows = [];
        this.lastModeKey = '';
        this.events = [];
        this.modeEvents = [];
        for (const pl of s.players) resetPlayer(pl, s);
        this.world.loadProps(buildRoomLayout(s.roomId, `${s.seed}-D${nextDayNum}`));
        this.coopShift.startDay(nextDayNum, { seed: s.seed, players: this.active, props: this.world.props, now });
        this.lastStep = now;
        return 'next_day';
      }
      if (msg.type === 'buy_upgrade' && this.coopShift.phase === COOP_PHASES.SHOP) {
        const res = this.coopShift.buyTeamUpgrade(msg.upgradeId);
        if (!res.ok) return;
        this.modeEvents.push({ type: 'upgradeBought', upgradeId: msg.upgradeId, by: p.id, wallet: res.wallet });
        return 'coop_update';
      }
      if (this.coopShift.phase === COOP_PHASES.SHOP) return;
      if (msg.type === 'pretend') {
        const cur = Boolean(this.coopShift.playerFlags[p.id]?.pretending);
        this.coopShift.setPlayerFlag(p.id, { pretending: !cur, operator: p.operator, x: p.x, z: p.z }, this.world.props);
        return 'coop_update';
      }
      if (msg.type === 'crouch') {
        this.coopShift.setPlayerFlag(p.id, { crouching: Boolean(msg.crouching), operator: p.operator, x: p.x, z: p.z }, this.world.props);
        return 'coop_update';
      }
    }
    if (this.infiltrator) {
      if (msg.type === 'meeting_chat') {
        const ev = this.infiltrator.postChat(p.id, msg.text, now);
        if (!ev) return;
        this.modeEvents.push({ type: 'chatMessage', ...ev });
        return 'infiltrator_update';
      }
      if (msg.type === 'vote') {
        const ev = this.infiltrator.castVote(p.id, msg.targetId, now);
        if (!ev) return;
        this.modeEvents.push(ev);
        return 'infiltrator_update';
      }
      if (msg.type === 'task_complete') {
        const res = this.infiltrator.completeTask(p.id, msg.stationId, { x: p.x, z: p.z }, now);
        if (!res.ok) return;
        this.modeEvents.push({ type: 'taskCompleted', playerId: p.id, stationId: res.stationId, taskProgress: res.taskProgress });
        return 'infiltrator_update';
      }
      if (msg.type === 'sabotage') {
        const ev = this.infiltrator.triggerSabotage(p.id, msg.sabotageType, now);
        if (!ev) return;
        this.modeEvents.push(ev);
        return 'infiltrator_update';
      }
      if (msg.type === 'fix_sabotage') {
        const ev = this.infiltrator.fixSabotage(p.id, { x: p.x, z: p.z }, now);
        if (!ev) return;
        this.modeEvents.push(ev);
        return 'infiltrator_update';
      }
      if (msg.type === 'report') {
        const ev = this.infiltrator.callMeeting(p.id, { x: p.x, z: p.z }, this.world.props, now, { isReport: Boolean(msg.isReport) });
        if (!ev) return;
        this.modeEvents.push(ev);
        return 'infiltrator_update';
      }
      if (msg.type === 'pretend') {
        const res = this.infiltrator.togglePretend(p.id);
        if (res === null) return;
        return 'infiltrator_update';
      }
      if (msg.type === 'toggle_hide_weapon') {
        const res = this.infiltrator.toggleHideWeapon(p.id);
        if (res === null) return;
        return 'infiltrator_update';
      }
      const ps = this.infiltrator.playerStates.get(String(p.id));
      if (!ps || !ps.alive || ps.ejected || this.infiltrator.phase !== INFILTRATOR_PHASES.PLAYING) return;
    }
    if (msg.type === 'fury' && p.fury >= 100 && p.furyUntil <= now) {
      p.fury = 0;
      p.furyUntil = now + 7000;
      if (this.coopShift) this.coopShift.activateRage();
      return 'fury';
    }
    if (msg.type === 'charge') {
      p.chargeAt = now;
      return;
    }
    if (!['move', 'swing', 'throw'].includes(msg.type) || !this.pose(p, msg.pose, now)) return;
    if (msg.type === 'move') return 'move';
    if (now < p.readyAt || !finiteArray(msg.dir, 3)) return;
    const dir = new Vector3(...msg.dir);
    if (Math.abs(dir.length() - 1) > 0.05) return;
    dir.normalize();
    const origin = new Vector3(p.x, 1.62, p.z);
    const ray = new Ray(origin, dir);
    const spec = WEAPON_SPECS[p.weapon];
    const throwing = msg.type === 'throw';
    const charged = p.chargeAt ? clamp((now - p.chargeAt + 50) * 0.00145, 0, 1) : 0;
    p.chargeAt = 0;
    p.shieldUntil = 0;
    p.readyAt = now + (throwing ? 220 : spec.cooldown * 1000 - 35);
    if (this.infiltrator) this.infiltrator.revealWeapon(p.id);
    if (throwing || spec.isLauncher) {
      if (throwing && this.infiltrator) {
        const held = this.world.getHeldProp(p.id);
        if (!held) {
          const candidate = this.world.raycastProps(ray, 4.2)?.prop;
          if (candidate && !this.infiltrator.canDamageProp(p.id, candidate)) return;
        } else if (!this.infiltrator.canDamageProp(p.id, held)) {
          this.world.release(p.id);
          return 'throw';
        }
      }
      const action = this.world.pickupOrThrow(throwing ? ray : null, origin, dir, p.id);
      if (action === 'pickup') this.positionHeld(p);
      if (this.coopShift && spec.isLauncher && action === 'ball') {
        const coopEvs = this.coopShift.registerSwing({
          playerId: p.id, operatorId: p.operator, weaponId: p.weapon,
          position: { x: p.x, y: 1.55, z: p.z },
          dir: { x: dir.x, y: dir.y, z: dir.z },
          charge: 0, props: this.world.props,
        });
        if (coopEvs.length) this.modeEvents.push(...coopEvs);
      }
      return action;
    }
    const charge = clamp(Number.isFinite(msg.charge) ? msg.charge : 0, 0, charged);
    if (s.combat) melee(this, p, spec, dir, charge);
    const strikeOpts = {};
    if (this.infiltrator) {
      strikeOpts.canDamage = (prop) => this.infiltrator.canDamageProp(p.id, prop);
    }
    if (this.coopShift) {
      const mods = this.coopShift.getModifiersFor(p.operator);
      strikeOpts.reachBonus = mods.reachBonus;
      strikeOpts.armorBreakNoCharge = mods.armorBreakNoCharge;
      strikeOpts.armorDamageMult = mods.armorDamageMult;
      const coopEvs = this.coopShift.registerSwing({
        playerId: p.id, operatorId: p.operator, weaponId: p.weapon,
        position: { x: p.x, y: 1.55, z: p.z },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        charge, props: this.world.props,
      });
      if (coopEvs.length) this.modeEvents.push(...coopEvs);
    }
    this.world.strike(ray, origin, spec, charge, p.furyUntil > now, p.id, strikeOpts);
    return 'swing';
  }

  // Only step airborne props, lit fuses and projectiles. No fixed loop in an idle room.
  advance(now) {
    const s = this.state;
    if (s.phase !== 'playing' || now < s.startAt) return;
    const until = Math.min(this.deadline, now);
    this.now = until;
    const stepDt = Math.max(0, Math.min(0.25, (until - this.lastStep) / 1000));
    if (s.combat) respawnPlayers(this, until);
    this.lastStep = Math.max(this.lastStep, until - 250);
    if (this.world.moving()) {
      while (this.lastStep < until) {
        const dt = Math.min(1000 / 60, until - this.lastStep);
        this.lastStep += dt;
        this.world.update(dt / 1000, (this.lastStep - s.startAt) / 1000);
      }
    }
    this.lastStep = until;
    if (this.infiltrator) {
      const infEvents = this.infiltrator.advance(until);
      if (infEvents.length) this.modeEvents.push(...infEvents);
      if (this.infiltrator.phase === INFILTRATOR_PHASES.ENDED) {
        this.finish(until);
        return;
      }
    }
    if (this.coopShift) {
      const coopEvents = this.coopShift.step(stepDt, {
        players: this.active,
        props: this.world.props,
        destroyedValue: this.world.getStats().destroyedValue,
        now: until,
      });
      for (const ev of coopEvents) {
        if (ev.type === 'propRepaired') {
          this.world.restoreProp(ev.propId);
          this.events.push({ restored: true, id: ev.propId });
        }
        this.modeEvents.push(ev);
      }
      if (this.coopShift.phase === COOP_PHASES.ENDED) {
        this.finish(until);
        return;
      }
    }
    if (now >= this.deadline || hasWinner(s) || (!this.infiltrator && !this.coopShift && s.mode === 'clear' && this.world.getStats().remainingCount === 0)) {
      this.finish(until);
    }
  }

  get nextRespawn() {
    let time = Infinity;
    for (const p of this.state.players) {
      if (!p.leftAt && p.respawnAt) time = Math.min(time, p.respawnAt);
    }
    return time;
  }

  roster() {
    return { host: this.state.host, players: this.active.map(publicPlayer) };
  }

  balls() {
    return this.world.projectiles.map((ball) => [ball.id, ...vector(ball.position)]);
  }

  // Full state is only sent on join/reconnect, a new round or explicit resync.
  snapshot(now) {
    const { code, roomId, seed, mode, combat, variant, phase, round, startAt, endAt, drops, results } = this.state;
    const snap = {
      type: 'state', code, roomId, seed, mode, combat, phase, round, startAt, endAt, drops, results, now,
      ...this.roster(), props: this.world.props.map(propRow), balls: this.balls(),
    };
    if (variant) snap.variant = variant;
    if (this.infiltrator) snap.infiltrator = this.infiltrator.getPublicSnapshot(now);
    if (this.coopShift) snap.coopShift = this.coopShift.getPublicSnapshot(now);
    return snap;
  }

  frame() {
    const props = [];
    for (const p of this.world.props) {
      const row = propRow(p);
      const previous = this.lastRows[p.id];
      if (!previous || row.some((v, i) => v !== previous[i])) {
        this.lastRows[p.id] = row;
        props.push(row);
      }
    }
    const balls = this.balls();
    const events = this.events.splice(0);
    const combat = this.combatEvents.splice(0);
    const modeEvents = this.modeEvents.splice(0);
    let infiltratorSnap = null;
    let coopShiftSnap = null;
    let modeChanged = false;
    if (this.infiltrator) {
      infiltratorSnap = this.infiltrator.getPublicSnapshot(this.now ?? this.lastStep);
      const key = JSON.stringify(infiltratorSnap);
      if (key !== this.lastModeKey) {
        this.lastModeKey = key;
        modeChanged = true;
      }
    } else if (this.coopShift) {
      coopShiftSnap = this.coopShift.getPublicSnapshot(this.now ?? this.lastStep);
      const key = JSON.stringify(coopShiftSnap);
      if (key !== this.lastModeKey) {
        this.lastModeKey = key;
        modeChanged = true;
      }
    }
    const changed = combat.length || props.length || balls.length || this.hadBalls || events.length || modeEvents.length || modeChanged;
    this.hadBalls = balls.length > 0;
    if (!changed) return null;
    const frame = { type: 'frame', round: this.state.round, props, balls, events, combat };
    if (this.infiltrator) {
      frame.infiltrator = infiltratorSnap;
      if (modeEvents.length) frame.modeEvents = modeEvents;
    } else if (this.coopShift) {
      frame.coopShift = coopShiftSnap;
      if (modeEvents.length) frame.modeEvents = modeEvents;
    }
    if (combat.length || events.some((ev) => ev.broken || ev.restored)) Object.assign(frame, this.roster());
    return frame;
  }

  // Snapshots for hibernation also preserve velocities, support relationships
  // and private resume tokens. Only the explicit public projection goes on wire.
  checkpoint() {
    return {
      state: this.state, lastStep: this.lastStep,
      infiltrator: this.infiltrator?.serialize() ?? null,
      coopShift: this.coopShift?.serialize() ?? null,
      props: this.world.props.map((p) => ({
        position: p.position.toArray(), rotation: p.rotation.toArray(),
        vel: p.vel.toArray(), angVel: p.angVel.toArray(), hp: p.hp, destroyed: p.destroyed,
        hissing: p.hissing, hissTimer: p.hissTimer, heldBy: p.heldBy, owner: p.owner,
        grounded: p.grounded, thrown: p.thrown, supportedBy: p.supportedBy,
        ...(p.armored ? { armored: true, armorBroken: Boolean(p.armorBroken), armorResistance: p.armorResistance } : {}),
        ...(p.modifier ? { modifier: p.modifier } : {}),
        ...(p.isTrap ? { isTrap: true } : {}),
        ...(p.vipTarget ? { vipTarget: true } : {}),
      })),
      balls: this.world.projectiles.map((b) => ({ ...b, position: b.position.toArray(), vel: b.vel.toArray() })),
    };
  }

  restore(saved) {
    const s = this.state;
    const layoutSeed = saved.coopShift && saved.coopShift.day > 1
      ? `${s.seed}-D${saved.coopShift.day}`
      : s.seed;
    this.world.loadProps(buildRoomLayout(s.roomId, layoutSeed));
    for (const seed of s.drops) this.world.addProps(spawnSupplyDrop(s.seed, seed));
    this.lastStep = saved.lastStep;
    for (const [i, body] of saved.props.entries()) {
      const { position, rotation, vel, angVel, ...fields } = body;
      const p = this.world.props[i];
      Object.assign(p, fields);
      p.position.fromArray(position);
      p.rotation.fromArray(rotation);
      p.vel.fromArray(vel);
      p.angVel.fromArray(angVel);
      this.lastRows[p.id] = propRow(p);
    }
    if (saved.infiltrator) {
      this.infiltrator = InfiltratorSimulation.deserialize(saved.infiltrator);
      const vipIds = new Set(this.infiltrator.vipPropIds);
      for (const p of this.world.props) {
        if (vipIds.has(p.id)) p.vipTarget = true;
      }
      this.lastModeKey = JSON.stringify(this.infiltrator.getPublicSnapshot(this.lastStep));
    }
    if (saved.coopShift) {
      this.coopShift = CoopShiftSimulation.deserialize(saved.coopShift);
      for (const entry of this.coopShift.propModifiers) {
        const p = this.world.props.find((item) => item.id === entry.id);
        if (p && !p.modifier) p.modifier = entry.modifier;
      }
      this.lastModeKey = JSON.stringify(this.coopShift.getPublicSnapshot(this.lastStep));
    }
    this.hadBalls = saved.balls.length > 0;
    for (const b of saved.balls) {
      this.world.projectiles.push({ ...b, position: new Vector3(...b.position), vel: new Vector3(...b.vel) });
    }
  }
}

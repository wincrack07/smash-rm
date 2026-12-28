import { Vector3 } from 'three';
import { createConnection, lastSession } from './connection.js';
import { createCombatEffects } from './combatEffects.js';
import { createAvatars } from './avatars.js';
import { createRoomUi } from './roomUi.js';
import { MP_COPY } from './copy.js';
import { rounded, normalizeCode, validCode, ROUND_MS, MAX_DROPS, POSE_INTERVAL_MS } from './protocol.js';
import { spawnSupplyDrop } from '../rooms/roomLayouts.js';

export function createMultiplayer({
  state, scene, camera, weapons, sound, destruction, hud, env, debris, haptic,
  warmRoom, loadRoom, setScreen, finishRun, showToast, applyCopy, furyEffects,
}) {
  let room = null, self = null, previousPose = null, lastSent = 0;
  let latencyMs = 80;
  const avatars = createAvatars(scene, weapons);
  const effects = createCombatEffects({ state, weapons, hud, env, debris, sound, haptic });
  const countdown = document.getElementById('countdown');
  const t = () => MP_COPY[state.lang];
  const host = () => room && room.host === self;
  const me = () => room.players.find((p) => p.id === self);
  const net = createConnection({
    onMessage,
    onStatus: (key) => ui.status(key),
    onLatency(ms) { latencyMs = ms; ui.latency(ms); },
    onError(reason) {
      if (room) {
        const code = room.code;
        leave();
        ui.entry(true, code);
      }
      ui.error(reason);
    },
  });

  const ui = createRoomUi(state, {
    enter(params) { sound.unlock(); net.open(params); },
    change: (operator) => send('operator', { operator }),
    leave, start, end: () => send('end'), pause: () => setScreen('paused'), toast: showToast,
  });

  function updateUrl(code) {
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    if (code) url.searchParams.set('sala', code);
    else url.searchParams.delete('sala');
    history.replaceState(null, '', url);
  }

  function init() {
    const code = normalizeCode(new URL(location.href).searchParams.get('sala') || '');
    if (!code) return;
    ui.entry(true, code);
    if (!validCode(code)) return ui.error('invalid');
    const saved = lastSession();
    if (saved?.code === code && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
      net.open(saved);
    }
  }

  function leave() {
    const wasPlaying = room && room.phase !== 'lobby';
    net.leave();
    avatars.clear();
    effects.reset();
    room = self = null;
    ui.render(null, null);
    updateUrl(null);
    if (wasPlaying) {
      setScreen('landing');
      applyCopy();
    }
  }

  function send(type, fields) {
    if (room) return net.send(type, { round: room.round, revision: me().revision, ...fields });
  }

  function start() {
    if (host()) send('start');
    else showToast(t().hostOnly);
  }

  function drop() {
    if (!host()) return showToast(t().hostOnly);
    if (room.drops.length >= MAX_DROPS) return showToast(t().limit);
    if (room.mode === 'free') send('drop');
  }

  function syncRoster(msg) {
    const wasHost = host();
    if (msg.type === 'roster' && room.phase === 'playing') {
      const arriving = msg.players.find((p) => !room.players.some((old) => p.id === old.id));
      const leaving = room.players.find((p) => !msg.players.some((next) => p.id === next.id));
      if (arriving) showToast(arriving.name + ' ' + t().connected);
      if (leaving) showToast(leaving.name + ' ' + t().left);
    }
    room.players = msg.players;
    room.host = msg.host;
    if (!wasHost && host() && room.phase === 'playing') showToast(t().newHost);
    if (room.phase !== 'lobby') {
      avatars.setRoster(room.players, self);
      const player = me();
      state.bestCombo = player.bestCombo;
      state.fury = player.fury;
      state.furyTimeLeft = Math.max(0, player.furyUntil - net.now()) / 1000;
      state.furyActive = state.furyTimeLeft > 0;
    }
    if (msg.type === 'frame') ui.updateScores();
    else ui.render(room, self);
  }

  function enterState(next) {
    const resuming = room?.round === next.round && room.phase === 'playing';
    room = next;
    updateUrl(room.code);
    if (room.phase === 'lobby') {
      ui.render(room, self);
      const prepare = () => {
        if (room === next && room.phase === 'lobby') warmRoom(room.roomId, room.seed);
      };
      if (window.requestIdleCallback) window.requestIdleCallback(prepare, { timeout: 500 });
      else setTimeout(prepare, 120);
      return;
    }
    const previousScreen = state.screen;
    previousPose = null;
    avatars.clear();
    effects.reset();
    state.mode = room.mode;
    loadRoom(room.roomId, room.seed);
    for (const seed of room.drops) destruction.addProps(spawnSupplyDrop(room.seed, seed));
    destruction.applyFrame(room, self, true);
    const player = me();
    state.playerPos.set(player.x, 1.62, player.z);
    state.yaw = player.yaw;
    state.pitch = player.pitch;
    weapons.setWeapon(player.weapon);
    syncRoster(room);
    applyCopy();
    if (room.phase === 'ended') return finish();
    setScreen(resuming && previousScreen === 'paused' ? 'paused' : 'playing');
    clock();
  }

  function finish() {
    room.phase = 'ended';
    effects.reset();
    countdown.hidden = true;
    state.elapsedRun = Math.max(0, room.endAt - room.startAt) / 1000;
    ui.render(room, self);
    finishRun();
  }

  function onMessage(msg) {
    if (msg.type === 'welcome') {
      self = msg.self;
      enterState(msg.state);
      return;
    }
    if (!room || (msg.type === 'frame' && msg.round !== room.round)) return;
    switch (msg.type) {
      case 'state': enterState(msg); return;
      case 'pose': avatars.pose(msg.id, msg.pose); return;
      case 'swing':
        if (msg.id === self) me().shieldUntil = 0;
        else {
          avatars.swing(msg.id, msg.pose);
          if (msg.action !== 'pickup') sound.playSwing(msg.pose[4] === 'sledge');
        }
        return;
      case 'frame':
        destruction.applyFrame(msg, self);
        for (const ev of msg.combat || []) {
          effects.hit(ev, msg.players, self);
          if (ev.target === self) previousPose = null;
        }
        if (state.screen === 'map' || state.screen === 'photo') updateStats();
        break;
      case 'drop':
        room.drops.push(msg.seed);
        destruction.addProps(spawnSupplyDrop(room.seed, msg.seed));
        ui.render(room, self);
        showToast(t().drop);
        return;
      case 'ended':
        room.endAt = msg.endAt;
        room.results = msg.results;
        syncRoster(msg);
        finish();
        return;
      case 'fury':
        if (msg.id === self) furyEffects();
        break;
    }
    if (msg.players) syncRoster(msg);
  }

  function updateStats() {
    const st = destruction.getStats();
    const stats = document.getElementById(state.screen + '-stats');
    stats.textContent = state.screen === 'map'
      ? st.remainingCount + '/' + st.totalCount + ' ' + (state.lang === 'es' ? 'INTACTOS' : 'INTACT')
      : '$' + st.destroyedValue.toLocaleString() + ' · ' + Math.round(st.percent) + '%';
  }

  function clock() {
    if (room?.phase !== 'playing') return;
    const now = net.now();
    if (room.combat) effects.update(me(), now);
    const elapsed = now - room.startAt;
    state.elapsedRun = Math.max(0, elapsed / 1000);
    state.timeRemaining = Math.max(0, ROUND_MS / 1000 - state.elapsedRun);
    state.furyTimeLeft = Math.max(0, me().furyUntil - now) / 1000;
    state.furyActive = state.furyTimeLeft > 0;
    const label = elapsed < 0 ? String(Math.ceil(-elapsed / 1000)) : elapsed < 660 ? t().go : '';
    if (countdown.textContent !== label) {
      countdown.textContent = label;
      if (label && !state.reducedMotion) {
        countdown.animate([{ scale: '1.45', opacity: 0.3 }, { scale: '1', opacity: 1 }], { duration: 190, easing: 'ease-out' });
      }
    }
    const hide = !label || state.screen !== 'playing' || !net.ready;
    if (countdown.hidden !== hide) countdown.hidden = hide;
  }

  function ready() {
    return net.ready && room?.phase === 'playing' && me().hp > 0 && net.now() >= room.startAt &&
      (room.mode !== 'timed60' || net.now() < room.startAt + ROUND_MS);
  }

  function pose() {
    return [rounded(state.playerPos.x), rounded(state.playerPos.z),
      rounded(state.yaw % (Math.PI * 2)), rounded(state.pitch), weapons.getActiveId()];
  }

  function update(dt, now) {
    if (room?.phase !== 'playing') return;
    avatars.update(dt, net.now(), camera, state.reducedMotion);
    if (state.screen !== 'playing' || !ready() || now - lastSent < POSE_INTERVAL_MS) return;
    const next = pose();
    lastSent = now;
    if (previousPose && next.every((v, i) => previousPose[i] === v)) return;
    if (send('move', { pose: next })) previousPose = next;
  }

  function target(ray, maxDistance) {
    if (!room?.combat || !me().hp) return null;
    const hit = avatars.target(ray, maxDistance);
    if (!hit) return null;
    const p = hit.player;
    return { point: hit.point, name: p.name, status: p.shieldUntil > net.now() ? t().shield : t().hp + ' ' + p.hp };
  }

  const aim = new Vector3();
  function attack(ray, charge, throwing = false) {
    if (!ready()) return;
    aim.copy(ray.direction);
    if (state.cameraMode !== 0) {
      const prop = destruction.raycastProps(ray, 12);
      const hit = target(ray, prop?.dist) ?? prop;
      if (hit) aim.subVectors(hit.point, state.playerPos).normalize();
    }
    send(throwing ? 'throw' : 'swing', { pose: pose(), dir: aim.toArray().map(rounded), charge });
  }

  return {
    init, leave, clock, update, start, drop, attack, ready, target, translate: ui.translate,
    slide(step, dt) { if (room?.combat) avatars.slide(state.playerPos, step, dt, latencyMs); },
    turnHint: () => room?.combat && me().hp > 0 && avatars.turnHint(camera),
    charge: () => send('charge'), fury: () => send('fury'),
    get active() { return Boolean(room); },
    get self() { return self; },
    get down() { return room?.combat && !me().hp; },
  };
}

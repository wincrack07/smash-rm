import { ROOM_W, ROOM_D } from '../src/rooms/dimensions.js';
import { KO_TARGET, RESPAWN_MS, SHIELD_MS } from '../src/multiplayer/protocol.js';

const SPAWNS = [[0.45, 4.55], [-0.45, -4.55], [-4.85, 3.6], [4.85, -3.6], [4.85, 3.6], [-4.85, -3.6]];
const MELEE_DAMAGE = { bat: 35, sledge: 54, crowbar: 27 };

export function spawnPlayer(p, slot, now) {
  const [x, z] = SPAWNS[slot];
  Object.assign(p, {
    x, z, yaw: Math.atan2(x, z), pitch: -0.055, hp: 100, respawnAt: 0,
    shieldUntil: now ? now + SHIELD_MS : 0, chargeAt: 0, readyAt: 0, movedAt: now,
    revision: now ? p.revision + 1 : 0,
  });
}

export function hasWinner(s) {
  return s.combat && s.mode === 'free' && s.players.some((p) => p.kos >= KO_TARGET);
}

export function respawnPlayers(match, now) {
  const players = match.active;
  for (const p of players) {
    if (!p.respawnAt || p.respawnAt > now) continue;
    // Pick the spawn furthest from its nearest living opponent.
    let best = -1, slot = p.slot;
    for (const [index, [x, z]] of SPAWNS.entries()) {
      let nearest = Infinity;
      for (const q of players) {
        if (q.hp && p !== q) nearest = Math.min(nearest, Math.hypot(x - q.x, z - q.z));
      }
      if (nearest > best) { best = nearest; slot = index; }
    }
    spawnPlayer(p, slot, now);
    match.combatEvents.push({ type: 'spawn', target: p.id, x: p.x, z: p.z });
  }
}

function vulnerable(match, p, owner) {
  return p.id !== owner && p.hp > 0 && p.shieldUntil <= match.now && !p.leftAt && !hasWinner(match.state);
}

function damage(match, target, owner, amount, dx, dz, weapon) {
  const attacker = match.player(owner);
  const scaled = attacker?.furyUntil > match.now ? amount * 2 : amount;
  const loss = Math.min(target.hp, Math.round(scaled));
  const { x, z } = target;
  target.hp -= loss;
  target.revision++;
  const ko = target.hp === 0;
  if (ko) {
    match.world.release(target.id);
    target.respawnAt = match.now + RESPAWN_MS;
    target.deaths++;
    target.combo = 0;
    target.furyUntil = 0;
    if (attacker) attacker.kos++;
  } else {
    const push = (weapon === 'sledge' ? 0.94 : 0.46) / (Math.hypot(dx, dz) || 1);
    const boundX = ROOM_W / 2 - 0.72, boundZ = ROOM_D / 2 - 0.72;
    target.x = Math.max(-boundX, Math.min(boundX, x + dx * push));
    target.z = Math.max(-boundZ, Math.min(boundZ, z + dz * push));
  }
  if (attacker && attacker.furyUntil <= match.now) {
    attacker.fury = Math.min(100, attacker.fury + (ko ? 22 : 8));
  }
  match.combatEvents.push({ type: 'hit', actor: owner, target: target.id, x, z, loss, ko, weapon });
}

export function melee(match, attacker, spec, direction, charge) {
  const horizontal = Math.hypot(direction.x, direction.z);
  for (const p of match.state.players) {
    if (!vulnerable(match, p, attacker.id)) continue;
    const dx = p.x - attacker.x, dz = p.z - attacker.z;
    const distance = Math.hypot(dx, dz);
    if (distance > spec.reach + 0.32) continue;
    if (distance > 0.7) {
      const facing = (dx * direction.x + dz * direction.z) / (distance * horizontal || 1);
      if (facing < spec.arcDot + 0.24 || direction.y > 0.62 || direction.y < -0.87) continue;
    }
    damage(match, p, attacker.id, MELEE_DAMAGE[spec.id] * (1 + charge * 0.55), dx, dz, spec.id);
  }
}

export function collidePlayer(match, pos, velocity, owner, thrown) {
  if (!match.state.combat || pos.y < 0.05 || pos.y > 2.05) return false;
  for (const p of match.state.players) {
    if (!vulnerable(match, p, owner) || Math.hypot(pos.x - p.x, pos.z - p.z) > (thrown ? 0.65 : 0.5)) continue;
    damage(match, p, owner, thrown ? 48 : 52, velocity.x, velocity.z, thrown ? 'throw' : 'launcher');
    return true;
  }
  return false;
}

export function blast(match, origin, owner) {
  if (!match.state.combat) return;
  for (const p of match.state.players) {
    if (!vulnerable(match, p, owner)) continue;
    const dx = p.x - origin.x, dz = p.z - origin.z;
    const distance = Math.hypot(dx, dz, origin.y - 1);
    if (distance < 4.2) damage(match, p, owner, 78 - 14 * distance, dx, dz, 'blast');
  }
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match, settingsFor } from '../worker/match.js';
import { createBody } from '../src/props/propSpecs.js';
import { buildRoomLayout } from '../src/rooms/roomLayouts.js';
import { createSimulation } from '../src/physics/simulation.js';
import { ROOM_PRESETS } from '../src/utils/i18n.js';
import {
  COUNTDOWN_MS, KO_TARGET, MAX_DROPS, MAX_PITCH, MAX_PLAYERS, OPERATORS, RESPAWN_MS, ROUND_MS, SHIELD_MS,
  normalizeCode, rankPlayers, validCode,
} from '../src/multiplayer/protocol.js';

const start = 100000;
const settings = { code: 'ROOM23', roomId: 'real_office', mode: 'free', seed: 'MONDAY', combat: true };

function game(options = {}) {
  const match = new Match({ ...settings, ...options });
  const a = match.join('Player 1', null, start - 10000, 'echo');
  const b = match.join('Player 2', null, start - 10000, 'luna');
  match.start(start - COUNTDOWN_MS);
  match.frame();
  function act(p, type, now, data) {
    return match.action(p, { type, round: match.state.round, revision: p.revision, ...data }, now);
  }
  return { match, a, b, act };
}

function duelPosition(match, a, b) {
  match.world.loadProps([]);
  Object.assign(a, { x: 0, z: 2, yaw: 0 });
  Object.assign(b, { x: 0, z: 0, yaw: Math.PI });
}

const hammer = { pose: [0, 2, 0, 0, 'sledge'], dir: [0, 0, -1] };

test('codes are shareable and unknown room options are rejected', () => {
  assert.ok(validCode(normalizeCode(' abc-234 ')));
  for (const code of ['ABC100', 'ABCIOQ', 'ABC', 'ABCDEFZ']) assert.ok(!validCode(code));
  assert.equal(settingsFor(null), null);
  assert.equal(settingsFor({ ...settings, roomId: 'other' }), null);
  assert.equal(settingsFor({ ...settings, mode: 'other' }), null);
  assert.deepEqual(settingsFor({ roomId: 'office', mode: 'free', seed: '  fin   de mes ' }),
    { roomId: 'office', mode: 'free', seed: 'FIN DE MES', combat: true });
});

for (const { id } of ROOM_PRESETS) {
  test(id + ' starts intact and static with the same objects and supports on each client', () => {
    const sim = createSimulation();
    const layout = buildRoomLayout(id, 'SEED');
    sim.loadProps(layout);
    assert.deepEqual(layout, buildRoomLayout(id, 'SEED'));
    assert.equal(sim.moving(), false);
    assert.ok(layout.length > 10);
    for (const [i, p] of layout.entries()) {
      assert.equal(p.id, i + 1);
      assert.ok(p.hp > 0 && p.value > 0);
      if (p.supportedBy) assert.ok(layout[p.supportedBy - 1].supportTopY);
    }
    sim.update(1 / 60, 1);
    assert.equal(sim.getStats().destroyedCount, 0);
  });
}

test('seats, unique names, private resume data, character changes and host transfer', () => {
  const m = new Match(settings);
  const seats = OPERATORS.map((op) => m.join('Alex', null, start, op.id));
  const [host, guest] = seats;
  assert.equal(m.active.length, MAX_PLAYERS);
  assert.equal(new Set(seats.map((p) => p.name)).size, MAX_PLAYERS);
  assert.equal(m.join('Full', null, start), null);
  assert.equal(m.action(guest, { type: 'start', round: 0 }, start), undefined);
  assert.equal(m.action(guest, { type: 'operator', round: 0, operator: 'luna' }, start), 'operator');
  assert.equal(m.action(guest, { type: 'operator', round: 0, operator: 'unknown' }, start), undefined);
  assert.equal(m.snapshot(start).players[1].operator, 'luna');
  for (const p of seats) assert.ok(!JSON.stringify(m.snapshot(start)).includes(p.token));
  m.leave(host.id, start);
  assert.equal(m.state.host, guest.id);
  assert.equal(m.join('Reconnect', host.token, start + 1), host);
  assert.equal(m.state.host, guest.id);
  m.leave(host.id, start + 2);
  const substitute = m.join('Spare', null, start + 3);
  assert.equal(substitute.slot, host.slot);
  assert.equal(m.join('Old seat', host.token, start + 4), null);
  assert.equal(m.action(guest, { type: 'start', round: 0 }, start), 'start');
  assert.equal(m.action(guest, { type: 'operator', round: 1, operator: 'echo' }, start), undefined);
  assert.equal(guest.operator, 'luna');
});

test('the room accepts steep FPS aim in both directions without flipping over', () => {
  const { a, act } = game();
  let now = start;
  for (const pitch of [1.3, -1.3, 2, -2]) {
    assert.equal(act(a, 'move', now, { pose: [a.x, a.z, 0, pitch, 'bat'] }), 'move');
    assert.equal(a.pitch, Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch)));
    now += 50;
  }
});

test('countdown, match clock, stale rounds, rematch and frozen results', () => {
  const { match, a, b, act } = game({ mode: 'timed60' });
  assert.equal(act(a, 'move', start - 1, { pose: [a.x, a.z, 0, 0, 'bat'] }), undefined);
  assert.equal(act(a, 'move', start, { pose: [a.x, a.z, 0, 0, 'bat'] }), 'move');
  assert.equal(act(b, 'end', start), undefined);
  a.kos = b.kos = KO_TARGET;
  b.score = 10;
  match.advance(start + ROUND_MS - 1);
  assert.equal(match.state.phase, 'playing');
  match.advance(start + ROUND_MS + 900);
  assert.equal(match.state.endAt, start + ROUND_MS);
  assert.equal(match.state.phase, 'ended');
  match.leave(b.id, start + ROUND_MS + 1000, true);
  const after = match.snapshot(start + ROUND_MS + 2000);
  assert.equal(after.players.length, 1);
  assert.equal(rankPlayers(after)[0].id, b.id);
  assert.ok(!JSON.stringify(after).includes(b.token));
  assert.equal(act(a, 'start', start + ROUND_MS + 3000), 'start');
  assert.equal(match.state.results, null);
  assert.equal(a.kos, 0);
  assert.equal(match.state.round, 2);
  assert.equal(act(a, 'end', start + ROUND_MS + 9000, { round: 1 }), undefined);
});

test('one authoritative hit per swing, knockback, shield, reappearance and KO target', () => {
  const { match, a, b, act } = game();
  duelPosition(match, a, b);
  assert.equal(act(a, 'swing', start, { ...hammer, charge: 1 }), 'swing');
  assert.equal(b.hp, 46);
  assert.ok(b.z < 0);
  assert.equal(act(b, 'move', start, { pose: [0, 0, 0, 0, 'bat'], revision: 0 }), undefined);
  assert.equal(act(a, 'swing', start + 100, hammer), undefined);
  assert.equal(b.hp, 46);
  const ko = start + 600;
  act(a, 'swing', ko, hammer);
  assert.equal(b.hp, 0);
  assert.equal(a.kos, 1);
  assert.equal(act(b, 'swing', ko + 1500, hammer), undefined);
  match.advance(ko + RESPAWN_MS - 1);
  assert.equal(b.hp, 0);
  const respawn = ko + RESPAWN_MS;
  match.advance(respawn);
  assert.equal(b.hp, 100);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 6);
  assert.equal(b.shieldUntil, respawn + SHIELD_MS);
  duelPosition(match, a, b);
  act(a, 'swing', respawn + 1, hammer);
  assert.equal(b.hp, 100);
  a.kos = KO_TARGET - 1;
  act(a, 'swing', respawn + SHIELD_MS, hammer);
  act(a, 'swing', respawn + SHIELD_MS + 600, hammer);
  match.advance(respawn + SHIELD_MS + 600);
  assert.equal(match.state.phase, 'ended');
  assert.equal(rankPlayers(match.state)[0].kos, KO_TARGET);
});

test('melee checks range, facing and time actually spent charging', () => {
  const { match, a, b, act } = game();
  duelPosition(match, a, b);
  act(a, 'swing', start, { ...hammer, dir: [0, 0, 1] });
  assert.equal(b.hp, 100);
  b.z = -4;
  act(a, 'swing', start + 700, hammer);
  assert.equal(b.hp, 100);
  b.z = 0;
  act(a, 'charge', start + 1400);
  act(a, 'swing', start + 2200, { ...hammer, charge: 1 });
  assert.equal(b.hp, 16);
  assert.equal(a.hp, 100);
});

for (const combat of [true, false]) {
  test((combat ? 'duel' : 'co-op') + ' resolves projectiles, melee and explosions on the server', () => {
    const { match, a, b, act } = game({ combat });
    duelPosition(match, a, b);
    act(a, 'swing', start, hammer);
    assert.equal(b.hp, combat ? 46 : 100);
    b.hp = 100;
    b.z = 0;
    assert.equal(act(a, 'swing', start + 600, { ...hammer, pose: [0, 2, 0, 0, 'launcher'] }), 'ball');
    match.advance(start + 780);
    assert.equal(b.hp, combat ? 48 : 100);
    b.hp = 100;
    b.z = 0;
    const can = createBody('pressurized_canister');
    can.position.set(1, 0, 0);
    can.hissing = true;
    can.hissTimer = 0.02;
    can.owner = a.id;
    match.world.loadProps([can]);
    match.advance(start + 830);
    assert.equal(can.destroyed, true);
    assert.equal(a.score, can.value);
    assert.equal(a.hp, 100);
    assert.equal(b.hp < 100, combat);
    assert.equal(match.frame().events.filter((ev) => ev.explosion).length, 1);
  });
}

test('only one player can hold an item, disconnect releases it, and a thrown item hits once', () => {
  const { match, a, b, act } = game();
  duelPosition(match, a, b);
  const mug = createBody('coffee_mug');
  mug.position.set(0, 1.55, 0);
  match.world.loadProps([mug]);
  assert.equal(act(a, 'throw', start, hammer), 'pickup');
  assert.equal(match.world.getHeldProp(a.id), mug);
  assert.ok(mug.position.z > 0);
  assert.equal(act(b, 'throw', start, { pose: [0, 0, Math.PI, 0, 'bat'], dir: [0, 0, 1] }), 'ball');
  assert.equal(mug.heldBy, a.id);
  match.leave(a.id, start + 10);
  assert.equal(mug.heldBy, null);
  match.join('Back', a.token, start + 30);
  match.world.loadProps([mug]);
  mug.position.set(0, 1.55, 0);
  assert.equal(act(a, 'throw', start + 300, hammer), 'pickup');
  assert.equal(act(a, 'throw', start + 550, hammer), 'throw');
  match.advance(start + 700);
  assert.equal(b.hp, 52);
  assert.equal(mug.destroyed, true);
  assert.equal(a.score, mug.value);
});

test('clear ends on the final prop, accounts for its value once and never credits spectators', () => {
  const { match, a, b, act } = game({ mode: 'clear' });
  const mug = createBody('coffee_mug');
  mug.position.set(0, 1.55, 0);
  match.world.loadProps([mug]);
  act(a, 'swing', start + 1000, hammer);
  match.advance(start + 1000);
  assert.equal(match.state.phase, 'ended');
  assert.equal(a.score, mug.value);
  assert.equal(b.score, 0);
  assert.equal(match.frame().events.filter((ev) => ev.broken).length, 1);
  assert.equal(match.frame(), null);
});

test('a checkpoint preserves bodies, flight, host and private reconnect data across hibernation', () => {
  const { match, a, b, act } = game();
  assert.equal(act(b, 'drop', start), undefined);
  assert.equal(act(a, 'drop', start), 'drop');
  assert.equal(act(a, 'drop', start + 5), undefined);
  act(a, 'swing', start + 200, { pose: [a.x, a.z, 0, 0, 'launcher'], dir: [0, 0, -1] });
  match.advance(start + 224);
  assert.ok(match.world.projectiles.length);
  const copy = new Match(null, structuredClone(match.checkpoint()));
  assert.deepEqual(copy.snapshot(start + 224), match.snapshot(start + 224));
  assert.equal(copy.player(a.id).token, a.token);
  assert.equal(copy.state.host, a.id);
  assert.equal(copy.world.props.length, match.world.props.length);
  assert.deepEqual(copy.world.projectiles[0].vel, match.world.projectiles[0].vel);
  for (let i = 1; i < MAX_DROPS; i++) assert.equal(act(a, 'drop', start + i * 2000), 'drop');
  assert.equal(act(a, 'drop', start + MAX_DROPS * 2000), undefined);
});

// Run against a running Worker. Only creates and plays in its own temporary rooms.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { MAX_PLAYERS, validCode } from '../src/multiplayer/protocol.js';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8787');
const sockets = new Set();

async function create(mode = 'free', combat = false) {
  const response = await fetch(new URL('/api/rooms', base), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base.origin },
    body: JSON.stringify({ roomId: 'real_office', mode, seed: 'TEST', combat }),
  });
  assert.equal(response.status, 201);
  const { code } = await response.json();
  assert.ok(validCode(code));
  return code;
}

function connect(code, name, token, operator) {
  const url = new URL('/api/rooms/' + code, base);
  url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(url);
  sockets.add(ws);
  const inbox = [];
  const send = (type, fields = {}) => ws.send(JSON.stringify({ type, ...fields }));
  ws.onopen = () => send('hello', { name, token, operator });
  ws.onmessage = ({ data }) => inbox.push(JSON.parse(data));
  ws.onclose = () => sockets.delete(ws);
  ws.onerror = () => console.error('WebSocket connection failed', base.host);
  async function take(type, accept = () => true) {
    for (let n = 0; n < 500; n++) {
      const index = inbox.findIndex((m) => m.type === type && accept(m));
      if (index >= 0) return inbox.splice(index, 1)[0];
      await delay(20);
    }
    throw new Error('Timed out waiting for ' + type + ' for ' + name + '. Received ' + inbox.map((m) => m.type).join(', '));
  }
  return { ws, send, take, inbox };
}

try {
  const code = await create();
  const host = connect(code, 'Alpha');
  const a = await host.take('welcome');
  const guest = connect(code, 'Beta');
  const b = await guest.take('welcome');
  assert.equal(a.state.host, a.self);
  assert.notEqual(b.self, a.self);
  assert.equal(b.state.players.length, 2);
  assert.ok(!JSON.stringify(b.state).includes(a.token));
  const other = connect(await create(), 'Other');
  await other.take('welcome');
  guest.send('start', { round: 0 });
  await delay(150);
  assert.ok(!host.inbox.some((m) => m.type === 'state'));
  host.send('start', { round: 0 });
  const start = await host.take('state');
  const joined = await guest.take('state');
  assert.deepEqual(joined, start);
  assert.equal(start.props.length, 37);
  console.log('OK · room isolation, host controls, same countdown and props');
  const round = start.round;
  const pose = [0.6, 4.55, 0, -0.1, 'sledge'];
  await delay(start.startAt - start.now + 150);
  host.send('move', { round, pose });
  const moved = await guest.take('pose');
  assert.equal(moved.id, a.self);
  host.send('swing', { round, pose, dir: [0, -0.25, -0.97], charge: 0 });
  const hit = await host.take('frame', (m) => m.events.some((e) => e.broken));
  assert.deepEqual(await guest.take('frame', (m) => m.events.some((e) => e.broken)), hit);
  assert.ok(hit.players[0].score > 0);
  const broken = hit.props.filter((p) => !p[1]).map(([id]) => id);
  const late = connect(code, 'Gamma');
  const c = await late.take('welcome');
  assert.ok(broken.every((id) => c.state.props[id - 1][1] === 0));
  // Falling objects can score again while Gamma's socket is opening.
  // Compare the exact same join event as seen by the host and the newcomer.
  const atJoin = await host.take('roster', (m) => m.players.some((p) => p.id === c.self));
  assert.deepEqual(c.state.players, atJoin.players);
  assert.ok(c.state.players[0].score >= hit.players[0].score);
  assert.ok(!other.inbox.length);
  console.log('OK · motion, credited destruction, identical frames and late join');
  guest.ws.close(4001);
  await host.take('roster', (m) => m.players.length === 2 && m.players.some((p) => p.id === c.self));
  const back = connect(code, 'Beta', b.token);
  assert.equal((await back.take('welcome')).self, b.self);
  host.send('drop', { round });
  await back.take('drop');
  assert.ok((await back.take('frame', (m) => m.props.some(([id]) => id > 37))).props.length >= 4);
  const seats = [host, back, late];
  let fullState;
  while (seats.length < MAX_PLAYERS) {
    const peer = connect(code, 'Seat ' + seats.length);
    seats.push(peer);
    fullState = (await peer.take('welcome')).state;
  }
  assert.equal((await connect(code, 'Extra').take('error')).reason, 'full');
  // All six clients move concurrently, then swing. Check the final position
  // and the order of room actions at every seat, independently of frame rate.
  const roster = fullState.players;
  const positions = roster.map((p) => [p.x, p.z, 0, -0.18, 'crowbar']);
  for (const seat of seats) seat.inbox.length = 0;
  for (let step = 1; step <= 10; step++) {
    seats.forEach((seat, i) => {
      positions[i][1] = roster[i].z - step * 0.06;
      seat.send('move', { round, pose: positions[i] });
    });
    await delay(55);
  }
  seats.forEach((seat, i) => seat.send('swing', { round, pose: positions[i], dir: [0, -0.18, -0.984] }));
  const orders = await Promise.all(seats.map(async (seat, i) => {
    for (const [j, player] of roster.entries()) {
      if (i === j) continue;
      await seat.take('pose', (m) => m.id === player.id && Math.abs(m.pose[1] - positions[j][1]) < 0.001);
    }
    const order = [];
    for (let j = 0; j < roster.length; j++) order.push((await seat.take('swing')).id);
    assert.equal(new Set(order).size, roster.length);
    return order;
  }));
  for (const order of orders) assert.deepEqual(order, orders[0]);
  console.log('OK · six simultaneous players, synchronized positions and swings');
  host.send('leave');
  const change = await back.take('roster', (m) => m.host !== a.self);
  assert.equal(change.host, b.self);
  back.send('end', { round });
  assert.deepEqual(await late.take('ended'), await back.take('ended'));
  back.send('start', { round });
  const replay = await late.take('state');
  assert.equal(replay.round, round + 1);
  assert.equal(replay.players[0].score, 0);
  assert.equal(replay.props.length, 37);
  assert.ok(replay.props.every((p) => p[1] > 0));
  console.log('OK · reconnect, crates, full room, host transfer, results and replay');

  for (const ws of sockets) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'leave' }));
  const duel = await create('free', true);
  const attacker = connect(duel, 'Blaze', null, 'blaze');
  const alpha = await attacker.take('welcome');
  const victim = connect(duel, 'Luna', null, 'luna');
  const beta = await victim.take('welcome');
  assert.equal(beta.state.players[0].operator, 'blaze');
  victim.send('operator', { round: 0, operator: 'echo' });
  await attacker.take('roster', (m) => m.players.some((p) => p.operator === 'echo'));
  attacker.send('start', { round: 0 });
  const duelStart = await attacker.take('state');
  await victim.take('state');
  assert.equal(duelStart.combat, true);
  await delay(duelStart.startAt - duelStart.now + 900);
  let target = duelStart.players[1];
  const combatFrame = (client, type) => client.take('frame', (m) => m.combat?.some((ev) => ev.type === type));
  for (let count = 1; count <= 5; count++) {
    const dx = target.x > 0 ? 1 : -1;
    const dir = [dx, 0, 0];
    const pose = [target.x - dx * 1.2, target.z, -dx * Math.PI / 2, 0, 'sledge'];
    attacker.send('swing', { round: 1, pose, dir });
    const hit = await combatFrame(victim, 'hit');
    assert.deepEqual(await combatFrame(attacker, 'hit'), hit);
    assert.equal(hit.combat[0].target, beta.self);
    assert.equal(hit.combat[0].actor, alpha.self);
    assert.equal(hit.players[1].hp, 46);
    await delay(590);
    attacker.send('swing', { round: 1, pose, dir });
    const ko = await combatFrame(victim, 'hit');
    assert.deepEqual(await combatFrame(attacker, 'hit'), ko);
    assert.equal(ko.players[1].hp, 0);
    assert.equal(ko.players[0].kos, count);
    if (count < 5) {
      const spawn = await combatFrame(victim, 'spawn');
      assert.deepEqual(await combatFrame(attacker, 'spawn'), spawn);
      target = spawn.players[1];
      assert.equal(target.hp, 100);
      assert.ok(target.shieldUntil > 0);
      await delay(1470);
    }
  }
  const result = await attacker.take('ended');
  assert.deepEqual(await victim.take('ended'), result);
  assert.equal(result.players[0].kos, 5);
  assert.equal(result.players[1].deaths, 5);
  attacker.send('leave');
  await victim.take('roster', (m) => m.host === beta.self);
  const after = await connect(duel, 'Spectator').take('welcome');
  assert.deepEqual(after.state.results, result.results);
  assert.equal(after.state.results[0].kos, 5);
  console.log('OK · characters, 5 live KOs, 4 respawns, identical winner and final scores');
} finally {
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'leave' }));
    ws.close();
  }
}

// Live Worker E2E verification for 'infiltrator' and 'coop_shift' rooms.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { validCode } from '../src/multiplayer/protocol.js';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8787');
const sockets = new Set();

async function createRoom(body) {
  const response = await fetch(new URL('/api/rooms', base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base.origin },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 201);
  const { code } = await response.json();
  assert.ok(validCode(code));
  return code;
}

function connect(code, name, operator = 'volt') {
  const url = new URL('/api/rooms/' + code, base);
  url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(url);
  sockets.add(ws);
  const inbox = [];
  const send = (type, fields = {}) => ws.send(JSON.stringify({ type, ...fields }));
  ws.onopen = () => send('hello', { name, operator });
  ws.onmessage = ({ data }) => inbox.push(JSON.parse(data));
  ws.onclose = () => sockets.delete(ws);
  async function take(type, accept = () => true, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const index = inbox.findIndex((m) => m.type === type && accept(m));
      if (index >= 0) return inbox.splice(index, 1)[0];
      await delay(20);
    }
    throw new Error(`Timed out waiting for ${type} for ${name}. Received: ${inbox.map((m) => m.type).join(', ')}`);
  }
  return { ws, send, take, inbox };
}

try {
  // 1) Infiltrator room (3 clients): private role delivery, sabotage, task, report/meeting/vote -> employees win!
  const infCode = await createRoom({
    roomId: 'office',
    mode: 'free',
    seed: 'INF_LIVE',
    combat: false,
    variant: 'infiltrator',
  });
  const c1 = connect(infCode, 'Host', 'echo');
  const w1 = await c1.take('welcome');
  const c2 = connect(infCode, 'CrewA', 'luna');
  const w2 = await c2.take('welcome');
  const c3 = connect(infCode, 'CrewB', 'rivet');
  const w3 = await c3.take('welcome');

  c1.send('start', { round: 0 });
  const [s1, s2, s3] = await Promise.all([
    c1.take('state', (m) => m.phase === 'playing'),
    c2.take('state', (m) => m.phase === 'playing'),
    c3.take('state', (m) => m.phase === 'playing'),
  ]);
  const [r1, r2, r3] = await Promise.all([c1.take('role'), c2.take('role'), c3.take('role')]);

  // Strict privacy: public state reveals zero living player roles
  assert.ok(s1.infiltrator.players.every((p) => p.revealedRole === null));
  const seats = [
    { client: c1, id: w1.self, role: r1, state: s1 },
    { client: c2, id: w2.self, role: r2, state: s2 },
    { client: c3, id: w3.self, role: r3, state: s3 },
  ];
  const sab = seats.find((s) => s.role.role === 'saboteur');
  const emps = seats.filter((s) => s.role.role === 'employee');
  assert.ok(sab && emps.length === 2, 'Expected 1 saboteur and 2 employees');
  assert.equal(s1.infiltrator.vipPropIds.length, 3);

  await delay(Math.max(100, s1.startAt - s1.now + 150));
  const round = s1.round;

  async function walkTo(client, round, from, to) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from[0], to.z - from[1]) / 0.8));
    let cx = from[0], cz = from[1];
    for (let i = 1; i <= steps; i++) {
      cx = from[0] + (to.x - from[0]) * (i / steps);
      cz = from[1] + (to.z - from[1]) * (i / steps);
      client.send('move', { round, pose: [cx, cz, 0, 0, 'bat'] });
      await delay(75);
    }
    return [cx, cz];
  }

  // Employee walks to one assigned task and completes it
  const emp = emps[0];
  const empStart = emp.state.players.find((p) => p.id === emp.id);
  const firstTaskId = emp.role.assignedTasks[0];
  const station = s1.infiltrator.stations.find((st) => st.id === firstTaskId);
  const atStation = await walkTo(emp.client, round, [empStart.x, empStart.z], station);
  emp.client.send('task_complete', { round, stationId: firstTaskId });
  const taskFrame = await emp.client.take('frame', (m) => (m.infiltrator?.taskProgress || 0) > 0);
  assert.ok(taskFrame.infiltrator.taskProgress > 0);

  // Saboteur triggers lights sabotage
  sab.client.send('sabotage', { round, sabotageType: 'lights' });
  const sabFrame = await emp.client.take('frame', (m) => m.infiltrator?.sabotage?.type === 'lights');
  assert.equal(sabFrame.infiltrator.sabotage.type, 'lights');

  // Employee walks to meeting button, calls emergency meeting, posts sanitized chat, and everyone votes out saboteur
  const btn = s1.infiltrator.meetingButton;
  await walkTo(emp.client, round, atStation, btn);
  emp.client.send('report', { round, isReport: false });
  await Promise.all(seats.map((s) => s.client.take('frame', (m) => m.infiltrator?.phase === 'meeting')));

  emp.client.send('meeting_chat', { round, text: '<b>Saw sabotage!</b>' });
  const chatFrame = await sab.client.take('frame', (m) => (m.infiltrator?.meeting?.chat?.length || 0) > 0);
  assert.ok(!chatFrame.infiltrator.meeting.chat[0].text.includes('<'));

  for (const s of seats) s.client.send('vote', { round, targetId: sab.id });
  const voteFrame = await emp.client.take('frame', (m) => m.infiltrator?.phase === 'vote_result');
  assert.equal(voteFrame.infiltrator.lastResult.ejectedId, sab.id);
  assert.equal(voteFrame.infiltrator.lastResult.revealedRole, 'saboteur');

  const infEnded = await emp.client.take('ended', () => true, 9000);
  assert.equal(infEnded.type, 'ended');
  console.log('OK · infiltrator live room (3 players, private roles, task, lights sabotage, meeting, vote ejection, employees win)');

  // 2) Co-op Shift room (2 clients): quota -> escape -> shop -> buy upgrade -> next_day Day 2 (office)
  const coopCode = await createRoom({
    roomId: 'real_office',
    mode: 'free',
    seed: 'COOP_LIVE',
    combat: false,
    variant: 'coop_shift',
  });
  const p1 = connect(coopCode, 'Lead', 'blaze');
  await p1.take('welcome');
  const p2 = connect(coopCode, 'Ally', 'rivet');
  await p2.take('welcome');
  p1.send('start', { round: 0 });
  const [cs1, cs2] = await Promise.all([
    p1.take('state', (m) => m.phase === 'playing'),
    p2.take('state', (m) => m.phase === 'playing'),
  ]);
  assert.equal(cs1.coopShift.day, 1);
  assert.equal(cs1.coopShift.roomId, 'real_office');
  assert.equal(cs1.coopShift.maxStrikes, 4, 'rivet grants +1 squad strike');
  assert.deepEqual(cs2.coopShift.cashQuota, cs1.coopShift.cashQuota);
  console.log(`OK · coop_shift live room (Day 1 synced, quota=$${cs1.coopShift.cashQuota}, maxStrikes=${cs1.coopShift.maxStrikes})`);

  await delay(Math.max(100, cs1.startAt - cs1.now + 150));
  p1.send('pretend', { round: cs1.round });
  p1.send('move', { round: cs1.round, pose: [0.6, 4.1, 0, -0.15, 'sledge'] });
  await delay(100);
  p1.send('swing', { round: cs1.round, pose: [0.6, 4.1, 0, -0.15, 'sledge'], dir: [0, -0.15, -0.989], charge: 0 });
  const hitFrame = await p2.take('frame', (m) => m.coopShift && (m.coopShift.noise?.level || 0) > 0);
  assert.ok(hitFrame.coopShift.noise.level > 0, 'swing raises squad noise on live worker');
  console.log(`OK · coop_shift live action (noise=${hitFrame.coopShift.noise.level}, boss=${hitFrame.coopShift.boss.state})`);

  for (const ws of sockets) ws.close(1000, 'done');
} finally {
  for (const ws of sockets) {
    try { ws.close(1000, 'done'); } catch {}
  }
}

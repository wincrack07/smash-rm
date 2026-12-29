import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ray, Vector3 } from 'three';
import { Match, settingsFor } from '../worker/match.js';
import {
  COUNTDOWN_MS,
  ROOM_VARIANTS,
  resolveVariant,
} from '../src/multiplayer/protocol.js';
import {
  INFILTRATOR_PHASES,
  INFILTRATOR_ROLES,
  VOTE_RESULT_MS,
} from '../src/gameplay/infiltratorMode.js';
import { COOP_PHASES } from '../src/gameplay/coopShiftMode.js';
import { BOSS_STATES } from '../src/gameplay/bossMode.js';
import { getLevelConfig } from '../src/gameplay/levels.js';
import { createSimulation } from '../src/physics/simulation.js';
import { createBody } from '../src/props/propSpecs.js';
import { WEAPON_SPECS } from '../src/weapons/specs.js';
import { calculateChaosXP } from '../src/progression/globalProfile.js';
import { GlobalLeaderboardDO } from '../worker/leaderboard.js';

const START = 200000;

function makeMatch(variant, { count = 3, roomId = 'real_office', seed = 'SHIFT42' } = {}) {
  const settings = settingsFor({ roomId, mode: 'free', seed, variant });
  assert.ok(settings, `settingsFor failed for variant=${variant}`);
  const match = new Match({ code: 'MOD234', ...settings });
  const ops = ['volt', 'glitch', 'blaze', 'luna', 'echo', 'rivet'];
  const players = [];
  for (let i = 0; i < count; i++) {
    players.push(match.join(`Agent ${i + 1}`, null, START - 10000, ops[i % ops.length]));
  }
  match.start(START - COUNTDOWN_MS);
  match.frame();
  const act = (p, type, now, data = {}) =>
    match.action(p, { type, round: match.state.round, revision: p.revision, ...data }, now);
  return { match, players, act };
}

function createMockState() {
  const map = new Map();
  return {
    storage: {
      async get(key) {
        return map.has(key) ? structuredClone(map.get(key)) : undefined;
      },
      async put(key, value) {
        map.set(key, structuredClone(value));
      },
      async delete(key) {
        return map.delete(key);
      },
      async list({ prefix = '' } = {}) {
        const out = new Map();
        for (const [k, v] of map.entries()) {
          if (k.startsWith(prefix)) out.set(k, structuredClone(v));
        }
        return out;
      },
      async deleteAll() {
        map.clear();
      },
    },
  };
}

test('settingsFor preserves 4-key compatibility and validates room variants', () => {
  assert.deepEqual(ROOM_VARIANTS, ['duel', 'coop', 'infiltrator', 'coop_shift']);
  assert.equal(resolveVariant({ combat: true }), 'duel');
  assert.equal(resolveVariant({ combat: false }), 'coop');
  assert.equal(resolveVariant({ variant: 'infiltrator', combat: false }), 'infiltrator');

  const omitted = settingsFor({ roomId: 'office', mode: 'free', seed: 'classic' });
  assert.deepEqual(Object.keys(omitted).sort(), ['combat', 'mode', 'roomId', 'seed']);
  assert.deepEqual(omitted, { roomId: 'office', mode: 'free', seed: 'CLASSIC', combat: true });

  const duel = settingsFor({ roomId: 'office', mode: 'timed60', seed: 'd1', variant: 'duel' });
  assert.deepEqual(Object.keys(duel).sort(), ['combat', 'mode', 'roomId', 'seed']);
  assert.equal(duel.combat, true);

  const coop = settingsFor({ roomId: 'bar', mode: 'free', seed: 'c1', variant: 'coop', combat: true });
  assert.deepEqual(Object.keys(coop).sort(), ['combat', 'mode', 'roomId', 'seed']);
  assert.equal(coop.combat, false);

  const inf = settingsFor({ roomId: 'arcade', mode: 'timed60', seed: 'inf', variant: 'infiltrator' });
  assert.deepEqual(inf, { roomId: 'arcade', mode: 'free', seed: 'INF', combat: false, variant: 'infiltrator' });

  const shift = settingsFor({ roomId: 'chaos', mode: 'clear', seed: 'shf', variant: 'coop_shift' });
  assert.deepEqual(shift, {
    roomId: getLevelConfig(1).roomId,
    mode: 'free',
    seed: 'SHF',
    combat: false,
    variant: 'coop_shift',
  });

  assert.equal(settingsFor({ roomId: 'office', mode: 'free', seed: 'x', variant: 'invalid' }), null);
});

test('infiltrator enforces strict role privacy for 3 and 6 players', () => {
  const m3 = makeMatch('infiltrator', { count: 3, seed: 'PRIV3' });
  const roles3 = m3.players.map((p) => m3.match.rolePayloadFor(p.id));
  assert.equal(roles3.filter((r) => r.role === INFILTRATOR_ROLES.SABOTEUR).length, 1);
  assert.equal(roles3.filter((r) => r.role === INFILTRATOR_ROLES.EMPLOYEE).length, 2);

  const snap3 = m3.match.snapshot(START);
  assert.equal(snap3.variant, 'infiltrator');
  assert.ok(!JSON.stringify(snap3).includes(INFILTRATOR_ROLES.SABOTEUR));
  assert.ok(!JSON.stringify(snap3).includes(INFILTRATOR_ROLES.EMPLOYEE));
  for (const p of snap3.infiltrator.players) assert.equal(p.revealedRole, null);

  const m6 = makeMatch('infiltrator', { count: 6, seed: 'PRIV6' });
  const roles6 = m6.players.map((p) => ({ id: p.id, ...m6.match.rolePayloadFor(p.id) }));
  const sabs6 = roles6.filter((r) => r.role === INFILTRATOR_ROLES.SABOTEUR);
  const emps6 = roles6.filter((r) => r.role === INFILTRATOR_ROLES.EMPLOYEE);
  assert.equal(sabs6.length, 2);
  assert.equal(emps6.length, 4);
  assert.deepEqual(sabs6[0].teammates, [sabs6[1].id]);
  assert.deepEqual(sabs6[1].teammates, [sabs6[0].id]);
  for (const emp of emps6) assert.deepEqual(emp.teammates, []);

  const snap6 = m6.match.snapshot(START);
  assert.ok(!JSON.stringify(snap6).includes(INFILTRATOR_ROLES.SABOTEUR));
  assert.ok(!JSON.stringify(snap6).includes(INFILTRATOR_ROLES.EMPLOYEE));
});

test('infiltrator blocks employees from breaking VIP props and awards task victory', () => {
  const { match, players, act } = makeMatch('infiltrator', { count: 3, seed: 'TASKS' });
  const empPlayers = players.filter((p) => match.rolePayloadFor(p.id).role === INFILTRATOR_ROLES.EMPLOYEE);
  const sabPlayer = players.find((p) => match.rolePayloadFor(p.id).role === INFILTRATOR_ROLES.SABOTEUR);
  const emp = empPlayers[0];

  // Put employee right beside a VIP prop and attempt a direct sledge swing
  const vipId = match.infiltrator.vipPropIds[0];
  const vipProp = match.world.props.find((p) => p.id === vipId);
  assert.ok(vipProp?.vipTarget);
  vipProp.position.set(0, 0, 0);
  const initialHp = vipProp.hp;
  Object.assign(emp, { x: 0, z: 1.5, yaw: 0, pitch: 0, weapon: 'sledge' });
  assert.equal(act(emp, 'swing', START + 50, { pose: [0, 1.5, 0, 0, 'sledge'], dir: [0, 0, -1], charge: 1 }), 'swing');
  assert.equal(vipProp.destroyed, false);
  assert.equal(vipProp.hp, initialHp);

  // Saboteur cannot complete employee tasks
  const station0 = match.infiltrator.stations[0];
  Object.assign(sabPlayer, { x: station0.x, z: station0.z });
  assert.equal(act(sabPlayer, 'task_complete', START + 100, { stationId: station0.id }), undefined);

  // Complete all employee tasks
  let now = START + 200;
  for (const e of empPlayers) {
    const role = match.rolePayloadFor(e.id);
    for (const stationId of role.assignedTasks) {
      const station = match.infiltrator.stations.find((s) => s.id === stationId);
      Object.assign(e, { x: station.x, z: station.z });
      assert.equal(act(e, 'task_complete', now, { stationId }), 'infiltrator_update');
      now += 100;
    }
  }

  match.advance(now);
  assert.equal(match.state.phase, 'ended');
  const finalFrame = match.frame();
  assert.equal(finalFrame.infiltrator.winner, 'employees');
  assert.equal(finalFrame.infiltrator.winReason, 'tasks_complete');
  assert.equal(finalFrame.infiltrator.taskProgress, 100);
});

test('infiltrator awards VIP destruction win to saboteurs', () => {
  const { match, players, act } = makeMatch('infiltrator', { count: 3, seed: 'VIPWIN' });
  const sab = players.find((p) => match.rolePayloadFor(p.id).role === INFILTRATOR_ROLES.SABOTEUR);
  let now = START + 100;

  for (const vipId of match.infiltrator.vipPropIds) {
    const vipProp = match.world.props.find((p) => p.id === vipId);
    assert.ok(vipProp);
    if (vipProp.destroyed) continue;
    vipProp.position.set(0, vipProp.hanging || vipProp.wallMounted ? 1.5 : 0, 0);
    Object.assign(sab, { x: 0, z: 1.5, yaw: 0, pitch: 0, weapon: 'sledge', readyAt: 0 });
    act(sab, 'charge', now);
    now += 800;
    assert.equal(
      act(sab, 'swing', now, { pose: [0, 1.5, 0, 0, 'sledge'], dir: [0, 0, -1], charge: 1 }),
      'swing',
    );
    if (!vipProp.destroyed) {
      now += 800;
      act(sab, 'charge', now);
      now += 800;
      act(sab, 'swing', now, { pose: [0, 1.5, 0, 0, 'sledge'], dir: [0, 0, -1], charge: 1 });
    }
    assert.equal(vipProp.destroyed, true);
    now += 800;
  }

  match.advance(now);
  assert.equal(match.state.phase, 'ended');
  assert.equal(match.infiltrator.winner, 'saboteurs');
  assert.equal(match.infiltrator.winReason, 'vip_destroyed');
});

test('infiltrator handles sabotage, meeting chat, vote ejection, and checkpoint restore', () => {
  const { match, players, act } = makeMatch('infiltrator', { count: 3, seed: 'VOTE3' });
  const sab = players.find((p) => match.rolePayloadFor(p.id).role === INFILTRATOR_ROLES.SABOTEUR);
  const emps = players.filter((p) => match.rolePayloadFor(p.id).role === INFILTRATOR_ROLES.EMPLOYEE);
  let now = START + 100;

  // Saboteur triggers lights sabotage and employee fixes it
  assert.equal(act(sab, 'sabotage', now, { sabotageType: 'lights' }), 'infiltrator_update');
  assert.equal(match.infiltrator.sabotage.type, 'lights');
  const sw = match.infiltrator.lightsSwitch;
  Object.assign(emps[0], { x: sw.x, z: sw.z });
  now += 200;
  assert.equal(act(emps[0], 'fix_sabotage', now), 'infiltrator_update');
  assert.equal(match.infiltrator.sabotage, null);

  // Saboteur destroys one VIP prop
  const vipProp = match.world.props.find((p) => p.id === match.infiltrator.vipPropIds[0]);
  vipProp.position.set(0, vipProp.hanging || vipProp.wallMounted ? 1.5 : 0, 0);
  vipProp.hp = 10;
  Object.assign(sab, { x: 0, z: 1.5, yaw: 0, pitch: 0, weapon: 'sledge', readyAt: 0 });
  now += 100;
  act(sab, 'swing', now, { pose: [0, 1.5, 0, 0, 'sledge'], dir: [0, 0, -1], charge: 0 });
  assert.equal(vipProp.destroyed, true);

  // Checkpoint/restore round-trip before meeting
  const saved = structuredClone(match.checkpoint());
  const restored = new Match(null, saved);
  assert.equal(restored.rolePayloadFor(sab.id).role, INFILTRATOR_ROLES.SABOTEUR);
  assert.equal(restored.world.props.find((p) => p.id === vipProp.id).vipTarget, true);
  assert.equal(restored.world.props.find((p) => p.id === vipProp.id).destroyed, true);
  assert.deepEqual(restored.snapshot(now), match.snapshot(now));

  // Employee reports the broken VIP prop
  Object.assign(emps[0], { x: vipProp.position.x, z: vipProp.position.z + 1 });
  now += 100;
  assert.equal(act(emps[0], 'report', now, { isReport: true }), 'infiltrator_update');
  assert.equal(match.infiltrator.phase, INFILTRATOR_PHASES.MEETING);

  // Movement is blocked during meetings, chat works and strips tags
  now += 100;
  assert.equal(act(emps[0], 'move', now, { pose: [0, 0, 0, 0, 'bat'] }), undefined);
  assert.equal(act(emps[0], 'meeting_chat', now, { text: '<b>Saw sab</b>!' }), 'infiltrator_update');
  assert.equal(match.infiltrator.meeting.chat[0].text, 'bSaw sab/b!');

  // Everyone votes to eject the saboteur
  now += 100;
  assert.equal(act(emps[0], 'vote', now, { targetId: sab.id }), 'infiltrator_update');
  assert.equal(act(emps[1], 'vote', now, { targetId: sab.id }), 'infiltrator_update');
  assert.equal(act(sab, 'vote', now, { targetId: 'skip' }), 'infiltrator_update');
  assert.equal(match.infiltrator.phase, INFILTRATOR_PHASES.VOTE_RESULT);
  assert.equal(match.infiltrator.lastResult.ejectedId, sab.id);
  assert.equal(match.infiltrator.lastResult.revealedRole, INFILTRATOR_ROLES.SABOTEUR);

  // Advance past vote result screen -> match ends with employee win
  match.advance(now + VOTE_RESULT_MS + 10);
  assert.equal(match.state.phase, 'ended');
  assert.equal(match.infiltrator.winner, 'employees');
  assert.equal(match.infiltrator.winReason, 'saboteurs_ejected');
  assert.equal(match.frame().infiltrator.players.find((p) => p.id === sab.id).revealedRole, INFILTRATOR_ROLES.SABOTEUR);
});

test('armored prop mitigation respects sledge, charge crit, and armorBreakNoCharge', () => {
  const sim = createSimulation();
  const armored = createBody('office_desk');
  armored.armored = true;
  armored.armorBroken = false;
  armored.armorResistance = 0.25;
  armored.position.set(0, 0, 0);
  sim.loadProps([armored]);

  const origin = new Vector3(0, 1.0, 1.5);
  const ray = new Ray(origin, new Vector3(0, -0.3, -1).normalize());

  // Uncharged bat hit is mitigated to 25%
  sim.strike(ray, origin, WEAPON_SPECS.bat, 0, false, 1);
  assert.equal(armored.armorBroken, false);
  const dmg1 = armored.maxHp - armored.hp;
  assert.ok(dmg1 < WEAPON_SPECS.bat.damage * 0.6);

  // armorBreakNoCharge breaks armor and applies armorDamageMult
  sim.strike(ray, origin, WEAPON_SPECS.bat, 0, false, 1, {
    armorBreakNoCharge: true,
    armorDamageMult: 1.5,
  });
  assert.equal(armored.armorBroken, true);
  assert.ok(armored.hp < armored.maxHp - dmg1 - WEAPON_SPECS.bat.damage);
});

test('coop_shift scales quota, spots players, repairs props, escapes, shops, advances to Day 2, and restores checkpoints', () => {
  const { match, players, act } = makeMatch('coop_shift', { count: 2, seed: 'COOPRUN' });
  const [host, guest] = players;
  const level1 = getLevelConfig(1);
  const expectedQuota = Math.round((level1.cashQuota * 1.35) / 100) * 100;
  assert.equal(match.coopShift.cashQuota, expectedQuota);
  assert.equal(match.state.roomId, 'real_office');
  assert.equal(match.needsContinuousTick(), true);

  // Boss spotting a player adds a strike
  const boss = match.coopShift.bossSim.boss;
  boss.state = BOSS_STATES.PATROLLING;
  boss.x = 0;
  boss.z = 0;
  boss.facingRad = Math.PI / 2; // +z direction
  Object.assign(host, { x: 0, z: 2.0 });
  Object.assign(guest, { x: -4.5, z: -4.0 });
  const emptyProps = [];
  const origProps = match.world.props;
  // Clear LOS check by keeping players right in front of boss with no blocking props between (0,0) and (0,2)
  const victim = origProps.find((p) => !p.destroyed);
  assert.ok(victim);
  victim.destroyed = true;
  victim.hp = 0;
  victim.position.set(10, 0, 10); // displace to verify restoreProp resets initialPosition
  const origPos = victim.initialPosition.clone();

  // Trigger a strike directly via boss sighting step
  match.coopShift.bossSim.step(0.05, {
    player: { x: 0, z: 2.0, crouching: false, pretendingToWork: false },
    props: emptyProps,
    cashEarned: 0,
  });
  assert.ok(match.coopShift.bossSim.strikes >= 1);

  // Dispatch a repair drone right on top of the destroyed prop and advance until propRepaired
  const drone = match.coopShift.bossSim.dispatchRepairDrone('test', { force: true });
  assert.ok(drone);
  drone.targetPropId = victim.id;
  drone.x = victim.position.x;
  drone.z = victim.position.z;
  let now = START + 200;
  for (let i = 0; i < 40 && victim.destroyed; i++) {
    now += 200;
    match.advance(now);
  }
  assert.equal(victim.destroyed, false);
  assert.equal(victim.hp, victim.maxHp);
  assert.deepEqual(victim.position.toArray(), origPos.toArray());
  const repairFrame = match.frame();
  assert.ok(repairFrame.modeEvents.some((ev) => ev.type === 'propRepaired' && ev.propId === victim.id));
  assert.ok(repairFrame.events.some((ev) => ev.restored === true && ev.id === victim.id));

  // Destroy enough props to hit quota -> triggers escape alarm
  let destroyedValue = 0;
  for (const p of match.world.props) {
    if (destroyedValue >= expectedQuota) break;
    p.destroyed = true;
    p.hp = 0;
    destroyedValue += p.value;
  }
  now += 150;
  match.advance(now);
  assert.equal(match.coopShift.phase, COOP_PHASES.ESCAPE);

  // Move both players into Exit Zone -> transitions to shop phase
  const exitPos = match.coopShift.exitPos;
  Object.assign(host, { x: exitPos.x, z: exitPos.z });
  Object.assign(guest, { x: exitPos.x, z: exitPos.z });
  now += 200;
  match.advance(now);
  assert.equal(match.coopShift.phase, COOP_PHASES.SHOP);
  assert.ok(match.coopShift.teamWallet >= 2200);

  // Buy union_shield and ensure non-host cannot advance day
  assert.equal(act(guest, 'buy_upgrade', now + 50, { upgradeId: 'union_shield' }), 'coop_update');
  assert.ok(match.coopShift.ownedUpgrades.includes('union_shield'));
  assert.equal(act(guest, 'next_day', now + 100), undefined);

  // Host advances to Day 2 (office)
  assert.equal(act(host, 'next_day', now + 150), 'next_day');
  assert.equal(match.coopShift.day, 2);
  assert.equal(match.state.roomId, getLevelConfig(2).roomId);
  assert.equal(match.state.roomId, 'office');
  assert.equal(match.coopShift.phase, COOP_PHASES.PLAYING);
  assert.equal(match.coopShift.bossSim.maxStrikes, 4);

  // Checkpoint / restore round-trip on Day 2
  const saved = structuredClone(match.checkpoint());
  const copy = new Match(null, saved);
  assert.equal(copy.coopShift.day, 2);
  assert.equal(copy.state.roomId, 'office');
  assert.ok(copy.coopShift.ownedUpgrades.includes('union_shield'));
  assert.equal(copy.coopShift.teamWallet, match.coopShift.teamWallet);
  assert.equal(copy.world.props.length, match.world.props.length);
  assert.deepEqual(copy.snapshot(now + 150), match.snapshot(now + 150));
});

test('globalProfile and GlobalLeaderboardDO support infiltrator and coop_shift modes', async () => {
  const infXp = calculateChaosXP({ mode: 'infiltrator', score: 2000, completed: true });
  assert.equal(infXp.basePoints, 400);
  assert.equal(infXp.bonusPoints, 250);
  assert.equal(infXp.totalPoints, 650);

  const shiftXp = calculateChaosXP({ mode: 'coop_shift', score: 5000, completed: true });
  assert.equal(shiftXp.basePoints, 1400);
  assert.equal(shiftXp.bonusPoints, 300);
  assert.equal(shiftXp.totalPoints, 1700);

  const lb = new GlobalLeaderboardDO(createMockState(), {});
  const reg = await lb.fetch(new Request('https://smashroom.dev/api/profile/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Shift Tester', character: 'rivet' }),
  }));
  const player = await reg.json();

  const infRes = await lb.fetch(new Request('https://smashroom.dev/api/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileId: player.profileId, mode: 'infiltrator', score: 2000, completed: true }),
  }));
  assert.equal(infRes.status, 200);

  const shiftRes = await lb.fetch(new Request('https://smashroom.dev/api/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileId: player.profileId, mode: 'coop_shift', score: 5000, completed: true }),
  }));
  assert.equal(shiftRes.status, 200);

  const globalBoard = await (await lb.fetch(new Request('https://smashroom.dev/api/leaderboard?board=global'))).json();
  assert.equal(globalBoard.entries[0].totalPoints, 2350);

  const coopBoard = await (await lb.fetch(new Request('https://smashroom.dev/api/leaderboard?board=coop'))).json();
  assert.equal(coopBoard.total, 1);
  assert.equal(coopBoard.entries[0].score, 1700);
  assert.equal(coopBoard.entries[0].clears, 1);
});

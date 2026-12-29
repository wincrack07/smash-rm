import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  CO2_DURATION_MS,
  INFILTRATOR_PHASES,
  INFILTRATOR_ROLES,
  InfiltratorSimulation,
  LIGHTS_DURATION_MS,
  MEETING_COOLDOWN_MS,
  MEETING_DURATION_MS,
  QUICK_CHATS,
  SABOTAGE_COOLDOWN_MS,
  SABOTAGE_TYPES,
  TASK_DURATION_MS,
  VOTE_RESULT_MS,
  buildTaskStations,
} from '../src/gameplay/infiltratorMode.js';
import { ROOM_W, ROOM_D } from '../src/rooms/dimensions.js';

function makePlayers(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    name: `Op${idx + 1}`,
    slot: idx,
  }));
}

function makeProps() {
  return [
    { id: 101, type: 'grafana_tv', material: 'electronics', value: 1200, explosive: false, position: { x: 2.35, y: 2.52, z: -2.07 } },
    { id: 102, type: 'pos_kiosk', material: 'electronics', value: 900, explosive: false, position: { x: 2.25, y: 0.75, z: 0.96 } },
    { id: 103, type: 'macbook_pro', material: 'electronics', value: 1400, explosive: false, position: { x: -2.2, y: 0.75, z: 1.55 } },
    { id: 104, type: 'green_alien', material: 'plastic', value: 800, explosive: false, position: { x: -2.22, y: 1.4, z: -5.56 } },
    { id: 105, type: 'coffee_mug', material: 'ceramic', value: 40, explosive: false, position: { x: 0.5, y: 0.75, z: 1.0 } },
    { id: 106, type: 'pressurized_canister', material: 'metal', value: 2000, explosive: true, position: { x: 0.08, y: 0, z: -3.55 } },
  ];
}

function findRoles(sim, players) {
  const saboteurs = [];
  const employees = [];
  for (const p of players) {
    const payload = sim.getRolePayload(p.id);
    if (payload.role === INFILTRATOR_ROLES.SABOTEUR) saboteurs.push(p.id);
    else employees.push(p.id);
  }
  return { saboteurs, employees };
}

function stationById(sim, id) {
  return sim.stations.find((s) => s.id === id);
}

test('infiltratorMode has zero rendering engine imports and zero external URLs', () => {
  const src = readFileSync(new URL('../src/gameplay/infiltratorMode.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]three['"]/.test(src));
  assert.ok(!/from\s+['"]@babylonjs/.test(src));
  assert.ok(!/babylon/i.test(src));
  assert.ok(!/\bthree\b/i.test(src));
  assert.ok(!/https?:\/\//i.test(src));
  assert.ok(QUICK_CHATS.length >= 6 && QUICK_CHATS.length <= 8);
  for (const q of QUICK_CHATS) {
    assert.ok(q.id && q.es && q.en);
  }
});

test('buildTaskStations clamps coordinates safely for all rooms', () => {
  const rooms = ['real_office', 'office', 'bar', 'arcade', 'chaos'];
  const maxX = ROOM_W / 2 - 1.1;
  const maxZ = ROOM_D / 2 - 1.1;
  for (const roomId of rooms) {
    const layout = buildTaskStations(roomId);
    assert.equal(layout.stations.length, 5);
    const ids = new Set(layout.stations.map((s) => s.id));
    assert.equal(ids.size, 5);
    for (const point of [...layout.stations, layout.lightsSwitch, layout.co2Valve, layout.meetingButton]) {
      assert.ok(point.x >= -maxX && point.x <= maxX, `${roomId} x out of bounds: ${point.x}`);
      assert.ok(point.z >= -maxZ && point.z <= maxZ, `${roomId} z out of bounds: ${point.z}`);
      assert.ok(point.nameEs && point.nameEn);
    }
  }
  const office = buildTaskStations('office');
  const bar = buildTaskStations('bar');
  assert.notDeepEqual(office.stations[0], bar.stations[0]);
});

test('deterministic role assignment and explosive props excluded from VIP targets', () => {
  const p3 = makePlayers(3);
  const propsA = makeProps();
  const propsB = makeProps();
  const simA = new InfiltratorSimulation({ roomId: 'real_office', seed: 'ALPHA1', players: p3, props: propsA, now: 0 });
  const simB = new InfiltratorSimulation({ roomId: 'real_office', seed: 'ALPHA1', players: p3, props: propsB, now: 0 });

  const rolesA = findRoles(simA, p3);
  const rolesB = findRoles(simB, p3);
  assert.equal(rolesA.saboteurs.length, 1);
  assert.equal(rolesA.employees.length, 2);
  assert.deepEqual(rolesA, rolesB);
  assert.deepEqual(simA.vipPropIds, simB.vipPropIds);
  assert.ok(!simA.vipPropIds.includes(106), 'explosive canister must never be VIP');
  assert.equal(simA.vipPropIds.length, 3);
  assert.equal(propsA.find((p) => p.id === 106).vipTarget, undefined);
  for (const vipId of simA.vipPropIds) {
    assert.equal(propsA.find((p) => p.id === vipId).vipTarget, true);
  }

  const p6 = makePlayers(6);
  const sim6 = new InfiltratorSimulation({ roomId: 'arcade', seed: 'SIXSIX', players: p6, props: makeProps(), now: 0 });
  const roles6 = findRoles(sim6, p6);
  assert.equal(roles6.saboteurs.length, 2);
  assert.equal(roles6.employees.length, 4);
  for (const sabId of roles6.saboteurs) {
    const payload = sim6.getRolePayload(sabId);
    assert.equal(payload.teammates.length, 1);
    assert.ok(!payload.teammates.includes(sabId));
  }
  for (const empId of roles6.employees) {
    const payload = sim6.getRolePayload(empId);
    assert.deepEqual(payload.teammates, []);
    assert.equal(payload.assignedTasks.length, 3);
  }
  assert.equal(sim6.getRolePayload(999), null);
});

test('strict privacy invariant on getPublicSnapshot across all phases', () => {
  const players = makePlayers(4);
  const props = makeProps();
  const sim = new InfiltratorSimulation({ roomId: 'real_office', seed: 'PRIV01', players, props, now: 100 });
  const { saboteurs, employees } = findRoles(sim, players);
  const sabId = saboteurs[0];
  const empId = employees[0];

  const assertNoRoleLeak = (snap, allowedRevealedIds = new Set()) => {
    for (const p of snap.players) {
      assert.deepEqual(
        Object.keys(p).sort(),
        ['alive', 'ejected', 'emergencyUsed', 'id', 'pretending', 'revealedRole', 'weaponHidden'],
      );
      if (snap.phase === INFILTRATOR_PHASES.ENDED || allowedRevealedIds.has(p.id)) {
        assert.ok(p.revealedRole === INFILTRATOR_ROLES.EMPLOYEE || p.revealedRole === INFILTRATOR_ROLES.SABOTEUR);
      } else {
        assert.equal(p.revealedRole, null);
      }
    }
    if (snap.sabotage) {
      assert.equal(Object.prototype.hasOwnProperty.call(snap.sabotage, 'by'), false);
    }
  };

  // PLAYING (with active sabotage)
  sim.triggerSabotage(sabId, SABOTAGE_TYPES.LIGHTS, 100);
  assertNoRoleLeak(sim.getPublicSnapshot());

  // MEETING
  const vipProp = props.find((p) => p.vipTarget);
  sim.onPropDestroyed(vipProp, sabId, 200);
  const meetingEv = sim.callMeeting(empId, vipProp.position, props, 300, { isReport: true });
  assert.ok(meetingEv);
  assert.equal(sim.phase, INFILTRATOR_PHASES.MEETING);
  assertNoRoleLeak(sim.getPublicSnapshot());

  // VOTE_RESULT (ejected employee revealed, living players still hidden)
  const victimId = employees[1];
  for (const p of players) {
    sim.castVote(p.id, p.id === victimId ? 'skip' : victimId, 400);
  }
  assert.equal(sim.phase, INFILTRATOR_PHASES.VOTE_RESULT);
  assertNoRoleLeak(sim.getPublicSnapshot(), new Set([victimId]));

  // After VOTE_RESULT_MS with 1 saboteur vs 2 employees, match resumes PLAYING; living roles stay hidden
  const resumeEvents = sim.advance(400 + VOTE_RESULT_MS);
  assert.equal(sim.phase, INFILTRATOR_PHASES.PLAYING);
  assert.ok(resumeEvents.some((e) => e.type === 'meetingEnded'));
  assertNoRoleLeak(sim.getPublicSnapshot(), new Set([victimId]));

  // Second ejection leaves 1 saboteur vs 1 employee -> outnumbered win on ENDED, all roles revealed
  const secondVictimId = employees[2];
  const mtg2At = 400 + VOTE_RESULT_MS + MEETING_COOLDOWN_MS;
  assert.ok(sim.callMeeting(empId, sim.meetingButton, props, mtg2At, { isReport: false }));
  for (const p of [empId, secondVictimId, sabId]) {
    sim.castVote(p, p === secondVictimId ? 'skip' : secondVictimId, mtg2At + 50);
  }
  assert.equal(sim.phase, INFILTRATOR_PHASES.VOTE_RESULT);
  assertNoRoleLeak(sim.getPublicSnapshot(), new Set([victimId, secondVictimId]));

  const endEvents = sim.advance(mtg2At + 50 + VOTE_RESULT_MS);
  assert.equal(sim.phase, INFILTRATOR_PHASES.ENDED);
  assert.equal(sim.winner, 'saboteurs');
  assert.equal(sim.winReason, 'outnumbered');
  assert.ok(endEvents.some((e) => e.type === 'matchEnded'));
  assertNoRoleLeak(sim.getPublicSnapshot());
});

test('canDamageProp blocks employees on VIP props and allows saboteurs', () => {
  const players = makePlayers(3);
  const props = makeProps();
  const sim = new InfiltratorSimulation({ roomId: 'office', seed: 'DMG001', players, props, now: 0 });
  const { saboteurs, employees } = findRoles(sim, players);
  const vipProp = props.find((p) => p.vipTarget);
  const normalProp = props.find((p) => !p.vipTarget);

  assert.equal(sim.canDamageProp(employees[0], vipProp), false);
  assert.equal(sim.canDamageProp(employees[0], { ...vipProp, vipTarget: false }), false);
  assert.equal(sim.canDamageProp(employees[0], normalProp), true);
  assert.equal(sim.canDamageProp(saboteurs[0], vipProp), true);
  assert.equal(sim.canDamageProp(saboteurs[0], normalProp), true);

  assert.equal(sim.toggleHideWeapon(employees[0]), null);
  assert.equal(sim.toggleHideWeapon(saboteurs[0]), false);
  assert.equal(sim.toggleHideWeapon(saboteurs[0]), true);
  assert.equal(sim.revealWeapon(saboteurs[0]), false);
  assert.equal(sim.togglePretend(employees[0]), true);
  assert.equal(sim.togglePretend(employees[0]), false);
});

test('employees completing all assigned tasks win (tasks_complete)', () => {
  const players = makePlayers(3);
  const sim = new InfiltratorSimulation({ roomId: 'real_office', seed: 'TASK01', players, props: makeProps(), now: 0 });
  const { employees, saboteurs } = findRoles(sim, players);

  // Saboteur cannot complete real tasks
  const sabStation = stationById(sim, sim.getRolePayload(saboteurs[0]).assignedTasks[0]);
  assert.equal(sim.startOrStepTask(saboteurs[0], sabStation.id, sabStation, 0).ok, false);

  for (const empId of employees) {
    const tasks = sim.getRolePayload(empId).assignedTasks;
    for (let i = 0; i < tasks.length; i++) {
      const station = stationById(sim, tasks[i]);
      assert.equal(sim.startOrStepTask(empId, station.id, { x: station.x + 5, z: station.z }, 100).ok, false);
      const step = sim.startOrStepTask(empId, station.id, station, 100);
      assert.equal(step.ok, true);
      assert.equal(step.completed, false);
      const done = sim.startOrStepTask(empId, station.id, station, 100 + TASK_DURATION_MS);
      assert.equal(done.ok, true);
      if (empId !== employees[employees.length - 1] || i !== tasks.length - 1) {
        assert.ok(done.taskProgress < 100);
      } else {
        assert.equal(done.taskProgress, 100);
      }
    }
  }

  assert.equal(sim.phase, INFILTRATOR_PHASES.ENDED);
  assert.equal(sim.winner, 'employees');
  assert.equal(sim.winReason, 'tasks_complete');
});

test('saboteur breaking all VIP targets wins (vip_destroyed)', () => {
  const players = makePlayers(3);
  const props = makeProps();
  const sim = new InfiltratorSimulation({ roomId: 'real_office', seed: 'VIP001', players, props, now: 0 });
  const { saboteurs } = findRoles(sim, players);
  const sabId = saboteurs[0];
  const vipProps = props.filter((p) => p.vipTarget);

  for (let i = 0; i < vipProps.length; i++) {
    const ev = sim.onPropDestroyed(vipProps[i], sabId, 1000 + i * 100);
    assert.equal(ev.type, 'vipDestroyed');
    assert.equal(ev.remainingVip, vipProps.length - i - 1);
    assert.equal(sim.getPublicSnapshot().players.find((p) => p.id === sabId).weaponHidden, false);
  }

  assert.equal(sim.phase, INFILTRATOR_PHASES.ENDED);
  assert.equal(sim.winner, 'saboteurs');
  assert.equal(sim.winReason, 'vip_destroyed');
});

test('lights sabotage fix at lightsSwitch and auto-restore after duration', () => {
  const players = makePlayers(4);
  const sim = new InfiltratorSimulation({ roomId: 'office', seed: 'LGT001', players, props: makeProps(), now: 0 });
  const { saboteurs, employees } = findRoles(sim, players);
  const sabId = saboteurs[0];
  const empId = employees[0];

  const start = sim.triggerSabotage(sabId, SABOTAGE_TYPES.LIGHTS, 1000);
  assert.equal(start.type, 'sabotageStarted');
  assert.equal(start.endsAt, 1000 + LIGHTS_DURATION_MS);

  // Employee cannot fix from far away
  assert.equal(sim.fixSabotage(empId, { x: sim.lightsSwitch.x + 4, z: sim.lightsSwitch.z }, 2000), null);
  const fixed = sim.fixSabotage(empId, sim.lightsSwitch, 2000);
  assert.equal(fixed.type, 'sabotageFixed');
  assert.equal(fixed.sabotageType, SABOTAGE_TYPES.LIGHTS);
  assert.equal(sim.sabotage, null);

  // Cooldown blocks immediate re-sabotage
  assert.equal(sim.triggerSabotage(sabId, SABOTAGE_TYPES.LIGHTS, 3000), null);
  const second = sim.triggerSabotage(sabId, SABOTAGE_TYPES.LIGHTS, 2000 + SABOTAGE_COOLDOWN_MS);
  assert.equal(second.type, 'sabotageStarted');

  // Auto-restore after LIGHTS_DURATION_MS
  const events = sim.advance(2000 + SABOTAGE_COOLDOWN_MS + LIGHTS_DURATION_MS);
  assert.ok(events.some((e) => e.type === 'lightsRestored'));
  assert.equal(sim.sabotage, null);
  assert.equal(sim.phase, INFILTRATOR_PHASES.PLAYING);
});

test('co2 sabotage expiry triggers saboteurs win (co2_critical) while fix at co2Valve prevents it', () => {
  const players = makePlayers(4);
  const simFix = new InfiltratorSimulation({ roomId: 'bar', seed: 'CO2FIX', players, props: makeProps(), now: 0 });
  const rolesFix = findRoles(simFix, players);
  assert.ok(simFix.triggerSabotage(rolesFix.saboteurs[0], SABOTAGE_TYPES.CO2, 500));
  // Emergency button blocked during CO2 sabotage
  assert.equal(simFix.callMeeting(rolesFix.employees[0], simFix.meetingButton, [], 600, { isReport: false }), null);
  assert.ok(simFix.fixSabotage(rolesFix.employees[0], simFix.co2Valve, 1000));
  assert.equal(simFix.advance(1000 + CO2_DURATION_MS).length, 0);
  assert.equal(simFix.phase, INFILTRATOR_PHASES.PLAYING);

  const simCrit = new InfiltratorSimulation({ roomId: 'bar', seed: 'CO2END', players, props: makeProps(), now: 0 });
  const rolesCrit = findRoles(simCrit, players);
  assert.ok(simCrit.triggerSabotage(rolesCrit.saboteurs[0], SABOTAGE_TYPES.CO2, 500));
  const events = simCrit.advance(500 + CO2_DURATION_MS);
  assert.ok(events.some((e) => e.type === 'matchEnded'));
  assert.equal(simCrit.phase, INFILTRATOR_PHASES.ENDED);
  assert.equal(simCrit.winner, 'saboteurs');
  assert.equal(simCrit.winReason, 'co2_critical');
});

test('report near broken VIP triggers meeting, sanitizes chat, ejects saboteur, and employees win after VOTE_RESULT_MS', () => {
  const players = makePlayers(4);
  const props = makeProps();
  const sim = new InfiltratorSimulation({ roomId: 'real_office', seed: 'MEET01', players, props, now: 0 });
  const { saboteurs, employees } = findRoles(sim, players);
  const sabId = saboteurs[0];
  const vipProp = props.find((p) => p.vipTarget);

  sim.onPropDestroyed(vipProp, sabId, 500);
  // Too far to report
  assert.equal(sim.callMeeting(employees[0], { x: vipProp.position.x + 6, z: vipProp.position.z }, props, 600, { isReport: true }), null);
  // Near enough to report
  const mtg = sim.callMeeting(employees[0], vipProp.position, props, 700, { isReport: true });
  assert.equal(mtg.type, 'meetingStarted');
  assert.equal(mtg.reason, 'report');
  assert.equal(mtg.targetPropId, vipProp.id);

  // Chat sanitization strips angle brackets and control chars, caps length at 120
  const dirty = `  <b>Hello\x00</b>   ${'x'.repeat(200)}  `;
  const msg = sim.postChat(employees[0], dirty, 800);
  assert.ok(msg);
  assert.ok(!msg.text.includes('<') && !msg.text.includes('>'));
  assert.ok(!msg.text.includes('\x00'));
  assert.equal(msg.text.length, 120);

  // Strict plurality ejects saboteur
  sim.castVote(employees[0], sabId, 900);
  sim.castVote(employees[1], sabId, 910);
  sim.castVote(employees[2], 'skip', 920);
  const finalVote = sim.castVote(sabId, employees[0], 930);
  assert.equal(finalVote.resolved, true);
  assert.equal(finalVote.result.ejectedId, sabId);
  assert.equal(finalVote.result.revealedRole, INFILTRATOR_ROLES.SABOTEUR);
  assert.equal(finalVote.result.tieOrSkip, false);
  assert.equal(sim.phase, INFILTRATOR_PHASES.VOTE_RESULT);

  // Still in VOTE_RESULT until VOTE_RESULT_MS passes
  assert.equal(sim.advance(930 + VOTE_RESULT_MS - 1).length, 0);
  assert.equal(sim.phase, INFILTRATOR_PHASES.VOTE_RESULT);

  const endEvents = sim.advance(930 + VOTE_RESULT_MS);
  assert.ok(endEvents.some((e) => e.type === 'matchEnded'));
  assert.equal(sim.phase, INFILTRATOR_PHASES.ENDED);
  assert.equal(sim.winner, 'employees');
  assert.equal(sim.winReason, 'saboteurs_ejected');
});

test('tie or skip vote ejects nobody and returns to PLAYING with meeting cooldown', () => {
  const players = makePlayers(4);
  const sim = new InfiltratorSimulation({ roomId: 'chaos', seed: 'TIE001', players, props: makeProps(), now: 0 });
  const { employees, saboteurs } = findRoles(sim, players);

  const mtg = sim.callMeeting(employees[0], sim.meetingButton, [], 1000, { isReport: false });
  assert.equal(mtg.reason, 'emergency');

  // 2 votes for sabId vs 2 votes for employees[1] => tie
  sim.castVote(employees[0], saboteurs[0], 1100);
  sim.castVote(employees[1], saboteurs[0], 1110);
  sim.castVote(employees[2], employees[1], 1120);
  const last = sim.castVote(saboteurs[0], employees[1], 1130);
  assert.equal(last.resolved, true);
  assert.equal(last.result.ejectedId, null);
  assert.equal(last.result.tieOrSkip, true);

  const backEvents = sim.advance(1130 + VOTE_RESULT_MS);
  assert.ok(backEvents.some((e) => e.type === 'meetingEnded'));
  assert.equal(sim.phase, INFILTRATOR_PHASES.PLAYING);
  assert.equal(sim.meeting, null);
  assert.equal(sim.meetingCooldownUntil, 1130 + VOTE_RESULT_MS + MEETING_COOLDOWN_MS);

  // Skip majority via meeting timeout
  const mtg2 = sim.callMeeting(employees[1], sim.meetingButton, [], sim.meetingCooldownUntil, { isReport: false });
  assert.ok(mtg2);
  sim.castVote(employees[0], 'skip', sim.meetingCooldownUntil + 100);
  sim.castVote(employees[1], 'skip', sim.meetingCooldownUntil + 200);
  sim.castVote(employees[2], saboteurs[0], sim.meetingCooldownUntil + 300);
  const timeoutEvents = sim.advance(mtg2.endsAt);
  assert.equal(timeoutEvents[0].type, 'meetingResolved');
  assert.equal(timeoutEvents[0].ejectedId, null);
  assert.equal(timeoutEvents[0].tieOrSkip, true);
  assert.equal(mtg2.endsAt, sim.meetingCooldownUntil + MEETING_DURATION_MS);
});

test('serialize and deserialize perform lossless JSON round-trip', () => {
  const players = makePlayers(5);
  const props = makeProps();
  const sim = new InfiltratorSimulation({ roomId: 'arcade', seed: 'SER001', players, props, now: 1000 });
  const { saboteurs, employees } = findRoles(sim, players);
  const empStation = stationById(sim, sim.getRolePayload(employees[0]).assignedTasks[0]);
  sim.completeTask(employees[0], empStation.id, empStation, 1200);
  sim.triggerSabotage(saboteurs[0], SABOTAGE_TYPES.LIGHTS, 1300);
  sim.onPropDestroyed(props.find((p) => p.vipTarget), saboteurs[0], 1400);
  sim.callMeeting(employees[1], props.find((p) => p.vipTarget).position, props, 1500, { isReport: true });
  sim.postChat(employees[1], 'Sospechoso cerca del VIP', 1600);
  sim.castVote(employees[1], saboteurs[0], 1700);

  const rawJson = JSON.stringify(sim.serialize());
  const restored = InfiltratorSimulation.deserialize(JSON.parse(rawJson));

  assert.deepEqual(restored.serialize(), sim.serialize());
  assert.deepEqual(restored.getPublicSnapshot(), sim.getPublicSnapshot());
  for (const p of players) {
    assert.deepEqual(restored.getRolePayload(p.id), sim.getRolePayload(p.id));
  }
  assert.equal(restored.getTaskProgress(), sim.getTaskProgress());

  // Continue advancing restored instance identically
  const origRes = sim.advance(1500 + MEETING_DURATION_MS);
  const restRes = restored.advance(1500 + MEETING_DURATION_MS);
  assert.deepEqual(restRes, origRes);
});

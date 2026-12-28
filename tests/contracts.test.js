import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ROOM_W, ROOM_D, ROOM_H } from '../src/rooms/dimensions.js';
import {
  PROP_MODIFIER,
  SecurityCameraSystem,
  assignPropModifiers,
  buildRoomCameras,
  getCameraForward,
  isArmorBreakingHit,
  resolvePropDamage,
} from '../src/gameplay/hazards.js';
import {
  ContractTracker,
  DIFFICULTY_TIERS,
  OBJECTIVE_TYPE,
  ROOM_IDS,
  getDailyChallenge,
} from '../src/gameplay/contracts.js';

function makeSampleProps() {
  return [
    { id: 1, type: 'office_desk', value: 450, maxHp: 90, hp: 90, destroyed: false },
    { id: 2, type: 'ultrawide_monitor', value: 580, maxHp: 28, hp: 28, destroyed: false },
    { id: 3, type: 'pc_tower', value: 640, maxHp: 46, hp: 46, destroyed: false },
    { id: 4, type: 'office_printer', value: 490, maxHp: 42, hp: 42, destroyed: false },
    { id: 5, type: 'coffee_mug', value: 28, maxHp: 8, hp: 8, destroyed: false },
    { id: 6, type: 'ceramic_vase', value: 240, maxHp: 20, hp: 20, destroyed: false },
    { id: 7, type: 'metal_shelf', value: 380, maxHp: 82, hp: 82, destroyed: false },
    { id: 8, type: 'macbook_pro', value: 1450, maxHp: 22, hp: 22, destroyed: false },
    { id: 9, type: 'bar_stool', value: 145, maxHp: 50, hp: 50, destroyed: false },
    { id: 10, type: 'green_alien', value: 250, maxHp: 18, hp: 18, destroyed: false },
    { id: 11, type: 'pressurized_canister', value: 210, maxHp: 14, hp: 14, explosive: true, destroyed: false },
    { id: 12, type: 'ergo_chair', value: 310, maxHp: 44, hp: 44, destroyed: false },
  ];
}

test('gameplay modules are 100% engine-agnostic (no Three.js or Babylon.js imports)', () => {
  const hazardsSrc = readFileSync(new URL('../src/gameplay/hazards.js', import.meta.url), 'utf8');
  const contractsSrc = readFileSync(new URL('../src/gameplay/contracts.js', import.meta.url), 'utf8');
  for (const src of [hazardsSrc, contractsSrc]) {
    assert.ok(!/from\s+['"](three|@babylonjs|babylonjs)/i.test(src));
    assert.ok(!/require\s*\(\s*['"](three|@babylonjs|babylonjs)/i.test(src));
  }
});

test('security cameras place deterministically inside room dimensions for every room preset', () => {
  for (const roomId of ROOM_IDS) {
    const first = buildRoomCameras(roomId, 'SEED-42', { count: 3 });
    const second = buildRoomCameras(roomId, 'SEED-42', { count: 3 });
    assert.deepEqual(first, second);
    assert.equal(first.length, 3);
    for (const cam of first) {
      assert.ok(cam.position.x >= -ROOM_W / 2 && cam.position.x <= ROOM_W / 2);
      assert.ok(cam.position.z >= -ROOM_D / 2 && cam.position.z <= ROOM_D / 2);
      assert.ok(cam.position.y > 0 && cam.position.y < ROOM_H);
      assert.equal(cam.active, true);
      assert.equal(cam.disabled, false);
    }
  }
});

test('security camera sweeps yaw, respects vision cone & LOS occluders, builds up detection, and emits cameraAlert', () => {
  const received = [];
  const sys = new SecurityCameraSystem({
    roomId: 'office',
    onEvent: (ev) => received.push(ev),
    cameras: [
      {
        id: 'cam_test_1',
        position: { x: 0, y: 4, z: -5 },
        baseYaw: Math.PI / 2, // looking along +Z
        pitch: -0.4,
        sweepAmplitude: 0.5,
        sweepSpeed: 1.0,
        sweepPhase: 0,
        range: 10,
        fovRad: Math.PI / 3,
        detectionTime: 1.0,
        decayTime: 1.0,
        alertCooldown: 3.0,
      },
    ],
  });

  const cam = sys.getCamera('cam_test_1');
  const initialYaw = cam.yaw;

  // Sweep oscillation moves yaw
  sys.update(0.5, null);
  assert.notEqual(cam.yaw, initialYaw);
  assert.ok(Math.abs(cam.yaw - (cam.baseYaw + Math.sin(0.5) * 0.5)) < 1e-6);

  // Place player directly along camera forward ray at distance 4
  const fwd = getCameraForward(cam.yaw, cam.pitch);
  const playerPos = {
    x: cam.position.x + fwd.x * 4,
    y: cam.position.y + fwd.y * 4,
    z: cam.position.z + fwd.z * 4,
  };

  // Intact occluder directly between camera and player blocks line of sight
  const occluder = {
    id: 99,
    position: {
      x: cam.position.x + fwd.x * 2,
      y: cam.position.y + fwd.y * 2 - 1,
      z: cam.position.z + fwd.z * 2,
    },
    halfExtents: { x: 1.2, y: 1.5, z: 0.5 },
    destroyed: false,
  };
  assert.equal(sys.canSee(cam, playerPos, [occluder]), false);

  // Once occluder is destroyed, camera has clear LOS
  occluder.destroyed = true;
  assert.equal(sys.canSee(cam, playerPos, [occluder]), true);

  // Lock camera sweep for clean buildup test
  cam.sweepSpeed = 0;
  cam.detection = 0;

  // Halfway buildup: no alert yet
  let evs = sys.update(0.5, playerPos, [occluder]);
  assert.equal(evs.length, 0);
  assert.ok(Math.abs(cam.detection - 0.5) < 1e-6);

  // Remaining buildup triggers cameraAlert
  evs = sys.update(0.6, playerPos, [occluder]);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].type, 'cameraAlert');
  assert.equal(evs[0].cameraId, 'cam_test_1');
  assert.equal(sys.alertCount, 1);
  assert.equal(received.length, 1);

  // Player steps behind camera (outside cone): detection decays
  const behindCam = { x: 0, y: 1, z: -5.8 };
  sys.update(0.5, behindCam);
  assert.ok(cam.detection < 1);
  sys.update(1.0, behindCam);
  assert.equal(cam.detection, 0);
  assert.equal(cam.alerted, false);
});

test('security camera can be disabled remotely by Steel Ball projectile or CO2 explosion', () => {
  const sys = new SecurityCameraSystem({
    roomId: 'office',
    cameras: [
      { id: 'cam_ranged', position: { x: -4, y: 4.4, z: -4 }, baseYaw: 0.5, hp: 25, hitRadius: 0.45 },
      { id: 'cam_blast', position: { x: 4, y: 4.4, z: -4 }, baseYaw: 2.5, hp: 25, hitRadius: 0.45 },
    ],
  });

  // Miss shot far away
  const miss = sys.applyProjectileHit({ x: 0, y: 1, z: 0 }, { weaponId: 'launcher', damage: 58 });
  assert.equal(miss.length, 0);
  assert.equal(sys.getActiveCount(), 2);

  // Ranged Steel Ball (weapon 4 / launcher) sweeps through cam_ranged
  const hitEvents = sys.applyProjectileHit(
    { x: -3.5, y: 4.4, z: -4 },
    { prevPos: { x: -4.8, y: 4.4, z: -4 }, radius: 0.2, damage: 58, source: { weaponId: 'launcher', key: '4' } },
  );
  assert.equal(hitEvents.length, 1);
  assert.equal(hitEvents[0].type, 'cameraDisabled');
  assert.equal(hitEvents[0].cameraId, 'cam_ranged');
  assert.equal(sys.getCamera('cam_ranged').disabled, true);
  assert.equal(sys.getDisabledCount(), 1);
  assert.equal(sys.getActiveCount(), 1);

  // Disabled camera no longer sees or alerts on player
  assert.equal(sys.canSee(sys.getCamera('cam_ranged'), { x: -3, y: 2, z: -3 }), false);

  // CO2 blast near cam_blast disables it as well
  const blastEvents = sys.applyExplosion({ x: 4, y: 2.0, z: -4 }, { radius: 3.5, damage: 90, source: { cause: 'co2' } });
  assert.equal(blastEvents.length, 1);
  assert.equal(blastEvents[0].type, 'cameraDisabled');
  assert.equal(blastEvents[0].cameraId, 'cam_blast');
  assert.equal(sys.getDisabledCount(), 2);
  assert.equal(sys.getActiveCount(), 0);
});

test('assignPropModifiers deterministically tags armored, trap, and priority props without tagging explosives', () => {
  const runA = assignPropModifiers(makeSampleProps(), {
    seed: 'OP-ALPHA',
    roomId: 'office',
    priorityCount: 3,
    trapCount: 2,
    armoredCount: 3,
  });
  const runB = assignPropModifiers(makeSampleProps(), {
    seed: 'OP-ALPHA',
    roomId: 'office',
    priorityCount: 3,
    trapCount: 2,
    armoredCount: 3,
  });

  assert.deepEqual(
    runA.props.map((p) => [p.id, p.modifier, p.maxHp]),
    runB.props.map((p) => [p.id, p.modifier, p.maxHp]),
  );
  assert.equal(runA.priorities.length, 3);
  assert.equal(runA.traps.length, 2);
  assert.equal(runA.armored.length, 3);

  // Explosive canister must never be tagged
  const canister = runA.props.find((p) => p.type === 'pressurized_canister');
  assert.equal(canister.modifier, null);

  // No overlap between categories
  const ids = [
    ...runA.priorities.map((p) => p.id),
    ...runA.traps.map((p) => p.id),
    ...runA.armored.map((p) => p.id),
  ];
  assert.equal(new Set(ids).size, ids.length);
});

test('armored props resist light hits and break cleanly under charged hits, Sledgehammer (2), or CO2 blasts', () => {
  assert.equal(isArmorBreakingHit({ weaponId: 'bat', charged: false }), false);
  assert.equal(isArmorBreakingHit({ weaponId: 'crowbar', charge: 0.2 }), false);
  assert.equal(isArmorBreakingHit({ weaponId: 'bat', charged: true }), true);
  assert.equal(isArmorBreakingHit({ weaponId: 'bat', charge: 0.8 }), true);
  assert.equal(isArmorBreakingHit({ weaponId: 'sledge' }), true);
  assert.equal(isArmorBreakingHit({ weaponId: '2' }), true);
  assert.equal(isArmorBreakingHit({ isExplosion: true, cause: 'co2' }), true);

  const makeArmoredDesk = () => ({
    id: 1,
    type: 'office_desk',
    value: 450,
    maxHp: 160,
    hp: 160,
    destroyed: false,
    modifier: PROP_MODIFIER.ARMORED,
    armored: true,
    armorBroken: false,
    armorResistance: 0.25,
  });

  // 1) Normal light hit deals reduced damage (25%) and does not break armor
  const deskA = makeArmoredDesk();
  const lightRes = resolvePropDamage(deskA, { damage: 40, weaponId: 'bat', charged: false });
  assert.equal(lightRes.effectiveDamage, 10);
  assert.equal(lightRes.armorMitigated, true);
  assert.equal(lightRes.armorBrokenNow, false);
  assert.equal(deskA.armorBroken, false);
  assert.equal(deskA.hp, 150);

  // 2) Sledgehammer (weapon 2) breaks armor cleanly and deals full damage
  const sledgeRes = resolvePropDamage(deskA, { damage: 62, weaponId: 'sledge' });
  assert.equal(sledgeRes.effectiveDamage, 62);
  assert.equal(sledgeRes.armorMitigated, false);
  assert.equal(sledgeRes.armorBrokenNow, true);
  assert.equal(deskA.armorBroken, true);
  assert.equal(sledgeRes.events[0].type, 'armorBroken');
  assert.equal(deskA.hp, 88);

  // 3) Subsequent light hit deals full damage now that armor is broken
  const followUp = resolvePropDamage(deskA, { damage: 34, weaponId: 'bat', charged: false });
  assert.equal(followUp.effectiveDamage, 34);
  assert.equal(followUp.armorMitigated, false);
  assert.equal(deskA.hp, 54);

  // 4) Charged hit breaks armor cleanly on a fresh armored prop
  const deskB = makeArmoredDesk();
  const chargedRes = resolvePropDamage(deskB, { damage: 70, weaponId: 'bat', charged: true });
  assert.equal(chargedRes.armorBrokenNow, true);
  assert.equal(chargedRes.effectiveDamage, 70);
  assert.equal(deskB.armorBroken, true);

  // 5) CO2 blast breaks armor cleanly on a fresh armored prop
  const deskC = makeArmoredDesk();
  const blastRes = resolvePropDamage(deskC, { damage: 95, cause: 'co2', isExplosion: true });
  assert.equal(blastRes.armorBrokenNow, true);
  assert.equal(blastRes.effectiveDamage, 95);
  assert.equal(deskC.armorBroken, true);
});

test('breaking a trap prop emits an instant high-alert trapTriggered penalty event instead of normal bonus', () => {
  const { props, traps } = assignPropModifiers(makeSampleProps(), {
    seed: 'TRAP-TEST',
    roomId: 'office',
    priorityCount: 1,
    trapCount: 1,
    armoredCount: 1,
    trapPenalty: 600,
  });

  const trap = traps[0];
  assert.equal(trap.modifier, PROP_MODIFIER.TRAP);
  assert.equal(trap.isTrap, true);

  const res = resolvePropDamage(trap, { damage: trap.hp + 20, weaponId: 'bat' });
  assert.equal(res.destroyed, true);
  assert.equal(res.trapTriggered, true);
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].type, 'trapTriggered');
  assert.equal(res.events[0].alertLevel, 'high');
  assert.equal(res.events[0].penalty, 600);

  // Verify ContractTracker applies penalty instead of cash bonus
  const tracker = new ContractTracker({
    objectives: [
      { type: OBJECTIVE_TYPE.CASH_QUOTA, target: 1000, required: true },
      { type: OBJECTIVE_TYPE.TRAPS_UNTOUCHED, target: 0, required: true },
    ],
  });
  const outcome = tracker.recordPropDestroyed(trap);
  assert.equal(outcome.cashDelta, 0);
  assert.equal(outcome.penaltyDelta, 600);
  assert.equal(outcome.trapTriggered, true);
  assert.equal(tracker.cashEarned, 0);
  assert.equal(tracker.trapsBroken, 1);
  assert.ok(props.length > 0);
});

test('ContractTracker tracks bilingual objectives and evaluates S, A, B, C, and F grades accurately', () => {
  const contractDef = {
    id: 'surgical_office',
    titleEs: 'Sabotaje Corporativo',
    titleEn: 'Corporate Sabotage',
    objectives: [
      { id: 'quota', type: OBJECTIVE_TYPE.CASH_QUOTA, target: 2000, required: true, weight: 30 },
      { id: 'prio', type: OBJECTIVE_TYPE.PRIORITY_TARGETS, target: 2, required: true, weight: 25 },
      { id: 'traps', type: OBJECTIVE_TYPE.TRAPS_UNTOUCHED, target: 0, required: true, weight: 20 },
      { id: 'cams', type: OBJECTIVE_TYPE.CAMERAS_DISABLED, target: 1, required: true, weight: 15 },
      { id: 'stealth', type: OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS, target: 0, required: false, weight: 10 },
    ],
  };

  // --- Grade S: All required + stealth bonus, 0 traps, 0 alerts ---
  const runS = new ContractTracker(contractDef);
  runS.recordPropDestroyed({ id: 1, value: 800, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 }); // $1200
  runS.recordPropDestroyed({ id: 2, value: 600, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 }); // $900 -> $2100
  runS.recordHazardEvent({ type: 'cameraDisabled', cameraId: 'cam_1' });

  const progEs = runS.getProgress('es');
  const progEn = runS.getProgress('en');
  assert.equal(progEs.title, 'Sabotaje Corporativo');
  assert.equal(progEn.title, 'Corporate Sabotage');
  assert.ok(progEs.objectives[0].label.includes('Alcanza'));
  assert.ok(progEn.objectives[0].label.includes('Reach'));
  assert.equal(progEn.allRequiredComplete, true);

  const gradeS = runS.evaluateGrade('en');
  assert.equal(gradeS.grade, 'S');
  assert.equal(gradeS.score, 100);
  assert.equal(gradeS.stealthClean, true);

  // --- Grade A: All required complete, 1 camera alert (loses stealth bonus + alert deduction -> 80) ---
  const runA = new ContractTracker(contractDef);
  runA.recordPropDestroyed({ id: 1, value: 800, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 });
  runA.recordPropDestroyed({ id: 2, value: 600, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 });
  runA.recordHazardEvent({ type: 'cameraDisabled', cameraId: 'cam_1' });
  runA.recordHazardEvent({ type: 'cameraAlert', cameraId: 'cam_2' });
  const gradeA = runA.evaluateGrade('en');
  assert.equal(gradeA.grade, 'A');
  assert.equal(gradeA.score, 80);

  // --- Grade B: Quota + 1/2 priority + traps untouched + stealth, missed camera (score ~72) ---
  const runB = new ContractTracker(contractDef);
  runB.recordPropDestroyed({ id: 1, value: 1400, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 }); // $2100
  const gradeB = runB.evaluateGrade('en');
  assert.equal(gradeB.grade, 'B');
  assert.ok(gradeB.score >= 60 && gradeB.score < 80);

  // --- Grade C: Quota + 1/2 priority + camera disabled, but 1 trap broken (score = 50) ---
  const runC = new ContractTracker(contractDef);
  runC.recordPropDestroyed({ id: 1, value: 1400, modifier: PROP_MODIFIER.PRIORITY, priorityTarget: true, valueBonusMult: 1.5 });
  runC.recordHazardEvent({ type: 'cameraDisabled', cameraId: 'cam_1' });
  runC.recordPropDestroyed({ id: 9, value: 28, modifier: PROP_MODIFIER.TRAP, isTrap: true, alertPenalty: 500 });
  const gradeC = runC.evaluateGrade('en');
  assert.equal(gradeC.grade, 'C');
  assert.ok(gradeC.score >= 40 && gradeC.score < 60);

  // --- Grade F: No targets, broke a trap + camera alert ---
  const runF = new ContractTracker(contractDef);
  runF.recordPropDestroyed({ id: 9, value: 28, modifier: PROP_MODIFIER.TRAP, isTrap: true, alertPenalty: 500 });
  runF.recordHazardEvent({ type: 'cameraAlert', cameraId: 'cam_1' });
  const gradeF = runF.evaluateGrade('en');
  assert.equal(gradeF.grade, 'F');
  assert.equal(gradeF.passed, false);
});

test('getDailyChallenge generates deterministic worldwide daily runs and varies across dates', () => {
  const d1a = getDailyChallenge('2026-12-28');
  const d1b = getDailyChallenge('2026-12-28');
  assert.deepEqual(d1a, d1b);
  assert.equal(d1a.date, '2026-12-28');
  assert.equal(d1a.seed, '#DAILY-2026-12-28');
  assert.ok(ROOM_IDS.includes(d1a.roomId));
  assert.ok(Object.keys(DIFFICULTY_TIERS).includes(d1a.difficulty));
  assert.ok(d1a.hazards.cameras.count >= 2);
  assert.ok(d1a.contract.objectives.length >= 4);

  // Daily contract plugs directly into ContractTracker and SecurityCameraSystem
  const tracker = new ContractTracker(d1a.contract);
  const cams = new SecurityCameraSystem({
    roomId: d1a.roomId,
    seed: d1a.seed,
    ...d1a.hazards.cameras,
  });
  assert.equal(cams.getCameras().length, d1a.hazards.cameras.count);
  assert.equal(tracker.getProgress('es').objectives.length, d1a.contract.objectives.length);

  // Across a 20-day span, rooms and difficulties vary deterministically
  const roomsSeen = new Set();
  const diffsSeen = new Set();
  const seedsSeen = new Set();
  for (let day = 1; day <= 20; day++) {
    const dateStr = `2026-11-${String(day).padStart(2, '0')}`;
    const daily = getDailyChallenge(dateStr);
    roomsSeen.add(daily.roomId);
    diffsSeen.add(daily.difficulty);
    seedsSeen.add(daily.seed);
  }
  assert.equal(seedsSeen.size, 20);
  assert.ok(roomsSeen.size >= 3);
  assert.ok(diffsSeen.size >= 2);

  // Invalid date formats are rejected
  assert.throws(() => getDailyChallenge('2026-13-45'), RangeError);
  assert.throws(() => getDailyChallenge('not-a-date'), RangeError);
  assert.throws(() => getDailyChallenge('2026-02-30'), RangeError);
});

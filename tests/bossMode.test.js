import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  CAMPAIGN_LEVELS,
  ROOM_IDS,
  evaluateRank,
  generateEliteLevel,
  getLevelConfig,
} from '../src/gameplay/levels.js';
import {
  BOSS_STATES,
  BossModeSimulation,
  DRONE_STATES,
  calculateWeaponNoise,
  hasLineOfSight,
  isPointInVisionCone,
} from '../src/gameplay/bossMode.js';
import { ROOM_W, ROOM_D } from '../src/rooms/dimensions.js';

function makeProp(overrides = {}) {
  return {
    id: 1,
    type: 'office_desk',
    material: 'wood',
    value: 450,
    hp: 90,
    maxHp: 90,
    destroyed: false,
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    halfExtents: { x: 1.1, y: 0.39, z: 0.5 },
    ...overrides,
  };
}

test('new gameplay modules are 100% engine-agnostic (no Three.js or Babylon.js imports)', () => {
  const levelsSrc = readFileSync(new URL('../src/gameplay/levels.js', import.meta.url), 'utf8');
  const bossSrc = readFileSync(new URL('../src/gameplay/bossMode.js', import.meta.url), 'utf8');
  for (const src of [levelsSrc, bossSrc]) {
    assert.ok(!/from\s+['"]three['"]/.test(src));
    assert.ok(!/from\s+['"]@babylonjs/.test(src));
    assert.ok(!/babylon/i.test(src.replace(/zero Three\.js or Babylon\.js dependencies/g, '')));
  }
});

test('campaign levels 1..5 and Elite 6+ generator have valid structure, bilingual copy, and scaling', () => {
  assert.equal(CAMPAIGN_LEVELS.length, 5);
  const expectedNamesEs = [
    'Lunes tranquilo',
    'Mantenimiento',
    'Vigilancia',
    'Material reforzado',
    'Auditoría nocturna',
  ];

  let prevQuota = 0;
  let prevBossSpeed = 0;
  for (let i = 0; i < 5; i++) {
    const lvl = getLevelConfig(i + 1);
    assert.equal(lvl.id, i + 1);
    assert.equal(lvl.isElite, false);
    assert.equal(lvl.name.es, expectedNamesEs[i]);
    assert.ok(lvl.name.en.length > 0);
    assert.ok(lvl.briefing.es.length > 10 && lvl.briefing.en.length > 10);
    assert.ok(ROOM_IDS.includes(lvl.roomId));
    assert.ok(lvl.cashQuota > prevQuota);
    assert.ok(lvl.bossConfig.speed > prevBossSpeed);
    assert.ok(lvl.rankThresholds.S > lvl.rankThresholds.A);
    assert.ok(lvl.rankThresholds.A > lvl.rankThresholds.B);
    assert.ok(lvl.rankThresholds.B > lvl.rankThresholds.C);
    assert.equal(lvl.rankThresholds.C, lvl.cashQuota);
    prevQuota = lvl.cashQuota;
    prevBossSpeed = lvl.bossConfig.speed;
  }

  // Progression flags across campaign levels
  assert.equal(getLevelConfig(1).repairConfig.enabled, false);
  assert.equal(getLevelConfig(2).repairConfig.enabled, true);
  assert.equal(getLevelConfig(3).hazardFlags.cameras, true);
  assert.equal(getLevelConfig(4).hazardFlags.armoredProps, true);
  assert.equal(getLevelConfig(4).hazardFlags.trapProps, true);
  assert.equal(getLevelConfig(5).hazardFlags.forcedNight, true);

  // Rank evaluation
  const l1 = getLevelConfig(1);
  assert.equal(evaluateRank(l1, l1.rankThresholds.S), 'S');
  assert.equal(evaluateRank(l1, l1.rankThresholds.A), 'A');
  assert.equal(evaluateRank(l1, l1.rankThresholds.B), 'B');
  assert.equal(evaluateRank(l1, l1.rankThresholds.C), 'C');
  assert.equal(evaluateRank(l1, l1.rankThresholds.C - 1), 'F');

  // Elite level generator (6+)
  const elite6 = getLevelConfig(6);
  const elite7 = getLevelConfig(7);
  const elite10 = generateEliteLevel(10);
  assert.equal(elite6.id, 6);
  assert.equal(elite6.isElite, true);
  assert.ok(ROOM_IDS.includes(elite6.roomId));
  assert.ok(elite6.cashQuota > getLevelConfig(5).cashQuota);
  assert.ok(elite7.cashQuota > elite6.cashQuota);
  assert.ok(elite10.cashQuota > elite7.cashQuota);
  assert.ok(elite10.bossConfig.speed >= elite7.bossConfig.speed);
  assert.equal(elite6.repairConfig.enabled, true);
  assert.equal(elite6.hazardFlags.cameras, true);
  assert.equal(elite6.hazardFlags.armoredProps, true);
  assert.equal(elite6.hazardFlags.trapProps, true);
});

test('weapon noise levels, material multipliers, decay, and steel ball lure behavior', () => {
  const crowbarWood = calculateWeaponNoise('crowbar', 'wood');
  const batWood = calculateWeaponNoise('bat', 'wood');
  const sledgeWood = calculateWeaponNoise('sledge', 'wood');
  const sledgeGlass = calculateWeaponNoise('sledge', 'glass');

  assert.ok(crowbarWood < batWood);
  assert.ok(batWood < sledgeWood);
  assert.ok(sledgeGlass > sledgeWood);

  // Crowbar stays below Level 1 alert threshold while sledge + glass spikes loudly
  const sim = new BossModeSimulation({ levelNumber: 1 });
  sim.registerWeaponHit({ weaponId: 'crowbar', material: 'wood', position: { x: 0, z: 0 } });
  assert.equal(sim.boss.state, BOSS_STATES.ABSENT);
  const afterCrowbar = sim.noiseLevel;

  // Noise decays over time
  sim.step(0.5, { player: { x: 0, z: 2 } });
  assert.ok(sim.noiseLevel < afterCrowbar);

  // Steel ball impact creates a lure at impact position and draws Boss to investigate it
  const simLure = new BossModeSimulation({ levelNumber: 1 });
  simLure.boss.state = BOSS_STATES.PATROL;
  simLure.boss.x = 0;
  simLure.boss.z = 3;
  const lurePos = { x: -4.5, z: -3.5 };
  const res = simLure.registerSteelBallImpact({ position: lurePos, material: 'metal' });
  assert.ok(res.lure.isLure);
  assert.equal(simLure.boss.state, BOSS_STATES.INVESTIGATING);
  assert.equal(simLure.boss.investigationTarget.x, lurePos.x);
  assert.equal(simLure.boss.investigationTarget.z, lurePos.z);

  // CO2 explosion produces max noise (100) and immediately summons an absent Boss
  const simBoom = new BossModeSimulation({ levelNumber: 1 });
  simBoom.registerExplosion({ position: { x: 2, z: -2 } });
  assert.equal(simBoom.noiseLevel, 100);
  assert.equal(simBoom.boss.state, BOSS_STATES.ENTERING);
  assert.deepEqual(
    { x: simBoom.boss.investigationTarget.x, z: simBoom.boss.investigationTarget.z },
    { x: 2, z: -2 },
  );
});

test('vision cone detection, crouch range reduction, and intact-cover 2D LOS occlusion', () => {
  const origin = { x: 0, z: 4 };
  const facingNorth = -Math.PI / 2; // Looking toward -Z

  // Basic vision cone math
  assert.equal(isPointInVisionCone(origin, facingNorth, { x: 0, z: 0 }, 6, 0.5), true);
  assert.equal(isPointInVisionCone(origin, facingNorth, { x: 0, z: -4 }, 6, 0.5), false); // out of range
  assert.equal(isPointInVisionCone(origin, facingNorth, { x: 4, z: 4 }, 6, 0.5), false);  // outside angle

  // Intact desk / partition blocks 2D LOS; rotated glass_wall also blocks
  const intactDesk = makeProp({ id: 10, type: 'office_desk', position: { x: 0, y: 0, z: 2 } });
  assert.equal(hasLineOfSight(origin, { x: 0, z: 0 }, [intactDesk]), false);

  const rotatedPartition = makeProp({
    id: 11,
    type: 'glass_wall',
    position: { x: 0, y: 0, z: 2 },
    rotation: { x: 0, y: 0.35, z: 0 },
    halfExtents: { x: 1.15, y: 1.1, z: 0.09 },
  });
  assert.equal(hasLineOfSight(origin, { x: 0, z: 0 }, [rotatedPartition]), false);

  // Boss cannot spot player while cover desk is intact
  const sim = new BossModeSimulation({ levelNumber: 1 });
  sim.boss.state = BOSS_STATES.PATROL;
  sim.boss.x = 0;
  sim.boss.z = 4;
  sim.boss.facingRad = facingNorth;

  sim.step(0.05, { player: { x: 0, z: 0, crouching: true }, props: [intactDesk] });
  assert.equal(sim.strikes, 0);
  assert.equal(sim.boss.state, BOSS_STATES.PATROL);

  // Destroying the cover prop removes occlusion -> Boss immediately spots player
  intactDesk.destroyed = true;
  intactDesk.hp = 0;
  assert.equal(hasLineOfSight(origin, { x: 0, z: 0 }, [intactDesk]), true);

  sim.boss.x = 0;
  sim.boss.z = 4;
  sim.boss.facingRad = facingNorth;
  const events = sim.step(0.05, { player: { x: 0, z: 0, crouching: false }, props: [intactDesk] });
  assert.equal(sim.strikes, 1);
  assert.equal(sim.boss.state, BOSS_STATES.CHASING);
  assert.ok(events.some((e) => e.type === 'playerSpotted'));

  // Crouching reduces effective vision range
  const simCrouch = new BossModeSimulation({ levelNumber: 1 }); // visionRange = 5.5, crouch = 3.96
  simCrouch.boss.state = BOSS_STATES.PATROL;
  simCrouch.boss.x = 0;
  simCrouch.boss.z = 4.6;
  simCrouch.boss.facingRad = facingNorth;
  simCrouch.step(0.05, { player: { x: 0, z: 0, crouching: true }, props: [] });
  assert.equal(simCrouch.strikes, 0);

  simCrouch.boss.x = 0;
  simCrouch.boss.z = 4.6;
  simCrouch.boss.facingRad = facingNorth;
  simCrouch.step(0.05, { player: { x: 0, z: 0, crouching: false }, props: [] });
  assert.equal(simCrouch.strikes, 1);
});

test('Disimular / Pretend to Work near an intact desk blocks detection unless Boss already saw you', () => {
  const desk = makeProp({
    id: 20,
    type: 'bench_desk_white',
    position: { x: -2.0, y: 0, z: 0 },
    halfExtents: { x: 1.4, y: 0.38, z: 0.68 },
  });

  const sim = new BossModeSimulation({ levelNumber: 1 });
  sim.boss.state = BOSS_STATES.PATROL;
  sim.boss.x = 1.5;
  sim.boss.z = 0;
  sim.boss.facingRad = Math.PI; // Looking West (-X) straight at player

  // Player stands next to intact desk (not occluded, in front of desk) and pretends to work
  sim.step(0.05, {
    player: { x: -0.5, z: 0, pretendingToWork: true },
    props: [desk],
  });
  assert.equal(sim.player.canPretendToWork, true);
  assert.equal(sim.player.pretendingToWork, true);
  assert.equal(sim.strikes, 0);
  assert.equal(sim.boss.state, BOSS_STATES.PATROL);

  // If the desk is destroyed, pretending to work is no longer possible -> player gets spotted
  desk.destroyed = true;
  sim.boss.x = 1.5;
  sim.boss.z = 0;
  sim.boss.facingRad = Math.PI;
  sim.step(0.05, {
    player: { x: -0.5, z: 0, pretendingToWork: true },
    props: [desk],
  });
  assert.equal(sim.player.canPretendToWork, false);
  assert.equal(sim.strikes, 1);
  assert.equal(sim.boss.state, BOSS_STATES.CHASING);

  // If Boss ALREADY saw you (chasing), pretending at another intact desk does NOT fool the Boss
  const intactDesk2 = makeProp({ id: 21, type: 'office_desk', position: { x: -2.0, y: 0, z: 0 } });
  sim.boss.strikeCooldown = 0;
  sim.boss.x = 1.5;
  sim.boss.z = 0;
  sim.boss.facingRad = Math.PI;
  sim.step(0.05, {
    player: { x: -0.5, z: 0, pretendingToWork: true },
    props: [intactDesk2],
  });
  assert.equal(sim.strikes, 2);
  assert.equal(sim.boss.state, BOSS_STATES.CHASING);
});

test('3-strike fail condition fires the player and dispatches repair drones on spot', () => {
  const sim = new BossModeSimulation({ levelNumber: 1, strikeCooldownSec: 1.0 });
  sim.boss.state = BOSS_STATES.PATROL;

  for (let strikeNum = 1; strikeNum <= 3; strikeNum++) {
    sim.boss.x = 0;
    sim.boss.z = 2;
    sim.boss.facingRad = -Math.PI / 2;
    sim.boss.strikeCooldown = 0;
    const events = sim.step(0.05, { player: { x: 0, z: 0 }, props: [] });
    assert.equal(sim.strikes, strikeNum);

    if (strikeNum === 1) {
      assert.equal(sim.repairDrones.length, 1);
      // Immediate next tick within strikeCooldownSec should NOT add another strike
      sim.step(0.05, { player: { x: 0, z: 0 }, props: [] });
      assert.equal(sim.strikes, 1);
    }

    if (strikeNum === 3) {
      assert.equal(sim.status, 'failed');
      assert.equal(sim.failReason, 'fired');
      assert.equal(sim.rank, 'F');
      assert.ok(events.some((e) => e.type === 'levelFailed' && e.reason === 'fired'));
    }
  }
});

test('activating Rage (E) scares the Boss away and prevents strikes while fleeing', () => {
  const sim = new BossModeSimulation({ levelNumber: 2, scaredDurationSec: 4.0 });
  sim.boss.state = BOSS_STATES.CHASING;
  sim.boss.spottedPlayer = true;
  sim.boss.x = 0;
  sim.boss.z = 0;
  sim.boss.facingRad = -Math.PI / 2;

  const events = sim.step(0.1, {
    player: { x: 0, z: -1 },
    props: [],
    activateRage: true,
  });

  assert.equal(sim.boss.state, BOSS_STATES.SCARED);
  assert.equal(sim.boss.spottedPlayer, false);
  assert.equal(sim.strikes, 0);
  assert.ok(events.some((e) => e.type === 'bossScared'));

  // Boss flees back toward doorway and becomes ABSENT
  for (let i = 0; i < 60 && sim.boss.state === BOSS_STATES.SCARED; i++) {
    sim.step(0.1, { player: { x: 0, z: -1 }, props: [] });
  }
  assert.equal(sim.boss.state, BOSS_STATES.ABSENT);
  assert.equal(sim.strikes, 0);
});

test('Repair Drone reconstructs a broken prop and deducts cash, unless interrupted by a player swing', () => {
  // Case A: Drone reaches broken prop and reconstructs it
  const brokenMonitor = makeProp({
    id: 42,
    type: 'ultrawide_monitor',
    material: 'electronics',
    value: 580,
    hp: 0,
    maxHp: 28,
    destroyed: true,
    position: { x: 0, y: 0, z: 3.5 },
  });

  const sim = new BossModeSimulation({ levelNumber: 2, initialCash: 2000 });
  const drone = sim.dispatchRepairDrone('alert');
  assert.ok(drone);

  let repairedEvent = null;
  for (let i = 0; i < 120; i++) {
    const events = sim.step(0.1, { player: { x: -5, z: -4 }, props: [brokenMonitor] });
    const found = events.find((e) => e.type === 'propRepaired');
    if (found) {
      repairedEvent = found;
      break;
    }
  }

  assert.ok(repairedEvent, 'expected propRepaired event');
  assert.equal(repairedEvent.propId, 42);
  assert.equal(repairedEvent.valueDeducted, 580);
  assert.equal(brokenMonitor.destroyed, false);
  assert.equal(brokenMonitor.hp, 28);
  assert.equal(sim.cashEarned, 1420);

  // Case B: Player interrupts drone mid-repair with a swing
  const brokenMonitor2 = makeProp({
    id: 43,
    type: 'ultrawide_monitor',
    value: 580,
    hp: 0,
    maxHp: 28,
    destroyed: true,
    position: { x: 0, y: 0, z: 1.0 },
  });

  const sim2 = new BossModeSimulation({ levelNumber: 2, initialCash: 2000 });
  const drone2 = sim2.dispatchRepairDrone('alert');
  drone2.x = 0;
  drone2.z = 1.5;

  // Let drone start channeling repair
  sim2.step(0.1, { player: { x: 0, z: 3.0 }, props: [brokenMonitor2] });
  sim2.step(1.0, { player: { x: 0, z: 3.0 }, props: [brokenMonitor2] });
  assert.equal(drone2.state, DRONE_STATES.REPAIRING);
  assert.ok(drone2.repairProgress > 0);
  const preSwingZ = drone2.z;

  // Player swings sledgehammer at drone
  const swingEvents = sim2.step(0.05, {
    player: { x: 0, z: 3.0 },
    props: [brokenMonitor2],
    playerSwing: {
      origin: { x: 0, z: 3.0 },
      dir: { x: 0, z: -1 },
      weaponId: 'sledge',
    },
  });

  assert.ok(swingEvents.some((e) => e.type === 'droneInterrupted' && e.droneId === drone2.id));
  assert.equal(drone2.state, DRONE_STATES.STUNNED);
  assert.equal(drone2.repairProgress, 0);
  assert.ok(drone2.z < preSwingZ, 'drone should be pushed away along swing direction');
  assert.equal(brokenMonitor2.destroyed, true);
  assert.equal(sim2.cashEarned, 2000);
});

test('getSnapshot returns clean JSON-serializable state and simulation is deterministic', () => {
  const runScenario = () => {
    const sim = new BossModeSimulation({ levelNumber: 3, initialCash: 1000 });
    const prop = makeProp({ id: 7, type: 'glass_table', value: 520, destroyed: true, hp: 0, position: { x: 1, y: 0, z: -1 } });
    sim.registerWeaponHit({ weaponId: 'bat', material: 'glass', position: { x: 1, z: -1 }, destroyed: true });
    for (let i = 0; i < 20; i++) {
      sim.step(0.1, { player: { x: -3, z: 2, crouching: true }, props: [prop] });
    }
    return sim.getSnapshot();
  };

  const snapA = runScenario();
  const snapB = runScenario();
  assert.deepEqual(snapA, snapB);

  const roundTripped = JSON.parse(JSON.stringify(snapA));
  assert.deepEqual(roundTripped, snapA);
  assert.ok(Math.abs(snapA.boss.x) <= ROOM_W / 2);
  assert.ok(Math.abs(snapA.boss.z) <= ROOM_D / 2);
  assert.equal(snapA.level.id, 3);
  assert.equal(snapA.level.roomId, 'bar');
});

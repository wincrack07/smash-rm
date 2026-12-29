import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BOSS_STATES, DRONE_STATES } from '../src/gameplay/bossMode.js';
import {
  COOP_PHASES,
  CoopShiftSimulation,
  SHOP_INTERMISSION_MS,
} from '../src/gameplay/coopShiftMode.js';
import { getLevelConfig } from '../src/gameplay/levels.js';

function makeDesk(overrides = {}) {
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
    halfExtents: { x: 1.0, y: 0.4, z: 0.5 },
    ...overrides,
  };
}

function makePlayer(id, overrides = {}) {
  return {
    id,
    operator: 'volt',
    x: 0,
    z: 0,
    hp: 100,
    leftAt: null,
    ...overrides,
  };
}

test('coopShiftMode has zero Three.js or Babylon.js imports and no external URLs', () => {
  const src = readFileSync(new URL('../src/gameplay/coopShiftMode.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]three['"]/.test(src));
  assert.ok(!/from\s+['"]@babylonjs/.test(src));
  assert.ok(!/babylon/i.test(src));
  assert.ok(!/https?:\/\//i.test(src));
});

test('quota scales deterministically with 1, 2, and 4 players', () => {
  const baseQuota = getLevelConfig(1).cashQuota;
  const expected = (count) => Math.round((baseQuota * (1 + Math.max(0, count - 1) * 0.35)) / 100) * 100;

  for (const count of [1, 2, 4]) {
    const sim = new CoopShiftSimulation();
    const players = Array.from({ length: count }, (_, i) => makePlayer(`p${i + 1}`));
    const start = sim.startDay(1, { seed: 'SCALE', players, props: [] });
    assert.equal(start.cashQuota, expected(count));
    assert.equal(sim.cashQuota, expected(count));
    assert.equal(start.roomId, 'real_office');
  }
});

test('multi-player boss detection spots second unhidden player while pretend-to-work hides player near desk', () => {
  const sim = new CoopShiftSimulation();
  const desk = makeDesk({ id: 10, position: { x: -1.5, y: 0, z: 0 } });
  const p1 = makePlayer('p1', { x: -1.5, z: 0.9 }); // right next to desk
  const p2 = makePlayer('p2', { x: 2.0, z: 0.0 }); // open area, unhidden

  sim.startDay(1, { seed: 'STEALTH', players: [p1, p2], props: [desk] });

  // Place boss facing +X / toward p2 while keeping p1 hidden near desk.
  sim.bossSim.boss.state = BOSS_STATES.PATROL;
  sim.bossSim.boss.x = 0;
  sim.bossSim.boss.z = 0;
  sim.bossSim.boss.facingRad = 0; // looking toward +X (p2)

  // Pretending near desk should hide p1 when boss faces p1.
  sim.setPlayerFlag('p1', { pretending: true, position: { x: p1.x, z: p1.z } }, [desk]);
  assert.equal(sim.playerFlags.p1.canPretend, true);
  assert.equal(sim.playerFlags.p1.pretending, true);

  sim.bossSim.boss.facingRad = Math.PI; // looking toward -X (p1)
  const hiddenEvents = sim.step(0.1, {
    players: [p1, { ...p2, x: 5.5, z: 5.0 }], // p2 out of cone behind boss
    props: [desk],
    destroyedValue: 0,
  });
  assert.equal(sim.bossSim.strikes, 0);
  assert.ok(!hiddenEvents.some((e) => e.type === 'playerSpotted'));

  // Now p1 stays pretending as primary (closer to boss), while unhidden p2 walks into cone.
  sim.bossSim.boss.facingRad = 0; // looking toward +X (p2)
  const spotEvents = sim.step(0.1, {
    players: [p1, p2],
    props: [desk],
    destroyedValue: 0,
  });
  assert.equal(sim.bossSim.strikes, 1);
  assert.equal(sim.bossSim.boss.state, BOSS_STATES.CHASING);
  assert.ok(spotEvents.some((e) => e.type === 'playerSpotted'));
});

test('repair drone restores a broken prop and rivet melee interrupts with 2x stun duration', () => {
  const sim = new CoopShiftSimulation();
  const brokenProp = makeDesk({ id: 42, value: 600, hp: 0, maxHp: 90, destroyed: true, position: { x: 0, y: 0, z: 0 } });
  const rivetPlayer = makePlayer('p_rivet', { operator: 'rivet', x: 0, z: 1.0 });

  sim.startDay(2, { seed: 'DRONE', players: [rivetPlayer], props: [brokenProp] });
  assert.equal(sim.roomId, 'office');
  assert.equal(sim.bossSim.maxStrikes, 4); // 3 base + 1 rivet

  // Dispatch drone right next to the broken prop and let rivet interrupt it.
  const drone = sim.bossSim.dispatchRepairDrone('periodic', { force: true });
  assert.ok(drone);
  drone.x = 0.2;
  drone.z = 0.2;
  drone.targetPropId = brokenProp.id;

  const baseStun = sim.bossSim.droneStunSec;
  const swingEvents = sim.registerSwing({
    playerId: 'p_rivet',
    operatorId: 'rivet',
    weaponId: 'bat',
    position: { x: rivetPlayer.x, z: rivetPlayer.z },
    dir: { x: 0, z: -1 },
    props: [brokenProp],
  });
  assert.equal(drone.state, DRONE_STATES.STUNNED);
  assert.equal(drone.stunTimer, baseStun * 2);
  assert.equal(sim.bossSim.droneStunSec, baseStun); // restored cleanly after swing
  assert.ok(swingEvents.some((e) => e.type === 'droneInterrupted' && e.droneId === drone.id));

  // Wait out the stun and let drone repair the prop.
  drone.stunTimer = 0;
  drone.state = DRONE_STATES.REPAIRING;
  drone.x = 0;
  drone.z = 0;
  drone.repairProgress = 0.99;

  const repairEvents = sim.step(0.5, {
    players: [rivetPlayer],
    props: [brokenProp],
    destroyedValue: 1000,
  });
  assert.equal(brokenProp.destroyed, false);
  assert.equal(brokenProp.hp, brokenProp.maxHp);
  assert.equal(sim.cashEarned, 400);
  assert.ok(repairEvents.some((e) => e.type === 'propRepaired' && e.propId === brokenProp.id));
});

test('quota triggers escape alarm, extraction enters shop, buying quiet_boots and union_shield upgrades Day 2', () => {
  const sim = new CoopShiftSimulation();
  const p1 = makePlayer('p1', { operator: 'volt', x: 0, z: 0 });
  const p2 = makePlayer('p2', { operator: 'volt', x: 0.5, z: 0 });

  sim.startDay(1, { seed: 'FULLRUN', players: [p1, p2], props: [] });
  assert.equal(sim.phase, COOP_PHASES.PLAYING);

  // Reach quota to trigger escape alarm.
  const quotaEvents = sim.step(0.1, {
    players: [p1, p2],
    props: [],
    destroyedValue: sim.cashQuota + 500,
    now: 1000,
  });
  assert.equal(sim.phase, COOP_PHASES.ESCAPE);
  assert.ok(quotaEvents.some((e) => e.type === 'escapeStarted'));

  // Move both players into the exit zone.
  const exit = sim.getPublicSnapshot().exitPos;
  const ex1 = { ...p1, x: exit.x, z: exit.z };
  const ex2 = { ...p2, x: exit.x, z: exit.z };
  let shopEvents = [];
  for (let i = 0; i < 20 && sim.phase === COOP_PHASES.ESCAPE; i++) {
    shopEvents = sim.step(0.25, {
      players: [ex1, ex2],
      props: [],
      destroyedValue: sim.cashQuota + 500,
      now: 2000 + i * 250,
    });
  }
  assert.equal(sim.phase, COOP_PHASES.SHOP);
  assert.ok(shopEvents.some((e) => e.type === 'dayCompleted'));
  assert.ok(sim.teamWallet > 0);
  assert.equal(sim.dayHistory.length, 1);
  assert.ok(sim.shopEndsAt > 2000 && sim.shopEndsAt <= 2000 + 20 * 250 + SHOP_INTERMISSION_MS);

  // Buy quiet_boots and union_shield using earned wallet (ensure sufficient wallet for test).
  const boots = sim.buyTeamUpgrade('quiet_boots');
  assert.equal(boots.ok, true);
  assert.ok(sim.ownedUpgrades.includes('quiet_boots'));

  const shield = sim.buyTeamUpgrade('union_shield');
  assert.equal(shield.ok, true);
  assert.ok(sim.ownedUpgrades.includes('union_shield'));

  // Check noise reduction vs baseline simulation without quiet_boots.
  const baseline = new CoopShiftSimulation();
  baseline.startDay(2, { seed: 'NOISECHK', players: [p1], props: [] });
  sim.startDay(2, { seed: 'NOISECHK', players: [p1], props: [] });

  assert.equal(sim.roomId, 'office');
  assert.equal(sim.bossSim.maxStrikes, 4); // 3 base + 1 union_shield

  baseline.registerSwing({ playerId: 'p1', operatorId: 'volt', weaponId: 'sledge', position: { x: 0, z: 0 } });
  sim.registerSwing({ playerId: 'p1', operatorId: 'volt', weaponId: 'sledge', position: { x: 0, z: 0 } });
  assert.ok(sim.bossSim.noiseLevel < baseline.bossSim.noiseLevel);
});

test('three strikes fire the squad and escape timeout fails with escape_timeout', () => {
  // 3-strike fail
  const fireSim = new CoopShiftSimulation();
  const p = makePlayer('p1', { x: 2.0, z: 0 });
  fireSim.startDay(1, { seed: 'FIRED', players: [p], props: [] });

  for (let i = 0; i < 3; i++) {
    fireSim.bossSim.boss.state = BOSS_STATES.PATROL;
    fireSim.bossSim.boss.x = 0;
    fireSim.bossSim.boss.z = 0;
    fireSim.bossSim.boss.facingRad = 0;
    fireSim.bossSim.boss.strikeCooldown = 0;
    fireSim.step(0.1, { players: [p], props: [], destroyedValue: 0 });
  }
  assert.equal(fireSim.phase, COOP_PHASES.ENDED);
  assert.equal(fireSim.failReason, 'fired');
  assert.equal(fireSim.passed, false);

  // Escape timeout fail
  const escSim = new CoopShiftSimulation();
  const farPlayer = makePlayer('p1', { x: -5, z: -5 });
  escSim.startDay(1, { seed: 'TIMEOUT', players: [farPlayer], props: [] });

  escSim.step(0.1, { players: [farPlayer], props: [], destroyedValue: escSim.cashQuota });
  assert.equal(escSim.phase, COOP_PHASES.ESCAPE);

  const escapeDuration = escSim.getPublicSnapshot().escapeRemainingSec || 60;
  let lastEvents = [];
  for (let t = 0; t < escapeDuration + 5 && escSim.phase === COOP_PHASES.ESCAPE; t += 1) {
    lastEvents = escSim.step(1, { players: [farPlayer], props: [], destroyedValue: escSim.cashQuota });
  }
  assert.equal(escSim.phase, COOP_PHASES.ENDED);
  assert.equal(escSim.failReason, 'escape_timeout');
  assert.equal(escSim.passed, false);
  assert.ok(lastEvents.some((e) => e.type === 'shiftFailed' && e.reason === 'escape_timeout'));
});

test('serialize and deserialize preserve day, wallet, upgrades, boss, drones, and escape state', () => {
  const sim = new CoopShiftSimulation();
  const p1 = makePlayer('p1', { operator: 'rivet', x: 1.5, z: 2.0 });
  sim.teamWallet = 3500;
  sim.ownedUpgrades = ['quiet_boots'];
  sim.startDay(3, { seed: 'CKPT', players: [p1], props: [] });

  // Advance into escape phase with an active repair drone and boss noise.
  sim.bossSim.noiseLevel = 55;
  const drone = sim.bossSim.dispatchRepairDrone('alert', { force: true });
  drone.x = 2.5;
  drone.z = -1.0;
  drone.state = DRONE_STATES.STUNNED;
  drone.stunTimer = 2.25;
  sim.bossSim.boss.state = BOSS_STATES.INVESTIGATING;
  sim.bossSim.boss.investigationTarget = { x: 2.0, z: -1.5 };
  sim.bossSim.boss.x = 1.2;
  sim.bossSim.boss.z = -0.8;

  sim.step(0.1, { players: [p1], props: [], destroyedValue: sim.cashQuota, now: 5000 });
  assert.equal(sim.phase, COOP_PHASES.ESCAPE);

  const rawJson = JSON.stringify(sim.serialize());
  const restored = CoopShiftSimulation.deserialize(JSON.parse(rawJson));

  assert.equal(restored.day, 3);
  assert.equal(restored.roomId, 'bar');
  assert.equal(restored.phase, COOP_PHASES.ESCAPE);
  assert.equal(restored.teamWallet, 3500);
  assert.deepEqual(restored.ownedUpgrades, ['quiet_boots']);
  assert.equal(restored.bossSim.boss.state, BOSS_STATES.INVESTIGATING);
  assert.deepEqual(restored.bossSim.boss.investigationTarget, { x: 2.0, z: -1.5 });
  assert.equal(restored.bossSim.repairDrones.length, 1);
  assert.equal(restored.bossSim.repairDrones[0].state, DRONE_STATES.STUNNED);
  assert.equal(restored.bossSim.repairDrones[0].stunTimer, sim.bossSim.repairDrones[0].stunTimer);
  assert.equal(restored.bossSim.repairDrones[0].stunTimer, 2.15);
  assert.equal(restored.cameraSystem !== null, true);

  const snapBefore = sim.getPublicSnapshot(5000);
  const snapAfter = restored.getPublicSnapshot(5000);
  assert.equal(snapAfter.escapeRemainingSec, snapBefore.escapeRemainingSec);
  assert.deepEqual(snapAfter.exitPos, snapBefore.exitPos);
  assert.equal(snapAfter.exitRadius, snapBefore.exitRadius);
  assert.equal(snapAfter.cashEarned, snapBefore.cashEarned);
  assert.equal(snapAfter.cashQuota, snapBefore.cashQuota);
});

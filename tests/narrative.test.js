import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ROOM_W, ROOM_D } from '../src/rooms/dimensions.js';
import { ROOM_IDS } from '../src/gameplay/levels.js';
import {
  STORY_STORAGE_KEY,
  STORY_CHAPTERS,
  getStoryChapter,
  assignLoreUsbCarrier,
  MischiefTracker,
  IntercomEngine,
  EscapePhaseController,
  evaluateStoryEnding,
  loadStoryState,
  saveStoryState,
  recordStoryProgress,
} from '../src/gameplay/narrative.js';
import {
  SHOP_UPGRADES,
  OPERATOR_PROFILES,
  getOperatorProfile,
  combineModifiers,
  canBuyUpgrade,
  buyUpgrade,
} from '../src/gameplay/shopUpgrades.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => { map.set(key, String(val)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('narrative.js and shopUpgrades.js are engine-agnostic with no external URLs or forbidden words', () => {
  const files = [
    '../src/gameplay/narrative.js',
    '../src/gameplay/shopUpgrades.js',
  ];
  const engineImportRe = new RegExp(`(from\\s+['"]|import\\s*\\(\\s*['"]|require\\s*\\(\\s*['"])(three|@bab${'ylonjs'}|bab${'ylonjs'})`, 'i');
  const wordRe = new RegExp(`bab${'ylon'}`, 'i');
  const urlRe = /https?:\/\//i;
  const bannedRe = new RegExp(`(${'jul' + 'io'}|${'in' + 'vu'})`, 'i');

  for (const rel of files) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(!engineImportRe.test(src), `${rel} must not import a rendering engine`);
    assert.ok(!wordRe.test(src), `${rel} must not mention restricted engine word`);
    assert.ok(!urlRe.test(src), `${rel} must not contain external URLs`);
    assert.ok(!bannedRe.test(src), `${rel} must not contain restricted identifiers`);
  }
});

test('STORY_CHAPTERS covers days 1-5 and getStoryChapter generates deterministic Elite 6+ metadata', () => {
  assert.equal(STORY_CHAPTERS.length, 5);
  assert.ok(Object.isFrozen(STORY_CHAPTERS));

  const expectedRooms = ['real_office', 'office', 'bar', 'arcade', 'chaos'];
  const expectedChannels = [
    '#urgente-prod',
    '#direccion-privado',
    '#vip-lounge',
    '#cultura-corp',
    '#auditoria-secreta',
  ];

  for (let i = 0; i < 5; i++) {
    const ch = getStoryChapter(i + 1);
    assert.equal(ch.levelId, i + 1);
    assert.equal(ch.dayIndex, i + 1);
    assert.equal(ch.roomId, expectedRooms[i]);
    assert.equal(ch.channel, expectedChannels[i]);
    assert.ok(ch.dayTagEs && ch.dayTagEn);
    assert.ok(ch.floorLabelEs && ch.floorLabelEn);
    assert.ok(ch.headlineEs && ch.headlineEn);
    assert.ok(ch.slackThread.length >= 3 && ch.slackThread.length <= 4);
    for (const msg of ch.slackThread) {
      assert.ok(msg.sender && msg.role && msg.textEs && msg.textEn && msg.time);
    }
    assert.equal(ch.loreUsb.id, `usb_${i + 1}`);
    assert.ok(ch.loreUsb.titleEs && ch.loreUsb.titleEn);
    assert.ok(ch.loreUsb.snippetEs && ch.loreUsb.snippetEn);
    assert.ok(ch.loreUsb.preferredPropTypes.length > 0);
    assert.equal(ch.mischiefTasks.length, 3);
    assert.equal(ch.escapeConfig.enabled, true);
    assert.equal(ch.escapeConfig.alarmOnQuota, i + 1 >= 2);
    assert.equal(ch.escapeConfig.durationSec, 32);
    assert.equal(ch.escapeConfig.exitRadius, 1.85);
    assert.ok(ch.escapeConfig.exitPos.x >= -ROOM_W / 2 && ch.escapeConfig.exitPos.x <= ROOM_W / 2);
    assert.ok(ch.escapeConfig.exitPos.z >= -ROOM_D / 2 && ch.escapeConfig.exitPos.z <= ROOM_D / 2);
  }

  // Elite 6+
  const e6a = getStoryChapter(6);
  const e6b = getStoryChapter(6);
  const e7 = getStoryChapter(7);
  assert.deepEqual(e6a, e6b);
  assert.equal(e6a.levelId, 6);
  assert.equal(e6a.roomId, ROOM_IDS[5 % ROOM_IDS.length]);
  assert.equal(e6a.loreUsb.id, 'usb_elite_6');
  assert.equal(e6a.escapeConfig.alarmOnQuota, true);
  assert.equal(e6a.mischiefTasks.length, 3);
  assert.equal(e7.roomId, ROOM_IDS[6 % ROOM_IDS.length]);
  assert.equal(e7.loreUsb.id, 'usb_elite_7');
});

test('assignLoreUsbCarrier is deterministic and skips explosive, trap, and destroyed props', () => {
  const makeProps = () => [
    { id: 'bomb', type: 'grafana_tv', explosive: true, destroyed: false },
    { id: 'trap1', type: 'macbook_pro', isTrap: true, destroyed: false },
    { id: 'trap2', type: 'dev_monitor_real', modifier: 'trap', destroyed: false },
    { id: 'gone', type: 'pc_tower', destroyed: true },
    { id: 'pref1', type: 'grafana_tv', destroyed: false },
    { id: 'pref2', type: 'macbook_pro', destroyed: false },
    { id: 'other', type: 'coffee_mug', destroyed: false },
  ];

  const aProps = makeProps();
  const bProps = makeProps();
  const resA = assignLoreUsbCarrier(aProps, 1, 'SEED-X');
  const resB = assignLoreUsbCarrier(bProps, 1, 'SEED-X');

  assert.equal(resA.carrierPropId, resB.carrierPropId);
  assert.equal(resA.usb.id, 'usb_1');
  assert.ok(['pref1', 'pref2'].includes(resA.carrierPropId));

  const marked = aProps.filter((p) => p.hasLoreUsb);
  assert.equal(marked.length, 1);
  assert.equal(marked[0].id, resA.carrierPropId);
  assert.equal(marked[0].hasLoreUsb, 'usb_1');

  // Fallback when no preferred props are eligible
  const fallbackProps = [
    { id: 'bomb', type: 'grafana_tv', explosive: true, destroyed: false },
    { id: 'mug', type: 'coffee_mug', destroyed: false },
  ];
  const fb = assignLoreUsbCarrier(fallbackProps, 1, 'FALLBACK');
  assert.equal(fb.carrierPropId, 'mug');
  assert.equal(fallbackProps[1].hasLoreUsb, 'usb_1');

  // Empty / ineligible pool returns null carrierPropId
  const none = assignLoreUsbCarrier(
    [{ id: 'x', type: 'grafana_tv', explosive: true, destroyed: false }],
    1,
    'EMPTY',
  );
  assert.equal(none.carrierPropId, null);
  assert.equal(none.usb.id, 'usb_1');
});

test('MischiefTracker deduplicates prop IDs and tracks types, materials, armored, and events', () => {
  const tasks = [
    { id: 't_type', type: 'prop_types', types: ['office_printer', 'pc_tower'], target: 2, labelEs: 'Tech ES', labelEn: 'Tech EN' },
    { id: 't_mat', type: 'material', material: 'glass', target: 2, labelEs: 'Cristal ES', labelEn: 'Glass EN' },
    { id: 't_arm', type: 'break_armored', target: 1, labelEs: 'Blindaje ES', labelEn: 'Armor EN' },
    { id: 't_pretend', type: 'pretend_work', target: 1, labelEs: 'Fingir ES', labelEn: 'Pretend EN' },
    { id: 't_drone', type: 'stun_drone', target: 1, labelEs: 'Dron ES', labelEn: 'Drone EN' },
    { id: 't_cam', type: 'disable_camera', target: 1, labelEs: 'Cam ES', labelEn: 'Cam EN' },
    { id: 't_fury', type: 'activate_fury', target: 1, labelEs: 'Furia ES', labelEn: 'Fury EN' },
    { id: 't_co2', type: 'trigger_explosion', target: 1, labelEs: 'CO2 ES', labelEn: 'CO2 EN' },
    { id: 't_usb', type: 'collect_usb', target: 1, labelEs: 'USB ES', labelEn: 'USB EN' },
  ];

  const tracker = new MischiefTracker(tasks);
  tracker.recordPropDestroyed({ id: 'p1', type: 'office_printer', material: 'metal' });
  // Duplicate prop ID must be ignored
  tracker.recordPropDestroyed({ id: 'p1', type: 'office_printer', material: 'glass', armored: true });
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_type').current, 1);
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_mat').current, 0);
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_arm').current, 0);

  tracker.recordPropDestroyed({ id: 'p2', type: 'pc_tower', material: 'glass' }, { wasArmored: true });
  tracker.recordPropDestroyed({ id: 'p3', type: 'ceramic_vase', material: 'glass' });
  assert.equal(tracker.getTasks('en').find((t) => t.id === 't_type').completed, true);
  assert.equal(tracker.getTasks('en').find((t) => t.id === 't_type').label, 'Tech EN');
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_mat').completed, true);
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_mat').label, 'Cristal ES');
  assert.equal(tracker.getTasks('es').find((t) => t.id === 't_arm').completed, true);

  tracker.recordEvent('pretend_work');
  tracker.recordEvent('stun_drone');
  tracker.recordEvent('disable_camera');
  tracker.recordEvent('activate_fury');
  tracker.recordEvent('trigger_explosion');
  tracker.recordEvent('collect_usb');
  tracker.recordEvent('unknown_event', 5);

  assert.equal(tracker.getCompletedIds().length, tasks.length);
});

test('IntercomEngine supports all categories, cooldown suppression, high-priority bypass, and reset', () => {
  const categories = [
    'levelStart',
    'printerBreak',
    'trapBreak',
    'priorityBreak',
    'pretendWork',
    'fury',
    'cameraDisabled',
    'cameraAlert',
    'droneStunned',
    'bossEntering',
    'bossCaught',
    'usbFound',
    'alarmEscape',
    'co2Blast',
    'escapeSuccess',
  ];

  const validTones = new Set(['info', 'warn', 'alert', 'success']);
  const engine = new IntercomEngine({ minCooldownSec: 3.2 });

  for (const cat of categories) {
    engine.reset();
    const es = engine.trigger(cat, { lang: 'es', elapsed: 0, stressName: 'Director X' });
    assert.ok(es, `missing es entry for ${cat}`);
    assert.equal(es.category, cat);
    assert.ok(es.sender && es.channel && es.text);
    assert.ok(validTones.has(es.tone));

    const en = engine.trigger(cat, { lang: 'en', elapsed: 10, stressName: 'Director X' });
    assert.ok(en, `missing en entry for ${cat}`);
    assert.notEqual(es.text, en.text);
  }

  engine.reset();
  const first = engine.trigger('printerBreak', { lang: 'es', elapsed: 1.0 });
  assert.ok(first);
  // Suppressed inside cooldown
  assert.equal(engine.trigger('fury', { lang: 'es', elapsed: 2.5 }), null);
  // High-priority bypasses cooldown
  const hp = engine.trigger('trapBreak', { lang: 'en', elapsed: 2.6, stressName: 'Mr. Vice' });
  assert.ok(hp);
  assert.equal(hp.category, 'trapBreak');
  assert.equal(hp.tone, 'alert');
  // Force also bypasses cooldown
  assert.ok(engine.trigger('co2Blast', { lang: 'en', elapsed: 2.7, force: true }));
  // Allowed once cooldown elapses
  assert.ok(engine.trigger('priorityBreak', { lang: 'es', elapsed: 6.5 }));
  // Unknown category returns null
  assert.equal(engine.trigger('doesNotExist', { elapsed: 20 }), null);
  // Reset clears cooldown
  engine.reset();
  assert.ok(engine.trigger('printerBreak', { lang: 'es', elapsed: 0.2 }));
});

test('EscapePhaseController handles solo win, coop extraction, timeout failure, and serialize/deserialize', () => {
  // Solo extraction win + bonus cash
  const solo = new EscapePhaseController({ durationSec: 32, mode: 'solo', exitPos: { x: 0, z: 4.9 }, exitRadius: 1.85 });
  assert.equal(solo.triggerAlarm(10), true);
  assert.equal(solo.triggerAlarm(12), false);
  const miss = solo.step(2, [{ id: 'p1', x: 0, z: 0, alive: true }]);
  assert.equal(miss, null);
  assert.equal(solo.getSnapshot({ x: 0, z: 0 }).exitDist, 4.9);

  const win = solo.step(0, [{ id: 'p1', x: 0.5, z: 5.0, alive: true }]);
  assert.deepEqual(win, {
    type: 'escapeSuccess',
    bonusCash: Math.round(30 * 45),
    extractedIds: ['p1'],
  });
  assert.equal(solo.completed, true);
  assert.equal(solo.active, false);

  // Coop extraction requires all alive players until timer hits 0
  const coop = new EscapePhaseController({ durationSec: 10, mode: 'coop', exitPos: { x: 0, z: 4.9 }, exitRadius: 1.85 });
  coop.triggerAlarm(0);
  const partial = coop.step(2, [
    { id: 'a', x: 0, z: 4.9, alive: true },
    { id: 'b', x: 0, z: 0, alive: true },
  ]);
  assert.equal(partial, null);
  const coopWin = coop.step(1, [
    { id: 'a', x: 0, z: 4.9, alive: true },
    { id: 'b', x: 0.2, z: 4.8, alive: true },
    { id: 'c', x: -5, z: -5, alive: false },
  ]);
  assert.equal(coopWin.type, 'escapeSuccess');
  assert.equal(coopWin.bonusCash, Math.round(7 * 45));
  assert.deepEqual(coopWin.extractedIds, ['a', 'b']);

  // Coop timeout with 1 player inside still extracts
  const coopClutch = new EscapePhaseController({ durationSec: 4, mode: 'coop', exitPos: { x: 0, z: 4.9 }, exitRadius: 1.85 });
  coopClutch.triggerAlarm(0);
  const clutchEv = coopClutch.step(5, [
    { id: 'a', x: 0, z: 4.9, alive: true },
    { id: 'b', x: 4, z: -4, alive: true },
  ]);
  assert.equal(clutchEv.type, 'escapeSuccess');
  assert.deepEqual(clutchEv.extractedIds, ['a']);

  // Serialize / deserialize mid-countdown then timeout
  const orig = new EscapePhaseController({ durationSec: 12, mode: 'solo', alarmOnQuota: true });
  orig.triggerAlarm(5);
  orig.step(7, [{ id: 'solo', x: -4, z: -4, alive: true }]);
  const restored = EscapePhaseController.deserialize(orig.serialize());
  assert.equal(restored.active, true);
  assert.equal(restored.remainingSec, 5);
  const timeoutEv = restored.step(6, [{ id: 'solo', x: -4, z: -4, alive: true }]);
  assert.deepEqual(timeoutEv, { type: 'escapeTimeout', reason: 'escape_timeout' });
  assert.equal(restored.timedOut, true);
  assert.equal(restored.active, false);
});

test('evaluateStoryEnding resolves fired, day_clear, resignation, and whistleblower endings', () => {
  const firedTimeout = evaluateStoryEnding({ passed: false, reason: 'escape_timeout', levelId: 3 });
  const firedQuota = evaluateStoryEnding({ passed: false, reason: 'quota_missed', levelId: 2 });
  const firedGeneric = evaluateStoryEnding({ passed: false, reason: 'fired', levelId: 1 });
  assert.equal(firedTimeout.id, 'fired');
  assert.equal(firedQuota.id, 'fired');
  assert.equal(firedGeneric.id, 'fired');
  assert.notEqual(firedTimeout.bodyEn, firedQuota.bodyEn);
  assert.notEqual(firedQuota.bodyEn, firedGeneric.bodyEn);

  const dayClear = evaluateStoryEnding({ passed: true, levelId: 3, collectedUsbs: ['usb_1', 'usb_2', 'usb_3'] });
  assert.equal(dayClear.id, 'day_clear');

  const resignation = evaluateStoryEnding({
    passed: true,
    levelId: 5,
    collectedUsbs: ['usb_1', 'usb_2', 'usb_3', 'usb_4', 'usb_4'],
  });
  assert.equal(resignation.id, 'resignation');

  const whistleblower = evaluateStoryEnding({
    passed: true,
    levelId: 5,
    collectedUsbs: ['usb_1', 'usb_2', 'usb_3', 'usb_4', 'usb_5'],
  });
  assert.equal(whistleblower.id, 'whistleblower');
  assert.ok(whistleblower.titleEs.includes('Filtración Total'));
});

test('loadStoryState, saveStoryState, and recordStoryProgress handle missing and throwing storage safely', () => {
  // Missing storage
  const def = loadStoryState(null);
  assert.deepEqual(def, {
    wallet: 0,
    ownedUpgrades: [],
    collectedUsbs: [],
    unlockedEndings: [],
    completedMischief: [],
    lastDayPlayed: 1,
  });
  assert.equal(saveStoryState(def, null), false);

  // Throwing storage
  const badStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota'); },
  };
  assert.deepEqual(loadStoryState(badStorage), def);
  assert.equal(saveStoryState(def, badStorage), false);

  // Working mock storage + immutable progress updates
  const mem = createMemoryStorage();
  const updated = recordStoryProgress(def, {
    walletDelta: 1600,
    upgradeId: 'quiet_boots',
    collectedUsbs: ['usb_1', 'usb_1'],
    endingId: 'day_clear',
    completedMischief: ['m1_monitors', 'm1_usb'],
    levelId: 2,
  });
  assert.equal(def.wallet, 0);
  assert.equal(updated.wallet, 1600);
  assert.deepEqual(updated.ownedUpgrades, ['quiet_boots']);
  assert.deepEqual(updated.collectedUsbs, ['usb_1']);
  assert.deepEqual(updated.unlockedEndings, ['day_clear']);
  assert.deepEqual(updated.completedMischief, ['m1_monitors', 'm1_usb']);
  assert.equal(updated.lastDayPlayed, 2);

  assert.equal(saveStoryState(updated, mem), true);
  assert.ok(mem.getItem(STORY_STORAGE_KEY));
  assert.deepEqual(loadStoryState(mem), updated);
});

test('SHOP_UPGRADES, OPERATOR_PROFILES, buying flow, and combineModifiers stack accurately', () => {
  assert.equal(SHOP_UPGRADES.length, 6);
  const expectedCosts = {
    quiet_boots: 1200,
    camera_jammer: 1500,
    espresso_shot: 1400,
    union_shield: 2200,
    sonic_decoy: 1300,
    demo_gloves: 1800,
  };
  for (const upg of SHOP_UPGRADES) {
    assert.equal(upg.cost, expectedCosts[upg.id]);
    assert.ok(upg.icon && upg.nameEs && upg.nameEn && upg.descEs && upg.descEn);
  }

  for (const id of ['volt', 'glitch', 'blaze', 'luna', 'echo', 'rivet']) {
    const prof = getOperatorProfile(id);
    assert.equal(prof.id, id);
    assert.ok(OPERATOR_PROFILES[id]);
    assert.ok(prof.roleEs && prof.roleEn && prof.bioEs && prof.bioEn);
    assert.ok(prof.passiveNameEs && prof.passiveNameEn && prof.passiveDescEs && prof.passiveDescEn);
  }
  assert.equal(getOperatorProfile('unknown_op').id, 'volt');
  assert.equal(getOperatorProfile('toString').id, 'volt');

  // Buying flow
  assert.equal(canBuyUpgrade(1199, [], 'quiet_boots'), false);
  assert.equal(canBuyUpgrade(1200, [], 'quiet_boots'), true);
  assert.equal(canBuyUpgrade(5000, ['quiet_boots'], 'quiet_boots'), false);
  assert.equal(canBuyUpgrade(5000, [], 'missing_upgrade'), false);

  const failMissing = buyUpgrade(3000, [], 'missing_upgrade');
  assert.equal(failMissing.ok, false);
  assert.equal(failMissing.reason, 'not_found');

  const failFunds = buyUpgrade(1000, [], 'espresso_shot');
  assert.equal(failFunds.ok, false);
  assert.equal(failFunds.reason, 'insufficient_funds');

  const buy1 = buyUpgrade(4000, [], 'espresso_shot');
  assert.equal(buy1.ok, true);
  assert.equal(buy1.wallet, 2600);
  assert.deepEqual(buy1.ownedUpgrades, ['espresso_shot']);

  const failDup = buyUpgrade(buy1.wallet, buy1.ownedUpgrades, 'espresso_shot');
  assert.equal(failDup.ok, false);
  assert.equal(failDup.reason, 'already_owned');

  // Stacking: passives + multiple upgrades
  const voltCombo = combineModifiers('volt', ['espresso_shot', 'demo_gloves', 'union_shield', 'espresso_shot']);
  assert.equal(voltCombo.speedMult, Number((1.14 * 1.2).toFixed(6)));
  assert.equal(voltCombo.throwSpeedMult, 1.22);
  assert.equal(voltCombo.chargeRateMult, 1.25);
  assert.equal(voltCombo.armorDamageMult, 1.4);
  assert.equal(voltCombo.reachBonus, 0.35);
  assert.equal(voltCombo.extraStrikes, 1);

  const glitchCombo = combineModifiers('glitch', ['camera_jammer']);
  assert.equal(glitchCombo.cameraDetectMult, Number((2.0 * 1.7).toFixed(6)));
  assert.equal(glitchCombo.cameraDisableReach, 24);
  assert.equal(glitchCombo.cameraOneShot, true);

  const blazeCombo = combineModifiers('blaze', ['demo_gloves']);
  assert.equal(blazeCombo.armorBreakNoCharge, true);
  assert.equal(blazeCombo.armorDamageMult, Number((1.35 * 1.4).toFixed(6)));
  assert.equal(blazeCombo.explosionRadiusMult, 1.25);

  const rivetCombo = combineModifiers('rivet', ['union_shield', 'sonic_decoy']);
  assert.equal(rivetCombo.droneStunMult, 2.0);
  assert.equal(rivetCombo.extraStrikes, 2);
  assert.equal(rivetCombo.lureDurationMult, 2.0);
  assert.equal(rivetCombo.lureIntensityBonus, 18);

  const echoCombo = combineModifiers('echo', []);
  assert.equal(echoCombo.bossRadar, true);
  assert.equal(echoCombo.cameraRadar, true);

  // Passives disabled leaves only upgrade effects
  const noPassive = combineModifiers('blaze', ['quiet_boots'], { passivesEnabled: false });
  assert.equal(noPassive.armorBreakNoCharge, false);
  assert.equal(noPassive.armorDamageMult, 1);
  assert.equal(noPassive.explosionRadiusMult, 1);
  assert.equal(noPassive.noiseMult, 0.65);
});

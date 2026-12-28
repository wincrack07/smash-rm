import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DUEL_BONUSES,
  OFFICE_RANKS,
  PRESTIGE_BASE_POINTS,
  PRESTIGE_STEP,
  UNLOCK_CATALOG,
  XP_MULTIPLIERS,
  calculateChaosXP,
  createLocalProfile,
  deserializeProfile,
  formatRankName,
  generateRecoveryCode,
  getNewlyUnlocked,
  getNextUnlock,
  getRankForPoints,
  getUnlockedRewards,
  isValidRecoveryCode,
  normalizeRecoveryCode,
  sanitizeNickname,
  serializeProfile,
} from '../src/progression/globalProfile.js';
import {
  GlobalLeaderboardDO,
  SCORE_LIMITS,
  routeLeaderboardRequest,
} from '../worker/leaderboard.js';

// In-memory mock of Cloudflare Durable Object state.storage.
function createMockState() {
  const map = new Map();
  const storage = {
    async get(key) {
      if (Array.isArray(key)) {
        const out = new Map();
        for (const k of key) {
          if (map.has(k)) out.set(k, structuredClone(map.get(k)));
        }
        return out;
      }
      return map.has(key) ? structuredClone(map.get(key)) : undefined;
    },
    async put(key, value) {
      if (typeof key === 'object' && key !== null) {
        for (const [k, v] of Object.entries(key)) {
          map.set(k, structuredClone(v));
        }
        return;
      }
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      if (Array.isArray(key)) {
        let count = 0;
        for (const k of key) if (map.delete(k)) count++;
        return count;
      }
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
  };
  return { storage, _map: map };
}

function makeRequest(path, method = 'GET', body = undefined) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  return new Request(`https://smashroom.dev${path}`, init);
}

async function callDO(durableObject, path, method = 'GET', body = undefined) {
  const res = await durableObject.fetch(makeRequest(path, method, body));
  const data = await res.json();
  return { status: res.status, data };
}

test('calculateChaosXP computes solo, daily, coop, duel points and stacked multipliers', () => {
  // Solo base + level completion bonus
  const solo = calculateChaosXP({ mode: 'solo', score: 4000, level: 3, completed: true });
  assert.equal(solo.basePoints, 1000);
  assert.equal(solo.bonusPoints, 300);
  assert.equal(solo.multiplier, 1);
  assert.equal(solo.totalPoints, 1300);

  // Stacked multipliers: stealth (1.5x) * S-rank (1.3x) * Night mode (1.2x) = 2.34x
  const stacked = calculateChaosXP({
    mode: 'solo',
    score: 4000,
    level: 2,
    completed: true,
    detections: 0,
    grade: 'S',
    nightMode: true,
  });
  const expectedMult = Math.round(
    XP_MULTIPLIERS.stealth * XP_MULTIPLIERS.sRank * XP_MULTIPLIERS.nightMode * 1000,
  ) / 1000;
  assert.equal(stacked.multiplier, expectedMult);
  assert.equal(stacked.multiplier, 2.34);
  assert.equal(stacked.appliedMultipliers.length, 3);
  assert.equal(stacked.totalPoints, Math.round((1000 + 200) * 2.34));

  // Daily challenge bonus
  const daily = calculateChaosXP({ mode: 'daily', score: 10000, completed: true, sRank: true });
  assert.equal(daily.basePoints, 3000);
  assert.equal(daily.bonusPoints, 300);
  assert.equal(daily.multiplier, 1.3);
  assert.equal(daily.totalPoints, Math.round(3300 * 1.3));

  // Co-op clear + stealth
  const coop = calculateChaosXP({ mode: 'coop', score: 8000, completed: true, stealth: true });
  assert.equal(coop.basePoints, 2000);
  assert.equal(coop.bonusPoints, 250);
  assert.equal(coop.multiplier, 1.5);
  assert.equal(coop.totalPoints, Math.round(2250 * 1.5));

  // Duel KO + win bonus
  const duel = calculateChaosXP({ mode: 'duel', score: 2000, kos: 5, won: true, nightMode: true });
  assert.equal(duel.basePoints, 300);
  assert.equal(duel.bonusPoints, 5 * DUEL_BONUSES.perKo + DUEL_BONUSES.win);
  assert.equal(duel.multiplier, 1.2);
  assert.equal(duel.totalPoints, Math.round((300 + 1150) * 1.2));
});

test('office rank ladder progresses through all bilingual tiers and prestige', () => {
  const expectedEs = [
    'Pasante',
    'Rebelde de Cubículo',
    'Terror de RRHH',
    'Pesadilla del Jefe',
    'Leyenda del Caos',
  ];
  assert.deepEqual(OFFICE_RANKS.map((r) => r.nameEs), expectedEs);

  const intern = getRankForPoints(0);
  assert.equal(intern.id, 'intern');
  assert.equal(formatRankName(intern, 'es'), 'Pasante');
  assert.equal(formatRankName(intern, 'en'), 'Intern');
  assert.equal(intern.progress, 0);
  assert.equal(intern.pointsToNext, 1500);

  const halfway = getRankForPoints(750);
  assert.equal(halfway.id, 'intern');
  assert.equal(halfway.progress, 0.5);

  const rebel = getRankForPoints(1500);
  assert.equal(rebel.id, 'cubicle_rebel');
  assert.equal(rebel.isPrestige, false);

  const legend = getRankForPoints(PRESTIGE_BASE_POINTS);
  assert.equal(legend.id, 'chaos_legend');
  assert.equal(legend.prestige, 0);
  assert.equal(legend.nextPoints, PRESTIGE_BASE_POINTS + PRESTIGE_STEP);

  const prestige1 = getRankForPoints(PRESTIGE_BASE_POINTS + PRESTIGE_STEP);
  assert.equal(prestige1.isPrestige, true);
  assert.equal(prestige1.prestige, 1);
  assert.ok(prestige1.nameEs.includes('Prestigio I'));
  assert.ok(prestige1.nameEn.includes('Prestige I'));

  const prestige3 = getRankForPoints(PRESTIGE_BASE_POINTS + PRESTIGE_STEP * 3 + 7500);
  assert.equal(prestige3.prestige, 3);
  assert.ok(prestige3.nameEs.includes('Prestigio III'));
  assert.equal(prestige3.progress, 0.5);
});

test('cosmetic & elite unlocks catalog returns accurate unlock sets and diffs', () => {
  assert.equal(getUnlockedRewards(0).length, 0);
  assert.ok(getNextUnlock(0).requiredPoints > 0);

  const categories = new Set(UNLOCK_CATALOG.map((item) => item.category));
  assert.ok(categories.has('weapon_skin'));
  assert.ok(categories.has('impact_style'));
  assert.ok(categories.has('title'));
  assert.ok(categories.has('elite_level'));

  const eliteLevels = UNLOCK_CATALOG.filter((i) => i.category === 'elite_level').map((i) => i.level);
  assert.ok(eliteLevels.includes(6) && eliteLevels.includes(7) && eliteLevels.includes(8));

  const diff = getNewlyUnlocked(1000, 5500);
  assert.deepEqual(
    diff.map((d) => d.id),
    ['skin_bat_neon_lime', 'impact_confetti_burst', 'skin_crowbar_hazard'],
  );
  assert.deepEqual(getNewlyUnlocked(5500, 5500), []);
  assert.deepEqual(getNewlyUnlocked(5500, 2000), []);

  const maxPoints = UNLOCK_CATALOG[UNLOCK_CATALOG.length - 1].requiredPoints;
  assert.equal(getUnlockedRewards(maxPoints).length, UNLOCK_CATALOG.length);
  assert.equal(getNextUnlock(maxPoints), null);
});

test('recovery code generation, normalization, nickname sanitization, and profile serialization', () => {
  const code = generateRecoveryCode();
  assert.match(code, /^SMASH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(isValidRecoveryCode(code), true);

  const stripped = code.replace(/^SMASH-/, '').replace(/-/g, '').toLowerCase();
  assert.equal(normalizeRecoveryCode(`  smash ${stripped.slice(0, 4)} ${stripped.slice(4)} `), code);
  assert.equal(normalizeRecoveryCode(stripped), code);
  assert.equal(isValidRecoveryCode('SMASH-0000-1111'), false); // ambiguous 0 and 1
  assert.equal(isValidRecoveryCode('SMASH-IIII-OOOO'), false); // ambiguous I and O
  assert.equal(isValidRecoveryCode('BAD'), false);

  assert.equal(sanitizeNickname('  <b>Boss   Slayer</b>\n\t '), 'bBoss Slayer/b');
  assert.equal(sanitizeNickname('   '), 'Smash Agent');
  assert.equal(sanitizeNickname('A'.repeat(40)).length, 20);

  const local = createLocalProfile({ nickname: 'Lunes Destroyer', totalPoints: 3200, character: 'blaze' });
  const serialized = serializeProfile(local);
  const restored = deserializeProfile(serialized);
  assert.equal(restored.profileId, local.profileId);
  assert.equal(restored.recoveryCode, local.recoveryCode);
  assert.equal(restored.totalPoints, 3200);
  assert.equal(restored.rank.id, 'cubicle_rebel');
  assert.ok(restored.unlocks.some((u) => u.id === 'impact_confetti_burst'));
  assert.equal(deserializeProfile('{not-json'), null);
});

test('Durable Object registers, updates, and recovers profiles across restarts', async () => {
  const state = createMockState();
  const do1 = new GlobalLeaderboardDO(state, {});

  const reg = await callDO(do1, '/api/profile/register', 'POST', {
    nickname: '  Jefe   Loco  ',
    character: 'luna',
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.nickname, 'Jefe Loco');
  assert.equal(reg.data.character, 'luna');
  assert.equal(reg.data.totalPoints, 0);
  assert.equal(reg.data.rank.id, 'intern');
  assert.equal(isValidRecoveryCode(reg.data.recoveryCode), true);

  // Update existing profile
  const updated = await callDO(do1, '/api/profile/register', 'POST', {
    profileId: reg.data.profileId,
    nickname: 'Terror Nuevo',
    character: 'echo',
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.profileId, reg.data.profileId);
  assert.equal(updated.data.recoveryCode, reg.data.recoveryCode);
  assert.equal(updated.data.nickname, 'Terror Nuevo');
  assert.equal(updated.data.character, 'echo');

  // Simulate DO cold restart with the same underlying storage
  const do2 = new GlobalLeaderboardDO(state, {});
  const messyCode = reg.data.recoveryCode.toLowerCase().replace(/-/g, ' ');
  const recovered = await callDO(do2, '/api/profile/recover', 'POST', { recoveryCode: messyCode });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.data.profileId, reg.data.profileId);
  assert.equal(recovered.data.nickname, 'Terror Nuevo');

  // Invalid and unknown recovery codes
  const bad = await callDO(do2, '/api/profile/recover', 'POST', { recoveryCode: 'INVALID' });
  assert.equal(bad.status, 400);
  const missing = await callDO(do2, '/api/profile/recover', 'POST', { recoveryCode: 'SMASH-AAAA-AAAA' });
  assert.equal(missing.status, 404);
});

test('score submission validates inputs, applies anti-cheat caps, and tracks unlocks', async () => {
  const state = createMockState();
  const lb = new GlobalLeaderboardDO(state, {});

  const { data: player } = await callDO(lb, '/api/profile/register', 'POST', {
    nickname: 'Speedrunner',
    character: 'volt',
  });

  // Validation errors
  assert.equal((await callDO(lb, '/api/scores', 'POST', { profileId: 'missing', mode: 'solo', score: 100 })).status, 404);
  assert.equal((await callDO(lb, '/api/scores', 'POST', { profileId: player.profileId, mode: 'badmode', score: 100 })).status, 400);
  assert.equal((await callDO(lb, '/api/scores', 'POST', { profileId: player.profileId, mode: 'solo', score: -50 })).status, 400);
  assert.equal((await callDO(lb, '/api/scores', 'POST', { profileId: player.profileId, mode: 'duel', score: 500, kos: -1 })).status, 400);

  // Legitimate stealth + S-rank solo run that crosses multiple unlocks
  const run1 = await callDO(lb, '/api/scores', 'POST', {
    profileId: player.profileId,
    mode: 'solo',
    score: 8000,
    level: 2,
    completed: true,
    detections: 0,
    grade: 'S',
  });
  assert.equal(run1.status, 200);
  assert.equal(run1.data.capped, false);
  // (8000 * 0.25 + 200) * (1.5 * 1.3) = 2200 * 1.95 = 4290
  assert.equal(run1.data.pointsEarned, 4290);
  assert.equal(run1.data.totalPoints, 4290);
  assert.equal(run1.data.rank.id, 'cubicle_rebel');
  assert.equal(run1.data.leaderboardRank, 1);
  assert.deepEqual(
    run1.data.newlyUnlocked.map((u) => u.id),
    ['title_intern_menace', 'skin_bat_neon_lime', 'impact_confetti_burst'],
  );

  // Anti-cheat sanity cap on absurdly large submission
  const cheated = await callDO(lb, '/api/scores', 'POST', {
    profileId: player.profileId,
    mode: 'solo',
    score: 999999999,
    level: 999,
    completed: true,
    stealth: true,
    sRank: true,
    nightMode: true,
  });
  assert.equal(cheated.status, 200);
  assert.equal(cheated.data.capped, true);
  assert.equal(cheated.data.pointsEarned, SCORE_LIMITS.maxPointsPerRun);
  assert.equal(cheated.data.totalPoints, 4290 + SCORE_LIMITS.maxPointsPerRun);
});

test('leaderboards sort global, daily, coop, and duel boards with pagination', async () => {
  const state = createMockState();
  const lb = new GlobalLeaderboardDO(state, {});

  const p1 = (await callDO(lb, '/api/profile/register', 'POST', { nickname: 'Alice', character: 'volt' })).data;
  const p2 = (await callDO(lb, '/api/profile/register', 'POST', { nickname: 'Bruno', character: 'blaze' })).data;
  const p3 = (await callDO(lb, '/api/profile/register', 'POST', { nickname: 'Carla', character: 'glitch' })).data;

  // Daily submissions on 2026-12-28 (and verify lower score doesn't overwrite daily best)
  await callDO(lb, '/api/scores', 'POST', { profileId: p1.profileId, mode: 'daily', score: 12000, completed: true, date: '2026-12-28' });
  await callDO(lb, '/api/scores', 'POST', { profileId: p1.profileId, mode: 'daily', score: 4000, completed: false, date: '2026-12-28' });
  await callDO(lb, '/api/scores', 'POST', { profileId: p2.profileId, mode: 'daily', score: 18500, completed: true, date: '2026-12-28' });
  await callDO(lb, '/api/scores', 'POST', { profileId: p3.profileId, mode: 'daily', score: 9000, completed: true, date: '2026-12-29' });

  // Co-op submissions
  await callDO(lb, '/api/scores', 'POST', { profileId: p1.profileId, mode: 'coop', score: 6000, completed: true });
  await callDO(lb, '/api/scores', 'POST', { profileId: p3.profileId, mode: 'coop', score: 14000, completed: true, stealth: true });

  // Duel submissions
  await callDO(lb, '/api/scores', 'POST', { profileId: p2.profileId, mode: 'duel', score: 3000, kos: 5, won: true });
  await callDO(lb, '/api/scores', 'POST', { profileId: p3.profileId, mode: 'duel', score: 2500, kos: 2, won: false });

  // Daily board for 2026-12-28
  const daily28 = await callDO(lb, '/api/leaderboard?board=daily&date=2026-12-28&limit=10');
  assert.equal(daily28.status, 200);
  assert.equal(daily28.data.date, '2026-12-28');
  assert.equal(daily28.data.total, 2);
  assert.deepEqual(daily28.data.entries.map((e) => [e.position, e.nickname, e.score]), [
    [1, 'Bruno', 18500],
    [2, 'Alice', 12000],
  ]);

  // Daily board for 2026-12-29
  const daily29 = await callDO(lb, '/api/leaderboard?board=daily&date=2026-12-29');
  assert.equal(daily29.data.total, 1);
  assert.equal(daily29.data.entries[0].nickname, 'Carla');

  // Co-op board
  const coop = await callDO(lb, '/api/leaderboard?board=coop');
  assert.equal(coop.data.total, 2);
  assert.deepEqual(coop.data.entries.map((e) => e.nickname), ['Carla', 'Alice']);
  assert.equal(coop.data.entries[0].clears, 1);

  // Duel board
  const duel = await callDO(lb, '/api/leaderboard?board=duel');
  assert.equal(duel.data.total, 2);
  assert.deepEqual(duel.data.entries.map((e) => e.nickname), ['Bruno', 'Carla']);
  assert.equal(duel.data.entries[0].wins, 1);
  assert.equal(duel.data.entries[0].kos, 5);

  // Global board + pagination (limit & offset)
  const globalAll = await callDO(lb, '/api/leaderboard?board=global&limit=50');
  assert.equal(globalAll.data.total, 3);
  assert.ok(globalAll.data.entries[0].score >= globalAll.data.entries[1].score);
  assert.ok(globalAll.data.entries[1].score >= globalAll.data.entries[2].score);
  assert.ok(globalAll.data.entries[0].rank.nameEs);

  const page2 = await callDO(lb, '/api/leaderboard?board=global&limit=1&offset=1');
  assert.equal(page2.data.total, 3);
  assert.equal(page2.data.entries.length, 1);
  assert.equal(page2.data.entries[0].position, 2);
  assert.equal(page2.data.entries[0].profileId, globalAll.data.entries[1].profileId);

  // Invalid board & date
  assert.equal((await callDO(lb, '/api/leaderboard?board=unknown')).status, 400);
  assert.equal((await callDO(lb, '/api/leaderboard?board=daily&date=not-a-date')).status, 400);
});

test('routeLeaderboardRequest forwards leaderboard routes and ignores unrelated paths', async () => {
  const state = createMockState();
  const instance = new GlobalLeaderboardDO(state, {});
  const env = {
    GLOBAL_LEADERBOARD: {
      idFromName(name) { return `id:${name}`; },
      get() { return instance; },
    },
  };

  // Unrelated path returns null so worker/index.js can handle it normally.
  const ignored = await routeLeaderboardRequest(makeRequest('/api/rooms', 'POST', {}), env);
  assert.equal(ignored, null);

  // Leaderboard route forwards cleanly to the DO stub.
  const res = await routeLeaderboardRequest(
    makeRequest('/api/profile/register', 'POST', { nickname: 'Router Test' }),
    env,
  );
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.nickname, 'Router Test');

  // Also supports ctx.exports.GlobalLeaderboardDO.getByName pattern
  const ctxRes = await routeLeaderboardRequest(
    makeRequest('/api/leaderboard?board=global'),
    {},
    { exports: { GlobalLeaderboardDO: { getByName: () => instance } } },
  );
  assert.equal(ctxRes.status, 200);
  const lbBody = await ctxRes.json();
  assert.equal(lbBody.total, 1);

  // Missing binding returns 503
  const unavailable = await routeLeaderboardRequest(makeRequest('/api/leaderboard'), {}, {});
  assert.equal(unavailable.status, 503);
});

// Self-contained Cloudflare Durable Object for SMASH.RM Global Profiles
// and Leaderboards (global, daily, coop, duel).
// Engine-agnostic and compatible with standard Cloudflare Durable Objects
// (state.storage) as well as in-memory mock storage for Node.js tests.

import {
  VALID_MODES,
  calculateChaosXP,
  generateRecoveryCode,
  getNewlyUnlocked,
  getRankForPoints,
  getUnlockedRewards,
  normalizeRecoveryCode,
  sanitizeNickname,
} from '../src/progression/globalProfile.js';

export const LEADERBOARD_BOARDS = Object.freeze(['global', 'daily', 'coop', 'duel']);

// Anti-cheat sanity caps per single run/match submission.
export const SCORE_LIMITS = Object.freeze({
  solo: 150000,
  campaign: 150000,
  daily: 120000,
  coop: 200000,
  duel: 80000,
  infiltrator: 120000,
  coop_shift: 220000,
  maxKos: 25,
  maxLevel: 20,
  maxPointsPerRun: 50000,
  maxBodyBytes: 4096,
});

const PROFILE_PREFIX = 'profile:';
const RECOVERY_PREFIX = 'recovery:';
const DAILY_PREFIX = 'daily:';
const SUMMARY_KEY = 'board:summary';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function todayUTC(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

function sanitizeCharacter(value, fallback = 'volt') {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  return cleaned || fallback;
}

function sanitizeProfileId(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function defaultStats() {
  return {
    soloRuns: 0,
    soloBest: 0,
    dailyRuns: 0,
    dailyBest: 0,
    coopRuns: 0,
    coopClears: 0,
    coopBest: 0,
    coopPoints: 0,
    duelMatches: 0,
    duelWins: 0,
    duelKos: 0,
    duelPoints: 0,
  };
}

function publicProfile(profile) {
  return {
    profileId: profile.profileId,
    nickname: profile.nickname,
    character: profile.character,
    recoveryCode: profile.recoveryCode,
    totalPoints: profile.totalPoints,
    rank: getRankForPoints(profile.totalPoints),
    unlocks: getUnlockedRewards(profile.totalPoints),
    stats: { ...profile.stats },
  };
}

function toSummary(profile) {
  return {
    profileId: profile.profileId,
    nickname: profile.nickname,
    character: profile.character,
    totalPoints: profile.totalPoints,
    coopPoints: profile.stats.coopPoints,
    coopBest: profile.stats.coopBest,
    coopClears: profile.stats.coopClears,
    duelPoints: profile.stats.duelPoints,
    duelWins: profile.stats.duelWins,
    duelKos: profile.stats.duelKos,
    updatedAt: profile.updatedAt,
  };
}

function compareEntries(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt - b.updatedAt;
  return a.profileId.localeCompare(b.profileId);
}

async function readJsonBody(request) {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > SCORE_LIMITS.maxBodyBytes) return { error: 'payload_too_large', status: 413 };
  try {
    const text = await request.text();
    if (text.length > SCORE_LIMITS.maxBodyBytes) return { error: 'payload_too_large', status: 413 };
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { error: 'invalid_json', status: 400 };
    }
    return { data };
  } catch {
    return { error: 'invalid_json', status: 400 };
  }
}

export class GlobalLeaderboardDO {
  constructor(state, env) {
    this.state = state;
    this.storage = state.storage;
    this.env = env;
    this.summaryCache = null;
  }

  async loadSummary() {
    if (this.summaryCache) return this.summaryCache;
    const saved = await this.storage.get(SUMMARY_KEY);
    this.summaryCache = saved && typeof saved === 'object' ? saved : {};
    return this.summaryCache;
  }

  async saveSummary(summary) {
    this.summaryCache = summary;
    await this.storage.put(SUMMARY_KEY, summary);
  }

  async allocateRecoveryCode() {
    for (let i = 0; i < 8; i++) {
      const code = generateRecoveryCode();
      const existing = await this.storage.get(RECOVERY_PREFIX + code);
      if (!existing) return code;
    }
    throw new Error('recovery_code_exhausted');
  }

  async fetch(request) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/profile/register' && request.method === 'POST') {
      return this.handleRegister(request);
    }
    if (pathname === '/api/profile/recover' && request.method === 'POST') {
      return this.handleRecover(request);
    }
    if (pathname === '/api/scores' && request.method === 'POST') {
      return this.handleSubmitScore(request);
    }
    if (pathname === '/api/leaderboard' && request.method === 'GET') {
      return this.handleGetLeaderboard(url);
    }

    return json({ error: 'not_found' }, 404);
  }

  async handleRegister(request) {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);
    const body = parsed.data;
    const now = Date.now();

    const requestedId = sanitizeProfileId(body.profileId);
    if (requestedId) {
      const existing = await this.storage.get(PROFILE_PREFIX + requestedId);
      if (existing) {
        if (typeof body.nickname === 'string') {
          existing.nickname = sanitizeNickname(body.nickname, existing.nickname);
        }
        if (typeof body.character === 'string') {
          existing.character = sanitizeCharacter(body.character, existing.character);
        }
        existing.updatedAt = now;
        await this.storage.put(PROFILE_PREFIX + existing.profileId, existing);

        const summary = await this.loadSummary();
        summary[existing.profileId] = toSummary(existing);
        await this.saveSummary(summary);

        return json(publicProfile(existing), 200);
      }
    }

    const profileId = requestedId || crypto.randomUUID();
    const recoveryCode = await this.allocateRecoveryCode();
    const profile = {
      profileId,
      nickname: sanitizeNickname(body.nickname),
      character: sanitizeCharacter(body.character, 'volt'),
      recoveryCode,
      totalPoints: 0,
      stats: defaultStats(),
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.put(PROFILE_PREFIX + profileId, profile);
    await this.storage.put(RECOVERY_PREFIX + recoveryCode, profileId);

    const summary = await this.loadSummary();
    summary[profileId] = toSummary(profile);
    await this.saveSummary(summary);

    return json(publicProfile(profile), 201);
  }

  async handleRecover(request) {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);

    const normalized = normalizeRecoveryCode(parsed.data.recoveryCode);
    if (!normalized) return json({ error: 'invalid_recovery_code' }, 400);

    const profileId = await this.storage.get(RECOVERY_PREFIX + normalized);
    if (!profileId) return json({ error: 'profile_not_found' }, 404);

    const profile = await this.storage.get(PROFILE_PREFIX + profileId);
    if (!profile) return json({ error: 'profile_not_found' }, 404);

    return json(publicProfile(profile), 200);
  }

  async handleSubmitScore(request) {
    const parsed = await readJsonBody(request);
    if (parsed.error) return json({ error: parsed.error }, parsed.status);
    const body = parsed.data;

    const profileId = sanitizeProfileId(body.profileId);
    if (!profileId) return json({ error: 'invalid_profile_id' }, 400);

    const mode = typeof body.mode === 'string' ? body.mode.toLowerCase() : '';
    if (!VALID_MODES.includes(mode)) return json({ error: 'invalid_mode' }, 400);

    if (typeof body.score !== 'number' || !Number.isFinite(body.score) || body.score < 0) {
      return json({ error: 'invalid_score' }, 400);
    }

    if (body.kos !== undefined && (typeof body.kos !== 'number' || !Number.isFinite(body.kos) || body.kos < 0)) {
      return json({ error: 'invalid_kos' }, 400);
    }

    if (body.durationMs !== undefined &&
        (typeof body.durationMs !== 'number' || !Number.isFinite(body.durationMs) || body.durationMs < 0)) {
      return json({ error: 'invalid_duration' }, 400);
    }

    if (body.date !== undefined && (typeof body.date !== 'string' || !DATE_RE.test(body.date))) {
      return json({ error: 'invalid_date' }, 400);
    }

    const profile = await this.storage.get(PROFILE_PREFIX + profileId);
    if (!profile) return json({ error: 'profile_not_found' }, 404);

    // Apply anti-cheat sanity caps.
    const maxScore = SCORE_LIMITS[mode];
    const cappedScore = Math.min(Math.floor(body.score), maxScore);
    const cappedKos = body.kos !== undefined ? Math.min(Math.floor(body.kos), SCORE_LIMITS.maxKos) : 0;
    const cappedLevel = body.level !== undefined
      ? Math.max(1, Math.min(Math.floor(Number(body.level) || 1), SCORE_LIMITS.maxLevel))
      : 1;

    let capped = cappedScore < body.score
      || (body.kos !== undefined && cappedKos < body.kos)
      || (body.level !== undefined && cappedLevel < Number(body.level));

    const breakdown = calculateChaosXP({
      mode,
      score: cappedScore,
      level: cappedLevel,
      completed: Boolean(body.completed),
      stealth: body.stealth === true,
      detections: typeof body.detections === 'number' ? body.detections : undefined,
      grade: body.grade,
      sRank: body.sRank === true,
      nightMode: body.nightMode === true,
      kos: cappedKos,
      won: Boolean(body.won),
    });

    let pointsEarned = breakdown.totalPoints;
    if (pointsEarned > SCORE_LIMITS.maxPointsPerRun) {
      pointsEarned = SCORE_LIMITS.maxPointsPerRun;
      capped = true;
    }

    const now = Date.now();
    const prevPoints = profile.totalPoints;
    const nextPoints = prevPoints + pointsEarned;

    if (typeof body.character === 'string') {
      profile.character = sanitizeCharacter(body.character, profile.character);
    }

    profile.totalPoints = nextPoints;
    profile.updatedAt = now;

    if (mode === 'solo' || mode === 'campaign') {
      profile.stats.soloRuns += 1;
      profile.stats.soloBest = Math.max(profile.stats.soloBest, cappedScore);
    } else if (mode === 'daily') {
      profile.stats.dailyRuns += 1;
      profile.stats.dailyBest = Math.max(profile.stats.dailyBest, cappedScore);
      const dateKey = body.date || todayUTC(now);
      const dailyBoard = (await this.storage.get(DAILY_PREFIX + dateKey)) || {};
      const prevDaily = dailyBoard[profileId];
      if (!prevDaily || cappedScore > prevDaily.score) {
        dailyBoard[profileId] = {
          profileId,
          nickname: profile.nickname,
          character: profile.character,
          score: cappedScore,
          pointsEarned,
          totalPoints: nextPoints,
          updatedAt: now,
        };
      } else {
        dailyBoard[profileId] = {
          ...prevDaily,
          nickname: profile.nickname,
          character: profile.character,
          totalPoints: nextPoints,
        };
      }
      await this.storage.put(DAILY_PREFIX + dateKey, dailyBoard);
    } else if (mode === 'coop' || mode === 'coop_shift') {
      profile.stats.coopRuns += 1;
      if (body.completed) profile.stats.coopClears += 1;
      profile.stats.coopBest = Math.max(profile.stats.coopBest, cappedScore);
      profile.stats.coopPoints += pointsEarned;
    } else if (mode === 'duel') {
      profile.stats.duelMatches += 1;
      if (body.won) profile.stats.duelWins += 1;
      profile.stats.duelKos += cappedKos;
      profile.stats.duelPoints += pointsEarned;
    }

    await this.storage.put(PROFILE_PREFIX + profileId, profile);

    const summary = await this.loadSummary();
    summary[profileId] = toSummary(profile);
    await this.saveSummary(summary);

    const globalSorted = Object.values(summary)
      .map((item) => ({
        profileId: item.profileId,
        score: item.totalPoints,
        totalPoints: item.totalPoints,
        updatedAt: item.updatedAt,
      }))
      .sort(compareEntries);
    const leaderboardRank = globalSorted.findIndex((item) => item.profileId === profileId) + 1;

    return json({
      pointsEarned,
      totalPoints: nextPoints,
      rank: getRankForPoints(nextPoints),
      newlyUnlocked: getNewlyUnlocked(prevPoints, nextPoints),
      leaderboardRank,
      capped,
      breakdown: { ...breakdown, totalPoints: pointsEarned },
    }, 200);
  }

  async handleGetLeaderboard(url) {
    const board = (url.searchParams.get('board') || 'global').toLowerCase();
    if (!LEADERBOARD_BOARDS.includes(board)) {
      return json({ error: 'invalid_board' }, 400);
    }

    const rawLimit = url.searchParams.get('limit');
    const limit = rawLimit === null
      ? 50
      : Math.max(1, Math.min(100, Math.floor(Number(rawLimit) || 50)));

    const rawOffset = url.searchParams.get('offset');
    const offset = rawOffset === null
      ? 0
      : Math.max(0, Math.floor(Number(rawOffset) || 0));

    let rows = [];
    let date = null;

    if (board === 'daily') {
      date = url.searchParams.get('date') || todayUTC();
      if (!DATE_RE.test(date)) return json({ error: 'invalid_date' }, 400);
      const dailyBoard = (await this.storage.get(DAILY_PREFIX + date)) || {};
      const summary = await this.loadSummary();
      rows = Object.values(dailyBoard).map((entry) => {
        const latest = summary[entry.profileId];
        const totalPoints = latest ? latest.totalPoints : entry.totalPoints;
        return {
          profileId: entry.profileId,
          nickname: latest ? latest.nickname : entry.nickname,
          character: latest ? latest.character : entry.character,
          score: entry.score,
          totalPoints,
          updatedAt: entry.updatedAt,
        };
      });
    } else {
      const summary = await this.loadSummary();
      const all = Object.values(summary);

      if (board === 'global') {
        rows = all.map((item) => ({
          profileId: item.profileId,
          nickname: item.nickname,
          character: item.character,
          score: item.totalPoints,
          totalPoints: item.totalPoints,
          updatedAt: item.updatedAt,
        }));
      } else if (board === 'coop') {
        rows = all
          .filter((item) => item.coopPoints > 0 || item.coopBest > 0)
          .map((item) => ({
            profileId: item.profileId,
            nickname: item.nickname,
            character: item.character,
            score: item.coopPoints,
            bestRun: item.coopBest,
            clears: item.coopClears,
            totalPoints: item.totalPoints,
            updatedAt: item.updatedAt,
          }));
      } else if (board === 'duel') {
        rows = all
          .filter((item) => item.duelPoints > 0 || item.duelWins > 0 || item.duelKos > 0)
          .map((item) => ({
            profileId: item.profileId,
            nickname: item.nickname,
            character: item.character,
            score: item.duelPoints,
            wins: item.duelWins,
            kos: item.duelKos,
            totalPoints: item.totalPoints,
            updatedAt: item.updatedAt,
          }));
      }
    }

    rows.sort(compareEntries);
    const total = rows.length;
    const entries = rows.slice(offset, offset + limit).map((row, index) => {
      const entry = {
        position: offset + index + 1,
        profileId: row.profileId,
        nickname: row.nickname,
        rank: getRankForPoints(row.totalPoints),
        character: row.character,
        score: row.score,
        totalPoints: row.totalPoints,
      };
      if (board === 'coop') {
        entry.bestRun = row.bestRun;
        entry.clears = row.clears;
      } else if (board === 'duel') {
        entry.wins = row.wins;
        entry.kos = row.kos;
      }
      return entry;
    });

    const payload = { board, total, limit, offset, entries };
    if (date) payload.date = date;
    return json(payload, 200);
  }
}

const LEADERBOARD_PATHS = new Set([
  '/api/profile/register',
  '/api/profile/recover',
  '/api/scores',
  '/api/leaderboard',
]);

/**
 * Route helper ready to be wired into worker/index.js.
 * Returns a Response for leaderboard/profile endpoints, or null if the path
 * does not belong to the leaderboard subsystem.
 */
export async function routeLeaderboardRequest(request, env, ctx, shardName = 'global') {
  const url = new URL(request.url);
  if (!LEADERBOARD_PATHS.has(url.pathname)) return null;

  let stub = null;
  if (env?.GLOBAL_LEADERBOARD) {
    const id = env.GLOBAL_LEADERBOARD.idFromName(shardName);
    stub = env.GLOBAL_LEADERBOARD.get(id);
  } else if (ctx?.exports?.GlobalLeaderboardDO) {
    stub = ctx.exports.GlobalLeaderboardDO.getByName(shardName);
  } else if (env?.LEADERBOARD) {
    const id = env.LEADERBOARD.idFromName(shardName);
    stub = env.LEADERBOARD.get(id);
  }

  if (!stub) return json({ error: 'leaderboard_unavailable' }, 503);
  return stub.fetch(request);
}

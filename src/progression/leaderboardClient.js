import {
  calculateChaosXP,
  createLocalProfile,
  deserializeProfile,
  formatRankName,
  getNewlyUnlocked,
  getNextUnlock,
  getRankForPoints,
  getUnlockedRewards,
  isValidRecoveryCode,
  normalizeRecoveryCode,
  sanitizeNickname,
  serializeProfile,
} from './globalProfile.js';

const PROFILE_STORAGE_KEY = 'smash_rm_global_profile_v1';

function canUseApi() {
  return typeof location !== 'undefined' && (location.protocol === 'http:' || location.protocol === 'https:');
}

export function loadLocalProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = deserializeProfile(raw);
      if (parsed) return parsed;
    }
  } catch {}
  const fresh = createLocalProfile({ nickname: 'Jugador' });
  saveLocalProfile(fresh);
  return fresh;
}

export function saveLocalProfile(profile) {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, serializeProfile(profile));
  } catch {}
  return profile;
}

export async function syncProfileWithServer(profile, { nickname, characterId } = {}) {
  const next = {
    ...profile,
    nickname: nickname !== undefined ? sanitizeNickname(nickname, profile.nickname || 'Jugador') : profile.nickname,
    characterId: characterId || profile.characterId || 'volt',
  };
  saveLocalProfile(next);
  if (!canUseApi()) return next;

  try {
    const res = await fetch('/api/profile/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: next.profileId,
        nickname: next.nickname,
        characterId: next.characterId,
        recoveryCode: next.recoveryCode,
      }),
    });
    if (!res.ok) return next;
    const data = await res.json();
    const merged = {
      ...next,
      profileId: data.profileId || next.profileId,
      nickname: data.nickname || next.nickname,
      recoveryCode: data.recoveryCode || next.recoveryCode,
      totalPoints: Math.max(next.totalPoints || 0, Number(data.totalPoints) || 0),
    };
    return saveLocalProfile(merged);
  } catch {
    return next;
  }
}

export async function recoverProfileFromServer(rawCode) {
  const code = normalizeRecoveryCode(rawCode);
  if (!isValidRecoveryCode(code)) {
    return { ok: false, error: 'invalid_code' };
  }
  if (!canUseApi()) {
    return { ok: false, error: 'offline' };
  }
  try {
    const res = await fetch('/api/profile/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryCode: code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || 'not_found' };
    const local = loadLocalProfile();
    const restored = saveLocalProfile({
      ...local,
      profileId: data.profileId,
      nickname: data.nickname || local.nickname,
      characterId: data.characterId || local.characterId,
      recoveryCode: data.recoveryCode || code,
      totalPoints: Number(data.totalPoints) || 0,
    });
    return { ok: true, profile: restored };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function submitRunScore(profile, run) {
  const calc = calculateChaosXP(run);
  const prevPoints = Number(profile.totalPoints) || 0;
  const localNextPoints = prevPoints + calc.totalXP;
  const localUpdated = saveLocalProfile({
    ...profile,
    totalPoints: localNextPoints,
    runsCompleted: (profile.runsCompleted || 0) + 1,
  });

  const fallbackResult = {
    profile: localUpdated,
    pointsEarned: calc.totalXP,
    totalPoints: localNextPoints,
    rank: getRankForPoints(localNextPoints),
    newlyUnlocked: getNewlyUnlocked(prevPoints, localNextPoints),
    nextUnlock: getNextUnlock(localNextPoints),
    leaderboardRank: null,
    synced: false,
  };

  if (!canUseApi()) return fallbackResult;

  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: localUpdated.profileId,
        nickname: localUpdated.nickname,
        characterId: localUpdated.characterId || 'volt',
        recoveryCode: localUpdated.recoveryCode,
        mode: run.mode || 'solo',
        destroyedValue: Math.round(run.destroyedValue || 0),
        completed: Boolean(run.completed),
        stealth: Boolean(run.stealth),
        grade: run.grade || null,
        nightMode: Boolean(run.nightMode),
        kos: Math.round(run.kos || 0),
        won: Boolean(run.won),
        date: run.date || undefined,
      }),
    });
    if (!res.ok) return fallbackResult;
    const data = await res.json();
    const totalPoints = Math.max(localNextPoints, Number(data.totalPoints) || 0);
    const syncedProfile = saveLocalProfile({
      ...localUpdated,
      profileId: data.profileId || localUpdated.profileId,
      recoveryCode: data.recoveryCode || localUpdated.recoveryCode,
      totalPoints,
    });
    return {
      profile: syncedProfile,
      pointsEarned: Number(data.pointsEarned) || calc.totalXP,
      totalPoints,
      rank: data.rank || getRankForPoints(totalPoints),
      newlyUnlocked: Array.isArray(data.newlyUnlocked) ? data.newlyUnlocked : getNewlyUnlocked(prevPoints, totalPoints),
      nextUnlock: getNextUnlock(totalPoints),
      leaderboardRank: data.leaderboardRank ?? null,
      synced: true,
    };
  } catch {
    return fallbackResult;
  }
}

export async function fetchLeaderboard(board = 'global', { date, limit = 25 } = {}) {
  if (!canUseApi()) return { entries: [], offline: true };
  try {
    const qs = new URLSearchParams({ board, limit: String(limit) });
    if (date) qs.set('date', date);
    const res = await fetch(`/api/leaderboard?${qs.toString()}`);
    if (!res.ok) return { entries: [], offline: false };
    const data = await res.json();
    return { entries: data.entries || [], total: data.total || 0, offline: false };
  } catch {
    return { entries: [], offline: true };
  }
}

export { formatRankName, getNextUnlock, getRankForPoints, getUnlockedRewards };

// Engine-agnostic Global Points (Chaos XP), Office Ranks, Cosmetic Unlocks,
// and No-Login Profile / Recovery Code utilities for SMASH.RM.

// Unambiguous 32-character alphabet (omits I, O, 0, 1) matching multiplayer codes.
export const RECOVERY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const RECOVERY_CODE_PREFIX = 'SMASH';
export const PROFILE_SCHEMA_VERSION = 1;
export const MAX_NICKNAME_LENGTH = 20;

export const VALID_MODES = Object.freeze(['solo', 'campaign', 'daily', 'coop', 'duel', 'infiltrator', 'coop_shift']);

export const XP_MULTIPLIERS = Object.freeze({
  stealth: 1.5,
  sRank: 1.3,
  nightMode: 1.2,
});

export const DUEL_BONUSES = Object.freeze({
  perKo: 150,
  win: 400,
});

export const MODE_SCORE_RATES = Object.freeze({
  solo: 0.25,
  campaign: 0.25,
  daily: 0.3,
  coop: 0.25,
  duel: 0.15,
  infiltrator: 0.2,
  coop_shift: 0.28,
});

export const MODE_COMPLETION_BONUSES = Object.freeze({
  solo: 100,
  campaign: 150,
  daily: 300,
  coop: 250,
  duel: 0,
  infiltrator: 250,
  coop_shift: 300,
});

export const OFFICE_RANKS = Object.freeze([
  Object.freeze({
    id: 'intern',
    tier: 1,
    minPoints: 0,
    nameEs: 'Pasante',
    nameEn: 'Intern',
    badge: 'ID-01',
    color: '#9ca3af',
  }),
  Object.freeze({
    id: 'cubicle_rebel',
    tier: 2,
    minPoints: 1500,
    nameEs: 'Rebelde de Cubículo',
    nameEn: 'Cubicle Rebel',
    badge: 'ID-02',
    color: '#37eaff',
  }),
  Object.freeze({
    id: 'hr_terror',
    tier: 3,
    minPoints: 5000,
    nameEs: 'Terror de RRHH',
    nameEn: 'HR Terror',
    badge: 'ID-03',
    color: '#ffda58',
  }),
  Object.freeze({
    id: 'boss_nightmare',
    tier: 4,
    minPoints: 12000,
    nameEs: 'Pesadilla del Jefe',
    nameEn: "Boss's Nightmare",
    badge: 'ID-04',
    color: '#ff835d',
  }),
  Object.freeze({
    id: 'chaos_legend',
    tier: 5,
    minPoints: 25000,
    nameEs: 'Leyenda del Caos',
    nameEn: 'Chaos Legend',
    badge: 'ID-05',
    color: '#d2ff47',
  }),
]);

export const PRESTIGE_BASE_POINTS = OFFICE_RANKS[OFFICE_RANKS.length - 1].minPoints;
export const PRESTIGE_STEP = 15000;

export const UNLOCK_CATALOG = Object.freeze([
  Object.freeze({
    id: 'title_intern_menace',
    category: 'title',
    requiredPoints: 500,
    nameEs: 'Amenaza del Pasillo',
    nameEn: 'Hallway Menace',
    descEs: 'Título de perfil desbloqueable.',
    descEn: 'Unlockable profile title.',
  }),
  Object.freeze({
    id: 'skin_bat_neon_lime',
    category: 'weapon_skin',
    weapon: 'bat',
    requiredPoints: 1500,
    nameEs: 'Bate Neón Lima',
    nameEn: 'Neon Lime Bat',
    descEs: 'Acabado fluorescente para el bate.',
    descEn: 'Fluorescent finish for the bat.',
  }),
  Object.freeze({
    id: 'impact_confetti_burst',
    category: 'impact_style',
    requiredPoints: 3000,
    nameEs: 'Explosión de Confeti',
    nameEn: 'Confetti Burst',
    descEs: 'Chispas festivas en cada golpe crítico.',
    descEn: 'Festive sparks on every critical smash.',
  }),
  Object.freeze({
    id: 'skin_crowbar_hazard',
    category: 'weapon_skin',
    weapon: 'crowbar',
    requiredPoints: 5000,
    nameEs: 'Palanca Peligro Industrial',
    nameEn: 'Hazard Stripe Crowbar',
    descEs: 'Franjas de seguridad amarillo y negro.',
    descEn: 'Yellow and black safety stripe finish.',
  }),
  Object.freeze({
    id: 'title_hr_nightmare',
    category: 'title',
    requiredPoints: 7500,
    nameEs: 'Expediente Confidencial',
    nameEn: 'HR Redacted',
    descEs: 'Título temido en toda la planta.',
    descEn: 'Feared title across the entire floor.',
  }),
  Object.freeze({
    id: 'elite_level_6',
    category: 'elite_level',
    level: 6,
    requiredPoints: 10000,
    nameEs: 'Nivel Élite 6: Sala de Servidores',
    nameEn: 'Elite Level 6: Server Room',
    descEs: 'Racks de alto voltaje y enfriamiento líquido.',
    descEn: 'High-voltage racks and liquid cooling towers.',
  }),
  Object.freeze({
    id: 'impact_glitch_shatter',
    category: 'impact_style',
    requiredPoints: 12000,
    nameEs: 'Fractura Glitch',
    nameEn: 'Glitch Shatter',
    descEs: 'Destellos digitales al demoler electrónicos.',
    descEn: 'Digital glitch bursts on electronics demolition.',
  }),
  Object.freeze({
    id: 'skin_sledge_gold',
    category: 'weapon_skin',
    weapon: 'sledge',
    requiredPoints: 16000,
    nameEs: 'Mazo Ejecutivo Dorado',
    nameEn: 'Executive Gold Sledge',
    descEs: 'Forjado con el presupuesto de bonos.',
    descEn: 'Forged from the executive bonus budget.',
  }),
  Object.freeze({
    id: 'elite_level_7',
    category: 'elite_level',
    level: 7,
    requiredPoints: 20000,
    nameEs: 'Nivel Élite 7: Penthouse del CEO',
    nameEn: 'Elite Level 7: CEO Penthouse',
    descEs: 'Cristales blindados, esculturas y vista panorámica.',
    descEn: 'Floor-to-ceiling glass, sculptures, and skyline views.',
  }),
  Object.freeze({
    id: 'skin_launcher_cyber',
    category: 'weapon_skin',
    weapon: 'launcher',
    requiredPoints: 25000,
    nameEs: 'Lanzador Overclock',
    nameEn: 'Overclock Launcher',
    descEs: 'Carcasa de carbono con núcleo reactivo.',
    descEn: 'Carbon housing with reactive core trim.',
  }),
  Object.freeze({
    id: 'impact_plasma_shock',
    category: 'impact_style',
    requiredPoints: 32000,
    nameEs: 'Onda de Choque Plasma',
    nameEn: 'Plasma Shockwave',
    descEs: 'Anillo energético al detonar cadenas.',
    descEn: 'Energy shockwave ring on chain detonations.',
  }),
  Object.freeze({
    id: 'elite_level_8',
    category: 'elite_level',
    level: 8,
    requiredPoints: 40000,
    nameEs: 'Nivel Élite 8: Bóveda Corporativa',
    nameEn: 'Elite Level 8: Corporate Vault',
    descEs: 'El desafío definitivo de demolición total.',
    descEn: 'The ultimate total-demolition challenge.',
  }),
  Object.freeze({
    id: 'title_chaos_ceo',
    category: 'title',
    requiredPoints: 55000,
    nameEs: 'CEO del Caos',
    nameEn: 'CEO of Chaos',
    descEs: 'Máxima distinción de prestigio.',
    descEn: 'Highest prestige distinction.',
  }),
]);

function clampInt(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function toRoman(num) {
  if (num <= 0) return '';
  const pairs = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let remaining = Math.floor(num);
  let out = '';
  for (const [value, symbol] of pairs) {
    while (remaining >= value) {
      out += symbol;
      remaining -= value;
    }
  }
  return out;
}

/**
 * Compute Global Points (Chaos XP) earned from a Solo Campaign run,
 * Co-op match, Duel match, or Daily Challenge.
 */
export function calculateChaosXP(run = {}) {
  const rawMode = typeof run.mode === 'string' ? run.mode.toLowerCase() : 'solo';
  const mode = VALID_MODES.includes(rawMode) ? rawMode : 'solo';
  const score = Number.isFinite(run.score) ? Math.max(0, run.score) : 0;
  const level = clampInt(run.level ?? 1, 1, 99);
  const completed = Boolean(run.completed);
  const kos = clampInt(run.kos ?? 0, 0, 999);
  const won = Boolean(run.won);

  const rate = MODE_SCORE_RATES[mode] ?? 0.25;
  const basePoints = Math.round(score * rate);

  let bonusPoints = 0;
  if (mode === 'duel') {
    bonusPoints += kos * DUEL_BONUSES.perKo;
    if (won) bonusPoints += DUEL_BONUSES.win;
  } else if (completed) {
    const completionBase = MODE_COMPLETION_BONUSES[mode] ?? 0;
    bonusPoints += mode === 'solo' || mode === 'campaign'
      ? completionBase * level
      : completionBase;
  }

  const appliedMultipliers = [];
  let multiplier = 1;

  const isStealth = run.stealth === true || run.detections === 0;
  if (isStealth) {
    multiplier *= XP_MULTIPLIERS.stealth;
    appliedMultipliers.push({
      id: 'stealth',
      value: XP_MULTIPLIERS.stealth,
      labelEs: 'Sigilo (0 detecciones)',
      labelEn: 'Stealth (0 detections)',
    });
  }

  const grade = typeof run.grade === 'string'
    ? run.grade.trim().toUpperCase()
    : (typeof run.rank === 'string' ? run.rank.trim().toUpperCase() : '');
  const isSRank = run.sRank === true || grade === 'S';
  if (isSRank) {
    multiplier *= XP_MULTIPLIERS.sRank;
    appliedMultipliers.push({
      id: 'sRank',
      value: XP_MULTIPLIERS.sRank,
      labelEs: 'Rango S',
      labelEn: 'S-Rank',
    });
  }

  if (run.nightMode === true) {
    multiplier *= XP_MULTIPLIERS.nightMode;
    appliedMultipliers.push({
      id: 'nightMode',
      value: XP_MULTIPLIERS.nightMode,
      labelEs: 'Modo Noche',
      labelEn: 'Night Mode',
    });
  }

  multiplier = Math.round(multiplier * 1000) / 1000;
  const subtotal = basePoints + bonusPoints;
  const totalPoints = Math.round(subtotal * multiplier);

  return {
    mode,
    basePoints,
    bonusPoints,
    subtotal,
    multiplier,
    appliedMultipliers,
    totalPoints,
  };
}

export const calculateGlobalPoints = calculateChaosXP;

/**
 * Resolve the Office Rank (including Prestige tiers) and progress metrics
 * for a given cumulative Global Points total.
 */
export function getRankForPoints(totalPoints = 0) {
  const points = clampInt(totalPoints, 0);

  if (points >= PRESTIGE_BASE_POINTS + PRESTIGE_STEP) {
    const legend = OFFICE_RANKS[OFFICE_RANKS.length - 1];
    const prestige = Math.floor((points - PRESTIGE_BASE_POINTS) / PRESTIGE_STEP);
    const minPoints = PRESTIGE_BASE_POINTS + prestige * PRESTIGE_STEP;
    const nextPoints = minPoints + PRESTIGE_STEP;
    const pointsIntoRank = points - minPoints;
    const roman = toRoman(prestige);

    return {
      id: `prestige_${prestige}`,
      tier: legend.tier + prestige,
      prestige,
      isPrestige: true,
      nameEs: `${legend.nameEs} · Prestigio ${roman}`,
      nameEn: `${legend.nameEn} · Prestige ${roman}`,
      badge: `P-${roman}`,
      color: '#ff91c8',
      minPoints,
      nextPoints,
      pointsIntoRank,
      pointsToNext: nextPoints - points,
      progress: Math.round((pointsIntoRank / PRESTIGE_STEP) * 10000) / 10000,
    };
  }

  let currentIndex = 0;
  for (let i = 0; i < OFFICE_RANKS.length; i++) {
    if (points >= OFFICE_RANKS[i].minPoints) currentIndex = i;
  }

  const current = OFFICE_RANKS[currentIndex];
  const nextThreshold = currentIndex < OFFICE_RANKS.length - 1
    ? OFFICE_RANKS[currentIndex + 1].minPoints
    : PRESTIGE_BASE_POINTS + PRESTIGE_STEP;
  const span = Math.max(1, nextThreshold - current.minPoints);
  const pointsIntoRank = points - current.minPoints;

  return {
    id: current.id,
    tier: current.tier,
    prestige: 0,
    isPrestige: false,
    nameEs: current.nameEs,
    nameEn: current.nameEn,
    badge: current.badge,
    color: current.color,
    minPoints: current.minPoints,
    nextPoints: nextThreshold,
    pointsIntoRank,
    pointsToNext: Math.max(0, nextThreshold - points),
    progress: Math.round((pointsIntoRank / span) * 10000) / 10000,
  };
}

export function formatRankName(rank, lang = 'es') {
  if (!rank) return '';
  return lang === 'en' ? rank.nameEn : rank.nameEs;
}

/**
 * Return all cosmetic & elite rewards unlocked at or below totalPoints.
 */
export function getUnlockedRewards(totalPoints = 0) {
  const points = clampInt(totalPoints, 0);
  return UNLOCK_CATALOG.filter((item) => item.requiredPoints <= points);
}

/**
 * Return rewards newly unlocked when advancing from prevPoints to nextPoints.
 */
export function getNewlyUnlocked(prevPoints = 0, nextPoints = 0) {
  const prev = clampInt(prevPoints, 0);
  const next = clampInt(nextPoints, 0);
  if (next <= prev) return [];
  return UNLOCK_CATALOG.filter(
    (item) => item.requiredPoints > prev && item.requiredPoints <= next,
  );
}

/**
 * Return the next locked reward above totalPoints, or null if all are unlocked.
 */
export function getNextUnlock(totalPoints = 0) {
  const points = clampInt(totalPoints, 0);
  return UNLOCK_CATALOG.find((item) => item.requiredPoints > points) ?? null;
}

/**
 * Generate a short human-friendly recovery code: SMASH-XXXX-XXXX.
 */
export function generateRecoveryCode(getBytes) {
  let bytes;
  if (typeof getBytes === 'function') {
    bytes = getBytes(8);
  } else {
    bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
  }
  const chars = Array.from(bytes, (b) => RECOVERY_CODE_CHARS[b % RECOVERY_CODE_CHARS.length]);
  return `${RECOVERY_CODE_PREFIX}-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

/**
 * Normalize a user-entered recovery code into canonical SMASH-XXXX-XXXX form.
 * Returns null if the input cannot be normalized to a valid code.
 */
export function normalizeRecoveryCode(value) {
  if (typeof value !== 'string') return null;
  const cleaned = value.toUpperCase().replace(/[\s_-]+/g, '');
  const body = cleaned.startsWith(RECOVERY_CODE_PREFIX)
    ? cleaned.slice(RECOVERY_CODE_PREFIX.length)
    : cleaned;
  if (body.length !== 8) return null;
  for (const ch of body) {
    if (!RECOVERY_CODE_CHARS.includes(ch)) return null;
  }
  return `${RECOVERY_CODE_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}`;
}

/**
 * Validate whether a string is a valid SMASH-XXXX-XXXX recovery code.
 */
export function isValidRecoveryCode(value) {
  return normalizeRecoveryCode(value) !== null;
}

/**
 * Sanitize player nicknames: strip control characters and angle brackets,
 * normalize whitespace, and enforce length limits.
 */
export function sanitizeNickname(value, fallback = 'Smash Agent') {
  if (typeof value !== 'string') return fallback;
  const cleaned = [...value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')]
    .slice(0, MAX_NICKNAME_LENGTH)
    .join('');
  return cleaned.length > 0 ? cleaned : fallback;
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

function normalizeStats(raw) {
  const base = defaultStats();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of Object.keys(base)) {
    base[key] = clampInt(raw[key] ?? 0, 0);
  }
  return base;
}

/**
 * Create a fresh local profile object (no login required).
 */
export function createLocalProfile(options = {}) {
  const totalPoints = clampInt(options.totalPoints ?? 0, 0);
  const recoveryCode = normalizeRecoveryCode(options.recoveryCode) ?? generateRecoveryCode();
  const profileId = typeof options.profileId === 'string' && options.profileId.trim()
    ? options.profileId.trim()
    : crypto.randomUUID();
  const character = typeof options.character === 'string' && options.character.trim()
    ? sanitizeNickname(options.character, 'volt').toLowerCase().slice(0, 24)
    : 'volt';
  const equipped = options.equipped && typeof options.equipped === 'object'
    ? {
        weaponSkin: typeof options.equipped.weaponSkin === 'string' ? options.equipped.weaponSkin : null,
        impactStyle: typeof options.equipped.impactStyle === 'string' ? options.equipped.impactStyle : null,
        title: typeof options.equipped.title === 'string' ? options.equipped.title : null,
      }
    : { weaponSkin: null, impactStyle: null, title: null };

  return {
    version: PROFILE_SCHEMA_VERSION,
    profileId,
    nickname: sanitizeNickname(options.nickname),
    character,
    recoveryCode,
    totalPoints,
    stats: normalizeStats(options.stats),
    equipped,
    updatedAt: Number.isFinite(options.updatedAt) ? options.updatedAt : Date.now(),
  };
}

/**
 * Serialize a local profile to a compact JSON string for localStorage or backup.
 */
export function serializeProfile(profile) {
  const normalized = createLocalProfile(profile);
  return JSON.stringify(normalized);
}

/**
 * Deserialize a local profile JSON string (or plain object), re-hydrating
 * derived rank and unlocked rewards. Returns null on invalid JSON.
 */
export function deserializeProfile(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const profile = createLocalProfile(parsed);
  return {
    ...profile,
    rank: getRankForPoints(profile.totalPoints),
    unlocks: getUnlockedRewards(profile.totalPoints),
  };
}

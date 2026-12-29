// Codes avoid visually ambiguous I, O, 0 and 1. The alphabet has 32 symbols.
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const COLORS = ['#d2ff47', '#37eaff', '#ff835d', '#ceb0ff', '#ff91c8', '#ffda58'];
export const MAX_PLAYERS = COLORS.length;
export const MAX_DROPS = 12;
export const COUNTDOWN_MS = 3000;
export const ROUND_MS = 60000;
export const POSE_INTERVAL_MS = 48;
export const MAX_PITCH = 1.42;

export function normalizeCode(value) {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

export function validCode(code) {
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_CHARS.includes(c));
}

export function cleanText(value, limit) {
  if (typeof value !== 'string') return '';
  return [...value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim().replace(/\s+/g, ' ')]
    .slice(0, limit).join('');
}

export function rounded(n) {
  return Math.round(n * 1000) / 1000;
}

export const KO_TARGET = 5;
export const RESPAWN_MS = 2100;
export const SHIELD_MS = 1400;

export const OPERATORS = [
  { id: 'volt', name: 'Volt', color: '#fbe341' },
  { id: 'glitch', name: 'Glitch', color: '#30e6ff' },
  { id: 'blaze', name: 'Blaze', color: '#ff5938' },
  { id: 'luna', name: 'Luna', color: '#c493ff' },
  { id: 'echo', name: 'Echo', color: '#54f5ac' },
  { id: 'rivet', name: 'Rivet', color: '#ff74ad' },
];

export const ROOM_VARIANTS = Object.freeze(['duel', 'coop', 'infiltrator', 'coop_shift']);

export function resolveVariant(room) {
  return room?.variant || (room?.combat === false ? 'coop' : 'duel');
}

export function rankPlayers(room) {
  return [...(room.results ?? room.players)].sort((a, b) =>
    (room.combat && b.kos - a.kos) || b.score - a.score || a.id - b.id);
}

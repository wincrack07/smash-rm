// Engine-agnostic campaign level definitions and Elite (Level 6+) generator for SMASH.RM.

export const ROOM_IDS = Object.freeze([
  'real_office',
  'office',
  'bar',
  'arcade',
  'chaos',
]);

export const CAMPAIGN_LEVELS = Object.freeze([
  Object.freeze({
    id: 1,
    roomId: 'real_office',
    isElite: false,
    name: Object.freeze({
      es: 'Lunes tranquilo',
      en: 'Quiet Monday',
    }),
    briefing: Object.freeze({
      es: 'El jefe revisa el pasillo de vez en cuando. Destroza equipo sin hacer demasiado ruido y disimula en un escritorio intacto si pasa cerca.',
      en: 'The Boss checks the aisle occasionally. Smash gear quietly and pretend to work at an intact desk when the Boss walks by.',
    }),
    cashQuota: 3200,
    timeLimitSec: 120,
    bossConfig: Object.freeze({
      speed: 2.2,
      visionRange: 5.5,
      visionHalfAngleRad: 0.52,
      alertThreshold: 75,
      patrolIntervalSec: 26,
    }),
    repairConfig: Object.freeze({
      enabled: false,
      speed: 2.1,
      repairDurationSec: 5.0,
      maxActive: 1,
      spawnIntervalSec: 0,
    }),
    hazardFlags: Object.freeze({
      cameras: false,
      armoredProps: false,
      trapProps: false,
      forcedNight: false,
    }),
    rankThresholds: Object.freeze({
      S: 6800,
      A: 5200,
      B: 4000,
      C: 3200,
    }),
  }),
  Object.freeze({
    id: 2,
    roomId: 'office',
    isElite: false,
    name: Object.freeze({
      es: 'Mantenimiento',
      en: 'Maintenance',
    }),
    briefing: Object.freeze({
      es: 'Los técnicos de reparación patrullan la oficina para reconstruir lo que rompas. Interrúmpelos a golpes antes de que recuperen el inventario.',
      en: 'Repair technicians patrol the office to rebuild what you break. Interrupt them with a swing before they restore the inventory.',
    }),
    cashQuota: 4500,
    timeLimitSec: 115,
    bossConfig: Object.freeze({
      speed: 2.55,
      visionRange: 6.2,
      visionHalfAngleRad: 0.58,
      alertThreshold: 68,
      patrolIntervalSec: 22,
    }),
    repairConfig: Object.freeze({
      enabled: true,
      speed: 2.5,
      repairDurationSec: 4.2,
      maxActive: 1,
      spawnIntervalSec: 18,
    }),
    hazardFlags: Object.freeze({
      cameras: false,
      armoredProps: false,
      trapProps: false,
      forcedNight: false,
    }),
    rankThresholds: Object.freeze({
      S: 8800,
      A: 6900,
      B: 5500,
      C: 4500,
    }),
  }),
  Object.freeze({
    id: 3,
    roomId: 'bar',
    isElite: false,
    name: Object.freeze({
      es: 'Vigilancia',
      en: 'Surveillance',
    }),
    briefing: Object.freeze({
      es: 'Cámaras de seguridad y estantes llenos de cristal amplifican cada golpe. Usa la palanca para sigilo o lanza una bola de acero como señuelo.',
      en: 'Security cameras and glass-packed shelves amplify every hit. Use the crowbar for stealth or toss a steel ball as a decoy.',
    }),
    cashQuota: 5800,
    timeLimitSec: 110,
    bossConfig: Object.freeze({
      speed: 2.9,
      visionRange: 7.0,
      visionHalfAngleRad: 0.64,
      alertThreshold: 60,
      patrolIntervalSec: 18,
    }),
    repairConfig: Object.freeze({
      enabled: true,
      speed: 2.8,
      repairDurationSec: 3.8,
      maxActive: 2,
      spawnIntervalSec: 16,
    }),
    hazardFlags: Object.freeze({
      cameras: true,
      armoredProps: false,
      trapProps: false,
      forcedNight: false,
    }),
    rankThresholds: Object.freeze({
      S: 10800,
      A: 8600,
      B: 7000,
      C: 5800,
    }),
  }),
  Object.freeze({
    id: 4,
    roomId: 'arcade',
    isElite: false,
    name: Object.freeze({
      es: 'Material reforzado',
      en: 'Reinforced Material',
    }),
    briefing: Object.freeze({
      es: 'Equipos reforzados y trampas de alarma exigen golpes pesados. Aprovecha la Furia [E] para ahuyentar al jefe cuando el ruido se dispare.',
      en: 'Armored gear and alarm traps demand heavy hits. Trigger Rage [E] to scare the Boss off when the noise spikes.',
    }),
    cashQuota: 7200,
    timeLimitSec: 105,
    bossConfig: Object.freeze({
      speed: 3.25,
      visionRange: 7.6,
      visionHalfAngleRad: 0.7,
      alertThreshold: 54,
      patrolIntervalSec: 15,
    }),
    repairConfig: Object.freeze({
      enabled: true,
      speed: 3.1,
      repairDurationSec: 3.4,
      maxActive: 2,
      spawnIntervalSec: 14,
    }),
    hazardFlags: Object.freeze({
      cameras: true,
      armoredProps: true,
      trapProps: true,
      forcedNight: false,
    }),
    rankThresholds: Object.freeze({
      S: 13200,
      A: 10600,
      B: 8600,
      C: 7200,
    }),
  }),
  Object.freeze({
    id: 5,
    roomId: 'chaos',
    isElite: false,
    name: Object.freeze({
      es: 'Auditoría nocturna',
      en: 'Night Audit',
    }),
    briefing: Object.freeze({
      es: 'Turno nocturno con vigilancia total, cilindros CO₂ y drones activos. Alcanza la cuota antes de la auditoría o quedarás despedido.',
      en: 'Night shift with full surveillance, CO₂ canisters, and active drones. Hit the quota before the audit closes or you are fired.',
    }),
    cashQuota: 9000,
    timeLimitSec: 100,
    bossConfig: Object.freeze({
      speed: 3.6,
      visionRange: 8.4,
      visionHalfAngleRad: 0.76,
      alertThreshold: 46,
      patrolIntervalSec: 12,
    }),
    repairConfig: Object.freeze({
      enabled: true,
      speed: 3.4,
      repairDurationSec: 3.0,
      maxActive: 3,
      spawnIntervalSec: 12,
    }),
    hazardFlags: Object.freeze({
      cameras: true,
      armoredProps: true,
      trapProps: true,
      forcedNight: true,
    }),
    rankThresholds: Object.freeze({
      S: 16200,
      A: 13000,
      B: 10800,
      C: 9000,
    }),
  }),
]);

function roundTo(value, step = 100) {
  return Math.round(value / step) * step;
}

/**
 * Generates deterministic Elite campaign levels for levelNumber >= 6.
 */
export function generateEliteLevel(levelNumber) {
  const num = Math.max(6, Math.floor(Number(levelNumber) || 6));
  const tier = num - 5; // 1 for Level 6, 2 for Level 7, ...
  const roomId = ROOM_IDS[(num - 1) % ROOM_IDS.length];

  const cashQuota = roundTo(9000 + tier * 1400 + Math.floor(tier * tier * 120), 100);
  const timeLimitSec = Math.max(75, 100 - Math.min(tier, 8) * 3);

  const bossSpeed = Number(Math.min(5.2, 3.6 + tier * 0.18).toFixed(2));
  const visionRange = Number(Math.min(11.0, 8.4 + tier * 0.3).toFixed(2));
  const visionHalfAngleRad = Number(Math.min(1.05, 0.76 + tier * 0.03).toFixed(3));
  const alertThreshold = Math.max(25, Math.round(46 - tier * 2.5));
  const patrolIntervalSec = Math.max(6, Number((12 - tier * 0.6).toFixed(1)));

  const repairSpeed = Number(Math.min(4.8, 3.4 + tier * 0.15).toFixed(2));
  const repairDurationSec = Math.max(1.8, Number((3.0 - tier * 0.12).toFixed(2)));
  const maxActive = Math.min(5, 3 + Math.floor(tier / 2));
  const spawnIntervalSec = Math.max(7, Number((12 - tier * 0.5).toFixed(1)));

  return {
    id: num,
    roomId,
    isElite: true,
    eliteTier: tier,
    name: {
      es: `Élite ${tier}: Crisis Corporativa`,
      en: `Elite ${tier}: Corporate Meltdown`,
    },
    briefing: {
      es: `Auditoría Élite nivel ${num}. Seguridad máxima, drones acelerados y tolerancia mínima al ruido.`,
      en: `Elite audit level ${num}. Maximum security, accelerated drones, and minimal noise tolerance.`,
    },
    cashQuota,
    timeLimitSec,
    bossConfig: {
      speed: bossSpeed,
      visionRange,
      visionHalfAngleRad,
      alertThreshold,
      patrolIntervalSec,
    },
    repairConfig: {
      enabled: true,
      speed: repairSpeed,
      repairDurationSec,
      maxActive,
      spawnIntervalSec,
    },
    hazardFlags: {
      cameras: true,
      armoredProps: true,
      trapProps: true,
      forcedNight: tier % 2 === 1,
    },
    rankThresholds: {
      S: roundTo(cashQuota * 1.8, 100),
      A: roundTo(cashQuota * 1.45, 100),
      B: roundTo(cashQuota * 1.2, 100),
      C: cashQuota,
    },
  };
}

/**
 * Returns the campaign level config for 1..5 or generates an Elite config for 6+.
 */
export function getLevelConfig(levelNumber = 1) {
  const num = Math.max(1, Math.floor(Number(levelNumber) || 1));
  if (num <= CAMPAIGN_LEVELS.length) {
    return CAMPAIGN_LEVELS[num - 1];
  }
  return generateEliteLevel(num);
}

/**
 * Evaluates the rank ('S', 'A', 'B', 'C', or 'F') for a given cash total.
 */
export function evaluateRank(levelConfig, cashEarned) {
  const thresholds = levelConfig?.rankThresholds;
  if (!thresholds) return 'F';
  if (cashEarned >= thresholds.S) return 'S';
  if (cashEarned >= thresholds.A) return 'A';
  if (cashEarned >= thresholds.B) return 'B';
  if (cashEarned >= thresholds.C) return 'C';
  return 'F';
}

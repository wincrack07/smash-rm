import { createRng, rngPick, rngRange } from '../utils/prng.js';
import { PROP_MODIFIER } from './hazards.js';

export const OBJECTIVE_TYPE = Object.freeze({
  CASH_QUOTA: 'cash_quota',
  PRIORITY_TARGETS: 'priority_targets',
  TRAPS_UNTOUCHED: 'traps_untouched',
  CAMERAS_DISABLED: 'cameras_disabled',
  STEALTH_ZERO_ALERTS: 'stealth_zero_alerts',
});

export const ROOM_IDS = Object.freeze(['real_office', 'office', 'bar', 'arcade', 'chaos']);

export const DIFFICULTY_TIERS = Object.freeze({
  standard: {
    id: 'standard',
    labelEs: 'Estándar',
    labelEn: 'Standard',
    cameraCount: 2,
    sweepSpeedMult: 0.9,
    detectionTime: 1.35,
    armoredCount: 2,
    trapCount: 1,
    priorityCount: 2,
    quotaBase: 2600,
    camerasToDisable: 1,
  },
  hard: {
    id: 'hard',
    labelEs: 'Difícil',
    labelEn: 'Hard',
    cameraCount: 3,
    sweepSpeedMult: 1.15,
    detectionTime: 1.05,
    armoredCount: 3,
    trapCount: 2,
    priorityCount: 3,
    quotaBase: 3800,
    camerasToDisable: 2,
  },
  extreme: {
    id: 'extreme',
    labelEs: 'Extremo',
    labelEn: 'Extreme',
    cameraCount: 3,
    sweepSpeedMult: 1.35,
    detectionTime: 0.85,
    armoredCount: 4,
    trapCount: 3,
    priorityCount: 4,
    quotaBase: 5000,
    camerasToDisable: 2,
  },
});

const DAILY_OPERATIONS = [
  { es: 'Operación Vidrio Limpio', en: 'Operation Clean Glass' },
  { es: 'Sabotaje Silencioso', en: 'Silent Sabotage' },
  { es: 'Auditoría de Impacto', en: 'Impact Audit' },
  { es: 'Corte de Circuito', en: 'Circuit Breaker' },
  { es: 'Demolición Quirúrgica', en: 'Surgical Demolition' },
  { es: 'Turno de Medianoche', en: 'Midnight Shift' },
  { es: 'Protocolo Fantasma', en: 'Ghost Protocol' },
  { es: 'Liquidación Express', en: 'Express Liquidation' },
];

function formatCash(amount) {
  return `$${Math.max(0, Math.round(amount)).toLocaleString('en-US')}`;
}

function buildObjectiveLabels(obj, current) {
  switch (obj.type) {
    case OBJECTIVE_TYPE.CASH_QUOTA:
      return {
        labelEs: `Alcanza ${formatCash(obj.target)} en daños (${formatCash(current)}/${formatCash(obj.target)})`,
        labelEn: `Reach ${formatCash(obj.target)} in damages (${formatCash(current)}/${formatCash(obj.target)})`,
      };
    case OBJECTIVE_TYPE.PRIORITY_TARGETS:
      return {
        labelEs: `Destruye ${obj.target} objetivos prioritarios (${current}/${obj.target})`,
        labelEn: `Destroy ${obj.target} priority targets (${current}/${obj.target})`,
      };
    case OBJECTIVE_TYPE.TRAPS_UNTOUCHED:
      return {
        labelEs: current === 0
          ? 'Mantén intactos los objetos prohibidos (0 rotos)'
          : `Objetos prohibidos rotos: ${current}`,
        labelEn: current === 0
          ? 'Keep forbidden props untouched (0 broken)'
          : `Forbidden props broken: ${current}`,
      };
    case OBJECTIVE_TYPE.CAMERAS_DISABLED:
      return {
        labelEs: `Desactiva ${obj.target} cámaras de seguridad (${current}/${obj.target})`,
        labelEn: `Disable ${obj.target} security cameras (${current}/${obj.target})`,
      };
    case OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS:
      return {
        labelEs: current === 0
          ? 'Bono Sigilo: 0 alertas de cámara'
          : `Sigilo perdido (${current} alertas)`,
        labelEn: current === 0
          ? 'Stealth Bonus: 0 camera alerts'
          : `Stealth blown (${current} alerts)`,
      };
    default:
      return {
        labelEs: obj.labelEs || 'Objetivo de contrato',
        labelEn: obj.labelEn || 'Contract objective',
      };
  }
}

/**
 * Tracks live contract objectives, hazard penalties, bilingual labels, and final S/A/B/C/F grading.
 */
export class ContractTracker {
  constructor(contract = {}) {
    this.id = contract.id || 'contract_default';
    this.titleEs = contract.titleEs || 'Contrato de Demolición';
    this.titleEn = contract.titleEn || 'Demolition Contract';
    this.objectives = (contract.objectives || []).map((o, idx) => ({
      id: o.id || `${o.type}_${idx + 1}`,
      type: o.type,
      target: o.target ?? 1,
      required: o.required ?? (o.type !== OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS),
      weight: o.weight ?? (o.required === false ? 15 : 25),
      labelEs: o.labelEs || null,
      labelEn: o.labelEn || null,
    }));

    this.cashEarned = 0;
    this.penalties = 0;
    this.destroyedCount = 0;
    this.priorityDestroyed = 0;
    this.trapsBroken = 0;
    this.camerasDisabled = 0;
    this.cameraAlerts = 0;
    this.trapAlerts = 0;
    this.seenPropIds = new Set();
    this.seenCameraIds = new Set();
  }

  /**
   * Records a destroyed prop. Trap props incur a high-alert penalty instead of cash bonus.
   */
  recordPropDestroyed(prop, { valueOverride = null } = {}) {
    if (!prop) return { cashDelta: 0, penaltyDelta: 0, trapTriggered: false };
    if (prop.id != null && this.seenPropIds.has(prop.id)) {
      return { cashDelta: 0, penaltyDelta: 0, trapTriggered: false };
    }
    if (prop.id != null) this.seenPropIds.add(prop.id);

    this.destroyedCount += 1;

    if (prop.isTrap || prop.modifier === PROP_MODIFIER.TRAP) {
      const penalty = Math.max(0, Number(prop.alertPenalty) || 500);
      this.trapsBroken += 1;
      this.trapAlerts += 1;
      this.penalties += penalty;
      return { cashDelta: 0, penaltyDelta: penalty, trapTriggered: true };
    }

    const baseVal = valueOverride != null ? Number(valueOverride) : (Number(prop.value) || 0);
    const mult = prop.priorityTarget || prop.modifier === PROP_MODIFIER.PRIORITY
      ? (Number(prop.valueBonusMult) || 1.5)
      : 1;
    const cashDelta = Math.round(baseVal * mult);
    this.cashEarned += cashDelta;

    if (prop.priorityTarget || prop.modifier === PROP_MODIFIER.PRIORITY) {
      this.priorityDestroyed += 1;
    }

    return { cashDelta, penaltyDelta: 0, trapTriggered: false };
  }

  recordCameraDisabled(event = {}) {
    const camId = event.cameraId;
    if (camId != null) {
      if (this.seenCameraIds.has(camId)) return false;
      this.seenCameraIds.add(camId);
    }
    this.camerasDisabled += 1;
    return true;
  }

  recordCameraAlert() {
    this.cameraAlerts += 1;
    this.penalties += 250;
  }

  recordTrapTriggered(event = {}) {
    const propId = event.propId;
    if (propId != null && this.seenPropIds.has(propId)) return false;
    if (propId != null) this.seenPropIds.add(propId);
    const penalty = Math.max(0, Number(event.penalty) || 500);
    this.trapsBroken += 1;
    this.trapAlerts += 1;
    this.penalties += penalty;
    return true;
  }

  /**
   * Convenience dispatcher for events emitted by `SecurityCameraSystem` and `resolvePropDamage`.
   */
  recordHazardEvent(event) {
    if (!event || !event.type) return;
    if (event.type === 'cameraDisabled') {
      this.recordCameraDisabled(event);
    } else if (event.type === 'cameraAlert') {
      this.recordCameraAlert(event);
    } else if (event.type === 'trapTriggered') {
      this.recordTrapTriggered(event);
    }
  }

  getNetCash() {
    return Math.max(0, this.cashEarned - this.penalties);
  }

  getTotalAlerts() {
    return this.cameraAlerts + this.trapAlerts;
  }

  _evaluateObjective(obj, lang = 'en') {
    let current = 0;
    let status = 'pending';
    let progress = 0;

    switch (obj.type) {
      case OBJECTIVE_TYPE.CASH_QUOTA:
        current = this.cashEarned;
        progress = obj.target > 0 ? Math.min(1, current / obj.target) : 1;
        status = current >= obj.target ? 'completed' : 'pending';
        break;
      case OBJECTIVE_TYPE.PRIORITY_TARGETS:
        current = this.priorityDestroyed;
        progress = obj.target > 0 ? Math.min(1, current / obj.target) : 1;
        status = current >= obj.target ? 'completed' : 'pending';
        break;
      case OBJECTIVE_TYPE.TRAPS_UNTOUCHED:
        current = this.trapsBroken;
        progress = this.trapsBroken === 0 ? 1 : 0;
        status = this.trapsBroken === 0 ? 'completed' : 'failed';
        break;
      case OBJECTIVE_TYPE.CAMERAS_DISABLED:
        current = this.camerasDisabled;
        progress = obj.target > 0 ? Math.min(1, current / obj.target) : 1;
        status = current >= obj.target ? 'completed' : 'pending';
        break;
      case OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS:
        current = this.cameraAlerts;
        progress = this.cameraAlerts === 0 ? 1 : 0;
        status = this.cameraAlerts === 0 ? 'completed' : 'failed';
        break;
      default:
        break;
    }

    const generated = buildObjectiveLabels(obj, current);
    const labelEs = obj.labelEs || generated.labelEs;
    const labelEn = obj.labelEn || generated.labelEn;

    return {
      id: obj.id,
      type: obj.type,
      required: obj.required,
      target: obj.target,
      current,
      progress,
      status,
      completed: status === 'completed',
      failed: status === 'failed',
      labelEs,
      labelEn,
      label: lang === 'es' ? labelEs : labelEn,
    };
  }

  /**
   * Returns live completion state for HUD / contract trackers.
   */
  getProgress(lang = 'en') {
    const evaluated = this.objectives.map((o) => this._evaluateObjective(o, lang));
    const requiredObjs = evaluated.filter((o) => o.required);
    const optionalObjs = evaluated.filter((o) => !o.required);

    const requiredCompleted = requiredObjs.filter((o) => o.completed).length;
    const requiredFailed = requiredObjs.filter((o) => o.failed).length;
    const allRequiredComplete = requiredObjs.length > 0
      ? requiredCompleted === requiredObjs.length
      : true;

    return {
      id: this.id,
      titleEs: this.titleEs,
      titleEn: this.titleEn,
      title: lang === 'es' ? this.titleEs : this.titleEn,
      objectives: evaluated,
      requiredTotal: requiredObjs.length,
      requiredCompleted,
      requiredFailed,
      optionalCompleted: optionalObjs.filter((o) => o.completed).length,
      optionalTotal: optionalObjs.length,
      allRequiredComplete,
      cashEarned: this.cashEarned,
      penalties: this.penalties,
      netCash: this.getNetCash(),
      priorityDestroyed: this.priorityDestroyed,
      trapsBroken: this.trapsBroken,
      camerasDisabled: this.camerasDisabled,
      cameraAlerts: this.cameraAlerts,
      totalAlerts: this.getTotalAlerts(),
    };
  }

  /**
   * Computes final contract score (0..100) and letter grade (`S`, `A`, `B`, `C`, `F`).
   */
  evaluateGrade(lang = 'en') {
    const state = this.getProgress(lang);
    const totalObjs = state.objectives.length;

    let weightedSum = 0;
    let totalWeight = 0;
    for (let i = 0; i < totalObjs; i++) {
      const def = this.objectives[i];
      const ev = state.objectives[i];
      const w = def.weight || 25;
      totalWeight += w;
      weightedSum += ev.progress * w;
    }

    const baseScore = totalWeight > 0 ? (weightedSum / totalWeight) * 100 : 100;
    const alertDeduction = this.cameraAlerts * 10 + this.trapsBroken * 18;
    const score = Math.max(0, Math.min(100, Math.round(baseScore - alertDeduction)));

    let grade = 'F';
    if (
      state.allRequiredComplete
      && this.trapsBroken === 0
      && this.cameraAlerts === 0
      && score >= 95
    ) {
      grade = 'S';
    } else if (state.allRequiredComplete && score >= 80) {
      grade = 'A';
    } else if (score >= 60) {
      grade = 'B';
    } else if (score >= 40) {
      grade = 'C';
    } else {
      grade = 'F';
    }

    return {
      grade,
      score,
      passed: grade !== 'F',
      stealthClean: this.cameraAlerts === 0 && this.trapsBroken === 0,
      ...state,
    };
  }
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function normalizeDateString(dateStr) {
  if (dateStr == null) {
    return new Date().toISOString().slice(0, 10);
  }
  const str = String(dateStr).trim();
  const m = DATE_RE.exec(str);
  if (!m) {
    throw new RangeError(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year
    || dt.getUTCMonth() !== month - 1
    || dt.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date "${dateStr}".`);
  }
  return str;
}

/**
 * Deterministic Daily Challenge generator keyed by `YYYY-MM-DD`.
 * Every player worldwide receives the exact same seed, room, difficulty tier,
 * hazard modifiers, and contract objectives for a given date.
 */
export function getDailyChallenge(dateStr) {
  const date = normalizeDateString(dateStr);
  const seed = `#DAILY-${date}`;
  const rng = createRng(`SMASH.RM::DAILY::${date}`);

  const roomId = rngPick(rng, ROOM_IDS);
  const tierKeys = Object.keys(DIFFICULTY_TIERS);
  const difficultyId = rngPick(rng, tierKeys);
  const tier = DIFFICULTY_TIERS[difficultyId];
  const operation = rngPick(rng, DAILY_OPERATIONS);

  // Round quota to nearest $100 for clean display
  const quotaJitter = rngRange(rng, 0.9, 1.2);
  const cashQuota = Math.round((tier.quotaBase * quotaJitter) / 100) * 100;

  const objectives = [
    {
      id: 'daily_quota',
      type: OBJECTIVE_TYPE.CASH_QUOTA,
      target: cashQuota,
      required: true,
      weight: 30,
    },
    {
      id: 'daily_priority',
      type: OBJECTIVE_TYPE.PRIORITY_TARGETS,
      target: tier.priorityCount,
      required: true,
      weight: 25,
    },
    {
      id: 'daily_traps',
      type: OBJECTIVE_TYPE.TRAPS_UNTOUCHED,
      target: 0,
      required: true,
      weight: 20,
    },
    {
      id: 'daily_cameras',
      type: OBJECTIVE_TYPE.CAMERAS_DISABLED,
      target: tier.camerasToDisable,
      required: true,
      weight: 15,
    },
    {
      id: 'daily_stealth',
      type: OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS,
      target: 0,
      required: false,
      weight: 10,
    },
  ];

  return {
    date,
    seed,
    roomId,
    difficulty: tier.id,
    difficultyLabelEs: tier.labelEs,
    difficultyLabelEn: tier.labelEn,
    titleEs: `${operation.es} (${date})`,
    titleEn: `${operation.en} (${date})`,
    hazards: {
      cameras: {
        count: tier.cameraCount,
        sweepSpeedMult: tier.sweepSpeedMult,
        detectionTime: tier.detectionTime,
      },
      modifiers: {
        armoredCount: tier.armoredCount,
        trapCount: tier.trapCount,
        priorityCount: tier.priorityCount,
      },
    },
    contract: {
      id: `daily_${date}`,
      titleEs: `${operation.es} · ${tier.labelEs}`,
      titleEn: `${operation.en} · ${tier.labelEn}`,
      objectives,
    },
  };
}

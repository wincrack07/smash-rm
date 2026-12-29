// Engine-agnostic co-op shift simulation for SMASH.RM.
// Orchestrates Boss AI, Repair Drones, Security Cameras, prop modifiers,
// operator/upgrade modifiers, quota escape phase, shop intermission, and serialization.
// Zero rendering engine dependencies.

import {
  BOSS_STATES,
  BossModeSimulation,
  CROUCH_VISION_MULT,
  WORK_DESK_RADIUS,
  calculateWeaponNoise,
  findNearbyWorkDesk,
  hasLineOfSight,
  isPointInVisionCone,
} from './bossMode.js';
import {
  CAMERA_DEFAULTS,
  SecurityCameraSystem,
  assignPropModifiers,
} from './hazards.js';
import { evaluateRank, getLevelConfig } from './levels.js';
import { EscapePhaseController, getStoryChapter } from './narrative.js';
import { buyUpgrade, combineModifiers } from './shopUpgrades.js';
import { WEAPON_SPECS } from '../weapons/specs.js';

export const COOP_PHASES = Object.freeze({
  PLAYING: 'playing',
  ESCAPE: 'escape',
  SHOP: 'shop',
  ENDED: 'ended',
});

export const SHOP_INTERMISSION_MS = 35000;

function cloneVecXZ(v) {
  if (!v) return null;
  return { x: Number(v.x) || 0, z: Number(v.z) || 0 };
}

function cloneVec3(v) {
  if (!v) return { x: 0, y: 0, z: 0 };
  return {
    x: Number(v.x) || 0,
    y: Number(v.y) || 0,
    z: Number(v.z) || 0,
  };
}

function cloneLevelConfig(level) {
  if (!level) return null;
  return {
    ...level,
    name: level.name ? { ...level.name } : undefined,
    briefing: level.briefing ? { ...level.briefing } : undefined,
    bossConfig: level.bossConfig ? { ...level.bossConfig } : undefined,
    repairConfig: level.repairConfig ? { ...level.repairConfig } : undefined,
    hazardFlags: level.hazardFlags ? { ...level.hazardFlags } : undefined,
    rankThresholds: level.rankThresholds ? { ...level.rankThresholds } : undefined,
  };
}

function clonePlayerFlagsMap(flags = {}) {
  const out = {};
  for (const [id, entry] of Object.entries(flags)) {
    if (!entry) continue;
    out[id] = {
      id: entry.id ?? id,
      pretending: Boolean(entry.pretending),
      crouching: Boolean(entry.crouching),
      canPretend: Boolean(entry.canPretend),
      inExit: Boolean(entry.inExit),
      operator: entry.operator || 'volt',
    };
  }
  return out;
}

function isPlayerActive(player) {
  return Boolean(player) && !player.leftAt && (player.hp ?? 100) > 0;
}

function getCameraAimDot(origin, target, dir) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;

  if (typeof dir.y === 'number') {
    const tLen = Math.hypot(dx, dy, dz);
    const dLen = Math.hypot(dir.x, dir.y, dir.z);
    if (tLen < 1e-6 || dLen < 1e-6) return 1;
    return (dx * dir.x + dy * dir.y + dz * dir.z) / (tLen * dLen);
  }

  const tLen = Math.hypot(dx, dz);
  const dLen = Math.hypot(dir.x, dir.z);
  if (tLen < 1e-6 || dLen < 1e-6) return 1;
  return (dx * dir.x + dz * dir.z) / (tLen * dLen);
}

function serializeBossSim(bossSim) {
  if (!bossSim) return null;
  return {
    roomW: bossSim.roomW,
    roomD: bossSim.roomD,
    maxStrikes: bossSim.maxStrikes,
    noiseDecayPerSec: bossSim.noiseDecayPerSec,
    scaredDurationSec: bossSim.scaredDurationSec,
    strikeCooldownSec: bossSim.strikeCooldownSec,
    investigateHoldSec: bossSim.investigateHoldSec,
    chaseMemorySec: bossSim.chaseMemorySec,
    droneStunSec: bossSim.droneStunSec,
    repairReach: bossSim.repairReach,
    patrolWaypointsPerVisit: bossSim.patrolWaypointsPerVisit,
    status: bossSim.status,
    failReason: bossSim.failReason,
    rank: bossSim.rank,
    elapsedSec: bossSim.elapsedSec,
    cashEarned: bossSim.cashEarned,
    strikes: bossSim.strikes,
    noiseLevel: bossSim.noiseLevel,
    nextLureId: bossSim.nextLureId,
    lures: bossSim.lures.map((l) => ({ ...l })),
    player: { ...bossSim.player },
    boss: {
      ...bossSim.boss,
      investigationTarget: bossSim.boss.investigationTarget
        ? { ...bossSim.boss.investigationTarget }
        : null,
      lastSeenPlayerPos: cloneVecXZ(bossSim.boss.lastSeenPlayerPos),
    },
    nextDroneId: bossSim.nextDroneId,
    repairDrones: bossSim.repairDrones.map((d) => ({ ...d })),
    repairSpawnTimer: bossSim.repairSpawnTimer,
  };
}

function deserializeBossSim(data, levelConfig) {
  if (!data) return null;
  const bossSim = new BossModeSimulation({
    level: levelConfig,
    roomW: data.roomW,
    roomD: data.roomD,
    maxStrikes: data.maxStrikes,
    noiseDecayPerSec: data.noiseDecayPerSec,
    scaredDurationSec: data.scaredDurationSec,
    strikeCooldownSec: data.strikeCooldownSec,
    investigateHoldSec: data.investigateHoldSec,
    chaseMemorySec: data.chaseMemorySec,
    droneStunSec: data.droneStunSec,
    repairReach: data.repairReach,
    patrolWaypointsPerVisit: data.patrolWaypointsPerVisit,
  });

  bossSim.status = data.status ?? 'playing';
  bossSim.failReason = data.failReason ?? null;
  bossSim.rank = data.rank ?? null;
  bossSim.elapsedSec = Number(data.elapsedSec) || 0;
  bossSim.cashEarned = Number(data.cashEarned) || 0;
  bossSim.strikes = Number(data.strikes) || 0;
  bossSim.noiseLevel = Number(data.noiseLevel) || 0;
  bossSim.nextLureId = Number(data.nextLureId) || 1;
  bossSim.lures = Array.isArray(data.lures) ? data.lures.map((l) => ({ ...l })) : [];
  if (data.player) {
    bossSim.player = { ...bossSim.player, ...data.player };
  }
  if (data.boss) {
    bossSim.boss = {
      ...bossSim.boss,
      ...data.boss,
      investigationTarget: data.boss.investigationTarget
        ? { ...data.boss.investigationTarget }
        : null,
      lastSeenPlayerPos: cloneVecXZ(data.boss.lastSeenPlayerPos),
    };
  }
  bossSim.nextDroneId = Number(data.nextDroneId) || 1;
  bossSim.repairDrones = Array.isArray(data.repairDrones)
    ? data.repairDrones.map((d) => ({ ...d }))
    : [];
  bossSim.repairSpawnTimer = Number(data.repairSpawnTimer) || 0;
  return bossSim;
}

function serializeCameraSystem(cameraSystem) {
  if (!cameraSystem) return null;
  return {
    roomId: cameraSystem.roomId,
    seed: cameraSystem.seed,
    alertCount: cameraSystem.alertCount,
    disabledCount: cameraSystem.disabledCount,
    elapsed: cameraSystem.elapsed,
    cameras: cameraSystem.cameras.map((c) => ({
      ...c,
      position: cloneVec3(c.position),
    })),
  };
}

function deserializeCameraSystem(data) {
  if (!data) return null;
  const sys = new SecurityCameraSystem({
    roomId: data.roomId,
    seed: data.seed,
    cameras: Array.isArray(data.cameras) ? data.cameras : [],
  });
  sys.alertCount = Number(data.alertCount) || 0;
  sys.disabledCount = Number(data.disabledCount) || sys.getDisabledCount();
  sys.elapsed = Number(data.elapsed) || 0;
  return sys;
}

/**
 * Pure co-op shift simulation for SMASH.RM.
 * Tracks campaign days, shared wallet, squad upgrades, Boss AI, cameras, repair drones,
 * quota-triggered escape alarm, shop intermission, and full Durable Object checkpointing.
 */
export class CoopShiftSimulation {
  constructor(options = {}) {
    this.day = options.day ?? 1;
    this.teamWallet = Number(options.teamWallet) || 0;
    this.ownedUpgrades = Array.isArray(options.ownedUpgrades) ? [...options.ownedUpgrades] : [];
    this.phase = options.phase ?? COOP_PHASES.PLAYING;
    this.shopEndsAt = options.shopEndsAt ?? 0;
    this.dayHistory = Array.isArray(options.dayHistory)
      ? options.dayHistory.map((h) => ({ ...h }))
      : [];
    this.failReason = options.failReason ?? null;
    this.passed = Boolean(options.passed);
    this.roomId = options.roomId ?? 'real_office';
    this.levelConfig = options.levelConfig ?? getLevelConfig(this.day);
    this.cashQuota = options.cashQuota ?? this.levelConfig.cashQuota;
    this.cashEarned = Number(options.cashEarned) || 0;
    this.bossSim = options.bossSim ?? null;
    this.cameraSystem = options.cameraSystem ?? null;
    this.escapeCtrl = options.escapeCtrl ?? null;
    this.playerFlags = options.playerFlags ? clonePlayerFlagsMap(options.playerFlags) : {};
    this.propModifiers = Array.isArray(options.propModifiers)
      ? options.propModifiers.map((m) => ({ ...m }))
      : [];

    this.dayTagEs = options.dayTagEs ?? '';
    this.dayTagEn = options.dayTagEn ?? '';
    this.forcedNight = Boolean(options.forcedNight ?? this.levelConfig?.hazardFlags?.forcedNight);
    this.exitPos = cloneVecXZ(options.exitPos) ?? { x: 0, z: 5.5 };
    this.exitRadius = Number(options.exitRadius) || 2.2;
    this.extractedPlayerIds = Array.isArray(options.extractedPlayerIds)
      ? [...options.extractedPlayerIds]
      : [];
  }

  _ensurePlayerFlag(playerId, operator = 'volt') {
    if (!this.playerFlags[playerId]) {
      this.playerFlags[playerId] = {
        id: playerId,
        pretending: false,
        crouching: false,
        canPretend: false,
        inExit: false,
        operator: operator || 'volt',
      };
    }
    return this.playerFlags[playerId];
  }

  _getEscapeState() {
    if (!this.escapeCtrl) {
      return {
        remainingSec: 0,
        exitPos: { ...this.exitPos },
        exitRadius: this.exitRadius,
        extractedIds: [...this.extractedPlayerIds],
      };
    }
    const snap = typeof this.escapeCtrl.getSnapshot === 'function'
      ? this.escapeCtrl.getSnapshot()
      : null;
    return {
      remainingSec: Number(
        snap?.remainingSec ?? this.escapeCtrl.remainingSec ?? this.escapeCtrl.durationSec ?? 0,
      ),
      exitPos: cloneVecXZ(snap?.exitPos ?? this.escapeCtrl.exitPos ?? this.exitPos),
      exitRadius: Number(snap?.exitRadius ?? this.escapeCtrl.exitRadius ?? this.exitRadius),
      extractedIds: Array.isArray(snap?.extractedIds)
        ? [...snap.extractedIds]
        : [...this.extractedPlayerIds],
    };
  }

  _findCameraInSwing(origin, dir, reach) {
    if (!this.cameraSystem) return null;
    let best = null;
    let bestDist = Infinity;

    for (const cam of this.cameraSystem.cameras) {
      if (cam.disabled || !cam.active) continue;
      const dist3D = Math.hypot(
        cam.position.x - origin.x,
        cam.position.y - origin.y,
        cam.position.z - origin.z,
      );
      if (dist3D > reach) continue;

      if (dir && dist3D >= 1.2) {
        const dot = getCameraAimDot(origin, cam.position, dir);
        if (dot < 0.35) continue;
      }

      if (dist3D < bestDist) {
        best = cam;
        bestDist = dist3D;
      }
    }

    return best;
  }

  startDay(dayNumber, { seed = 'COOP', players = [], props = [], now = 0 } = {}) {
    this.day = Math.max(1, Math.floor(Number(dayNumber) || 1));
    const level = getLevelConfig(this.day);
    this.roomId = level.roomId;
    this.cashQuota = Math.round(
      (level.cashQuota * (1 + Math.max(0, players.length - 1) * 0.35)) / 100,
    ) * 100;

    const unionBonus = this.ownedUpgrades.includes('union_shield') ? 1 : 0;
    const rivetBonus = players.some((p) => p?.operator === 'rivet') ? 1 : 0;
    const maxStrikes = 3 + unionBonus + rivetBonus;

    const scaledLevel = { ...level, cashQuota: this.cashQuota };
    this.levelConfig = scaledLevel;
    this.forcedNight = Boolean(level.hazardFlags?.forcedNight);
    this.bossSim = new BossModeSimulation({ level: scaledLevel, maxStrikes });

    const modResult = assignPropModifiers(props, {
      seed: `${seed}-D${this.day}`,
      roomId: level.roomId,
      armoredCount: level.hazardFlags?.armoredProps ? 4 : 0,
      trapCount: level.hazardFlags?.trapProps ? 2 : 0,
      priorityCount: this.day >= 2 ? 3 : 2,
    });
    this.propModifiers = modResult.props
      .filter((p) => p.modifier != null)
      .map((p) => ({ id: p.id, modifier: p.modifier }));

    if (level.hazardFlags?.cameras) {
      const detectMults = players.length > 0
        ? players.map(
            (p) => Number(combineModifiers(p?.operator || 'volt', this.ownedUpgrades).cameraDetectMult) || 1,
          )
        : [Number(combineModifiers('volt', this.ownedUpgrades).cameraDetectMult) || 1];
      const bestDetectMult = Math.max(...detectMults);
      const detectionTime = Number((CAMERA_DEFAULTS.detectionTime * bestDetectMult).toFixed(3));
      this.cameraSystem = new SecurityCameraSystem({
        roomId: level.roomId,
        seed: `${seed}-D${this.day}`,
        detectionTime,
      });
    } else {
      this.cameraSystem = null;
    }

    const chapter = getStoryChapter(this.day);
    this.dayTagEs = chapter?.dayTagEs ?? `DÍA ${this.day}`;
    this.dayTagEn = chapter?.dayTagEn ?? `DAY ${this.day}`;
    const escapeCfg = chapter?.escapeConfig ?? {
      enabled: true,
      alarmOnQuota: true,
      durationSec: 30,
      exitPos: { x: 0, z: 5.5 },
      exitRadius: 2.2,
    };
    this.escapeCtrl = new EscapePhaseController({
      ...escapeCfg,
      alarmOnQuota: true,
      mode: 'coop',
    });
    this.exitPos = cloneVecXZ(this.escapeCtrl.exitPos ?? escapeCfg.exitPos);
    this.exitRadius = Number(this.escapeCtrl.exitRadius ?? escapeCfg.exitRadius) || 2.2;

    this.phase = COOP_PHASES.PLAYING;
    this.cashEarned = 0;
    this.failReason = null;
    this.passed = false;
    this.shopEndsAt = 0;
    this.extractedPlayerIds = [];
    this.playerFlags = {};

    for (const p of players) {
      if (!p?.id) continue;
      this.playerFlags[p.id] = {
        id: p.id,
        pretending: false,
        crouching: Boolean(p.crouching),
        canPretend: false,
        inExit: false,
        operator: p.operator || 'volt',
      };
    }

    void now;
    return {
      day: this.day,
      roomId: this.roomId,
      cashQuota: this.cashQuota,
      levelConfig: scaledLevel,
      forcedNight: this.forcedNight,
    };
  }

  setPlayerFlag(playerId, flags = {}, props = []) {
    if (!playerId) return null;
    const { pretending, crouching, operator, position, x, z } = flags;
    const flag = this._ensurePlayerFlag(playerId, operator);
    if (typeof operator === 'string' && operator) {
      flag.operator = operator;
    }
    if (typeof crouching === 'boolean') {
      flag.crouching = crouching;
    }

    const pos = position ?? (typeof x === 'number' && typeof z === 'number' ? { x, z } : null);
    const hasProps = Array.isArray(props) && props.length > 0;
    if (pos && hasProps) {
      const mods = combineModifiers(flag.operator, this.ownedUpgrades);
      const radius = WORK_DESK_RADIUS + (Number(mods.pretendRadiusBonus) || 0);
      flag.canPretend = Boolean(findNearbyWorkDesk(pos, props, radius));
    }

    if (typeof pretending === 'boolean') {
      flag.pretending = pos && hasProps ? pretending && flag.canPretend : pretending;
    }

    return { ...flag };
  }

  registerSwing({
    playerId = null,
    operatorId = null,
    weaponId = 'bat',
    position = null,
    dir = null,
    charge = 0,
    props = [],
  } = {}) {
    void props;
    if (
      !this.bossSim
      || this.phase === COOP_PHASES.ENDED
      || this.phase === COOP_PHASES.SHOP
    ) {
      return [];
    }

    const resolvedOp = operatorId || (playerId && this.playerFlags[playerId]?.operator) || 'volt';
    const mods = combineModifiers(resolvedOp, this.ownedUpgrades);
    if (playerId && this.playerFlags[playerId]) {
      this.playerFlags[playerId].pretending = false;
    }

    const events = [];
    const pos = position ?? { x: 0, z: 0 };
    const spec = WEAPON_SPECS[weaponId] ?? WEAPON_SPECS.bat;

    // Melee swings interrupt nearby repair drones with operator-scaled stun duration.
    if (weaponId !== 'launcher') {
      const reach = (Number(spec.reach) || 2.8) + (Number(mods.reachBonus) || 0);
      const prevStunSec = this.bossSim.droneStunSec;
      this.bossSim.droneStunSec = prevStunSec * (Number(mods.droneStunMult) || 1);
      let interrupted = [];
      try {
        interrupted = this.bossSim.interruptRepairDrone(pos, dir, {
          weaponId,
          reach,
        });
      } finally {
        this.bossSim.droneStunSec = prevStunSec;
      }

      for (const drone of interrupted) {
        events.push({
          type: 'droneInterrupted',
          droneId: drone.id,
          playerId,
          weaponId,
          stunTimer: drone.stunTimer,
          position: { x: drone.x, z: drone.z },
        });
      }
      this.bossSim.pendingEvents.splice(0);
    }

    // Ranged or extended-reach camera disable check.
    if (this.cameraSystem) {
      const camReach = weaponId === 'launcher'
        ? (Number(mods.cameraDisableReach) || 12)
        : 4.2 + (Number(mods.reachBonus) || 0);
      const camDamage = mods.cameraOneShot ? 100 : 50;
      const camOrigin = {
        x: Number(pos.x) || 0,
        y: pos.y != null ? Number(pos.y) : 1.55,
        z: Number(pos.z) || 0,
      };
      const targetCam = this._findCameraInSwing(camOrigin, dir, camReach);
      if (targetCam) {
        const camEvents = this.cameraSystem.damageCamera(targetCam.id, camDamage, {
          playerId,
          operatorId: resolvedOp,
          weaponId,
        });
        events.push(...camEvents);
      }
    }

    // Noise emission scaled by modifiers; steel ball launcher emits a decoy lure.
    if (weaponId === 'launcher') {
      const res = this.bossSim.registerSteelBallImpact({ position: pos, material: 'metal' });
      if (res?.lure) {
        const durationMult = Number(mods.lureDurationMult) || 1;
        res.lure.remainingSec = 7 * durationMult;
        const intensityBonus = Number(mods.lureIntensityBonus) || 0;
        if (intensityBonus > 0) {
          res.lure.intensity = Math.min(100, res.lure.intensity + intensityBonus);
          this.bossSim.noiseLevel = Math.min(100, this.bossSim.noiseLevel + intensityBonus);
        }
      }
    } else {
      const noiseMult = Number(mods.noiseMult) || 1;
      const baseNoise = calculateWeaponNoise(weaponId, 'wood', { charge });
      const scaledNoise = Math.min(100, Math.round(baseNoise * noiseMult * 10) / 10);
      this.bossSim.emitNoise({
        x: Number(pos.x) || 0,
        z: Number(pos.z) || 0,
        baseNoise: scaledNoise,
        isLure: false,
        source: weaponId,
      });
    }

    return events;
  }

  registerPropDestroyed(prop, pos, { playerId = null, weaponId = 'bat', isExplosion = false } = {}) {
    if (!this.bossSim) return { trapTriggered: false };

    const position = pos ?? prop?.position ?? { x: 0, z: 0 };
    const operatorId = (playerId && this.playerFlags[playerId]?.operator) || 'volt';
    const mods = combineModifiers(operatorId, this.ownedUpgrades);
    const noiseMult = Number(mods.noiseMult) || 1;

    if (isExplosion) {
      this.registerExplosion(position);
    } else {
      const baseNoise = calculateWeaponNoise(weaponId, prop?.material || 'wood', { destroyed: true });
      const scaledNoise = Math.min(100, Math.round(baseNoise * noiseMult * 10) / 10);
      this.bossSim.emitNoise({
        x: Number(position.x) || 0,
        z: Number(position.z) || 0,
        baseNoise: scaledNoise,
        destroyed: true,
        source: weaponId,
      });
    }

    if (prop?.isTrap || prop?.modifier === 'trap') {
      if (!isExplosion) {
        this.bossSim.registerExplosion({ position });
      }
      return { trapTriggered: true };
    }

    return { trapTriggered: false };
  }

  registerExplosion(pos) {
    if (!this.bossSim) return [];
    this.bossSim.registerExplosion({ position: pos });
    if (this.cameraSystem) {
      return this.cameraSystem.applyExplosion(pos, { radius: 5.5, damage: 100 });
    }
    return [];
  }

  activateRage() {
    if (!this.bossSim) return false;
    return this.bossSim.activateRage();
  }

  _pickPrimaryTarget(activePlayers) {
    if (activePlayers.length === 0) return null;
    const bossPos = this.bossSim.boss;
    const nonPretending = activePlayers.filter((p) => {
      const flag = this.playerFlags[p.id];
      return !(flag?.pretending && flag?.canPretend);
    });
    const pool = nonPretending.length > 0 ? nonPretending : activePlayers;

    let best = pool[0];
    let bestDist = Infinity;
    for (const p of pool) {
      const dist = Math.hypot((Number(p.x) || 0) - bossPos.x, (Number(p.z) || 0) - bossPos.z);
      if (dist < bestDist) {
        best = p;
        bestDist = dist;
      }
    }
    return best;
  }

  _updateCamerasForSquad(safeDt, activePlayers, props, events) {
    if (!this.cameraSystem || safeDt <= 0) return;

    this.cameraSystem.elapsed += safeDt;
    for (const cam of this.cameraSystem.cameras) {
      if (cam.disabled || !cam.active) continue;

      if (cam.sweepSpeed !== 0 && cam.sweepAmplitude !== 0) {
        cam.sweepPhase += safeDt * cam.sweepSpeed;
        cam.yaw = cam.baseYaw + Math.sin(cam.sweepPhase) * cam.sweepAmplitude;
      }

      if (cam.cooldownRemaining > 0) {
        cam.cooldownRemaining = Math.max(0, cam.cooldownRemaining - safeDt);
      }

      let spottedPos = null;
      for (const p of activePlayers) {
        const flag = this.playerFlags[p.id];
        const pPos = {
          x: Number(p.x) || 0,
          y: p.y != null ? Number(p.y) : (flag?.crouching ? 1.0 : 1.55),
          z: Number(p.z) || 0,
        };
        if (this.cameraSystem.canSee(cam, pPos, props)) {
          spottedPos = pPos;
          break;
        }
      }

      if (spottedPos) {
        cam.detection = Math.min(1, cam.detection + safeDt / Math.max(0.05, cam.detectionTime));
        if (cam.detection >= 1 && cam.cooldownRemaining <= 0) {
          cam.alerted = true;
          cam.cooldownRemaining = cam.alertCooldown;
          this.cameraSystem.alertCount += 1;
          const camAlert = {
            type: 'cameraAlert',
            cameraId: cam.id,
            roomId: cam.roomId,
            position: { ...cam.position },
            targetPosition: spottedPos,
            detection: 1,
            alertCount: this.cameraSystem.alertCount,
            time: this.cameraSystem.elapsed,
          };
          events.push(camAlert);
          for (const listener of this.cameraSystem.listeners) {
            listener(camAlert);
          }

          this.bossSim.emitNoise({
            x: spottedPos.x,
            z: spottedPos.z,
            baseNoise: Math.max(this.bossSim.level.bossConfig.alertThreshold, 85),
            isLure: true,
            durationSec: 7.0,
            source: 'camera_alert',
          });
          if (this.bossSim.pendingEvents.length > 0) {
            events.push(...this.bossSim.pendingEvents.splice(0));
          }
        }
      } else {
        cam.detection = Math.max(0, cam.detection - safeDt / Math.max(0.05, cam.decayTime));
        if (cam.detection === 0) {
          cam.alerted = false;
        }
      }
    }
  }

  step(dt, { players = [], props = [], destroyedValue = 0, now = 0 } = {}) {
    const safeDt = Math.max(0, Number(dt) || 0);
    const events = [];

    if (this.phase === COOP_PHASES.ENDED) {
      return events;
    }

    if (this.phase === COOP_PHASES.SHOP) {
      if (this.shopEndsAt > 0 && now >= this.shopEndsAt) {
        events.push({ type: 'shopExpired', day: this.day, now });
      }
      return events;
    }

    if (!this.bossSim) {
      return events;
    }

    this.cashEarned = Math.max(0, Number(destroyedValue) || 0);
    const activePlayers = players.filter(isPlayerActive);

    // Sync per-player stealth flags and compute canPretend with operator radius bonuses.
    for (const p of activePlayers) {
      const op = p.operator || this.playerFlags[p.id]?.operator || 'volt';
      const flag = this._ensurePlayerFlag(p.id, op);
      flag.operator = op;
      if (typeof p.crouching === 'boolean') flag.crouching = p.crouching;
      if (typeof p.pretending === 'boolean') flag.pretending = p.pretending;

      const mods = combineModifiers(op, this.ownedUpgrades);
      const radius = WORK_DESK_RADIUS + (Number(mods.pretendRadiusBonus) || 0);
      flag.canPretend = Boolean(findNearbyWorkDesk(p, props, radius));
      if (!flag.canPretend) {
        flag.pretending = false;
      }
    }

    const primary = this._pickPrimaryTarget(activePlayers);
    const primaryFlag = primary ? this.playerFlags[primary.id] : null;
    const hidePrimaryForBonusPretend = Boolean(
      primary
      && primaryFlag?.pretending
      && primaryFlag?.canPretend
      && !this.bossSim.boss.spottedPlayer
      && this.bossSim.boss.state !== BOSS_STATES.CHASING,
    );

    // Prevent bossMode's shift timer from terminating the simulation while escape alarm runs.
    if (
      this.phase === COOP_PHASES.ESCAPE
      && this.bossSim.elapsedSec + safeDt >= this.bossSim.level.timeLimitSec - 0.05
    ) {
      this.bossSim.elapsedSec = Math.max(0, this.bossSim.level.timeLimitSec - safeDt - 0.05);
    }

    let bossEvents;
    if (!primary || hidePrimaryForBonusPretend) {
      const savedPlayer = { ...this.bossSim.player };
      this.bossSim.player.x = 9999;
      this.bossSim.player.z = 9999;
      bossEvents = this.bossSim.step(safeDt, {
        props,
        cashEarned: this.cashEarned,
      });
      this.bossSim.player = primary
        ? {
            ...savedPlayer,
            x: Number(primary.x) || 0,
            z: Number(primary.z) || 0,
            crouching: Boolean(primaryFlag?.crouching),
            pretendingToWork: Boolean(primaryFlag?.pretending),
            canPretendToWork: Boolean(primaryFlag?.canPretend),
            spotted: false,
          }
        : savedPlayer;
    } else {
      bossEvents = this.bossSim.step(safeDt, {
        player: {
          x: Number(primary.x) || 0,
          z: Number(primary.z) || 0,
          crouching: Boolean(primaryFlag?.crouching),
          pretendingToWork: Boolean(primaryFlag?.pretending),
        },
        props,
        cashEarned: this.cashEarned,
      });
    }

    // Check every other active player against the Boss vision cone + LOS.
    if (
      this.bossSim.status === 'playing'
      && this.bossSim.boss.state !== BOSS_STATES.ABSENT
      && this.bossSim.boss.state !== BOSS_STATES.SCARED
    ) {
      for (const p of activePlayers) {
        if (primary && p.id === primary.id) continue;
        const flag = this.playerFlags[p.id];
        if (
          flag?.pretending
          && flag?.canPretend
          && !this.bossSim.boss.spottedPlayer
          && this.bossSim.boss.state !== BOSS_STATES.CHASING
        ) {
          continue;
        }
        const visionRange = flag?.crouching
          ? this.bossSim.level.bossConfig.visionRange * CROUCH_VISION_MULT
          : this.bossSim.level.bossConfig.visionRange;
        const inCone = isPointInVisionCone(
          this.bossSim.boss,
          this.bossSim.boss.facingRad,
          p,
          visionRange,
          this.bossSim.level.bossConfig.visionHalfAngleRad,
        );
        if (inCone && hasLineOfSight(this.bossSim.boss, p, props)) {
          this.bossSim.player.x = Number(p.x) || 0;
          this.bossSim.player.z = Number(p.z) || 0;
          this.bossSim._onPlayerSpotted();
          if (this.bossSim.pendingEvents.length > 0) {
            bossEvents.push(...this.bossSim.pendingEvents.splice(0));
          }
          if (this.bossSim.status !== 'playing') {
            break;
          }
        }
      }
    }

    for (const ev of bossEvents) {
      if (ev.type === 'propRepaired' && ev.valueDeducted > 0) {
        this.cashEarned = Math.max(0, this.cashEarned - ev.valueDeducted);
      }
      events.push(ev);
    }

    // Check every active player against security cameras.
    this._updateCamerasForSquad(safeDt, activePlayers, props, events);

    // Three-strike firing overrides all phases except ENDED.
    if (this.bossSim.status === 'failed' && this.bossSim.failReason === 'fired') {
      this.phase = COOP_PHASES.ENDED;
      this.failReason = 'fired';
      this.passed = false;
      events.push({ type: 'shiftFailed', reason: 'fired', day: this.day });
      return events;
    }

    if (this.phase === COOP_PHASES.PLAYING && this.cashEarned >= this.cashQuota) {
      this.phase = COOP_PHASES.ESCAPE;
      if (this.escapeCtrl) {
        this.escapeCtrl.triggerAlarm(this.bossSim.elapsedSec);
      }
      const esc = this._getEscapeState();
      events.push({
        type: 'escapeStarted',
        remainingSec: esc.remainingSec,
        exitPos: esc.exitPos,
        exitRadius: esc.exitRadius,
      });
    } else if (this.phase === COOP_PHASES.ESCAPE && this.escapeCtrl) {
      const playerPositions = activePlayers.map((p) => ({
        id: p.id,
        x: Number(p.x) || 0,
        z: Number(p.z) || 0,
        alive: (p.hp ?? 100) > 0,
      }));
      const escEv = this.escapeCtrl.step(safeDt, playerPositions);
      const esc = this._getEscapeState();
      const extracted = [];

      for (const p of activePlayers) {
        const dist = Math.hypot(
          (Number(p.x) || 0) - esc.exitPos.x,
          (Number(p.z) || 0) - esc.exitPos.z,
        );
        const inExit = dist <= esc.exitRadius;
        const flag = this._ensurePlayerFlag(p.id, p.operator || 'volt');
        flag.inExit = inExit;
        if (inExit) extracted.push(p.id);
      }
      this.extractedPlayerIds = Array.isArray(escEv?.extractedIds)
        ? [...escEv.extractedIds]
        : extracted;

      if (escEv?.type === 'escapeSuccess') {
        const bonusCash = Number(escEv.bonusCash) || 0;
        const dayPayout = Math.round(this.cashEarned * 0.45) + bonusCash;
        this.teamWallet += dayPayout;
        const rank = evaluateRank(this.levelConfig, this.cashEarned);
        this.dayHistory.push({
          day: this.day,
          roomId: this.roomId,
          cashEarned: this.cashEarned,
          cashQuota: this.cashQuota,
          rank,
          bonusCash,
          payout: dayPayout,
          passed: true,
        });
        this.phase = COOP_PHASES.SHOP;
        this.shopEndsAt = now + SHOP_INTERMISSION_MS;
        this.passed = true;
        events.push({
          type: 'dayCompleted',
          day: this.day,
          rank,
          bonusCash,
          payout: dayPayout,
          teamWallet: this.teamWallet,
          extractedIds: [...this.extractedPlayerIds],
        });
      } else if (escEv?.type === 'escapeTimeout') {
        this.phase = COOP_PHASES.ENDED;
        this.failReason = 'escape_timeout';
        this.passed = false;
        events.push({
          type: 'shiftFailed',
          reason: 'escape_timeout',
          day: this.day,
        });
      }
    }

    if (this.phase === COOP_PHASES.PLAYING && this.bossSim.status === 'failed') {
      this.phase = COOP_PHASES.ENDED;
      this.failReason = this.bossSim.failReason || 'quota_missed';
      this.passed = false;
      events.push({
        type: 'shiftFailed',
        reason: this.failReason,
        day: this.day,
      });
    }

    return events;
  }

  buyTeamUpgrade(upgradeId) {
    if (this.phase !== COOP_PHASES.SHOP) {
      return {
        ok: false,
        wallet: this.teamWallet,
        ownedUpgrades: [...this.ownedUpgrades],
        upgrade: null,
        reason: 'not_in_shop',
      };
    }

    const result = buyUpgrade(this.teamWallet, this.ownedUpgrades, upgradeId);
    if (result.ok) {
      this.teamWallet = result.wallet;
      this.ownedUpgrades = [...result.ownedUpgrades];
    }
    return {
      ...result,
      ownedUpgrades: [...this.ownedUpgrades],
    };
  }

  getModifiersFor(operatorId) {
    return combineModifiers(operatorId, this.ownedUpgrades);
  }

  getPublicSnapshot(now = 0) {
    const bossSnap = this.bossSim ? this.bossSim.getSnapshot() : null;
    const esc = this._getEscapeState();
    const unionBonus = this.ownedUpgrades.includes('union_shield') ? 1 : 0;

    return {
      day: this.day,
      roomId: this.roomId,
      levelName: this.levelConfig?.name ? { ...this.levelConfig.name } : null,
      dayTagEs: this.dayTagEs,
      dayTagEn: this.dayTagEn,
      phase: this.phase,
      teamWallet: this.teamWallet,
      ownedUpgrades: [...this.ownedUpgrades],
      shopEndsAt: this.shopEndsAt,
      shopRemainingMs:
        this.phase === COOP_PHASES.SHOP && this.shopEndsAt > 0
          ? Math.max(0, this.shopEndsAt - now)
          : 0,
      cashQuota: this.cashQuota,
      cashEarned: this.cashEarned,
      strikes: bossSnap ? bossSnap.strikes : 0,
      maxStrikes: bossSnap ? bossSnap.maxStrikes : 3 + unionBonus,
      timeRemainingSec: bossSnap
        ? bossSnap.timeRemainingSec
        : (this.levelConfig?.timeLimitSec ?? 0),
      escapeRemainingSec:
        this.phase === COOP_PHASES.ESCAPE
          ? Number(esc.remainingSec.toFixed(3))
          : 0,
      exitPos: esc.exitPos,
      exitRadius: esc.exitRadius,
      extractedPlayerIds: [...this.extractedPlayerIds],
      noise: bossSnap
        ? bossSnap.noise
        : {
            level: 0,
            alertThreshold: this.levelConfig?.bossConfig?.alertThreshold ?? 75,
            lures: [],
          },
      boss: bossSnap ? bossSnap.boss : null,
      repairDrones: bossSnap ? bossSnap.repairDrones : [],
      cameras: this.cameraSystem
        ? this.cameraSystem.cameras.map((c) => ({
            id: c.id,
            roomId: c.roomId,
            position: cloneVec3(c.position),
            baseYaw: c.baseYaw,
            yaw: c.yaw,
            pitch: c.pitch,
            range: c.range,
            fovRad: c.fovRad,
            detection: Number(c.detection.toFixed(3)),
            alerted: c.alerted,
            active: c.active,
            disabled: c.disabled,
            hp: c.hp,
            maxHp: c.maxHp,
            disabledBy: c.disabledBy,
          }))
        : [],
      propModifiers: this.propModifiers.map((m) => ({ ...m })),
      playerFlags: clonePlayerFlagsMap(this.playerFlags),
      dayHistory: this.dayHistory.map((h) => ({ ...h })),
      failReason: this.failReason,
      passed: this.passed,
      forcedNight: this.forcedNight,
    };
  }

  serialize() {
    return {
      day: this.day,
      teamWallet: this.teamWallet,
      ownedUpgrades: [...this.ownedUpgrades],
      phase: this.phase,
      shopEndsAt: this.shopEndsAt,
      dayHistory: this.dayHistory.map((h) => ({ ...h })),
      failReason: this.failReason,
      passed: this.passed,
      roomId: this.roomId,
      levelConfig: cloneLevelConfig(this.levelConfig),
      cashQuota: this.cashQuota,
      cashEarned: this.cashEarned,
      dayTagEs: this.dayTagEs,
      dayTagEn: this.dayTagEn,
      forcedNight: this.forcedNight,
      exitPos: cloneVecXZ(this.exitPos),
      exitRadius: this.exitRadius,
      extractedPlayerIds: [...this.extractedPlayerIds],
      propModifiers: this.propModifiers.map((m) => ({ ...m })),
      playerFlags: clonePlayerFlagsMap(this.playerFlags),
      bossSim: serializeBossSim(this.bossSim),
      cameraSystem: serializeCameraSystem(this.cameraSystem),
      escapeCtrl: this.escapeCtrl ? this.escapeCtrl.serialize() : null,
    };
  }

  static deserialize(data) {
    if (!data || typeof data !== 'object') {
      return new CoopShiftSimulation();
    }

    const levelConfig = cloneLevelConfig(data.levelConfig) ?? getLevelConfig(data.day ?? 1);
    const escapeCtrl = data.escapeCtrl ? EscapePhaseController.deserialize(data.escapeCtrl) : null;
    const sim = new CoopShiftSimulation({
      day: data.day ?? 1,
      teamWallet: data.teamWallet ?? 0,
      ownedUpgrades: data.ownedUpgrades ?? [],
      phase: data.phase ?? COOP_PHASES.PLAYING,
      shopEndsAt: data.shopEndsAt ?? 0,
      dayHistory: data.dayHistory ?? [],
      failReason: data.failReason ?? null,
      passed: Boolean(data.passed),
      roomId: data.roomId ?? levelConfig.roomId ?? 'real_office',
      levelConfig,
      cashQuota: data.cashQuota ?? levelConfig.cashQuota,
      cashEarned: data.cashEarned ?? 0,
      dayTagEs: data.dayTagEs ?? '',
      dayTagEn: data.dayTagEn ?? '',
      forcedNight: data.forcedNight ?? levelConfig.hazardFlags?.forcedNight,
      exitPos: data.exitPos ?? escapeCtrl?.exitPos ?? { x: 0, z: 5.5 },
      exitRadius: data.exitRadius ?? escapeCtrl?.exitRadius ?? 2.2,
      extractedPlayerIds: data.extractedPlayerIds ?? [],
      propModifiers: data.propModifiers ?? [],
      playerFlags: data.playerFlags ?? {},
      bossSim: deserializeBossSim(data.bossSim, levelConfig),
      cameraSystem: deserializeCameraSystem(data.cameraSystem),
      escapeCtrl,
    });

    return sim;
  }
}

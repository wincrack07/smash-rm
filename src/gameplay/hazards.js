import { ROOM_W, ROOM_D, ROOM_H } from '../rooms/dimensions.js';
import { createRng, rngRange } from '../utils/prng.js';

export const PROP_MODIFIER = Object.freeze({
  ARMORED: 'armored',
  TRAP: 'trap',
  PRIORITY: 'priority',
});

export const CAMERA_DEFAULTS = Object.freeze({
  range: 10.5,
  fovRad: (58 * Math.PI) / 180,
  pitchRad: -0.42,
  sweepAmplitude: 0.62,
  sweepSpeed: 0.85,
  detectionTime: 1.2,
  decayTime: 1.6,
  alertCooldown: 4.0,
  hp: 25,
  hitRadius: 0.45,
});

const HALF_W = ROOM_W / 2;
const HALF_D = ROOM_D / 2;
const MOUNT_Y = Number((ROOM_H - 0.65).toFixed(2));
const INSET = 0.45;

// Deterministic corner/wall camera anchor presets derived from ROOM_W, ROOM_D, ROOM_H.
const ROOM_CAMERA_ANCHORS = {
  real_office: [
    { x: -HALF_W + INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.75 },
    { x: 0, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.5 },
  ],
  office: [
    { x: -HALF_W + INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.75 },
    { x: -HALF_W + INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.25 },
  ],
  bar: [
    { x: -HALF_W + INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.75 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.75 },
  ],
  arcade: [
    { x: 0, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.5 },
    { x: -HALF_W + INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.75 },
  ],
  chaos: [
    { x: -HALF_W + INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: -HALF_D + INSET, baseYaw: Math.PI * 0.75 },
    { x: -HALF_W + INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.25 },
    { x: HALF_W - INSET, y: MOUNT_Y, z: HALF_D - INSET, baseYaw: -Math.PI * 0.75 },
  ],
};

function toVec3(v) {
  if (!v) return { x: 0, y: 0, z: 0 };
  if (Array.isArray(v)) {
    return { x: Number(v[0]) || 0, y: Number(v[1]) || 0, z: Number(v[2]) || 0 };
  }
  return { x: Number(v.x) || 0, y: Number(v.y) || 0, z: Number(v.z) || 0 };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function distSq(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Forward unit vector for a camera given horizontal yaw (0 = +X, PI/2 = +Z) and vertical pitch.
 */
export function getCameraForward(yaw, pitch = 0) {
  const cp = Math.cos(pitch);
  return {
    x: Math.cos(yaw) * cp,
    y: Math.sin(pitch),
    z: Math.sin(yaw) * cp,
  };
}

/**
 * Engine-agnostic segment vs AABB intersection test (slab method).
 * Returns true if segment [a, b] intersects the box defined by [min, max].
 */
export function segmentIntersectsAABB(a, b, boxMin, boxMax) {
  let tMin = 0;
  let tMax = 1;
  const axes = ['x', 'y', 'z'];

  for (const axis of axes) {
    const start = a[axis];
    const dir = b[axis] - start;
    const minB = boxMin[axis];
    const maxB = boxMax[axis];

    if (Math.abs(dir) < 1e-8) {
      if (start < minB || start > maxB) return false;
    } else {
      const inv = 1 / dir;
      let t1 = (minB - start) * inv;
      let t2 = (maxB - start) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return false;
    }
  }
  return tMax >= 0 && tMin <= 1;
}

function getOccluderBounds(occluder) {
  if (!occluder || occluder.destroyed) return null;
  if (occluder.min && occluder.max) {
    return { min: toVec3(occluder.min), max: toVec3(occluder.max) };
  }
  if (occluder.position && occluder.halfExtents) {
    const pos = toVec3(occluder.position);
    const he = toVec3(occluder.halfExtents);
    // Props in SMASH.RM are placed with position.y at base (y=0) and extend upwards by 2*halfExtents.y,
    // unless centerY is explicitly flagged.
    const cy = occluder.centeredY ? pos.y : pos.y + he.y;
    return {
      min: { x: pos.x - he.x, y: cy - he.y, z: pos.z - he.z },
      max: { x: pos.x + he.x, y: cy + he.y, z: pos.z + he.z },
    };
  }
  return null;
}

function hasLineOfSight(origin, target, occluders) {
  if (!occluders || occluders.length === 0) return true;
  for (const occ of occluders) {
    const bounds = getOccluderBounds(occ);
    if (!bounds) continue;
    if (segmentIntersectsAABB(origin, target, bounds.min, bounds.max)) {
      return false;
    }
  }
  return true;
}

function distanceToSegmentSq(point, segA, segB) {
  const vx = segB.x - segA.x;
  const vy = segB.y - segA.y;
  const vz = segB.z - segA.z;
  const lenSq = vx * vx + vy * vy + vz * vz;
  if (lenSq < 1e-10) return distSq(point, segA);
  const t = clamp(
    ((point.x - segA.x) * vx + (point.y - segA.y) * vy + (point.z - segA.z) * vz) / lenSq,
    0,
    1,
  );
  const proj = {
    x: segA.x + vx * t,
    y: segA.y + vy * t,
    z: segA.z + vz * t,
  };
  return distSq(point, proj);
}

/**
 * Deterministic security camera placement for a given room preset and seed.
 */
export function buildRoomCameras(roomId = 'office', seed = 'DEMO', options = {}) {
  const rng = createRng(`cameras::${roomId}::${seed}`);
  const anchors = ROOM_CAMERA_ANCHORS[roomId] || ROOM_CAMERA_ANCHORS.office;
  const requestedCount = options.count != null
    ? clamp(Math.floor(options.count), 0, anchors.length)
    : Math.min(2, anchors.length);

  const sweepSpeedMult = options.sweepSpeedMult ?? 1;
  const detectionTime = options.detectionTime ?? CAMERA_DEFAULTS.detectionTime;
  const decayTime = options.decayTime ?? CAMERA_DEFAULTS.decayTime;
  const alertCooldown = options.alertCooldown ?? CAMERA_DEFAULTS.alertCooldown;
  const range = options.range ?? CAMERA_DEFAULTS.range;
  const fovRad = options.fovRad ?? CAMERA_DEFAULTS.fovRad;
  const hp = options.hp ?? CAMERA_DEFAULTS.hp;
  const hitRadius = options.hitRadius ?? CAMERA_DEFAULTS.hitRadius;

  const cameras = [];
  for (let i = 0; i < requestedCount; i++) {
    const anchor = anchors[i];
    const sweepAmplitude = options.sweepAmplitude ?? Number(rngRange(rng, 0.52, 0.72).toFixed(3));
    const sweepSpeed = Number((rngRange(rng, 0.72, 1.02) * sweepSpeedMult).toFixed(3));
    const initialPhase = Number(rngRange(rng, 0, Math.PI * 2).toFixed(3));
    const yaw = anchor.baseYaw + Math.sin(initialPhase) * sweepAmplitude;

    cameras.push({
      id: `cam_${roomId}_${i + 1}`,
      roomId,
      position: {
        x: clamp(anchor.x, -HALF_W + 0.2, HALF_W - 0.2),
        y: clamp(anchor.y, 1.2, ROOM_H - 0.2),
        z: clamp(anchor.z, -HALF_D + 0.2, HALF_D - 0.2),
      },
      baseYaw: anchor.baseYaw,
      yaw,
      pitch: options.pitchRad ?? CAMERA_DEFAULTS.pitchRad,
      sweepAmplitude,
      sweepSpeed,
      sweepPhase: initialPhase,
      range,
      fovRad,
      detectionTime,
      decayTime,
      alertCooldown,
      cooldownRemaining: 0,
      detection: 0,
      alerted: false,
      active: true,
      disabled: false,
      hp,
      maxHp: hp,
      hitRadius,
      disabledBy: null,
    });
  }

  return cameras;
}

/**
 * Engine-agnostic Security Camera hazard system.
 * Handles deterministic room placement, yaw oscillation, vision cone + LOS detection buildup,
 * and remote destruction/disabling by projectiles or explosions.
 */
export class SecurityCameraSystem {
  constructor({ roomId = 'office', seed = 'DEMO', cameras = null, onEvent = null, ...options } = {}) {
    this.roomId = roomId;
    this.seed = seed;
    this.cameras = cameras
      ? cameras.map((c, idx) => ({
          id: c.id || `cam_${roomId}_${idx + 1}`,
          roomId: c.roomId || roomId,
          position: toVec3(c.position),
          baseYaw: c.baseYaw ?? 0,
          yaw: c.yaw ?? c.baseYaw ?? 0,
          pitch: c.pitch ?? CAMERA_DEFAULTS.pitchRad,
          sweepAmplitude: c.sweepAmplitude ?? CAMERA_DEFAULTS.sweepAmplitude,
          sweepSpeed: c.sweepSpeed ?? CAMERA_DEFAULTS.sweepSpeed,
          sweepPhase: c.sweepPhase ?? 0,
          range: c.range ?? CAMERA_DEFAULTS.range,
          fovRad: c.fovRad ?? CAMERA_DEFAULTS.fovRad,
          detectionTime: c.detectionTime ?? CAMERA_DEFAULTS.detectionTime,
          decayTime: c.decayTime ?? CAMERA_DEFAULTS.decayTime,
          alertCooldown: c.alertCooldown ?? CAMERA_DEFAULTS.alertCooldown,
          cooldownRemaining: c.cooldownRemaining ?? 0,
          detection: c.detection ?? 0,
          alerted: Boolean(c.alerted),
          active: c.disabled ? false : (c.active ?? true),
          disabled: Boolean(c.disabled),
          hp: c.hp ?? CAMERA_DEFAULTS.hp,
          maxHp: c.maxHp ?? c.hp ?? CAMERA_DEFAULTS.hp,
          hitRadius: c.hitRadius ?? CAMERA_DEFAULTS.hitRadius,
          disabledBy: c.disabledBy ?? null,
        }))
      : buildRoomCameras(roomId, seed, options);

    this.listeners = [];
    if (typeof onEvent === 'function') this.listeners.push(onEvent);
    this.alertCount = 0;
    this.disabledCount = this.cameras.filter((c) => c.disabled).length;
    this.elapsed = 0;
  }

  subscribe(listener) {
    if (typeof listener === 'function') this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== listener);
    };
  }

  _emit(event, batch) {
    batch.push(event);
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  getCamera(cameraId) {
    return this.cameras.find((c) => c.id === cameraId) || null;
  }

  getCameras() {
    return this.cameras;
  }

  getActiveCount() {
    return this.cameras.filter((c) => c.active && !c.disabled).length;
  }

  getDisabledCount() {
    return this.cameras.filter((c) => c.disabled).length;
  }

  getMaxDetection() {
    let max = 0;
    for (const cam of this.cameras) {
      if (!cam.disabled && cam.detection > max) max = cam.detection;
    }
    return max;
  }

  /**
   * Checks whether a target point is inside a camera's vision cone and unobstructed.
   */
  canSee(camera, targetPos, occluders = []) {
    if (!camera || camera.disabled || !camera.active || !targetPos) return false;
    const target = toVec3(targetPos);
    const dx = target.x - camera.position.x;
    const dy = target.y - camera.position.y;
    const dz = target.z - camera.position.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > camera.range * camera.range) return false;

    const dist = Math.sqrt(d2);
    if (dist > 1e-6) {
      const fwd = getCameraForward(camera.yaw, camera.pitch);
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist;
      const cosHalfFov = Math.cos(camera.fovRad * 0.5);
      if (dot < cosHalfFov) return false;
    }

    return hasLineOfSight(camera.position, target, occluders);
  }

  /**
   * Advances camera sweep oscillation and detection buildup timers.
   * Returns any events emitted during this step (e.g. `cameraAlert`).
   */
  update(dt, playerPos = null, occluders = []) {
    const step = Math.max(0, Number(dt) || 0);
    const events = [];
    if (step === 0) return events;

    this.elapsed += step;

    for (const cam of this.cameras) {
      if (cam.disabled || !cam.active) continue;

      // Sweeping yaw oscillation
      if (cam.sweepSpeed !== 0 && cam.sweepAmplitude !== 0) {
        cam.sweepPhase += step * cam.sweepSpeed;
        cam.yaw = cam.baseYaw + Math.sin(cam.sweepPhase) * cam.sweepAmplitude;
      }

      if (cam.cooldownRemaining > 0) {
        cam.cooldownRemaining = Math.max(0, cam.cooldownRemaining - step);
      }

      const visible = playerPos ? this.canSee(cam, playerPos, occluders) : false;

      if (visible) {
        cam.detection = clamp(cam.detection + step / Math.max(0.05, cam.detectionTime), 0, 1);
        if (cam.detection >= 1 && cam.cooldownRemaining <= 0) {
          cam.alerted = true;
          cam.cooldownRemaining = cam.alertCooldown;
          this.alertCount += 1;
          this._emit(
            {
              type: 'cameraAlert',
              cameraId: cam.id,
              roomId: cam.roomId,
              position: { ...cam.position },
              detection: 1,
              alertCount: this.alertCount,
              time: this.elapsed,
            },
            events,
          );
        }
      } else {
        cam.detection = clamp(cam.detection - step / Math.max(0.05, cam.decayTime), 0, 1);
        if (cam.detection === 0) {
          cam.alerted = false;
        }
      }
    }

    return events;
  }

  /**
   * Damages or disables a specific camera by ID.
   */
  damageCamera(cameraId, damage = 25, source = {}) {
    const events = [];
    const cam = this.getCamera(cameraId);
    if (!cam || cam.disabled) return events;

    const amount = Math.max(0, Number(damage) || 0);
    cam.hp = Math.max(0, cam.hp - amount);

    if (cam.hp <= 0) {
      cam.disabled = true;
      cam.active = false;
      cam.detection = 0;
      cam.alerted = false;
      cam.disabledBy = source?.weaponId || source?.cause || 'unknown';
      this.disabledCount = this.getDisabledCount();
      this._emit(
        {
          type: 'cameraDisabled',
          cameraId: cam.id,
          roomId: cam.roomId,
          position: { ...cam.position },
          source: { ...source },
          disabledCount: this.disabledCount,
          totalCount: this.cameras.length,
          time: this.elapsed,
        },
        events,
      );
    }

    return events;
  }

  /**
   * Checks a projectile position (or swept segment from prevPos -> pos) against active cameras.
   * Intended for ranged tools like Steel Ball (`launcher` / weapon `4`) or thrown props.
   */
  applyProjectileHit(pos, { radius = 0.22, damage = 58, prevPos = null, source = { weaponId: 'launcher' } } = {}) {
    const events = [];
    const current = toVec3(pos);
    const prev = prevPos ? toVec3(prevPos) : null;

    for (const cam of this.cameras) {
      if (cam.disabled || !cam.active) continue;
      const hitDist = cam.hitRadius + Math.max(0, radius);
      const d2 = prev ? distanceToSegmentSq(cam.position, prev, current) : distSq(cam.position, current);
      if (d2 <= hitDist * hitDist) {
        const camEvents = this.damageCamera(cam.id, damage, source);
        events.push(...camEvents);
        break; // Single projectile hits one camera
      }
    }

    return events;
  }

  /**
   * Applies an explosion (e.g. pressurized CO2 canister blast) to all cameras within radius.
   */
  applyExplosion(center, { radius = 4.5, damage = 90, source = { cause: 'co2', isExplosion: true } } = {}) {
    const events = [];
    const origin = toVec3(center);
    const r = Math.max(0.1, radius);

    for (const cam of this.cameras) {
      if (cam.disabled || !cam.active) continue;
      const d = Math.sqrt(distSq(cam.position, origin));
      if (d <= r + cam.hitRadius) {
        const falloff = clamp(1 - (d / (r + cam.hitRadius)) * 0.5, 0.35, 1);
        const camEvents = this.damageCamera(cam.id, Math.round(damage * falloff), source);
        events.push(...camEvents);
      }
    }

    return events;
  }
}

// Prop classification pools aligned with src/props/propSpecs.js
const PRIORITY_PREFERRED_TYPES = new Set([
  'grafana_tv',
  'ceiling_tv',
  'macbook_pro',
  'ultrawide_monitor',
  'dev_monitor_real',
  'pc_tower',
  'arcade_cabinet',
  'pos_kiosk',
  'pos_tablet',
  'office_printer',
  'crt_monitor',
  'acoustic_guitar',
]);

const TRAP_PREFERRED_TYPES = new Set([
  'coffee_mug',
  'iced_coffee_cup',
  'red_bucket_cup',
  'green_alien',
  'ceramic_vase',
  'framed_kpi_art',
  'aquaman_poster',
  'water_cooler',
]);

const ARMORED_PREFERRED_TYPES = new Set([
  'office_desk',
  'metal_shelf',
  'bench_desk_white',
  'white_cabinet',
  'pc_tower',
  'arcade_cabinet',
  'office_printer',
  'bar_stool',
  'ergo_chair',
  'gaming_chair',
  'wine_crate_rack',
  'crt_monitor',
]);

const TRAP_LABELS = {
  coffee_mug: { es: 'Taza del Jefe', en: "Boss's Coffee Mug" },
  iced_coffee_cup: { es: 'Café Helado del Jefe', en: "Boss's Iced Coffee" },
  red_bucket_cup: { es: 'Termo VIP del Jefe', en: "Boss's VIP Tumbler" },
  green_alien: { es: 'Trofeo Alien del CEO', en: "CEO's Alien Trophy" },
  ceramic_vase: { es: 'Trofeo de Porcelana', en: 'Porcelain Trophy' },
  framed_kpi_art: { es: 'Alarma / Cuadro Restringido', en: 'Restricted Alarm Frame' },
  aquaman_poster: { es: 'Póster Prohibido del Jefe', en: "Boss's Prized Poster" },
  water_cooler: { es: 'Estación de Alarma / Agua', en: 'Alarmed Water Cooler' },
  default: { es: 'Objeto Prohibido (Trampa)', en: 'Forbidden Prop (Trap)' },
};

function deterministicShuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickFromCandidates(pool, preferredSet, count, excludedIds, rng) {
  const preferred = deterministicShuffle(
    pool.filter((p) => !excludedIds.has(p.id) && preferredSet.has(p.type)),
    rng,
  );
  const fallback = deterministicShuffle(
    pool.filter((p) => !excludedIds.has(p.id) && !preferredSet.has(p.type)),
    rng,
  );
  const chosen = [];
  for (const candidate of [...preferred, ...fallback]) {
    if (chosen.length >= count) break;
    excludedIds.add(candidate.id);
    chosen.push(candidate);
  }
  return chosen;
}

/**
 * Deterministically assigns `priority`, `trap`, and `armored` modifiers to a room's props.
 * Works on any plain prop objects (no Three.js/Babylon.js dependency).
 */
export function assignPropModifiers(props, options = {}) {
  const {
    seed = 'DEMO',
    roomId = 'office',
    priorityCount = 3,
    trapCount = 2,
    armoredCount = 3,
    armorHpMultiplier = 1.75,
    armorResistance = 0.25,
    trapPenalty = 500,
    priorityValueMultiplier = 1.5,
    mutate = true,
  } = options;

  const list = mutate ? props : props.map((p) => ({ ...p }));
  const rng = createRng(`modifiers::${roomId}::${seed}`);

  // Reset modifier fields cleanly on every prop
  for (const prop of list) {
    prop.modifier = null;
    prop.armored = false;
    prop.armorBroken = false;
    prop.armorResistance = 1;
    prop.isTrap = false;
    prop.alertPenalty = 0;
    prop.priorityTarget = false;
    prop.valueBonusMult = 1;
  }

  // Never tag explosive canisters as traps/armored/priority so chain-reaction barrels stay readable
  const eligible = list.filter((p) => !p.explosive && p.type !== 'pressurized_canister');
  const usedIds = new Set();

  const priorities = pickFromCandidates(eligible, PRIORITY_PREFERRED_TYPES, Math.max(0, priorityCount), usedIds, rng);
  for (const prop of priorities) {
    prop.modifier = PROP_MODIFIER.PRIORITY;
    prop.priorityTarget = true;
    prop.valueBonusMult = priorityValueMultiplier;
  }

  const traps = pickFromCandidates(eligible, TRAP_PREFERRED_TYPES, Math.max(0, trapCount), usedIds, rng);
  for (const prop of traps) {
    const label = TRAP_LABELS[prop.type] || TRAP_LABELS.default;
    prop.modifier = PROP_MODIFIER.TRAP;
    prop.isTrap = true;
    prop.alertPenalty = trapPenalty;
    prop.trapLabelEs = label.es;
    prop.trapLabelEn = label.en;
  }

  const armored = pickFromCandidates(eligible, ARMORED_PREFERRED_TYPES, Math.max(0, armoredCount), usedIds, rng);
  for (const prop of armored) {
    const baseMaxHp = prop.maxHp ?? prop.hp ?? 40;
    const boostedHp = Math.round(baseMaxHp * armorHpMultiplier);
    prop.modifier = PROP_MODIFIER.ARMORED;
    prop.armored = true;
    prop.armorBroken = false;
    prop.armorResistance = armorResistance;
    prop.baseMaxHp = baseMaxHp;
    prop.maxHp = boostedHp;
    prop.hp = boostedHp;
  }

  return {
    props: list,
    priorities,
    traps,
    armored,
  };
}

/**
 * Determines whether an incoming hit breaks armor cleanly.
 * Armor is broken by charged hits, Sledgehammer (`sledge` / key `2`), or CO2/explosive blasts.
 */
export function isArmorBreakingHit(hit = {}) {
  const weapon = String(hit.weaponId || '').toLowerCase();
  const cause = String(hit.cause || '').toLowerCase();
  return Boolean(
    hit.charged
    || (typeof hit.charge === 'number' && hit.charge >= 0.65)
    || weapon === 'sledge'
    || weapon === '2'
    || hit.isExplosion
    || cause === 'co2'
    || cause === 'explosion'
    || cause === 'canister',
  );
}

/**
 * Resolves damage against a prop respecting `armored` resistance/breaking rules
 * and emitting a high-alert `trapTriggered` event if a `trap` prop is broken.
 */
export function resolvePropDamage(prop, hit = {}) {
  const events = [];
  if (!prop || prop.destroyed) {
    return {
      effectiveDamage: 0,
      remainingHp: prop ? Math.max(0, prop.hp || 0) : 0,
      destroyed: Boolean(prop?.destroyed),
      armorMitigated: false,
      armorBrokenNow: false,
      trapTriggered: false,
      events,
    };
  }

  const rawDamage = Math.max(0, Number(hit.damage) || 0);
  let effectiveDamage = rawDamage;
  let armorMitigated = false;
  let armorBrokenNow = false;

  if (prop.armored && !prop.armorBroken) {
    if (isArmorBreakingHit(hit)) {
      prop.armorBroken = true;
      armorBrokenNow = true;
      events.push({
        type: 'armorBroken',
        propId: prop.id,
        propType: prop.type,
        weaponId: hit.weaponId || null,
        cause: hit.cause || (hit.isExplosion ? 'explosion' : 'heavy'),
      });
    } else {
      const resistance = prop.armorResistance ?? 0.25;
      effectiveDamage = rawDamage > 0 ? Math.max(1, Math.round(rawDamage * resistance)) : 0;
      armorMitigated = true;
    }
  }

  prop.hp = Math.max(0, (prop.hp ?? prop.maxHp ?? 10) - effectiveDamage);
  const destroyed = prop.hp <= 0;
  let trapTriggered = false;

  if (destroyed) {
    prop.destroyed = true;
    if (prop.isTrap || prop.modifier === PROP_MODIFIER.TRAP) {
      trapTriggered = true;
      const fallbackLabel = TRAP_LABELS[prop.type] || TRAP_LABELS.default;
      events.push({
        type: 'trapTriggered',
        propId: prop.id,
        propType: prop.type,
        labelEs: prop.trapLabelEs || fallbackLabel.es,
        labelEn: prop.trapLabelEn || fallbackLabel.en,
        penalty: prop.alertPenalty ?? 500,
        alertLevel: 'high',
      });
    }
  }

  return {
    effectiveDamage,
    remainingHp: prop.hp,
    destroyed,
    armorMitigated,
    armorBrokenNow,
    trapTriggered,
    events,
  };
}

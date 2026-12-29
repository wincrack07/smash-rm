// Engine-agnostic social deduction simulation for SMASH.RM ("El Infiltrado / Sabotaje Corporativo").
// Pure deterministic logic with zero rendering engine dependencies.

import { createRng } from '../utils/prng.js';
import { ROOM_W, ROOM_D } from '../rooms/dimensions.js';
import { cleanText } from '../multiplayer/protocol.js';

export const INFILTRATOR_ROLES = Object.freeze({
  EMPLOYEE: 'employee',
  SABOTEUR: 'saboteur',
});

export const INFILTRATOR_PHASES = Object.freeze({
  PLAYING: 'playing',
  MEETING: 'meeting',
  VOTE_RESULT: 'vote_result',
  ENDED: 'ended',
});

export const SABOTAGE_TYPES = Object.freeze({
  LIGHTS: 'lights',
  CO2: 'co2',
});

export const MEETING_DURATION_MS = 35000;
export const VOTE_RESULT_MS = 5000;
export const SABOTAGE_COOLDOWN_MS = 28000;
export const LIGHTS_DURATION_MS = 18000;
export const CO2_DURATION_MS = 25000;
export const MEETING_COOLDOWN_MS = 18000;
export const TASK_DURATION_MS = 2200;

const TASK_REACH_M = 2.4;
const REPORT_REACH_M = 3.8;
const EMERGENCY_REACH_M = 2.8;
const TASKS_PER_PLAYER = 3;
const MAX_CHAT_MESSAGES = 40;
const MAX_CHAT_LENGTH = 120;
const LAYOUT_MARGIN = 1.1;

export const QUICK_CHATS = Object.freeze([
  Object.freeze({ id: 'where', es: '¿Dónde estabas?', en: 'Where were you?' }),
  Object.freeze({ id: 'saw_vip', es: 'Vi a alguien romper un VIP', en: 'I saw someone break a VIP' }),
  Object.freeze({ id: 'doing_tasks', es: 'Estaba haciendo tareas', en: 'I was doing tasks' }),
  Object.freeze({ id: 'skip_vote', es: 'Votemos saltar', en: "Let's skip the vote" }),
  Object.freeze({ id: 'lights_cut', es: 'Cortaron la luz', en: 'They cut the lights' }),
  Object.freeze({ id: 'suspect', es: 'Suspecho de...', en: 'I suspect...' }),
  Object.freeze({ id: 'saw_co2', es: 'Sabotearon el CO₂', en: 'They sabotaged the CO₂' }),
  Object.freeze({ id: 'alibi', es: 'Estaba cerca de las estaciones', en: 'I was near the stations' }),
]);

const ICONIC_VIP_TYPES = new Set([
  'grafana_tv',
  'ceiling_tv',
  'green_alien',
  'pos_kiosk',
  'arcade_cabinet',
  'ultrawide_monitor',
  'macbook_pro',
  'pos_tablet',
  'dev_monitor_real',
  'office_printer',
  'crt_monitor',
  'pc_tower',
  'acoustic_guitar',
  'ceramic_vase',
]);

const ROOM_STATION_LAYOUTS = Object.freeze({
  real_office: Object.freeze({
    stations: Object.freeze([
      Object.freeze({ id: 'station_1', x: -4.5, z: 2.2, nameEs: 'Estación Norte', nameEn: 'North Desk' }),
      Object.freeze({ id: 'station_2', x: -4.5, z: -2.0, nameEs: 'Estación Sur', nameEn: 'South Desk' }),
      Object.freeze({ id: 'station_3', x: -2.2, z: -4.4, nameEs: 'Archivo Blanco', nameEn: 'White Cabinet' }),
      Object.freeze({ id: 'station_4', x: 1.5, z: 2.5, nameEs: 'Terminal POS', nameEn: 'POS Terminal' }),
      Object.freeze({ id: 'station_5', x: 4.2, z: -1.8, nameEs: 'Bahía Ventanal', nameEn: 'Window Bay' }),
    ]),
    lightsSwitch: Object.freeze({ x: -5.4, z: 3.6, nameEs: 'Panel Eléctrico', nameEn: 'Breaker Panel' }),
    co2Valve: Object.freeze({ x: 0.1, z: -4.5, nameEs: 'Válvula CO₂', nameEn: 'CO₂ Valve' }),
    meetingButton: Object.freeze({ x: -0.3, z: 3.8, nameEs: 'Botón de Reunión', nameEn: 'Meeting Button' }),
  }),
  office: Object.freeze({
    stations: Object.freeze([
      Object.freeze({ id: 'station_1', x: -4.1, z: -1.0, nameEs: 'Escritorio Oeste', nameEn: 'West Desk' }),
      Object.freeze({ id: 'station_2', x: 4.1, z: -1.0, nameEs: 'Escritorio Este', nameEn: 'East Desk' }),
      Object.freeze({ id: 'station_3', x: 0.0, z: -3.3, nameEs: 'Panel de Cristal', nameEn: 'Glass Partition' }),
      Object.freeze({ id: 'station_4', x: -4.8, z: 2.2, nameEs: 'Dispensador', nameEn: 'Water Corner' }),
      Object.freeze({ id: 'station_5', x: 4.8, z: 2.0, nameEs: 'Estantería Metálica', nameEn: 'Metal Shelf' }),
    ]),
    lightsSwitch: Object.freeze({ x: -5.5, z: -2.4, nameEs: 'Panel Eléctrico', nameEn: 'Breaker Panel' }),
    co2Valve: Object.freeze({ x: 5.2, z: -3.4, nameEs: 'Válvula CO₂', nameEn: 'CO₂ Valve' }),
    meetingButton: Object.freeze({ x: 0.0, z: 2.6, nameEs: 'Botón de Reunión', nameEn: 'Meeting Button' }),
  }),
  bar: Object.freeze({
    stations: Object.freeze([
      Object.freeze({ id: 'station_1', x: -3.6, z: -2.4, nameEs: 'Cava Oeste', nameEn: 'West Rack' }),
      Object.freeze({ id: 'station_2', x: 3.6, z: -2.4, nameEs: 'Cava Este', nameEn: 'East Rack' }),
      Object.freeze({ id: 'station_3', x: 0.0, z: -3.5, nameEs: 'Barra Central', nameEn: 'Back Bar' }),
      Object.freeze({ id: 'station_4', x: -2.8, z: 2.6, nameEs: 'Caja Izquierda', nameEn: 'Left Register' }),
      Object.freeze({ id: 'station_5', x: 3.6, z: 2.2, nameEs: 'Zona Enfriador', nameEn: 'Cooler Bay' }),
    ]),
    lightsSwitch: Object.freeze({ x: -5.4, z: 0.8, nameEs: 'Panel Eléctrico', nameEn: 'Breaker Panel' }),
    co2Valve: Object.freeze({ x: 0.0, z: -4.7, nameEs: 'Válvula CO₂', nameEn: 'CO₂ Valve' }),
    meetingButton: Object.freeze({ x: 0.0, z: 2.8, nameEs: 'Botón de Reunión', nameEn: 'Meeting Button' }),
  }),
  arcade: Object.freeze({
    stations: Object.freeze([
      Object.freeze({ id: 'station_1', x: -2.6, z: -2.4, nameEs: 'Gabinete Alfa', nameEn: 'Arcade Alpha' }),
      Object.freeze({ id: 'station_2', x: 2.6, z: -2.4, nameEs: 'Gabinete Omega', nameEn: 'Arcade Omega' }),
      Object.freeze({ id: 'station_3', x: 0.0, z: -2.8, nameEs: 'Servidor Retro', nameEn: 'Retro Server' }),
      Object.freeze({ id: 'station_4', x: -4.6, z: 2.1, nameEs: 'Cabina de Audio', nameEn: 'Audio Booth' }),
      Object.freeze({ id: 'station_5', x: 4.6, z: 1.9, nameEs: 'Zona Snack', nameEn: 'Snack Corner' }),
    ]),
    lightsSwitch: Object.freeze({ x: -5.4, z: -1.2, nameEs: 'Panel Eléctrico', nameEn: 'Breaker Panel' }),
    co2Valve: Object.freeze({ x: 1.4, z: -4.5, nameEs: 'Válvula CO₂', nameEn: 'CO₂ Valve' }),
    meetingButton: Object.freeze({ x: 0.0, z: 2.7, nameEs: 'Botón de Reunión', nameEn: 'Meeting Button' }),
  }),
  chaos: Object.freeze({
    stations: Object.freeze([
      Object.freeze({ id: 'station_1', x: -3.8, z: -2.2, nameEs: 'Terminal Noroeste', nameEn: 'NW Terminal' }),
      Object.freeze({ id: 'station_2', x: 3.8, z: -2.2, nameEs: 'Terminal Noreste', nameEn: 'NE Terminal' }),
      Object.freeze({ id: 'station_3', x: -2.4, z: 2.0, nameEs: 'Consola de Carga', nameEn: 'Cargo Console' }),
      Object.freeze({ id: 'station_4', x: 2.6, z: 2.1, nameEs: 'Estación Acústica', nameEn: 'Sound Rig' }),
      Object.freeze({ id: 'station_5', x: 0.0, z: -3.5, nameEs: 'Nodo Central', nameEn: 'Central Node' }),
    ]),
    lightsSwitch: Object.freeze({ x: -5.4, z: 0.6, nameEs: 'Panel Eléctrico', nameEn: 'Breaker Panel' }),
    co2Valve: Object.freeze({ x: 0.0, z: -4.7, nameEs: 'Válvula CO₂', nameEn: 'CO₂ Valve' }),
    meetingButton: Object.freeze({ x: 0.0, z: 3.0, nameEs: 'Botón de Reunión', nameEn: 'Meeting Button' }),
  }),
});

function clampCoord(value, halfSpan, margin = LAYOUT_MARGIN) {
  const limit = Math.max(0, halfSpan - margin);
  return Math.max(-limit, Math.min(limit, value));
}

function roundCoord(value) {
  return Math.round(value * 100) / 100;
}

function cloneFixture(item, halfW, halfD) {
  const out = {
    x: roundCoord(clampCoord(item.x, halfW)),
    z: roundCoord(clampCoord(item.z, halfD)),
    nameEs: item.nameEs,
    nameEn: item.nameEn,
  };
  if (item.id) out.id = item.id;
  return out;
}

export function buildTaskStations(roomId = 'real_office', roomW = ROOM_W, roomD = ROOM_D) {
  const template = ROOM_STATION_LAYOUTS[roomId] ?? ROOM_STATION_LAYOUTS.real_office;
  const halfW = (Number(roomW) || ROOM_W) / 2;
  const halfD = (Number(roomD) || ROOM_D) / 2;
  return {
    stations: template.stations.map((s) => cloneFixture(s, halfW, halfD)),
    lightsSwitch: cloneFixture(template.lightsSwitch, halfW, halfD),
    co2Valve: cloneFixture(template.co2Valve, halfW, halfD),
    meetingButton: cloneFixture(template.meetingButton, halfW, halfD),
  };
}

function getPosXZ(pos) {
  if (!pos) return { x: 0, z: 0 };
  return { x: Number(pos.x) || 0, z: Number(pos.z) || 0 };
}

function distXZ(a, b) {
  if (!a || !b) return Infinity;
  const ax = Number(a.x);
  const az = Number(a.z);
  const bx = Number(b.x);
  const bz = Number(b.z);
  if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) {
    return Infinity;
  }
  return Math.hypot(ax - bx, az - bz);
}

function shuffleWithRng(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function isExplosiveProp(prop) {
  return Boolean(prop.explosive) || prop.type === 'pressurized_canister';
}

function scoreVipCandidate(prop) {
  let score = 0;
  if (ICONIC_VIP_TYPES.has(prop.type)) score += 1000;
  if (prop.material === 'electronics') score += 500;
  else if (prop.material === 'ceramic' || prop.material === 'glass') score += 150;
  score += Number(prop.value) || 0;
  return score;
}

function cloneMeeting(meeting) {
  if (!meeting) return null;
  return {
    reason: meeting.reason,
    callerId: meeting.callerId,
    targetPropId: meeting.targetPropId ?? null,
    startedAt: meeting.startedAt,
    endsAt: meeting.endsAt,
    votes: { ...meeting.votes },
    chat: meeting.chat.map((m) => ({ ...m })),
  };
}

function cloneResult(result) {
  if (!result) return null;
  return {
    ejectedId: result.ejectedId ?? null,
    ejectedName: result.ejectedName ?? null,
    revealedRole: result.revealedRole ?? null,
    tieOrSkip: Boolean(result.tieOrSkip),
    votes: { ...result.votes },
    endsAt: result.endsAt,
  };
}

export class InfiltratorSimulation {
  constructor({
    roomId = 'real_office',
    seed = 'DEMO',
    players = [],
    props = [],
    now = 0,
    initialSabotageCooldownMs = 0,
    initialMeetingCooldownMs = 0,
  } = {}) {
    this.roomId = roomId;
    this.seed = seed;
    this.initialPlayerCount = players.length;

    const rng = createRng(`infiltrator::${roomId}::${seed}`);
    const layout = buildTaskStations(roomId);
    this.stations = layout.stations;
    this.lightsSwitch = layout.lightsSwitch;
    this.co2Valve = layout.co2Valve;
    this.meetingButton = layout.meetingButton;

    this.playerStates = new Map();
    const saboteurCount = players.length === 0
      ? 0
      : Math.min(players.length, players.length >= 6 ? 2 : 1);
    const shuffledIndices = shuffleWithRng(
      players.map((_, idx) => idx),
      rng,
    );
    const saboteurIndices = new Set(shuffledIndices.slice(0, saboteurCount));
    const stationIds = this.stations.map((s) => s.id);

    players.forEach((player, idx) => {
      const id = player.id;
      const slot = Number.isInteger(player.slot) ? player.slot : idx;
      const name = typeof player.name === 'string' && player.name.trim()
        ? player.name
        : `Player ${slot + 1}`;
      const role = saboteurIndices.has(idx)
        ? INFILTRATOR_ROLES.SABOTEUR
        : INFILTRATOR_ROLES.EMPLOYEE;
      const assignedTasks = shuffleWithRng(stationIds, rng).slice(
        0,
        Math.min(TASKS_PER_PLAYER, stationIds.length),
      );

      this.playerStates.set(String(id), {
        id,
        name,
        slot,
        role,
        alive: true,
        ejected: false,
        left: false,
        pretending: false,
        weaponHidden: true,
        emergencyUsed: false,
        assignedTasks,
        completedTasks: [],
        activeTask: null,
      });
    });

    const eligible = props.filter((p) => p && !p.destroyed && !isExplosiveProp(p));
    const vipCount = eligible.length === 0
      ? 0
      : Math.min(
          eligible.length,
          Math.min(4, Math.max(3, Math.ceil(players.length * 0.75))),
        );
    const ranked = eligible
      .map((prop) => ({ prop, score: scoreVipCandidate(prop), tie: rng() }))
      .sort((a, b) => (b.score - a.score) || (b.tie - a.tie) || String(a.prop.id).localeCompare(String(b.prop.id)));

    this.vipPropIds = [];
    this.vipState = new Map();
    for (const entry of ranked.slice(0, vipCount)) {
      const prop = entry.prop;
      prop.vipTarget = true;
      this.vipPropIds.push(prop.id);
      this.vipState.set(String(prop.id), {
        id: prop.id,
        destroyed: false,
        reported: false,
        pos: getPosXZ(prop.position),
      });
    }

    this.sabotage = null;
    this.sabotageCooldownUntil = now + Math.max(0, Number(initialSabotageCooldownMs) || 0);
    this.meeting = null;
    this.meetingCooldownUntil = now + Math.max(0, Number(initialMeetingCooldownMs) || 0);
    this.lastResult = null;
    this.winner = null;
    this.winReason = null;
    this.phase = INFILTRATOR_PHASES.PLAYING;
    this.voteResultEndsAt = 0;
    this.chatSeq = 0;
  }

  _getPlayer(playerId) {
    if (playerId === null || playerId === undefined) return null;
    return this.playerStates.get(String(playerId)) ?? null;
  }

  _getAlivePlayers() {
    const alive = [];
    for (const p of this.playerStates.values()) {
      if (p.alive && !p.ejected && !p.left) alive.push(p);
    }
    return alive;
  }

  _getRemainingVipCount() {
    let remaining = 0;
    for (const vip of this.vipState.values()) {
      if (!vip.destroyed) remaining++;
    }
    return remaining;
  }

  _getEmployeeTaskCounts() {
    let total = 0;
    let done = 0;
    for (const p of this.playerStates.values()) {
      if (p.role !== INFILTRATOR_ROLES.EMPLOYEE || p.left) continue;
      const assigned = new Set(p.assignedTasks);
      total += assigned.size;
      for (const taskId of p.completedTasks) {
        if (assigned.has(taskId)) done++;
      }
    }
    return { total, done };
  }

  _allAliveVoted() {
    if (!this.meeting) return false;
    const alive = this._getAlivePlayers();
    if (alive.length === 0) return false;
    return alive.every((p) => Object.prototype.hasOwnProperty.call(this.meeting.votes, String(p.id)));
  }

  _endMatch(winner, winReason, now = 0) {
    if (this.phase === INFILTRATOR_PHASES.ENDED) return null;
    this.winner = winner;
    this.winReason = winReason;
    this.phase = INFILTRATOR_PHASES.ENDED;
    this.meeting = null;
    for (const p of this.playerStates.values()) {
      p.pretending = false;
      p.activeTask = null;
    }
    return { type: 'matchEnded', winner, winReason, at: now };
  }

  _validateTaskAction(playerId, stationId, playerPos) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return { ok: false, reason: 'wrong_phase' };
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return { ok: false, reason: 'not_alive' };
    if (p.role !== INFILTRATOR_ROLES.EMPLOYEE) return { ok: false, reason: 'not_employee' };
    if (!p.assignedTasks.includes(stationId)) return { ok: false, reason: 'unassigned_task' };
    if (p.completedTasks.includes(stationId)) return { ok: false, reason: 'already_completed' };
    const station = this.stations.find((s) => s.id === stationId);
    if (!station) return { ok: false, reason: 'invalid_station' };
    if (distXZ(playerPos, station) > TASK_REACH_M) return { ok: false, reason: 'too_far' };
    return { ok: true, player: p, station };
  }

  getRolePayload(playerId) {
    const p = this._getPlayer(playerId);
    if (!p) return null;
    const teammates = p.role === INFILTRATOR_ROLES.SABOTEUR
      ? [...this.playerStates.values()]
          .filter((other) => other.role === INFILTRATOR_ROLES.SABOTEUR && String(other.id) !== String(p.id))
          .map((other) => other.id)
      : [];
    return {
      role: p.role,
      teammates,
      assignedTasks: [...p.assignedTasks],
      completedTasks: [...p.completedTasks],
      vipPropIds: [...this.vipPropIds],
    };
  }

  canDamageProp(playerId, prop) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING || !prop) return false;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return false;
    const isVip = prop.vipTarget === true || this.vipState.has(String(prop.id));
    if (isVip && p.role !== INFILTRATOR_ROLES.SABOTEUR) return false;
    return true;
  }

  revealWeapon(playerId) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left || p.role !== INFILTRATOR_ROLES.SABOTEUR) return null;
    p.weaponHidden = false;
    return p.weaponHidden;
  }

  toggleHideWeapon(playerId) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left || p.role !== INFILTRATOR_ROLES.SABOTEUR) return null;
    p.weaponHidden = !p.weaponHidden;
    return p.weaponHidden;
  }

  togglePretend(playerId) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return null;
    p.pretending = !p.pretending;
    return p.pretending;
  }

  onPropDestroyed(prop, actorId, now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING || !prop) return null;
    const vip = this.vipState.get(String(prop.id));
    if (!vip || vip.destroyed) return null;

    vip.destroyed = true;
    if (prop.position) {
      vip.pos = getPosXZ(prop.position);
    }

    const actor = this._getPlayer(actorId);
    if (actor) {
      actor.weaponHidden = false;
    }

    const remainingVip = this._getRemainingVipCount();
    const event = {
      type: 'vipDestroyed',
      propId: vip.id,
      remainingVip,
      at: now,
    };

    if (remainingVip === 0) {
      this._endMatch('saboteurs', 'vip_destroyed', now);
    }
    return event;
  }

  startOrStepTask(playerId, stationId, playerPos, now = 0) {
    const check = this._validateTaskAction(playerId, stationId, playerPos);
    if (!check.ok) return { ok: false, reason: check.reason };
    const { player: p } = check;

    if (!p.activeTask || p.activeTask.stationId !== stationId) {
      p.activeTask = { stationId, startedAt: now, finishAt: now + TASK_DURATION_MS };
    }
    if (now >= p.activeTask.finishAt) {
      return this.completeTask(playerId, stationId, playerPos, now);
    }
    return {
      ok: true,
      completed: false,
      stationId,
      finishAt: p.activeTask.finishAt,
      remainingMs: Math.max(0, p.activeTask.finishAt - now),
      taskProgress: this.getTaskProgress(),
    };
  }

  completeTask(playerId, stationId, playerPos, now = 0) {
    const check = this._validateTaskAction(playerId, stationId, playerPos);
    if (!check.ok) return { ok: false, reason: check.reason };
    const { player: p } = check;

    p.completedTasks.push(stationId);
    p.activeTask = null;
    p.pretending = false;

    const taskProgress = this.getTaskProgress();
    const { total } = this._getEmployeeTaskCounts();
    if (taskProgress >= 100 && total > 0) {
      this._endMatch('employees', 'tasks_complete', now);
    }
    return { ok: true, stationId, taskProgress };
  }

  triggerSabotage(playerId, sabotageType, now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left || p.role !== INFILTRATOR_ROLES.SABOTEUR) return null;
    if (sabotageType !== SABOTAGE_TYPES.LIGHTS && sabotageType !== SABOTAGE_TYPES.CO2) return null;
    if (this.sabotage || now < this.sabotageCooldownUntil) return null;

    const duration = sabotageType === SABOTAGE_TYPES.LIGHTS
      ? LIGHTS_DURATION_MS
      : CO2_DURATION_MS;
    this.sabotage = {
      type: sabotageType,
      by: p.id,
      startedAt: now,
      endsAt: now + duration,
    };
    return {
      type: 'sabotageStarted',
      sabotageType,
      endsAt: this.sabotage.endsAt,
    };
  }

  fixSabotage(playerId, playerPos, now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING || !this.sabotage) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return null;

    const fixture = this.sabotage.type === SABOTAGE_TYPES.LIGHTS
      ? this.lightsSwitch
      : this.co2Valve;
    if (distXZ(playerPos, fixture) > TASK_REACH_M) return null;

    const sabotageType = this.sabotage.type;
    this.sabotage = null;
    this.sabotageCooldownUntil = now + SABOTAGE_COOLDOWN_MS;
    return {
      type: 'sabotageFixed',
      by: p.id,
      sabotageType,
      at: now,
    };
  }

  callMeeting(playerId, playerPos, props = [], now = 0, { isReport = false } = {}) {
    if (this.phase !== INFILTRATOR_PHASES.PLAYING) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return null;

    let targetPropId = null;
    if (isReport) {
      const propById = new Map();
      if (Array.isArray(props)) {
        for (const pr of props) {
          if (pr && pr.id !== undefined && pr.id !== null) {
            propById.set(String(pr.id), pr);
          }
        }
      }

      let bestVip = null;
      let bestDist = Infinity;
      for (const vip of this.vipState.values()) {
        if (!vip.destroyed || vip.reported) continue;
        const propRef = propById.get(String(vip.id));
        const dStored = distXZ(playerPos, vip.pos);
        const dLive = propRef?.position ? distXZ(playerPos, propRef.position) : Infinity;
        const d = Math.min(dStored, dLive);
        if (d <= REPORT_REACH_M && d < bestDist) {
          bestDist = d;
          bestVip = vip;
        }
      }
      if (!bestVip) return null;
      bestVip.reported = true;
      targetPropId = bestVip.id;
    } else {
      if (p.emergencyUsed) return null;
      if (now < this.meetingCooldownUntil) return null;
      if (this.sabotage && this.sabotage.type === SABOTAGE_TYPES.CO2) return null;
      if (distXZ(playerPos, this.meetingButton) > EMERGENCY_REACH_M) return null;
      p.emergencyUsed = true;
    }

    for (const member of this.playerStates.values()) {
      member.pretending = false;
      member.activeTask = null;
    }

    this.phase = INFILTRATOR_PHASES.MEETING;
    this.meeting = {
      reason: isReport ? 'report' : 'emergency',
      callerId: p.id,
      targetPropId,
      startedAt: now,
      endsAt: now + MEETING_DURATION_MS,
      votes: {},
      chat: [],
    };
    return {
      type: 'meetingStarted',
      reason: this.meeting.reason,
      callerId: p.id,
      targetPropId,
      endsAt: this.meeting.endsAt,
    };
  }

  postChat(playerId, text, now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.MEETING || !this.meeting) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return null;

    const cleaned = cleanText(text, MAX_CHAT_LENGTH);
    if (!cleaned) return null;

    this.chatSeq += 1;
    const msg = {
      id: this.chatSeq,
      playerId: p.id,
      text: cleaned,
      at: now,
    };
    this.meeting.chat.push(msg);
    if (this.meeting.chat.length > MAX_CHAT_MESSAGES) {
      this.meeting.chat.splice(0, this.meeting.chat.length - MAX_CHAT_MESSAGES);
    }
    return { ...msg };
  }

  castVote(playerId, targetId, now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.MEETING || !this.meeting) return null;
    const p = this._getPlayer(playerId);
    if (!p || !p.alive || p.ejected || p.left) return null;

    const voterKey = String(p.id);
    if (Object.prototype.hasOwnProperty.call(this.meeting.votes, voterKey)) return null;

    let normalizedTarget = 'skip';
    if (targetId !== 'skip') {
      const target = this._getPlayer(targetId);
      if (!target || !target.alive || target.ejected || target.left) return null;
      normalizedTarget = target.id;
    }

    this.meeting.votes[voterKey] = normalizedTarget;
    const summary = {
      type: 'voteCast',
      voterId: p.id,
      votesCount: Object.keys(this.meeting.votes).length,
      aliveCount: this._getAlivePlayers().length,
      resolved: false,
    };

    if (this._allAliveVoted()) {
      const result = this.resolveMeeting(now);
      summary.resolved = true;
      summary.result = result;
    }
    return summary;
  }

  resolveMeeting(now = 0) {
    if (this.phase !== INFILTRATOR_PHASES.MEETING || !this.meeting) return null;

    let skipCount = 0;
    const tally = new Map();
    for (const vote of Object.values(this.meeting.votes)) {
      if (vote === 'skip') {
        skipCount += 1;
      } else {
        const key = String(vote);
        tally.set(key, (tally.get(key) ?? 0) + 1);
      }
    }

    let topKey = null;
    let topCount = 0;
    let tied = false;
    for (const [key, count] of tally.entries()) {
      if (count > topCount) {
        topKey = key;
        topCount = count;
        tied = false;
      } else if (count === topCount) {
        tied = true;
      }
    }

    let ejectedId = null;
    let ejectedName = null;
    let revealedRole = null;
    let tieOrSkip = true;

    if (topKey !== null && !tied && topCount > skipCount) {
      const victim = this.playerStates.get(topKey);
      if (victim) {
        victim.alive = false;
        victim.ejected = true;
        victim.pretending = false;
        victim.activeTask = null;
        ejectedId = victim.id;
        ejectedName = victim.name;
        revealedRole = victim.role;
        tieOrSkip = false;
      }
    }

    const endsAt = now + VOTE_RESULT_MS;
    this.lastResult = {
      ejectedId,
      ejectedName,
      revealedRole,
      tieOrSkip,
      votes: { ...this.meeting.votes },
      endsAt,
    };
    this.phase = INFILTRATOR_PHASES.VOTE_RESULT;
    this.voteResultEndsAt = endsAt;

    return {
      type: 'meetingResolved',
      ...cloneResult(this.lastResult),
    };
  }

  checkWinConditions(now = 0) {
    if (this.phase === INFILTRATOR_PHASES.ENDED) return null;

    let aliveSaboteurs = 0;
    let aliveEmployees = 0;
    let anyEjected = false;
    for (const p of this.playerStates.values()) {
      if (p.ejected) anyEjected = true;
      if (!p.alive || p.ejected || p.left) continue;
      if (p.role === INFILTRATOR_ROLES.SABOTEUR) aliveSaboteurs += 1;
      else aliveEmployees += 1;
    }

    if (aliveSaboteurs === 0 && (this.initialPlayerCount >= 2 || anyEjected)) {
      return this._endMatch('employees', 'saboteurs_ejected', now);
    }
    if (this.initialPlayerCount >= 3 && aliveSaboteurs >= aliveEmployees) {
      return this._endMatch('saboteurs', 'outnumbered', now);
    }
    if (this.vipPropIds.length > 0 && this._getRemainingVipCount() === 0) {
      return this._endMatch('saboteurs', 'vip_destroyed', now);
    }
    const { total } = this._getEmployeeTaskCounts();
    if (total > 0 && this.getTaskProgress() >= 100) {
      return this._endMatch('employees', 'tasks_complete', now);
    }
    return null;
  }

  advance(now = 0) {
    const events = [];

    if (this.phase === INFILTRATOR_PHASES.PLAYING) {
      if (this.sabotage && now >= this.sabotage.endsAt) {
        if (this.sabotage.type === SABOTAGE_TYPES.CO2) {
          const endEv = this._endMatch('saboteurs', 'co2_critical', now);
          if (endEv) events.push(endEv);
        } else {
          this.sabotage = null;
          this.sabotageCooldownUntil = now + SABOTAGE_COOLDOWN_MS;
          events.push({ type: 'lightsRestored', at: now });
        }
      }
    } else if (this.phase === INFILTRATOR_PHASES.MEETING) {
      if (this.meeting && now >= this.meeting.endsAt) {
        const res = this.resolveMeeting(now);
        if (res) events.push(res);
      }
    } else if (this.phase === INFILTRATOR_PHASES.VOTE_RESULT) {
      if (now >= this.voteResultEndsAt) {
        this.meeting = null;
        this.meetingCooldownUntil = now + MEETING_COOLDOWN_MS;
        this.phase = INFILTRATOR_PHASES.PLAYING;
        const winEv = this.checkWinConditions(now);
        if (winEv) events.push(winEv);
        else {
          events.push({
            type: 'meetingEnded',
            at: now,
            meetingCooldownUntil: this.meetingCooldownUntil,
          });
        }
      }
    }

    return events;
  }

  handlePlayerLeave(playerId, now = 0) {
    const p = this._getPlayer(playerId);
    if (!p || p.left) return null;
    p.left = true;
    p.alive = false;
    p.pretending = false;
    p.activeTask = null;

    if (this.phase === INFILTRATOR_PHASES.ENDED) return null;
    const winEv = this.checkWinConditions(now);
    if (!winEv && this.phase === INFILTRATOR_PHASES.MEETING && this._allAliveVoted()) {
      return this.resolveMeeting(now);
    }
    return winEv;
  }

  getTaskProgress() {
    const { total, done } = this._getEmployeeTaskCounts();
    if (total === 0) return 0;
    if (done >= total) return 100;
    return Math.min(99, Math.floor((done / total) * 100));
  }

  getPublicSnapshot() {
    const brokenVipPropIds = [];
    const reportedVipPropIds = [];
    for (const id of this.vipPropIds) {
      const vip = this.vipState.get(String(id));
      if (!vip) continue;
      if (vip.destroyed) brokenVipPropIds.push(vip.id);
      if (vip.reported) reportedVipPropIds.push(vip.id);
    }

    const revealAll = this.phase === INFILTRATOR_PHASES.ENDED;
    const players = [...this.playerStates.values()].map((p) => ({
      id: p.id,
      alive: p.alive,
      ejected: p.ejected,
      pretending: p.pretending,
      weaponHidden: p.weaponHidden,
      revealedRole: (p.ejected || revealAll) ? p.role : null,
      emergencyUsed: p.emergencyUsed,
    }));

    return {
      phase: this.phase,
      winner: this.winner,
      winReason: this.winReason,
      taskProgress: this.getTaskProgress(),
      vipTotal: this.vipPropIds.length,
      vipRemaining: this._getRemainingVipCount(),
      vipPropIds: [...this.vipPropIds],
      brokenVipPropIds,
      reportedVipPropIds,
      stations: this.stations.map((s) => ({ ...s })),
      lightsSwitch: { ...this.lightsSwitch },
      co2Valve: { ...this.co2Valve },
      meetingButton: { ...this.meetingButton },
      sabotage: this.sabotage
        ? {
            type: this.sabotage.type,
            startedAt: this.sabotage.startedAt,
            endsAt: this.sabotage.endsAt,
          }
        : null,
      sabotageCooldownUntil: this.sabotageCooldownUntil,
      meetingCooldownUntil: this.meetingCooldownUntil,
      meeting: cloneMeeting(this.meeting),
      lastResult: cloneResult(this.lastResult),
      players,
    };
  }

  serialize() {
    return {
      version: 1,
      roomId: this.roomId,
      seed: this.seed,
      initialPlayerCount: this.initialPlayerCount,
      stations: this.stations.map((s) => ({ ...s })),
      lightsSwitch: { ...this.lightsSwitch },
      co2Valve: { ...this.co2Valve },
      meetingButton: { ...this.meetingButton },
      playerStates: [...this.playerStates.values()].map((p) => ({
        ...p,
        assignedTasks: [...p.assignedTasks],
        completedTasks: [...p.completedTasks],
        activeTask: p.activeTask ? { ...p.activeTask } : null,
      })),
      vipPropIds: [...this.vipPropIds],
      vipState: [...this.vipState.values()].map((v) => ({
        id: v.id,
        destroyed: v.destroyed,
        reported: v.reported,
        pos: { x: v.pos.x, z: v.pos.z },
      })),
      sabotage: this.sabotage ? { ...this.sabotage } : null,
      sabotageCooldownUntil: this.sabotageCooldownUntil,
      meeting: cloneMeeting(this.meeting),
      meetingCooldownUntil: this.meetingCooldownUntil,
      lastResult: cloneResult(this.lastResult),
      winner: this.winner,
      winReason: this.winReason,
      phase: this.phase,
      voteResultEndsAt: this.voteResultEndsAt,
      chatSeq: this.chatSeq,
    };
  }

  static deserialize(data) {
    if (!data || typeof data !== 'object') {
      throw new TypeError('Invalid infiltrator snapshot data');
    }
    const sim = Object.create(InfiltratorSimulation.prototype);
    sim.roomId = data.roomId;
    sim.seed = data.seed;
    sim.initialPlayerCount = data.initialPlayerCount;
    sim.stations = (data.stations ?? []).map((s) => ({ ...s }));
    sim.lightsSwitch = { ...data.lightsSwitch };
    sim.co2Valve = { ...data.co2Valve };
    sim.meetingButton = { ...data.meetingButton };

    sim.playerStates = new Map();
    for (const p of data.playerStates ?? []) {
      sim.playerStates.set(String(p.id), {
        ...p,
        assignedTasks: [...(p.assignedTasks ?? [])],
        completedTasks: [...(p.completedTasks ?? [])],
        activeTask: p.activeTask ? { ...p.activeTask } : null,
      });
    }

    sim.vipPropIds = [...(data.vipPropIds ?? [])];
    sim.vipState = new Map();
    for (const v of data.vipState ?? []) {
      sim.vipState.set(String(v.id), {
        id: v.id,
        destroyed: Boolean(v.destroyed),
        reported: Boolean(v.reported),
        pos: getPosXZ(v.pos),
      });
    }

    sim.sabotage = data.sabotage ? { ...data.sabotage } : null;
    sim.sabotageCooldownUntil = Number(data.sabotageCooldownUntil) || 0;
    sim.meeting = cloneMeeting(data.meeting);
    sim.meetingCooldownUntil = Number(data.meetingCooldownUntil) || 0;
    sim.lastResult = cloneResult(data.lastResult);
    sim.winner = data.winner ?? null;
    sim.winReason = data.winReason ?? null;
    sim.phase = data.phase ?? INFILTRATOR_PHASES.PLAYING;
    sim.voteResultEndsAt = Number(data.voteResultEndsAt) || 0;
    sim.chatSeq = Number(data.chatSeq) || 0;
    return sim;
  }
}

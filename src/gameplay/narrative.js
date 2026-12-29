// Engine-agnostic corporate-satire campaign narrative, mischief tracker,
// intercom quips, escape-phase extraction controller, and safe story storage.

import { createRng, rngPick } from '../utils/prng.js';
import { ROOM_D } from '../rooms/dimensions.js';
import { ROOM_IDS } from './levels.js';

export const STORY_STORAGE_KEY = 'smash_rm_story_v1';

const DEFAULT_EXIT_POS = Object.freeze({
  x: 0,
  z: Number((ROOM_D / 2 - 1.1).toFixed(2)),
});

const DEFAULT_EXIT_RADIUS = 1.85;
const DEFAULT_ESCAPE_DURATION_SEC = 32;

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      freezeDeep(value[key]);
    }
  }
  return value;
}

export const STORY_CHAPTERS = freezeDeep([
  {
    levelId: 1,
    dayIndex: 1,
    roomId: 'real_office',
    dayTagEs: 'Lunes · Piso 1',
    dayTagEn: 'Monday · Floor 1',
    floorLabelEs: 'Piso 1: Ingeniería',
    floorLabelEn: 'Floor 1: Engineering',
    channel: '#urgente-prod',
    headlineEs: 'Deploy de viernes a las 6pm sin bono.',
    headlineEn: 'Friday 6pm deploy with zero bonus.',
    slackThread: [
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: 'Chicos, el deploy del viernes a las 6pm no se paga extra, pero suma "experiencia".',
        textEn: 'Team, Friday 6pm deploy is unpaid, but it builds "character".',
        time: '08:52',
      },
      {
        sender: 'Ana',
        role: 'Backend',
        textEs: 'Mi experiencia favorita sería cobrar horas extra antes del apocalipsis en prod.',
        textEn: 'My favorite character arc would be overtime pay before prod melts down.',
        time: '08:53',
      },
      {
        sender: 'Carlos',
        role: 'DevOps',
        textEs: 'Grafana lleva rojo desde el sábado. Le puse cinta adhesiva al televisor.',
        textEn: 'Grafana has been red since Saturday. I put tape over the TV.',
        time: '08:54',
      },
      {
        sender: 'RRHH',
        role: 'CORP.OS',
        textEs: 'Recordatorio: quejarse del deploy reduce tu puntaje de entusiasmo trimestral.',
        textEn: 'Reminder: complaining about deploys lowers your quarterly enthusiasm score.',
        time: '08:55',
      },
    ],
    loreUsb: {
      id: 'usb_1',
      titleEs: 'USB #1: Logs del deploy fantasma',
      titleEn: 'USB #1: Ghost Deploy Logs',
      snippetEs: 'El Jefe aprobó el push sin tests desde su teléfono y culpó al pasante.',
      snippetEn: 'The Boss approved the untested push from a phone and blamed the intern.',
      preferredPropTypes: ['grafana_tv', 'macbook_pro', 'dev_monitor_real', 'pc_tower'],
    },
    mischiefTasks: [
      {
        id: 'm1_monitors',
        type: 'prop_types',
        types: ['dev_monitor_real', 'ultrawide_monitor', 'macbook_pro', 'grafana_tv'],
        target: 3,
        labelEs: 'Revienta 3 pantallas o laptops de prod',
        labelEn: 'Smash 3 prod screens or laptops',
      },
      {
        id: 'm1_pretend',
        type: 'pretend_work',
        target: 1,
        labelEs: 'Finge trabajar mientras pasa El Jefe',
        labelEn: 'Pretend to work while The Boss walks by',
      },
      {
        id: 'm1_usb',
        type: 'collect_usb',
        target: 1,
        labelEs: 'Recupera la USB #1 oculta en la sala',
        labelEn: 'Recover hidden USB #1 from the room',
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: false,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  },
  {
    levelId: 2,
    dayIndex: 2,
    roomId: 'office',
    dayTagEs: 'Martes · Piso 2',
    dayTagEn: 'Tuesday · Floor 2',
    floorLabelEs: 'Piso 2: Dirección y Soporte',
    floorLabelEn: 'Floor 2: Management & Support',
    channel: '#direccion-privado',
    headlineEs: 'KPI falsos y técnicos encubridores.',
    headlineEn: 'Cooked KPIs and cover-up repair techs.',
    slackThread: [
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: 'Dupliquen la barra verde del deck antes de la junta. La realidad es negociable.',
        textEn: 'Double the green bar on the deck before the meeting. Reality is negotiable.',
        time: '10:04',
      },
      {
        sender: 'Mateo',
        role: 'Soporte',
        textEs: 'Mandé drones con cinta y pegamento para que parezca que nada se rompió.',
        textEn: 'Sent drones with tape and glue so it looks like nothing ever broke.',
        time: '10:05',
      },
      {
        sender: 'Sofía',
        role: 'Analítica',
        textEs: 'La impresora escupió el reporte real de pérdidas y alguien la llamó "sabotaje".',
        textEn: 'The printer spat out the real loss report and someone labeled it "sabotage".',
        time: '10:07',
      },
      {
        sender: 'RRHH',
        role: 'CORP.OS',
        textEs: 'Cualquier KPI negativo será considerado falta de alineación cultural.',
        textEn: 'Any negative KPI will be logged as a lack of cultural alignment.',
        time: '10:08',
      },
    ],
    loreUsb: {
      id: 'usb_2',
      titleEs: 'USB #2: Excel de métricas infladas',
      titleEn: 'USB #2: Inflated Metrics Sheet',
      snippetEs: 'Tres columnas ocultas suman usuarios bot como "clientes enterprise".',
      snippetEn: 'Three hidden columns count bot accounts as "enterprise customers".',
      preferredPropTypes: ['office_printer', 'pc_tower', 'ultrawide_monitor'],
    },
    mischiefTasks: [
      {
        id: 'm2_tech',
        type: 'prop_types',
        types: ['office_printer', 'pc_tower'],
        target: 2,
        labelEs: 'Destruye 2 impresoras o torres PC',
        labelEn: 'Destroy 2 printers or PC towers',
      },
      {
        id: 'm2_drone',
        type: 'stun_drone',
        target: 1,
        labelEs: 'Aturde a 1 técnico de reparación',
        labelEn: 'Stun 1 repair technician drone',
      },
      {
        id: 'm2_usb',
        type: 'collect_usb',
        target: 1,
        labelEs: 'Recupera la USB #2 oculta en la sala',
        labelEn: 'Recover hidden USB #2 from the room',
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: true,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  },
  {
    levelId: 3,
    dayIndex: 3,
    roomId: 'bar',
    dayTagEs: 'Miércoles · Piso 3',
    dayTagEn: 'Wednesday · Floor 3',
    floorLabelEs: 'Piso 3: Bar VIP de Ejecutivos',
    floorLabelEn: 'Floor 3: Executive VIP Lounge',
    channel: '#vip-lounge',
    headlineEs: 'Salarios congelados mientras brindan bajo cámaras.',
    headlineEn: 'Frozen salaries while execs toast under CCTV.',
    slackThread: [
      {
        sender: 'Valeria',
        role: 'Finanzas',
        textEs: 'Cancelamos los aumentos de este año "por austeridad". Por cierto, llegó el vino importado.',
        textEn: 'We froze raises this year "for austerity". Also, the imported wine just arrived.',
        time: '16:18',
      },
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: 'Suban las cámaras en el bar. Que ningún mortal toque las copas de la junta.',
        textEn: 'Turn up the lounge cameras. No mortal touches the boardroom crystal.',
        time: '16:19',
      },
      {
        sender: 'Ana',
        role: 'Backend',
        textEs: 'Con lo que cuesta un jarrón de ahí nos pagaban tres meses de café decente.',
        textEn: 'One vase in there could buy us three months of drinkable coffee.',
        time: '16:21',
      },
      {
        sender: 'Carlos',
        role: 'DevOps',
        textEs: 'El ángulo muerto de las cámaras está justo detrás de las mesas de vidrio.',
        textEn: 'The camera blind spot sits right behind the glass tables.',
        time: '16:22',
      },
    ],
    loreUsb: {
      id: 'usb_3',
      titleEs: 'USB #3: Recibos del bar ejecutivo',
      titleEn: 'USB #3: Executive Lounge Receipts',
      snippetEs: 'Cargaron $48,000 en botellas como "infraestructura crítica en la nube".',
      snippetEn: 'They expensed $48,000 in bottles as "critical cloud infrastructure".',
      preferredPropTypes: ['ceramic_vase', 'wine_crate_rack', 'glass_table'],
    },
    mischiefTasks: [
      {
        id: 'm3_glass',
        type: 'material',
        material: 'glass',
        target: 6,
        labelEs: 'Rompe 6 objetos de cristal',
        labelEn: 'Shatter 6 glass items',
      },
      {
        id: 'm3_cam',
        type: 'disable_camera',
        target: 1,
        labelEs: 'Desactiva 1 cámara de seguridad',
        labelEn: 'Disable 1 security camera',
      },
      {
        id: 'm3_usb',
        type: 'collect_usb',
        target: 1,
        labelEs: 'Recupera la USB #3 oculta en la sala',
        labelEn: 'Recover hidden USB #3 from the room',
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: true,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  },
  {
    levelId: 4,
    dayIndex: 4,
    roomId: 'arcade',
    dayTagEs: 'Jueves · Piso 4',
    dayTagEn: 'Thursday · Floor 4',
    floorLabelEs: 'Piso 4: Sala de Cultura CORP.OS',
    floorLabelEn: 'Floor 4: CORP.OS Culture Lounge',
    channel: '#cultura-corp',
    headlineEs: 'Aquí somos familia: arcades blindados y trampas.',
    headlineEn: 'We are family here: armored arcades and traps.',
    slackThread: [
      {
        sender: 'RRHH',
        role: 'CORP.OS',
        textEs: 'En CORP.OS somos familia. Por eso blindamos los arcades para que duren todo el siglo.',
        textEn: 'At CORP.OS we are family. So we armored the arcades to survive the century.',
        time: '14:11',
      },
      {
        sender: 'Sofía',
        role: 'Analítica',
        textEs: 'Usarlos está prohibido en horario laboral y fuera de horario hay alarma.',
        textEn: 'Playing them is banned during work hours and sets off alarms after hours.',
        time: '14:12',
      },
      {
        sender: 'Mateo',
        role: 'Soporte',
        textEs: 'No me pagaron el finiquito, pero me dieron una pizza fría de "reconocimiento".',
        textEn: 'No severance pay, just a cold pizza slice for "appreciation".',
        time: '14:14',
      },
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: 'Quien rompa un gabinete se lleva una charla motivacional con seguridad.',
        textEn: 'Anyone who cracks a cabinet gets a motivational chat with security.',
        time: '14:15',
      },
    ],
    loreUsb: {
      id: 'usb_4',
      titleEs: 'USB #4: Manual secreto de retención',
      titleEn: 'USB #4: Secret Retention Playbook',
      snippetEs: 'Página 1: cambiar aumentos por torneos de futbolito y frases motivacionales.',
      snippetEn: 'Page 1: replace raises with foosball tournaments and cheesy slogans.',
      preferredPropTypes: ['arcade_cabinet', 'crt_monitor', 'acoustic_guitar'],
    },
    mischiefTasks: [
      {
        id: 'm4_armor',
        type: 'break_armored',
        target: 1,
        labelEs: 'Rompe 1 objeto blindado',
        labelEn: 'Crack 1 armored prop',
      },
      {
        id: 'm4_fury',
        type: 'activate_fury',
        target: 1,
        labelEs: 'Activa Furia [E] una vez',
        labelEn: 'Trigger Fury [E] once',
      },
      {
        id: 'm4_usb',
        type: 'collect_usb',
        target: 1,
        labelEs: 'Recupera la USB #4 oculta en la sala',
        labelEn: 'Recover hidden USB #4 from the room',
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: true,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  },
  {
    levelId: 5,
    dayIndex: 5,
    roomId: 'chaos',
    dayTagEs: 'Viernes · Sótano 5',
    dayTagEn: 'Friday · Basement 5',
    floorLabelEs: 'Sótano 5: Archivo de Auditoría',
    floorLabelEn: 'Basement 5: Audit Archive',
    channel: '#auditoria-secreta',
    headlineEs: 'Evidencia escondida antes de la auditoría de medianoche.',
    headlineEn: 'Hidden evidence before the midnight audit.',
    slackThread: [
      {
        sender: '@wincrack07',
        role: 'Ops',
        textEs: 'Última parada antes de medianoche. Toda la basura contable termina en este sótano.',
        textEn: 'Last stop before midnight. All the accounting wreckage ends up in this basement.',
        time: '23:10',
      },
      {
        sender: 'Valeria',
        role: 'Finanzas',
        textEs: 'Borren los respaldos y cierren las compuertas. La auditoría no puede ver nada.',
        textEn: 'Wipe the backups and lock the doors. The audit cannot see a thing.',
        time: '23:11',
      },
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: 'Si alguien filtra la USB #5, nieguen que alguna vez existió la empresa.',
        textEn: 'If anyone leaks USB #5, deny this company ever existed.',
        time: '23:12',
      },
      {
        sender: 'RRHH',
        role: 'CORP.OS',
        textEs: 'La trituradora está llena, así que pusimos cilindros CO₂ junto al archivo.',
        textEn: 'The shredder jammed, so we stacked CO₂ canisters beside the archive.',
        time: '23:13',
      },
    ],
    loreUsb: {
      id: 'usb_5',
      titleEs: 'USB #5: Archivo maestro de CORP.OS',
      titleEn: 'USB #5: CORP.OS Master Archive',
      snippetEs: 'Contiene las firmas reales del fraude y el plan de escape fiscal.',
      snippetEn: 'Contains the real fraud signatures and the offshore escape blueprint.',
      preferredPropTypes: ['pc_tower', 'arcade_cabinet', 'office_printer', 'ultrawide_monitor'],
    },
    mischiefTasks: [
      {
        id: 'm5_co2',
        type: 'trigger_explosion',
        target: 1,
        labelEs: 'Detona 1 cilindro CO₂',
        labelEn: 'Detonate 1 CO₂ canister',
      },
      {
        id: 'm5_cam',
        type: 'disable_camera',
        target: 1,
        labelEs: 'Desactiva 1 cámara del archivo',
        labelEn: 'Disable 1 archive camera',
      },
      {
        id: 'm5_usb',
        type: 'collect_usb',
        target: 1,
        labelEs: 'Recupera la USB #5 antes de salir',
        labelEn: 'Recover USB #5 before escaping',
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: true,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  },
]);

const ELITE_FLOOR_LABELS = Object.freeze({
  real_office: { es: 'Ingeniería Blindada', en: 'Fortified Engineering' },
  office: { es: 'Mesa Directiva', en: 'Executive Board' },
  bar: { es: 'Cava de Emergencia', en: 'Emergency Cellar' },
  arcade: { es: 'Cultura Forzada', en: 'Mandatory Culture' },
  chaos: { es: 'Bóveda de Auditoría', en: 'Audit Vault' },
});

/**
 * Returns story metadata for campaign day 1..5 or generates deterministic Elite chapter data for 6+.
 */
export function getStoryChapter(levelNumber = 1) {
  const num = Math.max(1, Math.floor(Number(levelNumber) || 1));
  if (num <= STORY_CHAPTERS.length) {
    return STORY_CHAPTERS[num - 1];
  }

  const tier = num - STORY_CHAPTERS.length;
  const roomId = ROOM_IDS[(num - 1) % ROOM_IDS.length];
  const floorName = ELITE_FLOOR_LABELS[roomId] || { es: 'Anexo Corporativo', en: 'Corporate Annex' };
  const usbId = `usb_elite_${num}`;

  return freezeDeep({
    levelId: num,
    dayIndex: num,
    roomId,
    isElite: true,
    eliteTier: tier,
    dayTagEs: `Élite ${tier} · Piso ${num}`,
    dayTagEn: `Elite ${tier} · Floor ${num}`,
    floorLabelEs: `Piso ${num}: ${floorName.es}`,
    floorLabelEn: `Floor ${num}: ${floorName.en}`,
    channel: `#auditoria-elite-${tier}`,
    headlineEs: `Reestructuración Élite ${tier}: seguridad total.`,
    headlineEn: `Elite Restructuring ${tier}: full lockdown.`,
    slackThread: [
      {
        sender: 'RRHH',
        role: 'CORP.OS',
        textEs: `Fase Élite ${tier} activada. Todo descanso queda diferido hasta nuevo aviso.`,
        textEn: `Elite phase ${tier} engaged. All breaks are deferred until further notice.`,
        time: '00:15',
      },
      {
        sender: 'El Jefe',
        role: 'VP',
        textEs: `Quedan copias de seguridad en el piso ${num}. Bloqueen el ascensor al sonar la cuota.`,
        textEn: `Backup drives remain on floor ${num}. Lock the elevator once quota trips.`,
        time: '00:16',
      },
      {
        sender: '@wincrack07',
        role: 'Ops',
        textEs: `Otra noche extra para CORP.OS. Asegura ${usbId.toUpperCase()} y sal volando.`,
        textEn: `Another late shift for CORP.OS. Grab ${usbId.toUpperCase()} and bolt.`,
        time: '00:17',
      },
    ],
    loreUsb: {
      id: usbId,
      titleEs: `USB Élite #${num}: Anexo confidencial`,
      titleEn: `Elite USB #${num}: Confidential Annex`,
      snippetEs: `Más contratos fantasma y bonos ocultos escondidos en el piso ${num}.`,
      snippetEn: `More ghost contracts and hidden bonuses stashed on floor ${num}.`,
      preferredPropTypes: ['pc_tower', 'grafana_tv', 'arcade_cabinet', 'office_printer', 'ceramic_vase'],
    },
    mischiefTasks: [
      {
        id: `me_${num}_armor`,
        type: 'break_armored',
        target: 1,
        labelEs: 'Rompe 1 equipo blindado',
        labelEn: 'Break 1 armored unit',
      },
      {
        id: `me_${num}_cam`,
        type: 'disable_camera',
        target: 1,
        labelEs: 'Desactiva 1 cámara de vigilancia',
        labelEn: 'Disable 1 surveillance camera',
      },
      {
        id: `me_${num}_usb`,
        type: 'collect_usb',
        target: 1,
        labelEs: `Recupera la USB Élite #${num}`,
        labelEn: `Recover Elite USB #${num}`,
      },
    ],
    escapeConfig: {
      enabled: true,
      alarmOnQuota: true,
      durationSec: DEFAULT_ESCAPE_DURATION_SEC,
      exitPos: { ...DEFAULT_EXIT_POS },
      exitRadius: DEFAULT_EXIT_RADIUS,
    },
  });
}

/**
 * Deterministically picks one non-explosive, non-trap, non-destroyed prop to carry the chapter USB.
 */
export function assignLoreUsbCarrier(props, levelNumber = 1, seed = 'DEMO') {
  const chapter = getStoryChapter(levelNumber);
  const list = Array.isArray(props) ? props : [];

  for (const prop of list) {
    if (prop && prop.hasLoreUsb) {
      prop.hasLoreUsb = null;
    }
  }

  const eligible = list.filter(
    (p) => p && !p.destroyed && !p.explosive && !p.isTrap && p.modifier !== 'trap',
  );
  if (eligible.length === 0) {
    return { usb: chapter.loreUsb, carrierPropId: null };
  }

  const preferredSet = new Set(chapter.loreUsb.preferredPropTypes || []);
  const preferred = eligible.filter((p) => preferredSet.has(p.type));
  const pool = preferred.length > 0 ? preferred : eligible;

  const rng = createRng(`${seed}::LORE_USB::${chapter.levelId}`);
  const picked = rngPick(rng, pool);
  picked.hasLoreUsb = chapter.loreUsb.id;

  return {
    usb: chapter.loreUsb,
    carrierPropId: picked.id ?? null,
  };
}

const VALID_EVENT_TYPES = new Set([
  'pretend_work',
  'stun_drone',
  'disable_camera',
  'break_armored',
  'activate_fury',
  'trigger_explosion',
  'collect_usb',
]);

/**
 * Tracks optional chapter mischief tasks with duplicate prop-ID protection.
 */
export class MischiefTracker {
  constructor(tasks = []) {
    this.tasks = (Array.isArray(tasks) ? tasks : []).map((task) => ({
      id: task.id,
      type: task.type,
      types: Array.isArray(task.types) ? [...task.types] : null,
      material: task.material || null,
      target: Math.max(1, Number(task.target) || 1),
      labelEs: task.labelEs || task.labelEn || task.id,
      labelEn: task.labelEn || task.labelEs || task.id,
      current: 0,
    }));
    this.seenPropIds = new Set();
  }

  recordPropDestroyed(prop, meta = {}) {
    if (!prop) return [];
    if (prop.id != null) {
      if (this.seenPropIds.has(prop.id)) return [];
      this.seenPropIds.add(prop.id);
    }

    const newlyCompleted = [];
    for (const task of this.tasks) {
      const wasDone = task.current >= task.target;
      let matched = false;

      if (task.type === 'prop_types' && task.types && task.types.includes(prop.type)) {
        matched = true;
      } else if (task.type === 'material' && task.material && prop.material === task.material) {
        matched = true;
      } else if (task.type === 'break_armored' && (prop.armored || meta.wasArmored)) {
        matched = true;
      }

      if (matched) {
        task.current += 1;
        if (!wasDone && task.current >= task.target) {
          newlyCompleted.push(task.id);
        }
      }
    }
    return newlyCompleted;
  }

  recordEvent(eventType, amount = 1) {
    if (!VALID_EVENT_TYPES.has(eventType)) return [];
    const delta = Number(amount);
    if (!Number.isFinite(delta) || delta <= 0) return [];

    const newlyCompleted = [];
    for (const task of this.tasks) {
      if (task.type !== eventType) continue;
      const wasDone = task.current >= task.target;
      task.current += delta;
      if (!wasDone && task.current >= task.target) {
        newlyCompleted.push(task.id);
      }
    }
    return newlyCompleted;
  }

  getTasks(lang = 'es') {
    return this.tasks.map((task) => ({
      id: task.id,
      type: task.type,
      label: lang === 'en' ? task.labelEn : task.labelEs,
      current: task.current,
      target: task.target,
      completed: task.current >= task.target,
    }));
  }

  getCompletedIds() {
    return this.tasks
      .filter((task) => task.current >= task.target)
      .map((task) => task.id);
  }
}

const HIGH_PRIORITY_INTERCOM = new Set([
  'alarmEscape',
  'trapBreak',
  'usbFound',
  'bossCaught',
  'levelStart',
]);

const INTERCOM_LINES = Object.freeze({
  levelStart: {
    sender: 'RRHH',
    channel: '#anuncios-corp',
    tone: 'info',
    es: [
      'Bienvenido a CORP.OS. Recuerda: sonreír aumenta la productividad y oculta las horas impagas.',
      'Turno iniciado. {boss} está mirando las métricas y la cafetera otra vez no tiene filtros.',
    ],
    en: [
      'Welcome to CORP.OS. Remember: smiling boosts output and hides unpaid overtime.',
      'Shift started. {boss} is watching the dashboard and the coffee machine is out of filters again.',
    ],
  },
  printerBreak: {
    sender: 'Mateo',
    channel: '#soporte-it',
    tone: 'info',
    es: [
      'Gracias por liberar a la impresora del atasco existencial que sufría desde 2021.',
      'La impresora dejó de pedir cian justo cuando le aplicaste soporte técnico directo.',
    ],
    en: [
      'Thank you for freeing the printer from the existential jam it held since 2021.',
      'The printer finally stopped begging for cyan right after your percussive maintenance.',
    ],
  },
  trapBreak: {
    sender: 'RRHH',
    channel: '#rrhh-urgente',
    tone: 'alert',
    es: [
      '¡Alerta roja! Rompiste un activo prohibido. {boss} acaba de activar el protocolo de regaño.',
      '¡Eso estaba inventariado para la foto anual! Penalización aplicada en tiempo real.',
    ],
    en: [
      'Red alert! You smashed a forbidden asset. {boss} just armed the lecture protocol.',
      'That item was reserved for the annual press photo! Penalty applied live.',
    ],
  },
  priorityBreak: {
    sender: 'Sofía',
    channel: '#metricas-q4',
    tone: 'success',
    es: [
      'Objetivo prioritario fuera de línea. Ese gráfico de Q4 acaba de llorar en silencio.',
      '¡Buen golpe! {boss} va a necesitar tres diapositivas nuevas para tapar ese hueco.',
    ],
    en: [
      'Priority target offline. That Q4 chart just cried in silence.',
      'Clean hit! {boss} will need three extra slides to hide that crater.',
    ],
  },
  pretendWork: {
    sender: 'Ana',
    channel: '#productividad',
    tone: 'info',
    es: [
      'Excel abierto, ceño fruncido, pulso estable. {boss} no sospechó absolutamente nada.',
      'Técnica maestra de oficina: agitar el ratón mientras el servidor arde detrás.',
    ],
    en: [
      'Spreadsheet open, brow furrowed, pulse steady. {boss} suspected nothing.',
      'Master-level office stealth: jiggle the mouse while the server smokes behind you.',
    ],
  },
  fury: {
    sender: 'Carlos',
    channel: '#bienestar-laboral',
    tone: 'warn',
    es: [
      '¡Modo Furia detectado! RRHH lo llama "descarga emocional no autorizada".',
      'Acabas de canalizar cuatro años de juntas que pudieron ser un correo.',
    ],
    en: [
      'Fury mode detected! HR classifies that as "unauthorized emotional venting".',
      'You just channeled four years of meetings that could have been an email.',
    ],
  },
  cameraDisabled: {
    sender: 'Valeria',
    channel: '#seguridad-cctv',
    tone: 'success',
    es: [
      'Cámara fuera de servicio. Ahora la "transparencia total" tiene un punto ciego.',
      'Señal de vigilancia perdida. El presupuesto de CCTV acaba de evaporarse.',
    ],
    en: [
      'Camera knocked offline. "Radical transparency" now features a blind spot.',
      'Surveillance feed lost. The CCTV budget just evaporated.',
    ],
  },
  cameraAlert: {
    sender: 'CORP.OS',
    channel: '#seguridad-cctv',
    tone: 'alert',
    es: [
      'Rostro detectado fuera de horario. Enviando notificación instantánea a {boss}.',
      '¡Te vio la lente! Si saludas a la cámara cuenta como confesión.',
    ],
    en: [
      'Face spotted after hours. Pushing an instant ping to {boss}.',
      'Lens locked on! Waving at the camera counts as a confession.',
    ],
  },
  droneStunned: {
    sender: 'Mateo',
    channel: '#soporte-it',
    tone: 'success',
    es: [
      'Dron de reparación reiniciado a la fuerza. Menos cinta adhesiva por hoy.',
      'Técnico aturdido. Su ticket automático pasó a estado "quizás mañana".',
    ],
    en: [
      'Repair drone force-rebooted. Less duct tape flying around today.',
      'Technician stunned. Its auto-ticket just moved to "maybe tomorrow".',
    ],
  },
  bossEntering: {
    sender: 'Ana',
    channel: '#radio-pasillo',
    tone: 'warn',
    es: [
      'Ojo: se oyen mocasines en el pasillo. {boss} está entrando a revisar el piso.',
      '¡{boss} viene para acá! Pon cara de que estás sinergizando.',
    ],
    en: [
      'Heads up: loafers echoing down the hall. {boss} is stepping onto the floor.',
      '{boss} inbound! Put on your best "synergizing" face.',
    ],
  },
  bossCaught: {
    sender: 'El Jefe',
    channel: '#rrhh-urgente',
    tone: 'alert',
    es: [
      '¡Te pillé! {boss} acaba de apuntar tu nombre con subrayado doble en su libreta.',
      '¿Qué es este desastre? Pasa a mi oficina cuando termine esta auditoría.',
    ],
    en: [
      'Caught red-handed! {boss} just double-underlined your name in the notebook.',
      'What is this wreckage? Step into my office when this audit ends.',
    ],
  },
  usbFound: {
    sender: '@wincrack07',
    channel: '#auditoria-secreta',
    tone: 'success',
    es: [
      '¡USB asegurada! Acabas de sacar oro puro del servidor de CORP.OS.',
      'Evidencia copiada. Si esto sale a la luz, {boss} se queda sin paracaídas dorado.',
    ],
    en: [
      'USB secured! You just pulled pure gold out of the CORP.OS server room.',
      'Evidence copied. If this leaks, {boss} loses the golden parachute.',
    ],
  },
  alarmEscape: {
    sender: 'CORP.OS',
    channel: '#emergencias',
    tone: 'alert',
    es: [
      '¡Cuota alcanzada! Alarma activa: corre a la Salida antes del cierre de puertas.',
      '¡Cierre de emergencia en curso! Llega al ascensor de salida antes de que expire el reloj.',
    ],
    en: [
      'Quota reached! Alarm active: sprint to the Exit before lockdown seals the doors.',
      'Emergency lockdown running! Hit the exit zone before the clock runs dry.',
    ],
  },
  co2Blast: {
    sender: 'Carlos',
    channel: '#mantenimiento',
    tone: 'warn',
    es: [
      '¡Cilindro CO₂ detonado! Oficialmente lo llamaremos "prueba térmica no programada".',
      'Buena explosión. El seguro corporativo acaba de cancelar la renovación.',
    ],
    en: [
      'CO₂ canister detonated! Officially filing that as an "unscheduled thermal test".',
      'Clean blast. Corporate insurance just dropped our renewal.',
    ],
  },
  escapeSuccess: {
    sender: '@wincrack07',
    channel: '#libertad-corp',
    tone: 'success',
    es: [
      '¡Extracción limpia! Ni las cámaras ni {boss} pudieron alcanzar tu credencial.',
      '¡Fuera del edificio! Tu bono de fuga acaba de entrar a la cuenta.',
    ],
    en: [
      'Clean extraction! Neither the cameras nor {boss} caught your badge.',
      'Out of the building! Your escape bonus just cleared the account.',
    ],
  },
});

/**
 * Throttled corporate-satire intercom announcer with high-priority bypass.
 */
export class IntercomEngine {
  constructor({ minCooldownSec = 3.2 } = {}) {
    this.minCooldownSec = Math.max(0, Number(minCooldownSec) || 0);
    this._lastTriggerElapsed = -Infinity;
    this._categoryCounts = new Map();
  }

  trigger(category, { lang = 'es', elapsed = 0, stressName = null, force = false } = {}) {
    const entry = Object.prototype.hasOwnProperty.call(INTERCOM_LINES, category)
      ? INTERCOM_LINES[category]
      : null;
    if (!entry) return null;

    const now = Number(elapsed) || 0;
    const isHighPriority = HIGH_PRIORITY_INTERCOM.has(category);
    if (
      !force
      && !isHighPriority
      && Number.isFinite(this._lastTriggerElapsed)
      && (now - this._lastTriggerElapsed) < this.minCooldownSec
    ) {
      return null;
    }

    this._lastTriggerElapsed = now;
    const pool = lang === 'en' ? entry.en : entry.es;
    const count = this._categoryCounts.get(category) || 0;
    this._categoryCounts.set(category, count + 1);
    const bossLabel = stressName || (lang === 'en' ? 'The Boss' : 'El Jefe');
    const text = pool[count % pool.length].replace(/\{boss\}/g, bossLabel);

    return {
      category,
      sender: entry.sender,
      channel: entry.channel,
      text,
      tone: entry.tone,
    };
  }

  reset() {
    this._lastTriggerElapsed = -Infinity;
    this._categoryCounts.clear();
  }
}

/**
 * Tracks the post-quota alarm & extraction zone countdown for solo and co-op runs.
 */
export class EscapePhaseController {
  constructor({
    enabled = true,
    durationSec = DEFAULT_ESCAPE_DURATION_SEC,
    exitPos = { ...DEFAULT_EXIT_POS },
    exitRadius = DEFAULT_EXIT_RADIUS,
    mode = 'solo',
    alarmOnQuota = true,
  } = {}) {
    this.enabled = Boolean(enabled);
    this.durationSec = Math.max(1, Number(durationSec) || DEFAULT_ESCAPE_DURATION_SEC);
    this.exitPos = {
      x: Number(exitPos?.x ?? DEFAULT_EXIT_POS.x),
      z: Number(exitPos?.z ?? DEFAULT_EXIT_POS.z),
    };
    this.exitRadius = Math.max(0.25, Number(exitRadius) || DEFAULT_EXIT_RADIUS);
    this.mode = mode === 'coop' ? 'coop' : 'solo';
    this.alarmOnQuota = Boolean(alarmOnQuota);

    this.active = false;
    this.triggeredAt = null;
    this.remainingSec = this.durationSec;
    this.completed = false;
    this.timedOut = false;
    this.extractedIds = new Set();
    this.bonusCash = 0;
  }

  isPointInExit(pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const dx = pos.x - this.exitPos.x;
    const dz = pos.z - this.exitPos.z;
    return dx * dx + dz * dz <= this.exitRadius * this.exitRadius;
  }

  triggerAlarm(elapsed = 0) {
    if (!this.enabled || this.active || this.completed || this.timedOut) {
      return false;
    }
    this.active = true;
    this.triggeredAt = Number(elapsed) || 0;
    this.remainingSec = this.durationSec;
    return true;
  }

  step(dt, playerPositions = []) {
    if (!this.enabled || !this.active || this.completed || this.timedOut) {
      return null;
    }

    const delta = Math.max(0, Number(dt) || 0);
    this.remainingSec = Math.max(0, this.remainingSec - delta);

    const alive = (Array.isArray(playerPositions) ? playerPositions : [])
      .filter((p) => p && p.alive !== false);
    const inside = alive.filter((p) => this.isPointInExit(p));

    this.extractedIds = new Set(inside.map((p, idx) => p.id ?? `p${idx}`));

    const soloWin = this.mode === 'solo' && inside.length >= 1;
    const coopWin = this.mode === 'coop' && (
      (alive.length > 0 && inside.length === alive.length)
      || (this.remainingSec <= 0 && inside.length >= 1)
    );

    if (soloWin || coopWin) {
      this.completed = true;
      this.active = false;
      this.bonusCash = Math.round(this.remainingSec * 45);
      return {
        type: 'escapeSuccess',
        bonusCash: this.bonusCash,
        extractedIds: Array.from(this.extractedIds),
      };
    }

    if (this.remainingSec <= 0) {
      if (this.alarmOnQuota) {
        this.timedOut = true;
        this.active = false;
        return {
          type: 'escapeTimeout',
          reason: 'escape_timeout',
        };
      }
      this.active = false;
    }

    return null;
  }

  getSnapshot(playerPos = null) {
    const exitDist = (
      playerPos
      && Number.isFinite(playerPos.x)
      && Number.isFinite(playerPos.z)
    )
      ? Number(Math.hypot(playerPos.x - this.exitPos.x, playerPos.z - this.exitPos.z).toFixed(2))
      : null;

    return {
      enabled: this.enabled,
      active: this.active,
      alarmOnQuota: this.alarmOnQuota,
      remainingSec: Number(this.remainingSec.toFixed(2)),
      durationSec: this.durationSec,
      exitPos: { ...this.exitPos },
      exitRadius: this.exitRadius,
      exitDist,
      completed: this.completed,
      timedOut: this.timedOut,
      bonusCash: this.bonusCash,
      extractedIds: Array.from(this.extractedIds),
    };
  }

  serialize() {
    return {
      enabled: this.enabled,
      durationSec: this.durationSec,
      exitPos: { ...this.exitPos },
      exitRadius: this.exitRadius,
      mode: this.mode,
      alarmOnQuota: this.alarmOnQuota,
      active: this.active,
      triggeredAt: this.triggeredAt,
      remainingSec: this.remainingSec,
      completed: this.completed,
      timedOut: this.timedOut,
      extractedIds: Array.from(this.extractedIds),
      bonusCash: this.bonusCash,
    };
  }

  static deserialize(data = {}) {
    const ctrl = new EscapePhaseController({
      enabled: data.enabled,
      durationSec: data.durationSec,
      exitPos: data.exitPos,
      exitRadius: data.exitRadius,
      mode: data.mode,
      alarmOnQuota: data.alarmOnQuota,
    });
    ctrl.active = Boolean(data.active);
    ctrl.triggeredAt = data.triggeredAt == null ? null : Number(data.triggeredAt);
    ctrl.remainingSec = data.remainingSec == null ? ctrl.durationSec : Math.max(0, Number(data.remainingSec) || 0);
    ctrl.completed = Boolean(data.completed);
    ctrl.timedOut = Boolean(data.timedOut);
    ctrl.extractedIds = new Set(Array.isArray(data.extractedIds) ? data.extractedIds : []);
    ctrl.bonusCash = Math.max(0, Number(data.bonusCash) || 0);
    return ctrl;
  }
}

/**
 * Resolves the narrative ending card for a finished campaign run.
 */
export function evaluateStoryEnding({
  passed,
  reason = null,
  levelId = 1,
  collectedUsbs = [],
} = {}) {
  const uniqueUsbs = new Set(
    (Array.isArray(collectedUsbs) ? collectedUsbs : []).filter(Boolean),
  ).size;

  if (!passed) {
    let bodyEs = 'RRHH imprimió tu carta de despido en papel reciclado antes de que enfriara la cafetera.';
    let bodyEn = 'HR printed your termination letter on recycled paper before the coffee cooled.';
    if (reason === 'escape_timeout') {
      bodyEs = 'Las puertas de salida se sellaron antes de que escaparas. RRHH envió tu carta de despido al ascensor.';
      bodyEn = 'The exit doors sealed before you cleared the floor. HR slid your firing notice under the elevator.';
    } else if (reason === 'quota_missed') {
      bodyEs = 'No alcanzaste la cuota antes del cierre del turno. El Jefe cerró la hoja de cálculo y te despidió.';
      bodyEn = 'You missed the quota before shift close. The Boss closed the spreadsheet and fired you.';
    }
    return {
      id: 'fired',
      titleEs: 'Despedido',
      titleEn: 'Fired',
      bodyEs,
      bodyEn,
      badgeEs: 'Expediente Cerrado',
      badgeEn: 'File Closed',
    };
  }

  if (levelId >= 5 && uniqueUsbs >= 5) {
    return {
      id: 'whistleblower',
      titleEs: 'Filtración Total',
      titleEn: 'Total Leak',
      bodyEs: 'Las 5 USBs llegaron a la prensa antes del amanecer. CORP.OS implosiona en directo mientras sales con café caliente.',
      bodyEn: 'All 5 USBs hit the press before sunrise. CORP.OS implodes live while you stroll out with hot coffee.',
      badgeEs: 'Final Secreto · 5/5 USB',
      badgeEn: 'Secret Ending · 5/5 USB',
    };
  }

  if (levelId >= 5) {
    return {
      id: 'resignation',
      titleEs: 'Renuncia Épica',
      titleEn: 'Epic Resignation',
      bodyEs: 'Sobreviviste la semana entera y dejaste tu credencial sobre los escombros. Aún faltan USBs para hundir a CORP.OS.',
      bodyEn: 'You survived the entire week and dropped your badge on the rubble. Some USBs remain to sink CORP.OS.',
      badgeEs: 'Semana Completada',
      badgeEn: 'Week Complete',
    };
  }

  return {
    id: 'day_clear',
    titleEs: 'Día Superado',
    titleEn: 'Day Cleared',
    bodyEs: 'Cumpliste la cuota y saliste del piso sin firmar ninguna acta. El siguiente canal de CORP.OS ya arde.',
    bodyEn: 'You cleared the quota and left the floor without signing a write-up. The next CORP.OS channel is already burning.',
    badgeEs: `Piso ${levelId} Limpio`,
    badgeEn: `Floor ${levelId} Clear`,
  };
}

function createDefaultStoryState() {
  return {
    wallet: 0,
    ownedUpgrades: [],
    collectedUsbs: [],
    unlockedEndings: [],
    completedMischief: [],
    lastDayPlayed: 1,
  };
}

function uniqueStringArray(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string' || !item) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function normalizeStoryState(raw) {
  const base = createDefaultStoryState();
  if (!raw || typeof raw !== 'object') return base;
  const walletNum = Number(raw.wallet);
  const dayNum = Math.floor(Number(raw.lastDayPlayed));
  return {
    wallet: Number.isFinite(walletNum) && walletNum > 0 ? Math.floor(walletNum) : 0,
    ownedUpgrades: uniqueStringArray(raw.ownedUpgrades),
    collectedUsbs: uniqueStringArray(raw.collectedUsbs),
    unlockedEndings: uniqueStringArray(raw.unlockedEndings),
    completedMischief: uniqueStringArray(raw.completedMischief),
    lastDayPlayed: Number.isFinite(dayNum) && dayNum >= 1 ? dayNum : 1,
  };
}

/**
 * Safely loads persisted story state, falling back cleanly if storage is missing or throws.
 */
export function loadStoryState(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return createDefaultStoryState();
  }
  try {
    const raw = storage.getItem(STORY_STORAGE_KEY);
    if (!raw) return createDefaultStoryState();
    return normalizeStoryState(JSON.parse(raw));
  } catch {
    return createDefaultStoryState();
  }
}

/**
 * Safely writes story state to storage. Returns true on success, false if unavailable/error.
 */
export function saveStoryState(state, storage = globalThis.localStorage) {
  if (!storage || typeof storage.setItem !== 'function') {
    return false;
  }
  try {
    const normalized = normalizeStoryState(state);
    storage.setItem(STORY_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns a new normalized story state merging progress updates immutably.
 */
export function recordStoryProgress(state, update = {}) {
  const prev = normalizeStoryState(state);
  const u = update && typeof update === 'object' ? update : {};

  let wallet = prev.wallet;
  if (u.wallet != null && Number.isFinite(Number(u.wallet))) {
    wallet = Math.max(0, Math.floor(Number(u.wallet)));
  }
  if (u.walletDelta != null && Number.isFinite(Number(u.walletDelta))) {
    wallet = Math.max(0, Math.floor(wallet + Number(u.walletDelta)));
  }

  const ownedUpgrades = uniqueStringArray([
    ...prev.ownedUpgrades,
    ...(Array.isArray(u.ownedUpgrades) ? u.ownedUpgrades : []),
    ...(u.upgradeId ? [u.upgradeId] : []),
  ]);

  const collectedUsbs = uniqueStringArray([
    ...prev.collectedUsbs,
    ...(Array.isArray(u.collectedUsbs) ? u.collectedUsbs : []),
    ...(u.usbId ? [u.usbId] : []),
  ]);

  const unlockedEndings = uniqueStringArray([
    ...prev.unlockedEndings,
    ...(Array.isArray(u.unlockedEndings) ? u.unlockedEndings : []),
    ...(u.endingId ? [u.endingId] : []),
  ]);

  const completedMischief = uniqueStringArray([
    ...prev.completedMischief,
    ...(Array.isArray(u.completedMischief) ? u.completedMischief : []),
  ]);

  const rawDay = u.lastDayPlayed ?? u.dayPlayed ?? u.levelId;
  const parsedDay = rawDay != null ? Math.floor(Number(rawDay)) : NaN;
  const lastDayPlayed = Number.isFinite(parsedDay) && parsedDay >= 1
    ? Math.max(prev.lastDayPlayed, parsedDay)
    : prev.lastDayPlayed;

  return {
    wallet,
    ownedUpgrades,
    collectedUsbs,
    unlockedEndings,
    completedMischief,
    lastDayPlayed,
  };
}

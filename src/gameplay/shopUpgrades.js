// Engine-agnostic shop upgrades and operator passive modifier definitions for SMASH.RM.

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      freezeDeep(value[key]);
    }
  }
  return value;
}

export const SHOP_UPGRADES = freezeDeep([
  {
    id: 'quiet_boots',
    icon: '🥾',
    cost: 1200,
    nameEs: 'Botas Silenciosas',
    nameEn: 'Quiet Boots',
    descEs: 'Reduce el ruido de cada paso y golpe un 35%.',
    descEn: 'Cuts footstep and swing noise by 35%.',
    effects: {
      noiseMult: 0.65,
    },
  },
  {
    id: 'camera_jammer',
    icon: '📡',
    cost: 1500,
    nameEs: 'Inhibidor CCTV',
    nameEn: 'CCTV Jammer',
    descEs: 'Las cámaras tardan un 70% más en detectarte.',
    descEn: 'Cameras take 70% longer to lock onto you.',
    effects: {
      cameraDetectMult: 1.7,
    },
  },
  {
    id: 'espresso_shot',
    icon: '☕',
    cost: 1400,
    nameEs: 'Espresso Doble',
    nameEn: 'Double Espresso',
    descEs: 'Aumenta velocidad (+20%) y carga de golpe (+25%).',
    descEn: 'Boosts move speed (+20%) and charge rate (+25%).',
    effects: {
      speedMult: 1.2,
      chargeRateMult: 1.25,
    },
  },
  {
    id: 'union_shield',
    icon: '🛡️',
    cost: 2200,
    nameEs: 'Escudo Sindical',
    nameEn: 'Union Shield',
    descEs: 'Te otorga +1 aviso extra antes del despido.',
    descEn: 'Grants +1 extra strike before getting fired.',
    effects: {
      extraStrikes: 1,
    },
  },
  {
    id: 'sonic_decoy',
    icon: '🔔',
    cost: 1300,
    nameEs: 'Señuelo Sónico',
    nameEn: 'Sonic Decoy',
    descEs: 'Los señuelos duran el doble y atraen más fuerte.',
    descEn: 'Decoys last twice as long and pull harder.',
    effects: {
      lureDurationMult: 2.0,
      lureIntensityBonus: 18,
    },
  },
  {
    id: 'demo_gloves',
    icon: '🧤',
    cost: 1800,
    nameEs: 'Guantes de Demolición',
    nameEn: 'Demo Gloves',
    descEs: 'Más daño a blindaje (+40%) y alcance extra (+0.35m).',
    descEn: 'More armor damage (+40%) and extra reach (+0.35m).',
    effects: {
      armorDamageMult: 1.4,
      reachBonus: 0.35,
    },
  },
]);

export const OPERATOR_PROFILES = freezeDeep({
  volt: {
    id: 'volt',
    roleEs: 'Mensajería Express',
    roleEn: 'Express Runner',
    bioEs: 'Vive de cafeína barata y cruza tres pisos antes de que cargue Slack.',
    bioEn: 'Runs on cheap espresso and crosses three floors before Slack finishes loading.',
    passiveNameEs: 'Sobrecarga',
    passiveNameEn: 'Overclock',
    passiveDescEs: '+14% velocidad y +22% velocidad de lanzamiento.',
    passiveDescEn: '+14% move speed and +22% throw speed.',
    modifiers: {
      speedMult: 1.14,
      throwSpeedMult: 1.22,
    },
  },
  glitch: {
    id: 'glitch',
    roleEs: 'Sabotaje Digital',
    roleEn: 'Signal Saboteur',
    bioEs: 'Apaga cámaras desde lejos porque CORP.OS jamás cambió las claves.',
    bioEn: 'Kills cameras from across the room because CORP.OS never rotated passwords.',
    passiveNameEs: 'Punto Ciego',
    passiveNameEn: 'Dead Feed',
    passiveDescEs: 'Detección CCTV x2 más lenta y tumba cámaras de un disparo a 24m.',
    passiveDescEn: 'CCTV detects 2x slower and one-shots cameras up to 24m away.',
    modifiers: {
      cameraDetectMult: 2.0,
      cameraDisableReach: 24,
      cameraOneShot: true,
    },
  },
  blaze: {
    id: 'blaze',
    roleEs: 'Demolición Pesada',
    roleEn: 'Heavy Breaker',
    bioEs: 'Cree que la mejor reestructuración empieza con un mazo y un cilindro CO₂.',
    bioEn: 'Believes the best restructuring starts with a sledge and a CO₂ canister.',
    passiveNameEs: 'Impacto Total',
    passiveNameEn: 'Full Impact',
    passiveDescEs: 'Rompe blindaje sin cargar golpe (+35% daño) y explosiones +25% mayores.',
    passiveDescEn: 'Breaks armor uncharged (+35% damage) with 25% wider blasts.',
    modifiers: {
      armorBreakNoCharge: true,
      armorDamageMult: 1.35,
      explosionRadiusMult: 1.25,
    },
  },
  luna: {
    id: 'luna',
    roleEs: 'Infiltración Silenciosa',
    roleEn: 'Stealth Specialist',
    bioEs: 'Domina el arte de parecer ocupada frente a cualquier monitor apagado.',
    bioEn: 'Masters the art of looking deeply busy in front of a powered-off monitor.',
    passiveNameEs: 'Perfil Bajo',
    passiveNameEn: 'Low Profile',
    passiveDescEs: '-30% ruido y +1.2m de radio para fingir trabajo.',
    passiveDescEn: '-30% noise and +1.2m pretend-work desk radius.',
    modifiers: {
      noiseMult: 0.7,
      pretendRadiusBonus: 1.2,
    },
  },
  echo: {
    id: 'echo',
    roleEs: 'Reconocimiento',
    roleEn: 'Floor Recon',
    bioEs: 'Intercepta el canal privado de El Jefe y anticipa cada ronda por el pasillo.',
    bioEn: 'Taps The Boss private channel and tracks every patrol round ahead of time.',
    passiveNameEs: 'Escáner',
    passiveNameEn: 'Floor Scan',
    passiveDescEs: 'Activa radar táctico para El Jefe y las cámaras de seguridad.',
    passiveDescEn: 'Enables tactical radar for The Boss and security cameras.',
    modifiers: {
      bossRadar: true,
      cameraRadar: true,
    },
  },
  rivet: {
    id: 'rivet',
    roleEs: 'Contramedidas',
    roleEn: 'Field Countermeasure',
    bioEs: 'Conserva cada acta de RRHH como trofeo y sabe dónde patear a los drones.',
    bioEn: 'Frames every HR write-up as a trophy and knows where to kick repair drones.',
    passiveNameEs: 'Llave Maestra',
    passiveNameEn: 'Wrench Check',
    passiveDescEs: 'Aturde drones el doble de tiempo y suma +1 aviso antes del despido.',
    passiveDescEn: 'Stuns repair drones twice as long and adds +1 strike buffer.',
    modifiers: {
      droneStunMult: 2.0,
      extraStrikes: 1,
    },
  },
});

const UPGRADE_MAP = new Map(SHOP_UPGRADES.map((u) => [u.id, u]));

const MULTIPLICATIVE_KEYS = [
  'noiseMult',
  'cameraDetectMult',
  'speedMult',
  'chargeRateMult',
  'throwSpeedMult',
  'lureDurationMult',
  'armorDamageMult',
  'explosionRadiusMult',
  'droneStunMult',
];

const ADDITIVE_KEYS = [
  'cameraDisableReach',
  'extraStrikes',
  'lureIntensityBonus',
  'reachBonus',
  'pretendRadiusBonus',
];

const BOOLEAN_KEYS = [
  'cameraOneShot',
  'armorBreakNoCharge',
  'bossRadar',
  'cameraRadar',
];

function applyModifierPatch(target, patch) {
  if (!patch || typeof patch !== 'object') return;
  for (const key of MULTIPLICATIVE_KEYS) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) {
      target[key] = Number((target[key] * Number(patch[key])).toFixed(6));
    }
  }
  for (const key of ADDITIVE_KEYS) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) {
      target[key] = Number((target[key] + Number(patch[key])).toFixed(6));
    }
  }
  for (const key of BOOLEAN_KEYS) {
    if (patch[key]) {
      target[key] = true;
    }
  }
}

/**
 * Returns the operator profile for a given operator ID, defaulting cleanly to `volt`.
 */
export function getOperatorProfile(operatorId) {
  const key = typeof operatorId === 'string' ? operatorId.trim().toLowerCase() : '';
  if (Object.prototype.hasOwnProperty.call(OPERATOR_PROFILES, key)) {
    return OPERATOR_PROFILES[key];
  }
  return OPERATOR_PROFILES.volt;
}

/**
 * Combines operator passives and owned shop upgrades into one normalized modifier object.
 */
export function combineModifiers(
  operatorId,
  ownedUpgradeIds = [],
  { passivesEnabled = true } = {},
) {
  const result = {
    noiseMult: 1,
    cameraDetectMult: 1,
    cameraDisableReach: 0,
    cameraOneShot: false,
    speedMult: 1,
    chargeRateMult: 1,
    throwSpeedMult: 1,
    extraStrikes: 0,
    lureDurationMult: 1,
    lureIntensityBonus: 0,
    armorDamageMult: 1,
    armorBreakNoCharge: false,
    reachBonus: 0,
    explosionRadiusMult: 1,
    pretendRadiusBonus: 0,
    droneStunMult: 1,
    bossRadar: false,
    cameraRadar: false,
  };

  if (passivesEnabled) {
    const profile = getOperatorProfile(operatorId);
    applyModifierPatch(result, profile.modifiers);
  }

  const seen = new Set();
  const list = Array.isArray(ownedUpgradeIds) ? ownedUpgradeIds : [];
  for (const id of list) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    seen.add(id);
    const upgrade = UPGRADE_MAP.get(id);
    if (upgrade) {
      applyModifierPatch(result, upgrade.effects);
    }
  }

  return result;
}

/**
 * Returns true if the upgrade exists, is not already owned, and wallet covers its cost.
 */
export function canBuyUpgrade(wallet, ownedIds = [], upgradeId) {
  const upgrade = UPGRADE_MAP.get(upgradeId);
  if (!upgrade) return false;
  const owned = ownedIds instanceof Set
    ? ownedIds
    : new Set(Array.isArray(ownedIds) ? ownedIds : []);
  if (owned.has(upgrade.id)) return false;
  const funds = Number(wallet);
  return Number.isFinite(funds) && funds >= upgrade.cost;
}

/**
 * Attempts to purchase an upgrade and returns the updated wallet and ownership list.
 */
export function buyUpgrade(wallet, ownedIds = [], upgradeId) {
  const safeWallet = Math.max(0, Number.isFinite(Number(wallet)) ? Math.floor(Number(wallet)) : 0);
  const ownedList = Array.from(new Set(Array.isArray(ownedIds) ? ownedIds : []));
  const upgrade = UPGRADE_MAP.get(upgradeId) || null;

  if (!upgrade) {
    return {
      ok: false,
      wallet: safeWallet,
      ownedUpgrades: ownedList,
      upgrade: null,
      reason: 'not_found',
    };
  }
  if (ownedList.includes(upgrade.id)) {
    return {
      ok: false,
      wallet: safeWallet,
      ownedUpgrades: ownedList,
      upgrade,
      reason: 'already_owned',
    };
  }
  if (safeWallet < upgrade.cost) {
    return {
      ok: false,
      wallet: safeWallet,
      ownedUpgrades: ownedList,
      upgrade,
      reason: 'insufficient_funds',
    };
  }

  return {
    ok: true,
    wallet: safeWallet - upgrade.cost,
    ownedUpgrades: [...ownedList, upgrade.id],
    upgrade,
    reason: null,
  };
}

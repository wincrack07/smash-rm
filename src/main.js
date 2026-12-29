import * as THREE from 'three';
import { createMouseLook } from './input/mouseLook.js';
import { createMultiplayer } from './multiplayer/client.js';
import { createRoomEnvironment, ROOM_W, ROOM_D } from './engine/sceneSetup.js';
import { buildRoomLayout, spawnSupplyDrop } from './rooms/roomLayouts.js';
import { createDebrisSystem } from './physics/debrisSystem.js';
import { createDestructionEngine } from './physics/destructionEngine.js';
import { createWeaponSystem } from './weapons/weaponSystem.js';
import { createSoundEngine } from './audio/soundEngine.js';
import { createHudCanvas } from './ui/hudCanvas.js';
import { ROOM_PRESETS, GAME_MODES, COPY } from './utils/i18n.js';
import { createOfficeCharacters, CHARACTER_DEFS, saveCharacterNames } from './characters/officeCharacters.js';
import {
  loadCustomPersona,
  saveCustomPersona,
  processPhotoFile,
  isStressPersonActive,
  createFaceTexture,
  createNameplateSprite,
  createStressStandeeProp,
} from './characters/customPersona.js';
import { createCampaignController, loadCampaignProgress, getTodayDateStr } from './gameplay/campaignController.js';
import { CAMPAIGN_LEVELS, getLevelConfig } from './gameplay/levels.js';
import { OPERATORS } from './multiplayer/protocol.js';
import { STORY_CHAPTERS, getStoryChapter, loadStoryState, saveStoryState } from './gameplay/narrative.js';
import { SHOP_UPGRADES, getOperatorProfile, buyUpgrade } from './gameplay/shopUpgrades.js';
import {
  loadLocalProfile,
  syncProfileWithServer,
  recoverProfileFromServer,
  submitRunScore,
  fetchLeaderboard,
  formatRankName,
  getRankForPoints,
} from './progression/leaderboardClient.js';

const STORAGE_KEY = 'smash_rm_records_v1';
const SETTINGS_KEY = 'smash_rm_settings_v1';
const finePointer = window.matchMedia('(pointer: fine)').matches;
let touchPreference;

// Core state
const state = {
  screen: 'landing', // 'landing' | 'playing' | 'photo' | 'map' | 'paused' | 'invoice'
  roomId: 'real_office',
  mode: 'campaign',
  campaignLevel: 1,
  seed: 'DEMO',
  lang: 'es',
  sound: true,
  music: false,
  night: false,
  reducedMotion: false,
  graphics: 'auto',
  cameraMode: 0, // 0=FP, 1=TP, 2=Wide
  yaw: 0,
  pitch: -0.06,
  playerPos: new THREE.Vector3(0, 1.62, 3.6),
  mouseSensitivity: 1,
  isTouch: window.matchMedia('(pointer: coarse)').matches ||
    (!finePointer && navigator.maxTouchPoints > 0),
  combo: 0,
  comboTimer: 0,
  bestCombo: 0,
  fury: 0,
  furyActive: false,
  furyTimeLeft: 0,
  elapsedRun: 0,
  timeRemaining: 60,
  shake: 0,
  targetProp: null,
  hoverMapProp: null,
  photoPreset: 'action',
  mapPreset: 'room',
};

// Orbit camera state for Photo & Map modes
const orbit = {
  theta: 0.45,
  phi: 1.25,
  radius: 4.5,
  target: new THREE.Vector3(0, 1.1, -1.2),
  dragging: false,
  lastX: 0,
  lastY: 0,
};

// Load saved settings
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  if (saved.lang === 'en' || saved.lang === 'es') state.lang = saved.lang;
  if (typeof saved.sound === 'boolean') state.sound = saved.sound;
  if (typeof saved.music === 'boolean') state.music = saved.music;
  if (typeof saved.night === 'boolean') state.night = saved.night;
  if (typeof saved.reducedMotion === 'boolean') state.reducedMotion = saved.reducedMotion;
  if (Number.isFinite(saved.mouseSensitivity)) state.mouseSensitivity = Math.max(0.25, Math.min(2.5, saved.mouseSensitivity));
  // Older builds persisted automatic touch detection. On touch-screen
  // laptops this could permanently disable mouse look even with a mouse.
  if (typeof saved.touchPreference === 'boolean') touchPreference = saved.touchPreference;
  else if (typeof saved.isTouch === 'boolean' && !(finePointer && navigator.maxTouchPoints)) {
    touchPreference = saved.isTouch;
  }
  if (touchPreference !== undefined) state.isTouch = touchPreference;
  if (['auto', 'high', 'low'].includes(saved.graphics)) state.graphics = saved.graphics;
} catch {}

// DOM references
const $ = (id) => document.getElementById(id);
const canvas3d = $('screen');
const canvasHud = $('hud');
const landingEl = $('landing');
const gameUiEl = $('game-ui');
const photoUiEl = $('photo-ui');
const mapUiEl = $('map-ui');
const mapTooltipEl = $('map-tooltip');
const toastEl = $('toast');

// Subsystems
const env = createRoomEnvironment(canvas3d, state.seed, state.graphics, state.night);
const { scene, camera } = env;
const debris = createDebrisSystem(scene);
const sound = createSoundEngine();
const hud = createHudCanvas(canvasHud);
const weapons = createWeaponSystem(scene, camera);
const characters = createOfficeCharacters(scene);
let globalProfile = loadLocalProfile();
let customPersona = loadCustomPersona();
let personaDraft = structuredClone(customPersona);
let playerCustomPlate = null;
let playerCustomBadge = null;
let lastCampaignResult = null;
let currentLbBoard = 'global';
let lastBossHudAt = 0;
let selectedOperator = OPERATORS[0].id;
try {
  const savedOp = localStorage.getItem('smash_rm_operator');
  if (OPERATORS.some((op) => op.id === savedOp)) selectedOperator = savedOp;
} catch {}
let storyState = loadStoryState();
let activeStoryTab = 'slack';
let coopShopCtx = null;
let intercomTimer = null;
let soloAlarmSirenTimer = 0;
function showIntercom(msg) {
  if (!msg || !msg.text) return;
  const feed = $('intercom-feed');
  if (!feed) return;
  sound.playIntercomBeep?.();
  feed.hidden = false;
  feed.className = `intercom-feed tone-${msg.tone || 'info'}`;
  $('intercom-sender').textContent = msg.sender || 'RRHH';
  $('intercom-channel').textContent = msg.channel || '#intercom';
  $('intercom-text').textContent = msg.text;
  clearTimeout(intercomTimer);
  intercomTimer = window.setTimeout(() => { feed.hidden = true; }, 4800);
}
const campaign = createCampaignController(scene, {
  onToast: (msg) => showToast(msg),
  onPropRepaired: (propId) => destruction.restoreProp(propId),
  onAlertFlash: (color) => hud.triggerFlash(color, 0.35),
  onIntercom: showIntercom,
  onAlarmStart: () => {
    sound.playAlarmSiren?.();
    soloAlarmSirenTimer = 0;
  },
  onUsbCollected: () => {
    sound.playUsbPickup?.();
    storyState = loadStoryState();
  },
  onRunEnd: (result) => {
    lastCampaignResult = result;
    if (result?.storyState) storyState = result.storyState;
    finishRun();
  },
});
const mouseLook = createMouseLook(canvas3d, state, {
  pause: () => setScreen('paused'),
  cancelCharge: () => weapons.cancelCharge(),
  copy: () => COPY[state.lang],
});
scene.add(camera);

sound.setSoundEnabled(state.sound);
sound.setMusicEnabled(state.music);

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2100);
}

function haptic(pattern) {
  if (!state.isTouch || state.reducedMotion) return;
  try { navigator.vibrate?.(pattern); } catch {}
}

function syncTouchMode(forceTouch = false) {
  if (forceTouch && !state.isTouch) {
    state.isTouch = true;
    mouseLook.release();
  }
  document.body.classList.toggle('touch-mode', state.isTouch);
  const t = COPY[state.lang];
  const pd = $('photo-drag');
  const mh = $('map-hover-hint');
  const hn = $('how-note');
  const tog = $('tog-touch');
  if (pd) pd.textContent = state.isTouch ? t.dragOrbitTouch : t.dragOrbit;
  if (mh) mh.textContent = state.isTouch ? t.hoverInspectTouch : t.hoverInspect;
  if (hn) hn.textContent = state.isTouch ? t.howNoteTouch : t.howNoteDesktop;
  if (tog) tog.classList.toggle('on', state.isTouch);
}

window.addEventListener('touchstart', () => syncTouchMode(true), { passive: true, once: true });
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || !state.isTouch || !finePointer || touchPreference) return;
  state.isTouch = false;
  syncTouchMode();
}, true);

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      lang: state.lang,
      sound: state.sound,
      music: state.music,
      night: state.night,
      reducedMotion: state.reducedMotion,
      touchPreference,
      graphics: state.graphics,
      mouseSensitivity: state.mouseSensitivity,
    }));
  } catch {}
}

function loadRecords() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

function saveRecord(key, value) {
  const recs = loadRecords();
  const prev = recs[key] || 0;
  const isNew = value > prev;
  if (isNew) {
    recs[key] = value;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(recs)); } catch {}
  }
  return { best: Math.max(prev, value), isNew };
}

function registerHitJuice(prop, pos, isDestroy, isChain, isCrit) {
  const t = COPY[state.lang];
  if (isDestroy) {
    state.combo++;
    state.comboTimer = 2.8;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    sound.setCombo(state.combo);
    if (!state.furyActive) {
      state.fury = Math.min(100, state.fury + (prop.value >= 400 ? 18 : 11) + (isChain ? 5 : 0));
    }
    const mult = state.furyActive && !multiplayer.active ? 2 : 1;
    const subParts = [];
    if (isChain) subParts.push(t.chain);
    if (isCrit) subParts.push(t.crit);
    if (state.combo >= 3) subParts.push(`×${state.combo}`);
    hud.addReward(prop.value * mult, subParts.join(' · '), isCrit || state.furyActive ? '#d2ff47' : '#f33919');
    if (isCrit || prop.value >= 450) {
      hud.triggerFlash(state.furyActive ? '#d2ff47' : '#f33919', 0.2);
    }
    haptic(isCrit ? 24 : 12);
    env.spawnImpactLight(pos, isCrit || state.furyActive ? '#d2ff47' : prop.material === 'glass' ? '#7cf7ee' : '#ff9944', isDestroy ? 9 : 4.5);
  } else {
    haptic(8);
    env.spawnImpactLight(pos, isCrit ? '#d2ff47' : '#ffbb66', 4.2, 0.1);
  }
  sound.playImpact(prop.material, isDestroy, isCrit);
}

const destruction = createDestructionEngine(scene, debris, {
  onPropDamaged(prop, pos, isCrit) {
    registerHitJuice(prop, pos, false, false, isCrit);
  },
  onPropDestroyed(prop, pos, isChain, isCrit) {
    registerHitJuice(prop, pos, true, isChain, isCrit);
    if (state.roomId === 'real_office') {
      let quote = null;
      if (prop.type === 'green_alien') quote = state.lang === 'en' ? 'NOT THE ALIEN!' : '¡EL ALIEN NO!';
      else if (prop.type === 'grafana_tv') quote = state.lang === 'en' ? 'GRAFANA IS DOWN!' : '¡SE CAYÓ GRAFANA!';
      characters.triggerReaction(pos, state.lang, quote, 5.2);
    }
    const stats = destruction.getStats();
    if (!multiplayer.active && campaign.active) {
      campaign.onPropDestroyed(prop, pos, {
        weaponId: weapons.getActiveId(),
        chargedRatio: isCrit ? 1 : 0,
        isExplosion: false,
      });
    }
    if (!multiplayer.active && state.screen === 'playing' && state.mode === 'clear' && stats.remainingCount === 0) {
      finishRun();
    }
  },
  onRemoteHit(prop, pos, broken, crit) {
    sound.playImpact(prop.material, broken, crit);
    env.spawnImpactLight(pos, broken ? '#2cf2ff' : '#ffbb66', broken ? 7 : 3, 0.12);
  },
  onHiss(prop, pos) {
    sound.playHiss();
    env.spawnImpactLight(pos, '#f33919', 7, 0.25);
  },
  onExplosion(pos) {
    sound.playExplosion();
    haptic([25, 25, 40]);
    if (!multiplayer.active && campaign.active) campaign.onExplosion(pos);
    if (state.roomId === 'real_office') {
      characters.triggerReaction(pos, state.lang, state.lang === 'en' ? 'GOING REMOTE!!' : '¡ME VOY A HOME OFFICE!', 9.0);
    }
    env.spawnImpactLight(pos, '#ff731d', 24, 0.28);
    hud.triggerFlash('#ff731d', 0.42);
    if (!state.reducedMotion) state.shake = Math.max(state.shake, 0.34);
  },
  onPickup() {
    showToast(state.isTouch ? COPY[state.lang].pickupToastTouch : (state.lang === 'en' ? 'Holding object — Right-click to throw!' : 'Objeto en mano — Clic der. para lanzar'));
  },
  onThrow() {
    sound.playSwing(true);
  },
});

function syncQualityToDebris() {
  const scale = state.graphics === 'low' ? 0.5 : state.graphics === 'high' ? 1.25 : 0.9 * env.getRenderScale();
  destruction.setQualityScale(scale);
}
syncQualityToDebris();

// Build once in the idle time between joining a lobby and starting its round.
// Never reuse a layout after play begins, even for an immediate rematch.
let preparedRoom = null;
function prepareRoom(presetId, seed) {
  if (preparedRoom?.id === presetId && preparedRoom.seed === seed) return;
  const real = presetId === 'real_office';
  env.setArchitectureMode(real ? 'real_office' : 'bay');
  characters.setVisible(real);
  if (!real) env.updateSeedLabel(seed);
  destruction.loadProps(buildRoomLayout(presetId, seed));
  preparedRoom = { id: presetId, seed };
}

function warmRoom(presetId, seed) {
  prepareRoom(presetId, seed);
  // Warm textures, geometry and the light's depth map behind the lobby.
  env.render(destruction.props, true);
}

function loadRoom(presetId, seedText) {
  state.roomId = presetId;
  state.seed = (seedText || 'DEMO').trim().toUpperCase().slice(0, 20) || 'DEMO';
  const isReal = state.roomId === 'real_office';
  prepareRoom(state.roomId, state.seed);
  preparedRoom = null;
  debris.clear();
  hud.reset();

  // Reset player & run telemetry (real_office starts looking down aisle toward Grafana TV, curved window & desks)
  if (isReal) {
    state.playerPos.set(0.6, 1.62, 4.55);
    state.yaw = 0.24;
    state.pitch = -0.04;
  } else {
    state.playerPos.set(0, 1.62, 3.6);
    state.yaw = 0;
    state.pitch = -0.05;
  }
  state.combo = 0;
  state.comboTimer = 0;
  state.bestCombo = 0;
  state.fury = 0;
  state.furyActive = false;
  state.furyTimeLeft = 0;
  state.elapsedRun = 0;
  state.timeRemaining = 60;
  state.shake = 0;
  lastCampaignResult = null;
  weapons.reset();
  sound.setCombo(0);
  if (!multiplayer.active && isStressPersonActive(customPersona)) {
    const standees = [
      createStressStandeeProp(customPersona.stressPerson, { x: -1.15, z: -0.9, rotY: 0.28 }),
      createStressStandeeProp(customPersona.stressPerson, { x: 1.35, z: -2.2, rotY: -0.35 }),
    ];
    destruction.addProps(standees);
  }
  applyCustomPersonaTo3D();
  if (!multiplayer.active && (state.mode === 'campaign' || state.mode === 'daily')) {
    storyState = loadStoryState();
    weapons.setPlayerColor(null, selectedOperator);
    campaign.startWithProps(destruction.props, state.seed, state.lang, {
      operatorId: selectedOperator,
      ownedUpgrades: storyState.ownedUpgrades || [],
    });
    campaign.setStressPerson(customPersona.stressPerson, state.lang);
    state.timeRemaining = campaign.levelConfig?.timeLimitSec || 90;
    const bossHud = $('boss-hud');
    if (bossHud) bossHud.hidden = false;
  } else {
    campaign.reset();
    const bossHud = $('boss-hud');
    if (bossHud) bossHud.hidden = true;
    const vig = $('alarm-vignette');
    if (vig) vig.classList.remove('alarm', 'blackout');
    const feed = $('intercom-feed');
    if (feed) feed.hidden = true;
  }
}

const multiplayer = createMultiplayer({
  state, scene, camera, weapons, sound, destruction, hud, env, debris, haptic,
  warmRoom, loadRoom, setScreen, finishRun, showToast, applyCopy, furyEffects,
  visuals: campaign.visuals,
  onReleasePointer: () => mouseLook.release(),
  onEnterPointer: () => { if (state.screen === 'playing') mouseLook.enter(); },
  onOpenCoopShop: (ctx) => openShopModal(ctx),
  onCloseCoopShop: () => closeCoopShop(),
  onOperatorChange: (id) => {
    selectedOperator = id;
    campaign.setLoadout({ operatorId: id, ownedUpgrades: storyState.ownedUpgrades || [] });
    renderChips();
  },
});

// Render UI copy & dynamic chips
function renderChips() {
  const t = COPY[state.lang];
  const roomChips = $('room-chips');
  roomChips.innerHTML = '';
  for (const r of ROOM_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `chip${state.roomId === r.id ? ' active' : ''}`;
    b.textContent = state.lang === 'en' ? r.labelEn : r.labelEs;
    b.addEventListener('click', () => {
      state.roomId = r.id;
      renderChips();
      $('landing-chars-btn').classList.toggle('highlighted', state.roomId === 'real_office');
      $('hud-chars-btn').style.display = state.roomId === 'real_office' ? 'inline-flex' : 'none';
    });
    roomChips.appendChild(b);
  }
  const activeRoom = ROOM_PRESETS.find((r) => r.id === state.roomId) || ROOM_PRESETS[0];
  $('preset-desc').textContent = state.lang === 'en' ? activeRoom.descEn : activeRoom.descEs;

  const modeChips = $('mode-chips');
  modeChips.innerHTML = '';
  for (const m of GAME_MODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `chip mode-chip${state.mode === m.id ? ' active' : ''}`;
    b.textContent = state.lang === 'en' ? m.labelEn : m.labelEs;
    b.title = state.lang === 'en' ? m.descEn : m.descEs;
    b.addEventListener('click', () => {
      state.mode = m.id;
      if (state.mode === 'campaign') {
        state.roomId = getLevelConfig(state.campaignLevel).roomId;
      }
      renderChips();
    });
    modeChips.appendChild(b);
  }

  const levelChips = $('level-chips');
  if (levelChips) {
    levelChips.hidden = state.mode !== 'campaign';
    if (state.mode === 'campaign') {
      const prog = loadCampaignProgress();
      const maxShown = Math.max(CAMPAIGN_LEVELS.length, Math.min(8, prog.unlockedLevel + 1));
      levelChips.innerHTML = '';
      for (let lvl = 1; lvl <= maxShown; lvl++) {
        const cfg = getLevelConfig(lvl);
        const locked = lvl > prog.unlockedLevel && lvl > 5;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chip${state.campaignLevel === lvl ? ' active' : ''}`;
        b.disabled = locked;
        const best = prog.bestRanks[lvl] ? ` [${prog.bestRanks[lvl]}]` : '';
        b.textContent = `${state.lang === 'en' ? 'Lvl' : 'Nv'} ${lvl} · ${cfg.name[state.lang]}${best}`;
        b.title = cfg.briefing[state.lang];
        b.setAttribute('aria-pressed', String(state.campaignLevel === lvl));
        b.addEventListener('click', () => {
          state.campaignLevel = lvl;
          state.roomId = cfg.roomId;
          renderChips();
        });
        levelChips.appendChild(b);
      }
    }
  }

  const storyStrip = $('story-strip');
  if (storyStrip) {
    storyStrip.hidden = state.mode !== 'campaign';
    if (state.mode === 'campaign') {
      const ch = getStoryChapter(state.campaignLevel);
      const isEn = state.lang === 'en';
      const usbCount = (storyState.collectedUsbs || []).length;
      const teaserEl = $('story-teaser');
      if (teaserEl) {
        teaserEl.textContent = `${isEn ? ch.dayTagEn : ch.dayTagEs} (${ch.channel}) — ${isEn ? ch.headlineEn : ch.headlineEs} · USB ${usbCount}/5`;
      }
      const opProf = getOperatorProfile(selectedOperator);
      const opName = OPERATORS.find((o) => o.id === selectedOperator)?.name || selectedOperator;
      const storyBtn = $('open-story-btn');
      const shopBtn = $('open-shop-btn');
      const opBtn = $('open-operator-btn');
      if (storyBtn) storyBtn.textContent = t.storyBtn;
      if (shopBtn) shopBtn.textContent = `${t.shopBtn} · $${(storyState.wallet || 0).toLocaleString()}`;
      if (opBtn) {
        opBtn.textContent = `${t.operatorBtn}: ${opName}`;
        opBtn.title = `${isEn ? opProf.passiveNameEn : opProf.passiveNameEs}: ${isEn ? opProf.passiveDescEn : opProf.passiveDescEs}`;
      }
    }
  }

  const rankBadge = $('landing-rank-badge');
  if (rankBadge) {
    const rank = getRankForPoints(globalProfile.totalPoints || 0);
    rankBadge.textContent = `${formatRankName(rank, state.lang)} · ${(globalProfile.totalPoints || 0).toLocaleString()} XP`;
  }

  const personaBadge = $('landing-persona-badge');
  if (personaBadge) {
    if (isStressPersonActive(customPersona)) {
      const who = customPersona.stressPerson.name || (state.lang === 'en' ? 'Custom' : 'Persona');
      personaBadge.textContent = `${state.lang === 'en' ? 'Stress' : 'Mi estrés'} · ${who}`;
    } else if (customPersona.player.name) {
      personaBadge.textContent = customPersona.player.name;
    } else {
      personaBadge.textContent = state.lang === 'en' ? 'Your Character / Stress Person' : 'Tu personaje / Mi estrés';
    }
  }

  // Weapon dock with crisp SVG icons for desktop & mobile
  const WEAPON_ICONS = {
    bat: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4 8.5 15.5"/><path d="M18 2c1.2 1.2 2.8 2.8 4 4l-7.5 8.5-5-5L18 2z"/><path d="m7 17-3 3"/><circle cx="3.5" cy="20.5" r="1"/></svg>',
    sledge: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 10 4 20"/><path d="m11 4 9 9-3.5 3.5-9-9L11 4z"/></svg>',
    crowbar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 7a3 3 0 0 0-5.1-2.1L5 13.8V19h5.2"/><path d="M19 7v3"/><path d="M5 19l-2 2"/></svg>',
    launcher: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="7" ry="2.8"/></svg>',
  };
  const dock = $('weapon-dock');
  dock.innerHTML = '';
  for (const w of t.weapons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `weapon-slot${weapons.getActiveId() === w.id ? ' active' : ''}`;
    b.innerHTML = `${WEAPON_ICONS[w.id] || ''}<span class="wk">${w.key}</span><span class="w-name">${w.name}</span>`;
    b.addEventListener('click', () => {
      weapons.setWeapon(w.id);
      renderChips();
    });
    dock.appendChild(b);
  }

  // Photo & Map presets
  const pStrip = $('photo-presets');
  pStrip.innerHTML = '';
  for (const p of t.presetsPhoto) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `preset-btn${state.photoPreset === p.id ? ' active' : ''}`;
    b.textContent = p.label;
    b.addEventListener('click', () => applyPhotoPreset(p.id));
    pStrip.appendChild(b);
  }

  const mStrip = $('map-presets');
  mStrip.innerHTML = '';
  for (const p of t.presetsMap) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `preset-btn${state.mapPreset === p.id ? ' active' : ''}`;
    b.textContent = p.label;
    b.addEventListener('click', () => applyMapPreset(p.id));
    mStrip.appendChild(b);
  }
}

function applyCopy() {
  const t = COPY[state.lang];
  $('landing-tagline').textContent = t.tagline;
  $('creator-credit').textContent = t.creatorCredit;
  $('repository-link').setAttribute('aria-label', t.repository);
  $('repository-link').title = t.repository;
  $('license-open').textContent = $('license-title').textContent = t.license;
  $('license-close').setAttribute('aria-label', t.closeLicense);
  $('boss-noise-label').textContent = state.lang === 'en' ? 'NOISE' : 'RUIDO';
  $('seed-input').placeholder = window.innerWidth < 495 ? t.inputShort : t.inputPlaceholder;
  $('enter-label').textContent = t.enterBtn;
  $('landing-chars-btn').textContent = t.charsBtn;
  $('landing-chars-btn').classList.toggle('highlighted', state.roomId === 'real_office');
  $('hud-chars-lbl').textContent = t.charsHudBtn;
  $('hud-chars-btn').style.display = state.roomId === 'real_office' ? 'inline-flex' : 'none';
  $('hud-photo-lbl').textContent = t.hudPhoto;
  $('hud-map-lbl').textContent = t.hudMap;
  $('hud-night-lbl').textContent = state.lang === 'en' ? 'Night' : 'Noche';
  $('hud-night-btn').classList.toggle('lit', state.night);
  $('pause-chars-btn').textContent = `${t.charsHudBtn} (C)`;
  $('pause-chars-btn').style.display = state.roomId === 'real_office' ? 'inline-block' : 'none';
  $('chars-title').textContent = t.charsTitle;
  $('chars-note').textContent = t.charsNote;
  $('chars-reset-btn').textContent = t.charsReset;
  $('chars-save-btn').textContent = t.charsSave;
  $('touch-smash-lbl').textContent = t.touchSmash;
  $('touch-throw-lbl').textContent = t.touchThrow;
  $('touch-fury-lbl').textContent = t.touchFury;
  $('touch-joy-lbl').textContent = t.joyMove;
  $('lbl-touch').textContent = t.touchControls;
  $('tog-touch').classList.toggle('on', state.isTouch);
  $('menu-how').textContent = t.menuHow;
  $('menu-settings').textContent = t.menuSettings;
  $('menu-night').textContent = state.night ? t.menuDay : t.menuNight;
  $('photo-title').textContent = t.photoModeTitle;
  $('map-title').textContent = t.mapModeTitle;
  syncModeNavLabels();
  $('photo-resume-btn').textContent = `▶ ${t.resume}`;
  $('map-resume-btn').textContent = `▶ ${t.resume}`;
  $('photo-save-btn').textContent = `↓ ${t.saveShot}`;
  $('how-title').textContent = t.howTitle;
  mouseLook.updateHint();
  $('how-keys-desktop').innerHTML = t.howDesktopRows.map(([label, ...keys]) =>
    '<div class="key-row"><span>' + label + '</span><span class="keys">' +
    keys.map(key => '<kbd>' + key + '</kbd>').join('') + '</span></div>').join('');
  $('lbl-sensitivity').textContent = t.sensitivity;
  $('sensitivity').value = Math.round(state.mouseSensitivity * 100);
  $('sensitivity-value').textContent = $('sensitivity').value + '%';
  const howMob = $('how-keys-mobile');
  if (howMob) {
    howMob.innerHTML = t.howMobileRows.map(([lbl, key]) => `<div class="key-row"><span>${lbl}</span><span class="keys"><kbd>${key}</kbd></span></div>`).join('');
  }
  syncTouchMode(false);
  $('settings-title').textContent = t.settingsTitle;
  $('lbl-sound').textContent = t.sound;
  $('lbl-music').textContent = t.music;
  $('lbl-night').textContent = t.nightMode;
  $('lbl-motion').textContent = t.reducedMotion;
  $('lbl-graphics').textContent = t.graphics;
  $('lbl-lang').textContent = t.language;
  $('pause-title').textContent = t.pausedTitle;
  $('pause-resume-btn').textContent = t.resume;
  $('pause-restart-btn').textContent = t.restart;
  $('pause-crate-btn').textContent = t.spawnCrate;
  $('pause-leave-btn').textContent = t.leaveRoom;
  $('pause-cam-btn').textContent = `${t.cameraLabel}: ${t.camNames[state.cameraMode]}`;
  $('invoice-title').textContent = t.invoiceTitle;
  $('invoice-record-badge').textContent = t.newRecord;
  $('inv-again-btn').textContent = t.playAgain;
  $('inv-home-btn').textContent = t.backHome;
  $('inv-lbl-room').textContent = t.roomLabel;
  $('inv-lbl-combo').textContent = t.bestComboLabel;
  $('inv-lbl-shards').textContent = t.shardsLabel;
  $('inv-lbl-best').textContent = t.bestRecord;
  $('tog-sound').classList.toggle('on', state.sound);
  $('tog-music').classList.toggle('on', state.music);
  $('tog-night').classList.toggle('on', state.night);
  $('tog-motion').classList.toggle('on', state.reducedMotion);
  const quality = $('sel-graphics');
  quality.options[0].textContent = t.gfxAuto;
  quality.options[1].textContent = t.gfxHigh;
  quality.options[2].textContent = t.gfxLow;
  quality.value = state.graphics;
  $('sel-lang').value = state.lang;
  document.documentElement.lang = state.lang;
  multiplayer.translate();
  renderChips();
}

function openCharactersModal() {
  if (state.screen === 'playing') setScreen('paused');
  const list = $('chars-list');
  const current = characters.getNames();
  list.innerHTML = '';
  for (const c of CHARACTER_DEFS) {
    const row = document.createElement('div');
    row.className = 'char-row';
    const hint = state.lang === 'en' ? c.hintEn : c.hintEs;
    row.innerHTML = `
      <span class="char-dot" style="background:${c.dot}"></span>
      <div class="char-meta">
        <span>${hint}</span>
      </div>
      <input class="char-input" type="text" maxlength="18" data-char-id="${c.id}" value="${(current[c.id] || c.defaultName).replace(/"/g, '&quot;')}" />
    `;
    list.appendChild(row);
  }
  $('modal-characters').classList.add('open');
}

function getRoomFullName() {
  const r = ROOM_PRESETS.find((p) => p.id === state.roomId) || ROOM_PRESETS[0];
  return state.lang === 'en' ? r.fullEn : r.fullEs;
}

function setScreen(next) {
  resetTouchInteractions();
  keys.clear();
  weapons.cancelCharge();
  if (next !== 'playing') mouseLook.release();
  if (next === 'invoice' || next === 'landing') {
    $('modal-settings').classList.remove('open');
    $('modal-characters').classList.remove('open');
    $('modal-story')?.classList.remove('open');
    $('modal-shop')?.classList.remove('open');
    coopShopCtx = null;
  }
  if (next !== 'playing') {
    const vig = $('alarm-vignette');
    if (vig && !multiplayer.isInfiltrator && !multiplayer.isCoopShift) vig.classList.remove('alarm', 'blackout');
    const feed = $('intercom-feed');
    if (feed) feed.hidden = true;
  }
  state.screen = next;
  env.setCeilingVisible(next !== 'map');
  $('hud-chars-btn').style.display = state.roomId === 'real_office' ? 'inline-flex' : 'none';
  $('pause-chars-btn').style.display = state.roomId === 'real_office' ? 'inline-block' : 'none';
  landingEl.classList.toggle('hidden', next !== 'landing');
  gameUiEl.classList.toggle('active', next === 'playing');
  $('touch-controls').classList.toggle('active', next === 'playing');
  photoUiEl.classList.toggle('active', next === 'photo');
  mapUiEl.classList.toggle('active', next === 'map');
  mapTooltipEl.style.display = 'none';
  $('modal-pause').classList.toggle('open', next === 'paused');
  $('modal-invoice').classList.toggle('open', next === 'invoice');
  if (next === 'playing') mouseLook.enter();

  if (next === 'photo') {
    const t = COPY[state.lang];
    const st = destruction.getStats();
    $('photo-sub').textContent = `${getRoomFullName()} · ${multiplayer.active ? (state.lang === 'es' ? 'EN VIVO' : 'LIVE') : t.pausedTag}`;
    $('photo-stats').textContent = `$${Math.round(st.destroyedValue).toLocaleString()} · ${Math.round(st.percent)}%`;
    applyPhotoPreset(state.photoPreset);
  } else if (next === 'map') {
    const t = COPY[state.lang];
    const st = destruction.getStats();
    $('map-sub').textContent = `${getRoomFullName()} · ${t.overviewTag}`;
    $('map-stats').textContent = `${st.remainingCount}/${st.totalCount} ${t.intact.toUpperCase()}`;
    applyMapPreset(state.mapPreset);
  }
}

function enterGame(seedText) {
  sound.unlock();
  let roomId = state.roomId;
  let seed = seedText || 'DEMO';
  if (!multiplayer.active && (state.mode === 'campaign' || state.mode === 'daily')) {
    storyState = loadStoryState();
    const prep = campaign.prepareLevel(state.campaignLevel, {
      daily: state.mode === 'daily',
      language: state.lang,
      operatorId: selectedOperator,
      ownedUpgrades: storyState.ownedUpgrades || [],
    });
    roomId = prep.roomId;
    seed = prep.seed;
    if (prep.forcedNight && !state.night) {
      state.night = true;
      env.setNightMode(true);
    }
  } else {
    campaign.reset();
  }
  loadRoom(roomId, seed);
  $('menu-popover').classList.remove('open');
  setScreen('playing');
}

function finishRun() {
  const st = destruction.getStats();
  const key = (multiplayer.active ? 'team:' : '') + `${state.roomId}:${state.mode}`;
  const rec = saveRecord(key, Math.round(st.destroyedValue));
  $('inv-total').textContent = `$${Math.round(st.destroyedValue).toLocaleString()}`;
  $('inv-room').textContent = `${getRoomFullName()} (${state.seed})`;
  const mins = Math.floor(state.elapsedRun / 60);
  const secs = (state.elapsedRun % 60).toFixed(2).padStart(5, '0');
  $('inv-time').textContent = `${mins}:${secs}`;
  $('inv-pct').textContent = `${Math.round(st.percent)}%`;
  $('inv-combo').textContent = `×${state.bestCombo}`;
  $('inv-shards').textContent = debris.getTotalCount().toLocaleString();
  $('inv-best').textContent = `$${Math.round(rec.best).toLocaleString()}`;
  $('invoice-record-badge').style.display = rec.isNew ? 'inline-block' : 'none';

  const gradeRow = $('inv-grade-row');
  const nextBtn = $('inv-next-btn');
  const shopBtn = $('inv-shop-btn');
  const endingCard = $('inv-story-ending');
  const globalRow = $('inv-global-row');
  if (lastCampaignResult) {
    if (gradeRow) {
      gradeRow.hidden = false;
      const failText = lastCampaignResult.reason === 'fired'
        ? (state.lang === 'en' ? 'FIRED (3 STRIKES)' : 'DESPEDIDO (3 AVISOS)')
        : lastCampaignResult.reason === 'escape_timeout'
          ? (state.lang === 'en' ? 'ALARM EXPIRED' : 'ALARMA AGOTADA')
          : (state.lang === 'en' ? 'QUOTA MISSED' : 'CUOTA INCOMPLETA');
      $('inv-grade').textContent = lastCampaignResult.passed
        ? `${lastCampaignResult.grade} · ${state.lang === 'en' ? 'PASSED' : 'SUPERADO'}`
        : `F · ${failText}`;
    }
    if (endingCard && lastCampaignResult.ending) {
      const en = lastCampaignResult.ending;
      endingCard.hidden = false;
      $('inv-ending-title').textContent = state.lang === 'en' ? en.titleEn : en.titleEs;
      $('inv-ending-badge').textContent = state.lang === 'en' ? en.badgeEn : en.badgeEs;
      $('inv-ending-body').textContent = state.lang === 'en' ? en.bodyEn : en.bodyEs;
      const usbTotal = (lastCampaignResult.storyState?.collectedUsbs || []).length;
      const bonusNote = lastCampaignResult.walletDelta
        ? ` · +$${lastCampaignResult.walletDelta.toLocaleString()}`
        : '';
      $('inv-ending-meta').textContent = `USB: ${usbTotal}/5${bonusNote}`;
    } else if (endingCard) {
      endingCard.hidden = true;
    }
    if (shopBtn) {
      shopBtn.hidden = false;
      shopBtn.textContent = `${COPY[state.lang].shopBtn} · $${(storyState.wallet || 0).toLocaleString()}`;
    }
    if (nextBtn) {
      nextBtn.hidden = !(lastCampaignResult.passed && !lastCampaignResult.isDaily);
    }
  } else {
    if (gradeRow) gradeRow.hidden = true;
    if (endingCard) endingCard.hidden = true;
    if (shopBtn) shopBtn.hidden = true;
    if (nextBtn) nextBtn.hidden = true;
  }

  const runMode = multiplayer.active
    ? (state.mode === 'duel' ? 'duel' : 'coop')
    : (state.mode === 'daily' ? 'daily' : state.mode === 'campaign' ? 'campaign' : 'solo');

  submitRunScore(globalProfile, {
    mode: runMode,
    destroyedValue: Math.round(st.destroyedValue),
    completed: lastCampaignResult ? lastCampaignResult.passed : true,
    stealth: Boolean(lastCampaignResult?.stealth),
    grade: lastCampaignResult?.grade || null,
    nightMode: state.night,
    date: lastCampaignResult?.dailyDate || (state.mode === 'daily' ? getTodayDateStr() : undefined),
  }).then((res) => {
    globalProfile = res.profile;
    if (globalRow) {
      globalRow.hidden = false;
      const rankTxt = formatRankName(res.rank, state.lang);
      $('inv-global-xp').textContent = `+${res.pointsEarned.toLocaleString()} XP · ${rankTxt}`;
    }
    if (res.newlyUnlocked?.length) {
      const first = res.newlyUnlocked[0];
      showToast(`${state.lang === 'en' ? 'Unlocked' : 'Desbloqueado'}: ${state.lang === 'en' ? first.nameEn : first.nameEs}`);
    }
    renderChips();
  });

  setScreen('invoice');
}

// Photo Mode presets
function applyPhotoPreset(id) {
  state.photoPreset = id;
  orbit.target.set(state.playerPos.x, 1.15, state.playerPos.z - 2.1);
  if (id === 'action') {
    orbit.theta = state.yaw + 0.55;
    orbit.phi = 1.28;
    orbit.radius = 4.2;
  } else if (id === 'front') {
    orbit.theta = state.yaw + Math.PI;
    orbit.phi = 1.32;
    orbit.radius = 3.8;
    orbit.target.set(state.playerPos.x, 1.15, state.playerPos.z);
  } else if (id === 'detail') {
    orbit.theta = state.yaw + 0.25;
    orbit.phi = 1.38;
    orbit.radius = 2.0;
    orbit.target.set(state.playerPos.x, 1.25, state.playerPos.z - 0.8);
  } else {
    orbit.theta = 0.72;
    orbit.phi = state.roomId === 'real_office' ? 1.24 : 1.15;
    orbit.radius = state.roomId === 'real_office' ? 6.2 : 7.6;
    orbit.target.set(0, 1.05, -1.2);
  }
  renderChips();
}

// Room Map presets
function applyMapPreset(id) {
  state.mapPreset = id;
  if (id === 'room') {
    orbit.target.set(0, 0, -0.5);
    orbit.theta = 0;
    orbit.phi = 0.34;
    orbit.radius = 15.5;
  } else if (id === 'player') {
    orbit.target.set(state.playerPos.x, 0.8, state.playerPos.z);
    orbit.theta = state.yaw + 0.3;
    orbit.phi = 0.72;
    orbit.radius = 7.2;
  } else if (id === 'intact') {
    const first = destruction.props.find((p) => !p.destroyed);
    if (first) orbit.target.copy(first.mesh.position);
    else orbit.target.set(0, 0.5, -1.4);
    orbit.theta = 0.55;
    orbit.phi = 0.65;
    orbit.radius = 6.2;
  } else if (id === 'chaos') {
    orbit.target.set(0, 0.4, -1.5);
    orbit.theta = -0.6;
    orbit.phi = 0.68;
    orbit.radius = 9.0;
  } else {
    orbit.target.set(0, 0.6, -1.0);
    orbit.theta = 0.78;
    orbit.phi = 0.82;
    orbit.radius = 12.2;
  }
  renderChips();
}

function toggleNight() {
  state.night = !state.night;
  env.setNightMode(state.night);
  saveSettings();
  applyCopy();
  showToast(state.night ? (state.lang === 'en' ? 'Neon Night enabled' : 'Modo Noche Neón') : (state.lang === 'en' ? 'Daylight mode' : 'Modo Día'));
}

function activateFury() {
  if (state.furyActive || state.fury < 100) return;
  if (multiplayer.active) return multiplayer.fury();
  state.fury = 0;
  state.furyActive = true;
  state.furyTimeLeft = 7.0;
  if (campaign.active) campaign.onFuryActivated();
  furyEffects();
}

function furyEffects() {
  sound.playFuryStart();
  haptic([18, 20, 30]);
  hud.triggerFlash('#d2ff47', 0.38);
  showToast(COPY[state.lang].furyActive);
}

// The reticle stays centered in every gameplay camera. The map uses a free cursor.
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const camDir = new THREE.Vector3();

function getBaseFov() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  return aspect < 1 ? Math.min(88, 68 + (1 - aspect) * 34) : 68;
}

function positionCamera(sx, sy) {
  if (state.cameraMode === 0) {
    camera.position.set(state.playerPos.x + sx, state.playerPos.y + sy, state.playerPos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;
    camera.rotation.z = 0;
  } else {
    const dist = state.cameraMode === 1 ? 3.2 : 5.4;
    const height = state.cameraMode === 1 ? 2.25 : 3.2;
    const cx = state.playerPos.x + Math.sin(state.yaw) * dist + sx;
    const cz = state.playerPos.z + Math.cos(state.yaw) * dist;
    camera.position.set(
      Math.max(-ROOM_W / 2 + 0.5, Math.min(ROOM_W / 2 - 0.5, cx)),
      Math.min(4.7, height + sy),
      Math.max(-ROOM_D / 2 + 0.5, Math.min(ROOM_D / 2 - 0.5, cz))
    );
    camera.lookAt(state.playerPos.x - Math.sin(state.yaw) * 2.0, 1.25 + state.pitch * 1.2, state.playerPos.z - Math.cos(state.yaw) * 2.0);
  }
}

// An input can arrive between two animation frames. Sample the newest mouse
// or touch rotation for the strike, independently of cosmetic camera shake.
function actionRay() {
  positionCamera(0, 0);
  camera.updateMatrixWorld();
  return getAimRay();
}

function getAimRay() {
  ndc.set(0, 0);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray;
}

function startCharge() {
  if (multiplayer.active && !multiplayer.ready()) return;
  if (weapons.isCharging()) return;
  weapons.startCharge();
  if (multiplayer.active && weapons.isCharging()) multiplayer.charge();
}

function pickupOrThrow() {
  const ray = actionRay();
  if (multiplayer.active) {
    if (!multiplayer.ready()) return;
    multiplayer.attack(ray, 0, true);
    sound.playSwing(true);
  } else {
    destruction.pickupOrThrow(ray, state.playerPos, ray.direction);
  }
}

function performReleaseAttack() {
  if (multiplayer.active && !multiplayer.ready()) return weapons.cancelCharge();
  const res = weapons.releaseAttack();
  if (!res) return;
  sound.unlock();
  const { spec, chargedRatio, isChargedCrit } = res;
  const ray = actionRay();
  camDir.copy(ray.direction).normalize();

  if (multiplayer.active) {
    multiplayer.attack(ray, chargedRatio);
    sound.playSwing(isChargedCrit || spec.isLauncher || spec.id === 'sledge');
    if (!state.reducedMotion) state.shake = Math.max(state.shake, spec.shake * (isChargedCrit ? 1.6 : 0.8));
    if (state.roomId === 'real_office') characters.checkSwingDodge(state.playerPos, state.lang);
    return;
  }

  if (spec.isLauncher) {
    sound.playSwing(true);
    destruction.pickupOrThrow(null, state.playerPos, camDir);
    if (campaign.active) {
      campaign.onWeaponSwing({ weaponId: spec.id, playerPos: state.playerPos, ray, chargedRatio, isCrit: isChargedCrit });
    }
    if (!state.reducedMotion) state.shake = Math.max(state.shake, spec.shake);
    return;
  }

  sound.playSwing(isChargedCrit || spec.id === 'sledge');

  const mods = campaign.active ? campaign.getActiveModifiers() : null;
  const strikeOpts = mods ? {
    reachBonus: mods.reachBonus || 0,
    armorBreakNoCharge: Boolean(mods.armorBreakNoCharge),
    armorDamageMult: mods.armorDamageMult || 1,
  } : undefined;
  const { hit } = destruction.strike(ray, state.playerPos, spec, chargedRatio, state.furyActive, strikeOpts);
  if (campaign.active) {
    campaign.onWeaponSwing({ weaponId: spec.id, playerPos: state.playerPos, ray, chargedRatio, isCrit: isChargedCrit });
  }

  // Comedic office character dodge if swinging close to a coworker
  if (state.roomId === 'real_office') {
    characters.checkSwingDodge(state.playerPos, state.lang);
  }

  if (hit) {
    if (!state.reducedMotion) state.shake = Math.max(state.shake, spec.shake * (isChargedCrit ? 1.6 : 1));
  }
}

// Touch gesture states (virtual joystick, touch-drag look, pinch zoom, press-and-hold smash)
const joy = { pointerId: null, originX: 0, originY: 0, dx: 0, dy: 0, maxR: 40, floating: false, sprint: false };
const touchLook = { pointerId: null, lastX: 0, lastY: 0, startX: 0, startY: 0, startTime: 0, moved: 0 };
const activeCanvasPointers = new Map();
let pinchStartDist = 0;
let pinchStartRadius = 0;
let orbitTapStart = { x: 0, y: 0, time: 0, moved: 0, pointerId: null };
let smashPointerId = null;

function resetJoyVisual() {
  joy.pointerId = null;
  joy.dx = 0;
  joy.dy = 0;
  joy.floating = false;
  joy.sprint = false;
  const joyEl = $('touch-joy');
  const knobEl = $('touch-joy-knob');
  if (joyEl) {
    joyEl.classList.remove('active', 'floating', 'sprint');
    joyEl.style.left = '';
    joyEl.style.top = '';
    joyEl.style.bottom = '';
  }
  if (knobEl) knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
}

function resetTouchInteractions() {
  resetJoyVisual();
  touchLook.pointerId = null;
  touchLook.moved = 0;
  activeCanvasPointers.clear();
  pinchStartDist = 0;
  orbit.dragging = false;
  orbitTapStart.pointerId = null;
  if (smashPointerId !== null) {
    smashPointerId = null;
    weapons.cancelCharge();
  }
  const smashEl = $('touch-smash');
  if (smashEl) smashEl.classList.remove('charging', 'crit-ready');
}

function updateJoyFromPointer(clientX, clientY) {
  let vx = clientX - joy.originX;
  let vy = clientY - joy.originY;
  const dist = Math.hypot(vx, vy);
  if (dist > joy.maxR) {
    const s = joy.maxR / dist;
    vx *= s;
    vy *= s;
  }
  const normX = vx / joy.maxR;
  const normY = vy / joy.maxR;
  const mag = Math.hypot(normX, normY);
  if (mag < 0.10) {
    joy.dx = 0;
    joy.dy = 0;
    joy.sprint = false;
  } else {
    joy.dx = normX;
    joy.dy = normY;
    joy.sprint = mag > 0.85;
  }
  const joyEl = $('touch-joy');
  if (joyEl) joyEl.classList.toggle('sprint', joy.sprint);
  const knobEl = $('touch-joy-knob');
  if (knobEl) knobEl.style.transform = `translate3d(${vx.toFixed(1)}px, ${vy.toFixed(1)}px, 0px)`;
}

// Input state
const keys = new Set();
window.addEventListener('blur', () => {
  keys.clear();
  resetTouchInteractions();
  weapons.cancelCharge();
});
window.addEventListener('keydown', (e) => {
  if ($('room-dialog').open || $('license-dialog').open) return;
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') {
    if (e.repeat || (k === 'p' && e.target.matches?.('input,select,textarea'))) return;
    for (const id of ['modal-how', 'modal-settings', 'modal-characters', 'modal-leaderboard', 'modal-persona', 'modal-story', 'modal-shop']) {
      if ($(id)?.classList.contains('open')) {
        if (id === 'modal-shop' && coopShopCtx) return;
        $(id).classList.remove('open');
        return;
      }
    }
    if ($('modal-meeting')?.classList.contains('open')) return;
    if (state.screen === 'playing') setScreen('paused');
    else if (state.screen === 'paused' || state.screen === 'photo' || state.screen === 'map') setScreen('playing');
    return;
  }
  if (e.target.matches?.('input,select,textarea') || state.screen === 'landing' || state.screen === 'invoice' ||
      state.screen === 'paused') return;
  keys.add(k);
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  if (e.repeat) return;

  if (k === 'f') {
    setScreen(state.screen === 'photo' ? 'playing' : 'photo');
  } else if (k === 'm') {
    setScreen(state.screen === 'map' ? 'playing' : 'map');
  } else if (k === 'n') {
    toggleNight();
  } else if (k === 'c' && state.roomId === 'real_office') {
    openCharactersModal();
  } else if (state.screen === 'playing') {
    if (k === '1') { weapons.setWeapon('bat'); renderChips(); }
    else if (k === '2') { weapons.setWeapon('sledge'); renderChips(); }
    else if (k === '3') { weapons.setWeapon('crowbar'); renderChips(); }
    else if (k === '4') { weapons.setWeapon('launcher'); renderChips(); }
    else if (k === 'v') {
      state.cameraMode = (state.cameraMode + 1) % 3;
      const t = COPY[state.lang];
      showToast(`${t.cameraLabel}: ${t.camNames[state.cameraMode]}`);
      $('pause-cam-btn').textContent = `${t.cameraLabel}: ${t.camNames[state.cameraMode]}`;
    } else if (k === 'e') {
      if (multiplayer.isInfiltrator && multiplayer.interactInfiltrator()) return;
      activateFury();
    } else if (k === 'x') {
      if (multiplayer.isInfiltrator || multiplayer.isCoopShift) multiplayer.togglePretend();
      else if (campaign.active) campaign.togglePretend();
    } else if (k === 'b' && multiplayer.isInfiltrator) {
      multiplayer.callMeeting();
    } else if (k === 'q' && multiplayer.isInfiltrator && multiplayer.isSaboteur) {
      multiplayer.toggleHideWeapon();
    } else if (k === 'h') {
      if (multiplayer.isInfiltrator && multiplayer.isSaboteur) multiplayer.triggerSabotage('co2');
      else if (!multiplayer.active) openStoryModal();
    } else if (k === 'control') {
      if (multiplayer.isCoopShift) multiplayer.setCrouch(true);
      else if (campaign.active) campaign.setCrouching(true);
    } else if (k === 't') {
      sound.unlock();
      pickupOrThrow();
    } else if (k === 'g') {
      if (multiplayer.isInfiltrator && multiplayer.isSaboteur) return multiplayer.triggerSabotage('lights');
      if (state.mode !== 'free') return;
      if (multiplayer.active) return multiplayer.drop();
      const drop = spawnSupplyDrop(state.seed);
      destruction.addProps(drop);
      showToast(state.lang === 'en' ? 'Supply crate dropped!' : '¡Caja de objetos lanzada!');
    } else if (k === 'r') {
      if (multiplayer.active) return multiplayer.start();
      loadRoom(state.roomId, state.seed);
      showToast(state.lang === 'en' ? 'Room reset' : 'Cuarto reiniciado');
    } else if (k === 'l') {
      mouseLook.request();
    } else if (k === ' ') {
      e.preventDefault();
      if (!e.repeat) startCharge();
    }
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === 'control') {
    if (multiplayer.isCoopShift) multiplayer.setCrouch(false);
    else if (campaign.active) campaign.setCrouching(false);
  }
  if (k === ' ' && state.screen === 'playing' && weapons.isCharging()) {
    performReleaseAttack();
  }
});

// Mouse / touch interaction on 3D canvas
canvas3d.addEventListener('contextmenu', (e) => e.preventDefault());

function getPinchDistance() {
  const pts = Array.from(activeCanvasPointers.values());
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

canvas3d.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (e.pointerType === 'touch') syncTouchMode(true);

  if (state.screen === 'photo' || state.screen === 'map') {
    activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas3d.setPointerCapture?.(e.pointerId);
    if (activeCanvasPointers.size === 2) {
      orbit.dragging = false;
      orbitTapStart.pointerId = null;
      pinchStartDist = getPinchDistance();
      pinchStartRadius = orbit.radius;
    } else if (activeCanvasPointers.size === 1) {
      orbit.dragging = true;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbitTapStart = { x: e.clientX, y: e.clientY, time: performance.now(), moved: 0, pointerId: e.pointerId };
    }
    return;
  }
  if (state.screen !== 'playing') return;

  if (e.pointerType === 'touch') {
    if (e.clientX < window.innerWidth * 0.44 && e.clientY > 92 && joy.pointerId === null) {
      const x = Math.max(62, Math.min(window.innerWidth * 0.44, e.clientX));
      const y = Math.max(140, Math.min(window.innerHeight - 110, e.clientY));
      const joyEl = $('touch-joy');
      joy.floating = true;
      joy.pointerId = e.pointerId;
      joy.originX = x;
      joy.originY = y;
      joy.maxR = Math.max(30, (joyEl?.offsetWidth || 112) * 0.36);
      if (joyEl) {
        joyEl.style.left = `${x}px`;
        joyEl.style.top = `${y}px`;
        joyEl.style.bottom = 'auto';
        joyEl.classList.add('active', 'floating');
      }
      canvas3d.setPointerCapture?.(e.pointerId);
      updateJoyFromPointer(e.clientX, e.clientY);
      return;
    }
    if (touchLook.pointerId !== null) return;
    touchLook.pointerId = e.pointerId;
    touchLook.lastX = e.clientX;
    touchLook.lastY = e.clientY;
    touchLook.startX = e.clientX;
    touchLook.startY = e.clientY;
    touchLook.startTime = performance.now();
    touchLook.moved = 0;
    canvas3d.setPointerCapture?.(e.pointerId);
    return;
  }

  if (mouseLook.begin(e)) return;
  if (e.button === 2) pickupOrThrow();
  else if (e.button === 0) startCharge();
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && !state.isTouch) syncTouchMode(true);

  if (state.screen === 'photo' || state.screen === 'map') {
    if (activeCanvasPointers.has(e.pointerId)) {
      activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activeCanvasPointers.size >= 2 && pinchStartDist > 8) {
      const dist = getPinchDistance();
      if (dist > 8) {
        orbit.radius = Math.max(1.5, Math.min(20, pinchStartRadius * (pinchStartDist / dist)));
      }
      return;
    }
    if (orbit.dragging && activeCanvasPointers.size <= 1) {
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.theta -= dx * 0.008;
      orbit.phi = Math.max(0.18, Math.min(1.48, orbit.phi - dy * 0.008));
      if (orbitTapStart.pointerId === e.pointerId) {
        orbitTapStart.moved += Math.hypot(dx, dy);
      }
    }
    if (state.screen === 'map' && e.pointerType !== 'touch') {
      updateMapHover(e.clientX, e.clientY);
    }
    return;
  }
  if (state.screen !== 'playing') return;

  if (joy.floating && joy.pointerId === e.pointerId) {
    updateJoyFromPointer(e.clientX, e.clientY);
    return;
  }

  if (e.pointerType === 'touch') {
    if (touchLook.pointerId === e.pointerId) {
      const dx = e.clientX - touchLook.lastX;
      const dy = e.clientY - touchLook.lastY;
      touchLook.lastX = e.clientX;
      touchLook.lastY = e.clientY;
      touchLook.moved += Math.hypot(dx, dy);
      state.yaw -= dx * 0.0072;
      state.pitch = Math.max(-0.82, Math.min(0.72, state.pitch - dy * 0.0052));
    }
    return;
  }

  mouseLook.move(e);
});

function handleCanvasPointerEnd(e) {
  if (state.screen === 'photo' || state.screen === 'map') {
    if (
      state.screen === 'map' &&
      e.type === 'pointerup' &&
      orbitTapStart.pointerId === e.pointerId &&
      orbitTapStart.moved < 12 &&
      performance.now() - orbitTapStart.time < 320 &&
      activeCanvasPointers.size === 1
    ) {
      updateMapHover(e.clientX, e.clientY);
    }
    activeCanvasPointers.delete(e.pointerId);
    if (activeCanvasPointers.size < 2) pinchStartDist = 0;
    if (activeCanvasPointers.size === 1) {
      const remaining = Array.from(activeCanvasPointers.values())[0];
      orbit.lastX = remaining.x;
      orbit.lastY = remaining.y;
      orbit.dragging = true;
    } else if (activeCanvasPointers.size === 0) {
      orbit.dragging = false;
      orbitTapStart.pointerId = null;
    }
    return;
  }

  if (joy.floating && joy.pointerId === e.pointerId) {
    resetJoyVisual();
    return;
  }

  if (e.pointerType === 'touch') {
    if (touchLook.pointerId === e.pointerId) {
      const isQuickTap =
        e.type === 'pointerup' &&
        touchLook.moved < 12 &&
        performance.now() - touchLook.startTime < 240;
      touchLook.pointerId = null;
      touchLook.moved = 0;
      if (isQuickTap && state.screen === 'playing') {
        startCharge();
        performReleaseAttack();
      }
    }
    return;
  }

  mouseLook.end(e);
  if (e.type === 'pointercancel') return weapons.cancelCharge();
  if (e.button === 0 && state.screen === 'playing' && weapons.isCharging()) {
    performReleaseAttack();
  }
}

window.addEventListener('pointerup', handleCanvasPointerEnd);
window.addEventListener('pointercancel', handleCanvasPointerEnd);

let lastWheel = -Infinity;
canvas3d.addEventListener('wheel', (e) => {
  if (state.screen === 'playing' && !state.isTouch && e.deltaY) {
    e.preventDefault();
    if (e.timeStamp - lastWheel < 140) return;
    lastWheel = e.timeStamp;
    const list = COPY[state.lang].weapons;
    const i = list.findIndex((w) => w.id === weapons.getActiveId());
    weapons.setWeapon(list[(i + Math.sign(e.deltaY) + list.length) % list.length].id);
    renderChips();
  }
  if (state.screen === 'photo' || state.screen === 'map') {
    e.preventDefault();
    orbit.radius = Math.max(1.5, Math.min(20, orbit.radius + e.deltaY * 0.01));
  }
}, { passive: false });

function updateMapHover(mx, my) {
  ndc.set((mx / window.innerWidth) * 2 - 1, -(my / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = destruction.raycastProps(raycaster.ray, 30);
  if (hit && hit.prop) {
    const p = hit.prop;
    const t = COPY[state.lang];
    const name = state.lang === 'en' ? p.nameEn : p.nameEs;
    const st = t[p.getStateLabel()];
    mapTooltipEl.innerHTML = `<strong>${name}</strong>${p.material.toUpperCase()} · $${p.value} · ${st}`;
    mapTooltipEl.style.left = `${Math.max(10, Math.min(window.innerWidth - 210, mx - 90))}px`;
    mapTooltipEl.style.top = `${Math.max(66, Math.min(window.innerHeight - 130, my - 56))}px`;
    mapTooltipEl.style.display = 'block';
  } else {
    mapTooltipEl.style.display = 'none';
  }
}

// Wire DOM buttons & modals
$('license-open').addEventListener('click', () => {
  $('menu-popover').classList.remove('open');
  $('menu-toggle').setAttribute('aria-expanded', 'false');
  $('license-dialog').showModal();
});

$('seed-form').addEventListener('submit', (e) => {
  e.preventDefault();
  enterGame($('seed-input').value || 'DEMO');
});

$('menu-toggle').addEventListener('click', () => {
  const open = $('menu-popover').classList.toggle('open');
  $('menu-toggle').setAttribute('aria-expanded', String(open));
});
$('menu-how').addEventListener('click', () => {
  $('menu-popover').classList.remove('open');
  $('modal-how').classList.add('open');
});
$('menu-settings').addEventListener('click', () => {
  $('menu-popover').classList.remove('open');
  $('modal-settings').classList.add('open');
});
$('menu-night').addEventListener('click', () => {
  $('menu-popover').classList.remove('open');
  toggleNight();
});

$('hud-photo-btn').addEventListener('click', () => setScreen('photo'));
$('hud-map-btn').addEventListener('click', () => setScreen('map'));
$('hud-night-btn').addEventListener('click', toggleNight);
$('hud-pause-btn').addEventListener('click', () => setScreen('paused'));

$('photo-map-btn').addEventListener('click', () => setScreen('map'));
$('photo-resume-btn').addEventListener('click', () => setScreen('playing'));
$('photo-zoom-in').addEventListener('click', () => { orbit.radius = Math.max(1.5, orbit.radius - 0.8); });
$('photo-zoom-out').addEventListener('click', () => { orbit.radius = Math.min(14, orbit.radius + 0.8); });
$('photo-reset').addEventListener('click', () => applyPhotoPreset('action'));
$('photo-save-btn').addEventListener('click', () => {
  env.render(destruction.props);
  const dataUrl = canvas3d.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `smash-rm-${state.roomId}-${Date.now()}.png`;
  a.click();
  showToast(state.lang === 'en' ? 'Snapshot saved!' : '¡Foto guardada!');
});

$('map-photo-btn').addEventListener('click', () => setScreen('photo'));
$('map-resume-btn').addEventListener('click', () => setScreen('playing'));
$('map-zoom-in').addEventListener('click', () => { orbit.radius = Math.max(2.5, orbit.radius - 1.2); });
$('map-zoom-out').addEventListener('click', () => { orbit.radius = Math.min(20, orbit.radius + 1.2); });
$('map-reset').addEventListener('click', () => applyMapPreset('room'));

$('pause-settings-btn').addEventListener('click', () => $('modal-settings').classList.add('open'));
$('pause-resume-btn').addEventListener('click', () => setScreen('playing'));
$('pause-restart-btn').addEventListener('click', () => {
  if (multiplayer.active) return multiplayer.start();
  loadRoom(state.roomId, state.seed);
  setScreen('playing');
});
$('pause-crate-btn').addEventListener('click', () => {
  if (multiplayer.active) {
    multiplayer.drop();
    setScreen('playing');
    return;
  }
  destruction.addProps(spawnSupplyDrop(state.seed));
  setScreen('playing');
  showToast(state.lang === 'en' ? 'Supply crate dropped!' : '¡Caja extra lanzada!');
});
$('pause-cam-btn').addEventListener('click', () => {
  state.cameraMode = (state.cameraMode + 1) % 3;
  const t = COPY[state.lang];
  $('pause-cam-btn').textContent = `${t.cameraLabel}: ${t.camNames[state.cameraMode]}`;
});
function leaveGame() {
  if (multiplayer.active) multiplayer.leave();
  else setScreen('landing');
}
$('pause-leave-btn').addEventListener('click', leaveGame);

$('landing-chars-btn').addEventListener('click', openCharactersModal);
$('hud-chars-btn').addEventListener('click', openCharactersModal);
$('pause-chars-btn').addEventListener('click', openCharactersModal);
$('chars-reset-btn').addEventListener('click', () => {
  const defaults = {};
  CHARACTER_DEFS.forEach((c) => { defaults[c.id] = c.defaultName; });
  document.querySelectorAll('#chars-list .char-input').forEach((inp) => {
    inp.value = defaults[inp.dataset.charId] || '';
  });
});
$('chars-save-btn').addEventListener('click', () => {
  const next = {};
  document.querySelectorAll('#chars-list .char-input').forEach((inp) => {
    const id = inp.dataset.charId;
    const def = CHARACTER_DEFS.find((c) => c.id === id);
    const val = inp.value.trim().slice(0, 18);
    next[id] = val || (def ? def.defaultName : 'Invitado');
  });
  saveCharacterNames(next);
  characters.updateNames(next);
  $('modal-characters').classList.remove('open');
  showToast(state.lang === 'en' ? 'Character names updated!' : '¡Nombres actualizados!');
});

$('inv-next-btn')?.addEventListener('click', () => {
  if (multiplayer.active) return;
  state.campaignLevel = (state.campaignLevel || 1) + 1;
  state.mode = 'campaign';
  enterGame('');
});
$('inv-again-btn').addEventListener('click', () => {
  if (multiplayer.active) return multiplayer.start();
  if (state.mode === 'campaign' || state.mode === 'daily') return enterGame(state.seed);
  loadRoom(state.roomId, state.seed);
  setScreen('playing');
});
$('inv-home-btn').addEventListener('click', leaveGame);

$('boss-pretend-btn')?.addEventListener('click', () => {
  if (multiplayer.isCoopShift) multiplayer.togglePretend();
  else if (campaign.active) campaign.togglePretend();
});

function renderStoryModal() {
  const t = COPY[state.lang];
  const isEn = state.lang === 'en';
  storyState = loadStoryState();
  $('story-title').textContent = t.storyTitle;
  const content = $('story-content');
  if (!content) return;
  const tabs = $('story-tabs')?.querySelectorAll('button[data-story-tab]');
  if (tabs) {
    const labels = { slack: t.storyTabSlack, usb: t.storyTabUsb, endings: t.storyTabEndings };
    tabs.forEach((b) => {
      b.textContent = labels[b.dataset.storyTab] || b.textContent;
      b.classList.toggle('active', b.dataset.storyTab === activeStoryTab);
    });
  }

  if (activeStoryTab === 'slack') {
    const prog = loadCampaignProgress();
    content.innerHTML = STORY_CHAPTERS.map((ch) => {
      const unlocked = ch.levelId <= Math.max(1, prog.unlockedLevel) || ch.levelId === state.campaignLevel;
      const msgs = ch.slackThread.map((m) =>
        `<div class="slack-msg"><strong>${m.sender}</strong><small>${m.time}</small><div>${isEn ? m.textEn : m.textEs}</div></div>`,
      ).join('');
      return `<article class="slack-chapter"${unlocked ? '' : ' style="opacity:0.7"'}>
        <div class="slack-chapter-head"><strong>${isEn ? ch.dayTagEn : ch.dayTagEs} · ${isEn ? ch.floorLabelEn : ch.floorLabelEs}</strong><span class="slack-channel">${ch.channel}</span></div>
        <div style="font-size:12px;margin-bottom:4px"><em>${isEn ? ch.headlineEn : ch.headlineEs}</em></div>
        ${msgs}
      </article>`;
    }).join('');
  } else if (activeStoryTab === 'usb') {
    const found = new Set(storyState.collectedUsbs || []);
    content.innerHTML = STORY_CHAPTERS.map((ch) => {
      const ok = found.has(ch.loreUsb.id);
      return `<div class="usb-card ${ok ? 'collected' : 'locked'}">
        <strong>${ok ? '✓ ' : '🔒 '}${isEn ? ch.loreUsb.titleEn : ch.loreUsb.titleEs} (${isEn ? ch.dayTagEn : ch.dayTagEs})</strong>
        <p>${ok ? (isEn ? ch.loreUsb.snippetEn : ch.loreUsb.snippetEs) : (isEn ? 'Smash the cyan-ringed prop on this floor and pick up the USB.' : 'Rompe el objeto marcado con anillo cian en este piso y recoge el USB.')}</p>
      </div>`;
    }).join('');
  } else {
    const unlocked = new Set(storyState.unlockedEndings || []);
    const catalog = [
      { id: 'day_clear', es: 'Día Superado', en: 'Day Cleared', descEs: 'Cumple la cuota diaria y sal por la puerta.', descEn: 'Meet the daily quota and extract.' },
      { id: 'fired', es: 'Despedido', en: 'Fired', descEs: 'Recibe 3 avisos del Jefe o agota el reloj de alarma.', descEn: 'Hit 3 strikes or run out of alarm time.' },
      { id: 'resignation', es: 'Renuncia Épica', en: 'Epic Resignation', descEs: 'Completa los 5 días laborales de CORP.OS.', descEn: 'Complete all 5 workdays at CORP.OS.' },
      { id: 'whistleblower', es: 'Filtración Total (Secreto)', en: 'Full Whistleblower (Secret)', descEs: 'Termina el Día 5 con los 5 expedientes USB recuperados.', descEn: 'Finish Day 5 with all 5 USB dossiers collected.' },
    ];
    content.innerHTML = catalog.map((item) => {
      const ok = unlocked.has(item.id);
      return `<div class="ending-card ${ok ? 'collected' : 'locked'}">
        <strong>${ok ? '★ ' : '○ '}${isEn ? item.en : item.es}</strong>
        <p>${isEn ? item.descEn : item.descEs}</p>
      </div>`;
    }).join('');
  }
}

function openStoryModal() {
  if (state.screen === 'playing') setScreen('paused');
  renderStoryModal();
  $('modal-story')?.classList.add('open');
}

function renderShopModal() {
  const t = COPY[state.lang];
  const isEn = state.lang === 'en';
  const online = Boolean(coopShopCtx);
  const wallet = online ? coopShopCtx.wallet : (storyState.wallet || 0);
  const owned = new Set(online ? (coopShopCtx.ownedUpgrades || []) : (storyState.ownedUpgrades || []));

  $('shop-title').textContent = online ? (isEn ? 'Team Black Market' : 'Mercado Negro del Equipo') : t.shopTitle;
  $('shop-wallet-label').textContent = t.shopWalletLabel;
  $('shop-wallet-amount').textContent = `$${Math.round(wallet).toLocaleString()}`;
  $('shop-done-btn').textContent = t.done;

  const opSection = $('shop-operator-section');
  const opPicker = $('shop-op-picker');
  const opBio = $('shop-op-bio');
  if (opSection && opPicker && opBio) {
    opSection.hidden = online;
    if (!online) {
      opPicker.replaceChildren(...OPERATORS.map((op) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `shop-op-btn${selectedOperator === op.id ? ' active' : ''}`;
        const prof = getOperatorProfile(op.id);
        b.innerHTML = `<span>${op.name}</span><small style="opacity:0.75;font-weight:400">${isEn ? prof.roleEn.split(' ')[0] : prof.roleEs.split(' ')[0]}</small>`;
        b.onclick = () => {
          selectedOperator = op.id;
          try { localStorage.setItem('smash_rm_operator', op.id); } catch {}
          campaign.setLoadout({ operatorId: selectedOperator, ownedUpgrades: storyState.ownedUpgrades || [] });
          renderShopModal();
          renderChips();
        };
        return b;
      }));
      const prof = getOperatorProfile(selectedOperator);
      opBio.textContent = `${isEn ? prof.roleEn : prof.roleEs} — ${isEn ? prof.passiveNameEn : prof.passiveNameEs}: ${isEn ? prof.passiveDescEn : prof.passiveDescEs}`;
    }
  }

  const grid = $('shop-grid');
  if (grid) {
    grid.replaceChildren(...SHOP_UPGRADES.map((up) => {
      const has = owned.has(up.id);
      const can = !has && wallet >= up.cost;
      const card = document.createElement('div');
      card.className = `shop-item${has ? ' owned' : ''}`;
      card.innerHTML = `<div><h4>${isEn ? up.nameEn : up.nameEs}</h4><p>${isEn ? up.descEn : up.descEs}</p></div>`;
      const foot = document.createElement('div');
      foot.className = 'shop-item-foot';
      const cost = document.createElement('span');
      cost.className = 'shop-cost';
      cost.textContent = `$${up.cost.toLocaleString()}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = has ? 'btn-outline' : 'btn-primary';
      btn.disabled = has || !can;
      btn.style.padding = '5px 10px';
      btn.style.fontSize = '12px';
      btn.textContent = has ? t.shopOwned : can ? t.shopBuy : t.shopNoFunds;
      btn.onclick = () => {
        if (online) {
          coopShopCtx.onBuy(up.id);
          sound.playPurchase?.();
          return;
        }
        const res = buyUpgrade(storyState.wallet || 0, storyState.ownedUpgrades || [], up.id);
        if (!res.ok) return;
        storyState = { ...storyState, wallet: res.wallet, ownedUpgrades: res.ownedUpgrades };
        saveStoryState(storyState);
        campaign.setLoadout({ operatorId: selectedOperator, ownedUpgrades: storyState.ownedUpgrades });
        sound.playPurchase?.();
        renderShopModal();
        renderChips();
      };
      foot.append(cost, btn);
      card.append(foot);
      return card;
    }));
  }

  const nextBtn = $('shop-next-day-btn');
  const closeBtn = $('shop-close-btn');
  const doneBtn = $('shop-done-btn');
  const statusEl = $('shop-status');
  if (online) {
    if (nextBtn) {
      nextBtn.hidden = !coopShopCtx.isHost;
      nextBtn.textContent = `${t.shopNextDay} (${(coopShopCtx.day || 1) + 1})`;
    }
    if (closeBtn) closeBtn.hidden = true;
    if (doneBtn) doneBtn.hidden = true;
    if (statusEl) {
      statusEl.hidden = coopShopCtx.isHost;
      statusEl.textContent = t.shopWaitingHost;
    }
  } else {
    if (nextBtn) nextBtn.hidden = true;
    if (closeBtn) closeBtn.hidden = false;
    if (doneBtn) doneBtn.hidden = false;
    if (statusEl) statusEl.hidden = true;
  }
}

function openShopModal(onlineCtx = null) {
  coopShopCtx = onlineCtx;
  if (!onlineCtx) {
    storyState = loadStoryState();
    if (state.screen === 'playing') setScreen('paused');
  }
  renderShopModal();
  $('modal-shop')?.classList.add('open');
}

function closeCoopShop() {
  if (!coopShopCtx) return;
  coopShopCtx = null;
  $('modal-shop')?.classList.remove('open');
}

$('open-story-btn')?.addEventListener('click', openStoryModal);
$('pause-story-btn')?.addEventListener('click', openStoryModal);
$('open-shop-btn')?.addEventListener('click', () => openShopModal(null));
$('open-operator-btn')?.addEventListener('click', () => openShopModal(null));
$('pause-shop-btn')?.addEventListener('click', () => openShopModal(null));
$('inv-shop-btn')?.addEventListener('click', () => openShopModal(null));
$('shop-next-day-btn')?.addEventListener('click', () => { coopShopCtx?.onNextDay?.(); });
$('story-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-story-tab]');
  if (!btn) return;
  activeStoryTab = btn.dataset.storyTab;
  renderStoryModal();
});

async function refreshLeaderboardModal() {
  const rank = getRankForPoints(globalProfile.totalPoints || 0);
  $('lb-rank-name').textContent = formatRankName(rank, state.lang);
  $('lb-xp-total').textContent = `${(globalProfile.totalPoints || 0).toLocaleString()} XP Global`;
  $('lb-copy-code').textContent = globalProfile.recoveryCode || 'SMASH-LOCAL';
  $('lb-nick-input').value = globalProfile.nickname || 'Jugador';

  const listEl = $('lb-list');
  const statusEl = $('lb-status');
  listEl.innerHTML = '';
  statusEl.textContent = state.lang === 'en' ? 'Loading leaderboard…' : 'Cargando ranking…';

  const date = currentLbBoard === 'daily' ? getTodayDateStr() : undefined;
  const res = await fetchLeaderboard(currentLbBoard, { date, limit: 25 });
  if (res.offline) {
    statusEl.textContent = state.lang === 'en'
      ? 'Offline mode — Global XP is saved locally and syncs online.'
      : 'Modo sin conexión — tus puntos globales se guardan localmente y se sincronizan en línea.';
    return;
  }
  if (!res.entries.length) {
    statusEl.textContent = state.lang === 'en'
      ? 'No entries yet — finish a run to claim #1!'
      : 'Aún no hay puntajes aquí — ¡termina una partida para tomar el #1!';
    return;
  }
  statusEl.textContent = '';
  res.entries.forEach((entry, idx) => {
    const li = document.createElement('li');
    const scoreVal = Number(entry.score ?? entry.totalPoints ?? 0);
    li.innerHTML = `<span>#${idx + 1} ${entry.nickname || 'Agent'}</span><strong>${scoreVal.toLocaleString()}</strong>`;
    listEl.appendChild(li);
  });
}

$('open-leaderboard-btn')?.addEventListener('click', async () => {
  $('modal-leaderboard').classList.add('open');
  globalProfile = await syncProfileWithServer(globalProfile);
  refreshLeaderboardModal();
});
$('lb-tabs')?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-board]');
  if (!btn) return;
  currentLbBoard = btn.dataset.board;
  $('lb-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
  refreshLeaderboardModal();
});
$('lb-nick-save')?.addEventListener('click', async () => {
  const nick = $('lb-nick-input').value.trim();
  globalProfile = await syncProfileWithServer(globalProfile, { nickname: nick });
  renderChips();
  refreshLeaderboardModal();
  showToast(state.lang === 'en' ? 'Profile saved!' : '¡Perfil guardado!');
});
$('lb-copy-code')?.addEventListener('click', () => {
  if (!globalProfile.recoveryCode) return;
  navigator.clipboard?.writeText(globalProfile.recoveryCode).catch(() => {});
  showToast(state.lang === 'en' ? 'Recovery code copied!' : '¡Código de respaldo copiado!');
});
$('lb-recover-btn')?.addEventListener('click', async () => {
  const res = await recoverProfileFromServer($('lb-recover-input').value);
  if (!res.ok) {
    showToast(state.lang === 'en' ? 'Code not found' : 'Código no encontrado');
    return;
  }
  globalProfile = res.profile;
  $('lb-recover-input').value = '';
  renderChips();
  refreshLeaderboardModal();
  showToast(state.lang === 'en' ? 'Profile restored!' : '¡Perfil restaurado!');
});

function applyCustomPersonaTo3D() {
  if (playerCustomPlate) {
    weapons.playerRig.remove(playerCustomPlate);
    playerCustomPlate.material?.map?.dispose();
    playerCustomPlate.material?.dispose();
    playerCustomPlate = null;
  }
  if (playerCustomBadge) {
    weapons.playerRig.remove(playerCustomBadge);
    playerCustomBadge.material?.map?.dispose();
    playerCustomBadge.material?.dispose();
    playerCustomBadge.geometry?.dispose();
    playerCustomBadge = null;
  }
  if (customPersona.player.name) {
    playerCustomPlate = createNameplateSprite(customPersona.player.name, {
      bg: '#092922', border: '#d2ff47', color: '#fcfcf9',
    });
    playerCustomPlate.position.set(0, 2.28, 0);
    playerCustomPlate.scale.set(1.2, 0.26, 1);
    weapons.playerRig.add(playerCustomPlate);
  }
  if (customPersona.player.photoDataUrl) {
    const faceTex = createFaceTexture(customPersona.player.photoDataUrl, customPersona.player.name || 'TÚ', '#d2ff47');
    const mat = new THREE.MeshBasicMaterial({ map: faceTex, side: THREE.DoubleSide });
    playerCustomBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), mat);
    playerCustomBadge.position.set(0, 1.66, -0.22);
    playerCustomBadge.rotation.y = Math.PI;
    weapons.playerRig.add(playerCustomBadge);
  }
  campaign.setStressPerson(customPersona.stressPerson, state.lang);
}

function renderPersonaPreview(el, photoDataUrl, name, fallback) {
  if (!el) return;
  if (photoDataUrl) {
    el.style.backgroundImage = `url("${photoDataUrl}")`;
    el.textContent = '';
  } else {
    el.style.backgroundImage = '';
    const txt = (name || fallback).trim().slice(0, 4).toUpperCase();
    el.textContent = txt || fallback;
  }
}

function openPersonaModal() {
  personaDraft = structuredClone(customPersona);
  $('persona-player-name').value = personaDraft.player.name || globalProfile.nickname || '';
  $('persona-stress-name').value = personaDraft.stressPerson.name || '';
  $('persona-stress-toggle').classList.toggle('on', Boolean(personaDraft.stressPerson.enabled));
  renderPersonaPreview($('persona-player-preview'), personaDraft.player.photoDataUrl, personaDraft.player.name, 'TÚ');
  renderPersonaPreview($('persona-stress-preview'), personaDraft.stressPerson.photoDataUrl, personaDraft.stressPerson.name, 'JEFE');
  $('modal-persona').classList.add('open');
}

$('open-persona-btn')?.addEventListener('click', openPersonaModal);
$('pause-persona-btn')?.addEventListener('click', openPersonaModal);

$('persona-stress-toggle')?.addEventListener('click', () => {
  personaDraft.stressPerson.enabled = !personaDraft.stressPerson.enabled;
  $('persona-stress-toggle').classList.toggle('on', personaDraft.stressPerson.enabled);
});
$('persona-player-name')?.addEventListener('input', (e) => {
  personaDraft.player.name = e.target.value;
  renderPersonaPreview($('persona-player-preview'), personaDraft.player.photoDataUrl, personaDraft.player.name, 'TÚ');
});
$('persona-stress-name')?.addEventListener('input', (e) => {
  personaDraft.stressPerson.name = e.target.value;
  if (e.target.value.trim()) {
    personaDraft.stressPerson.enabled = true;
    $('persona-stress-toggle').classList.add('on');
  }
  renderPersonaPreview($('persona-stress-preview'), personaDraft.stressPerson.photoDataUrl, personaDraft.stressPerson.name, 'JEFE');
});
$('persona-player-file')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    personaDraft.player.photoDataUrl = await processPhotoFile(file, 256);
    renderPersonaPreview($('persona-player-preview'), personaDraft.player.photoDataUrl, personaDraft.player.name, 'TÚ');
  } catch {
    showToast(state.lang === 'en' ? 'Could not load image' : 'No se pudo cargar la imagen');
  }
});
$('persona-stress-file')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    personaDraft.stressPerson.photoDataUrl = await processPhotoFile(file, 256);
    personaDraft.stressPerson.enabled = true;
    $('persona-stress-toggle').classList.add('on');
    renderPersonaPreview($('persona-stress-preview'), personaDraft.stressPerson.photoDataUrl, personaDraft.stressPerson.name, 'JEFE');
  } catch {
    showToast(state.lang === 'en' ? 'Could not load image' : 'No se pudo cargar la imagen');
  }
});
$('persona-player-clear')?.addEventListener('click', () => {
  personaDraft.player.photoDataUrl = null;
  renderPersonaPreview($('persona-player-preview'), null, personaDraft.player.name, 'TÚ');
});
$('persona-stress-clear')?.addEventListener('click', () => {
  personaDraft.stressPerson.photoDataUrl = null;
  renderPersonaPreview($('persona-stress-preview'), null, personaDraft.stressPerson.name, 'JEFE');
});
$('persona-save-btn')?.addEventListener('click', async () => {
  customPersona = saveCustomPersona(personaDraft);
  if (customPersona.player.name) {
    globalProfile = await syncProfileWithServer(globalProfile, { nickname: customPersona.player.name });
  }
  applyCustomPersonaTo3D();
  renderChips();
  $('modal-persona').classList.remove('open');
  if (state.screen === 'paused' || state.screen === 'playing') {
    loadRoom(state.roomId, state.seed);
  }
  showToast(state.lang === 'en' ? 'Character & stress person saved!' : '¡Personaje y estrés guardados!');
});

applyCustomPersonaTo3D();

// Virtual Joystick (left thumb analog move)
const joyEl = $('touch-joy');
joyEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  if (e.pointerType === 'touch') syncTouchMode(true);
  if (joy.pointerId !== null) return;
  const rect = joyEl.getBoundingClientRect();
  joy.pointerId = e.pointerId;
  joy.originX = rect.left + rect.width * 0.5;
  joy.originY = rect.top + rect.height * 0.5;
  joy.maxR = Math.max(28, rect.width * 0.36);
  joyEl.classList.add('active');
  joyEl.setPointerCapture?.(e.pointerId);
  updateJoyFromPointer(e.clientX, e.clientY);
});
joyEl.addEventListener('pointermove', (e) => {
  if (joy.pointerId !== e.pointerId) return;
  e.preventDefault();
  e.stopPropagation();
  updateJoyFromPointer(e.clientX, e.clientY);
});
const endJoy = (e) => {
  if (joy.pointerId !== e.pointerId) return;
  resetJoyVisual();
};
joyEl.addEventListener('pointerup', endJoy);
joyEl.addEventListener('pointercancel', endJoy);
joyEl.addEventListener('lostpointercapture', endJoy);

// Mobile action pads (zero-latency pointerdown + press-and-hold critical charge)
const touchSmashBtn = $('touch-smash');
const touchThrowBtn = $('touch-throw');
const touchFuryBtn = $('touch-fury');
const touchFuryPctEl = $('touch-fury-pct');

touchSmashBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  if (e.pointerType === 'touch') syncTouchMode(true);
  if (smashPointerId !== null) return;
  smashPointerId = e.pointerId;
  touchSmashBtn.setPointerCapture?.(e.pointerId);
  touchSmashBtn.classList.add('charging');
  startCharge();
});
const endSmash = (e) => {
  if (smashPointerId !== e.pointerId) return;
  smashPointerId = null;
  touchSmashBtn.classList.remove('charging', 'crit-ready');
  if (weapons.isCharging()) performReleaseAttack();
};
touchSmashBtn.addEventListener('pointerup', endSmash);
touchSmashBtn.addEventListener('pointercancel', endSmash);
touchSmashBtn.addEventListener('lostpointercapture', endSmash);

touchThrowBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  if (e.pointerType === 'touch') syncTouchMode(true);
  pickupOrThrow();
  haptic(10);
});

touchFuryBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  if (e.pointerType === 'touch') syncTouchMode(true);
  activateFury();
});

// Settings toggles
$('tog-sound').addEventListener('click', () => {
  state.sound = !state.sound;
  sound.setSoundEnabled(state.sound);
  saveSettings();
  applyCopy();
});
$('tog-music').addEventListener('click', () => {
  state.music = !state.music;
  sound.setMusicEnabled(state.music);
  saveSettings();
  applyCopy();
});
$('tog-night').addEventListener('click', toggleNight);
$('tog-motion').addEventListener('click', () => {
  state.reducedMotion = !state.reducedMotion;
  saveSettings();
  applyCopy();
});
$('tog-touch').addEventListener('click', () => {
  state.isTouch = !state.isTouch;
  touchPreference = state.isTouch;
  syncTouchMode(false);
  saveSettings();
  applyCopy();
});
$('sensitivity').addEventListener('input', (e) => {
  state.mouseSensitivity = e.target.valueAsNumber / 100;
  $('sensitivity-value').textContent = e.target.value + '%';
  saveSettings();
});
$('sel-graphics').addEventListener('change', (e) => {
  state.graphics = e.target.value;
  env.applyGraphicsQuality(state.graphics);
  prevScreen = null;
  syncQualityToDebris();
  saveSettings();
});
$('sel-lang').addEventListener('change', (e) => {
  state.lang = e.target.value;
  saveSettings();
  applyCopy();
});

// Close buttons & backdrop tap-to-close for dismissible modals
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $(btn.getAttribute('data-close')).classList.remove('open');
  });
});
['modal-how', 'modal-settings', 'modal-characters', 'modal-story', 'modal-leaderboard', 'modal-persona'].forEach((id) => {
  const el = $(id);
  el?.addEventListener('click', (e) => {
    if (e.target === el) el.classList.remove('open');
  });
});
$('modal-shop')?.addEventListener('click', (e) => {
  if (e.target === $('modal-shop') && !coopShopCtx) $('modal-shop').classList.remove('open');
});

// Resize handling
function syncModeNavLabels() {
  const t = COPY[state.lang];
  const compact = window.innerWidth <= 680;
  $('photo-map-btn').textContent = compact ? t.hudMap : t.mapBtn;
  $('map-photo-btn').textContent = compact ? t.hudPhoto : t.photoBtn;
}

let prevScreen = null;
function handleResize() {
  const t = COPY[state.lang];
  $('seed-input').placeholder = window.innerWidth < 495 ? t.inputShort : t.inputPlaceholder;
  env.resize();
  hud.resize();
  syncModeNavLabels();
  prevScreen = null;
}
window.addEventListener('resize', handleResize);
handleResize();
applyCopy();
multiplayer.init();

// Main RAF loop
let lastTime = performance.now();
let elapsed = 0;
const showFps = new URLSearchParams(location.search).get('fps') === '1';
let fps = 0, frames = 0, interval = 0;
let lastFuryPct = -1;
let lastFuryState = '';
let lastHolding = false;
let lastCritReady = false;
const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpMove = new THREE.Vector3();
const holdAnchor = new THREE.Vector3();

function stepWorld(dt, anchor) {
  // Split a dropped frame into bounded physics steps. Controls and weapon
  // animations still advance by the whole elapsed interval.
  const steps = dt > 0.05 ? 2 : 1;
  const step = dt / steps;
  for (let i = 1; i <= steps; i++) {
    const time = elapsed - (steps - i) * step;
    destruction.update(step, time, anchor, multiplayer.self);
    debris.update(step, time);
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  // Keep controls responsive across dropped frames without giving physics
  // an unsafe step, or teleporting after the tab wakes up.
  const frameTime = Math.max(0.001, (now - lastTime) / 1000);
  const dt = Math.min(0.10, frameTime);
  lastTime = now;
  elapsed += dt;

  // The landing page and lobby are opaque. Keep the GPU idle until a match starts.
  if (state.screen === 'landing') return;
  if (multiplayer.active) multiplayer.clock();

  // Pause 3D rendering while behind static modals (paused / invoice) to save GPU
  if (state.screen === 'paused' || state.screen === 'invoice') {
    if (prevScreen !== state.screen) {
      hud.render(dt, { screen: state.screen });
      env.render(destruction.props);
      prevScreen = state.screen;
    }
    return;
  }
  prevScreen = state.screen;

  if (state.screen === 'playing') {
    if (env.adaptQuality(frameTime)) syncQualityToDebris();
    if (showFps) {
      frames++;
      interval += frameTime;
      if (interval >= 1) {
        fps = Math.round(frames / interval);
        frames = interval = 0;
      }
    }
    if (!multiplayer.active) state.elapsedRun += dt;

    if (!multiplayer.active && state.mode === 'timed60') {
      state.timeRemaining = Math.max(0, state.timeRemaining - dt);
      if (state.timeRemaining <= 0) {
        finishRun();
      }
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        sound.setCombo(0);
      }
    }

    if (!multiplayer.active && state.furyActive) {
      state.furyTimeLeft -= dt;
      if (state.furyTimeLeft <= 0) {
        state.furyActive = false;
        state.furyTimeLeft = 0;
      }
    }

    // Keyboard-only turning remains available alongside relative mouse look.
    const turnSpeed = 2.55;
    if (keys.has('arrowleft')) state.yaw += turnSpeed * dt;
    if (keys.has('arrowright')) state.yaw -= turnSpeed * dt;

    // Movement (keyboard + left analog virtual joystick)
    tmpForward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    tmpRight.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    tmpMove.set(0, 0, 0);
    let usingKeyMove = false;
    if (keys.has('w') || keys.has('arrowup')) { tmpMove.add(tmpForward); usingKeyMove = true; }
    if (keys.has('s') || keys.has('arrowdown')) { tmpMove.sub(tmpForward); usingKeyMove = true; }
    if (keys.has('d')) { tmpMove.add(tmpRight); usingKeyMove = true; }
    if (keys.has('a')) { tmpMove.sub(tmpRight); usingKeyMove = true; }

    const joyMag = Math.min(1, Math.hypot(joy.dx, joy.dy));
    if (joyMag > 0) {
      tmpMove.addScaledVector(tmpForward, -joy.dy);
      tmpMove.addScaledVector(tmpRight, joy.dx);
    }

    let speed = 0;
    const opSpeedMult = !multiplayer.active && campaign.active ? (campaign.getActiveModifiers().speedMult || 1) : 1;
    if (usingKeyMove) {
      speed = (keys.has('shift') ? 8.8 : 6.0) * (state.furyActive ? 1.25 : 1.0) * opSpeedMult;
    } else if (joyMag > 0) {
      speed = (joyMag > 0.85 ? 8.4 : 6.4) * joyMag * (state.furyActive ? 1.25 : 1.0) * opSpeedMult;
    }

    if (multiplayer.active && !multiplayer.ready()) speed = 0;
    let moveMag = 0;
    if (speed > 0 && tmpMove.lengthSq() > 0.001) {
      tmpMove.normalize().multiplyScalar(speed * dt);
      multiplayer.slide(tmpMove, dt);
      state.playerPos.add(tmpMove);
      moveMag = tmpMove.length() / dt;
    }

    // Keep player inside demolition bay
    const maxX = ROOM_W / 2 - 0.72;
    const maxZ = ROOM_D / 2 - 0.72;
    state.playerPos.x = Math.max(-maxX, Math.min(maxX, state.playerPos.x));
    state.playerPos.z = Math.max(-maxZ, Math.min(maxZ, state.playerPos.z));

    // Camera position based on camera mode
    const shakeAmt = state.reducedMotion ? 0 : state.shake;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);

    positionCamera(sx, sy);

    // Dynamic portrait-adaptive FOV kick on charge / Fury
    const baseFov = getBaseFov();
    const targetFov = state.furyActive ? baseFov + 6 : baseFov - weapons.getCharge() * 6.5;
    if (Math.abs(targetFov - camera.fov) > 0.01) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
      camera.updateProjectionMatrix();
    }

    // Aim with the current frame’s camera even on slower devices.
    camera.updateMatrixWorld();
    const ray = getAimRay();
    const hit = destruction.raycastProps(ray, 5.2);
    const rival = multiplayer.target(ray, hit?.dist);
    state.targetProp = !rival && hit ? hit.prop : null;

    // Hold anchor in left hand
    holdAnchor.copy(state.playerPos).addScaledVector(ray.direction, 1.15).addScaledVector(tmpRight, -0.42);
    holdAnchor.y = Math.max(0.45, holdAnchor.y - 0.25);

    weapons.update(dt, elapsed, {
      playerPos: state.playerPos,
      playerYaw: state.yaw,
      moveSpeed: moveMag,
      showTP: state.cameraMode !== 0,
      furyActive: state.furyActive,
      camDir: ray.direction,
      aspect: camera.aspect,
    });

    if (multiplayer.down) weapons.viewRig.visible = weapons.playerRig.visible = false;
    stepWorld(dt, holdAnchor);
    characters.update(dt, elapsed);
    env.updateAtmosphere(dt, elapsed);

    const isHolding = Boolean(destruction.getHeldProp(multiplayer.self || undefined));
    const charge = weapons.getCharge();
    const critReady = weapons.isCharging() && charge >= 0.62;
    const fPct = Math.round(state.furyActive ? (state.furyTimeLeft / 7) * 100 : state.fury);
    const fState = state.furyActive ? 'active' : state.fury >= 100 ? 'ready' : '';
    if (fPct !== lastFuryPct) {
      lastFuryPct = fPct;
      touchFuryBtn.style.setProperty('--fury-deg', `${(fPct * 3.6).toFixed(1)}deg`);
      touchFuryPctEl.textContent = `${fPct}%`;
    }
    if (fState !== lastFuryState) {
      lastFuryState = fState;
      touchFuryBtn.classList.toggle('ready', fState === 'ready');
      touchFuryBtn.classList.toggle('active', fState === 'active');
    }
    if (isHolding !== lastHolding) {
      lastHolding = isHolding;
      touchThrowBtn.classList.toggle('holding', isHolding);
    }
    if (critReady !== lastCritReady) {
      lastCritReady = critReady;
      touchSmashBtn.classList.toggle('crit-ready', critReady);
    }

    const st = destruction.getStats();
    if (!multiplayer.active && campaign.active) {
      const cSnap = campaign.step(dt, elapsed, {
        playerPos: state.playerPos,
        props: destruction.props,
        destroyedValue: st.destroyedValue,
        moveSpeed: moveMag,
      });
      if (cSnap) {
        state.timeRemaining = cSnap.timeRemainingSec;
        const escAlarm = Boolean(cSnap.escape?.active && cSnap.escape?.alarmOnQuota);
        const vig = $('alarm-vignette');
        if (vig) vig.classList.toggle('alarm', escAlarm);
        if (escAlarm) {
          soloAlarmSirenTimer += dt;
          if (soloAlarmSirenTimer >= 2.2) {
            soloAlarmSirenTimer = 0;
            sound.playAlarmSiren?.();
          }
        } else {
          soloAlarmSirenTimer = 0;
        }
        if (now - lastBossHudAt > 120) {
          lastBossHudAt = now;
          const bHud = $('boss-hud');
          if (bHud) {
            bHud.hidden = false;
            $('boss-lvl-title').textContent = cSnap.level.name[state.lang];
            const dayTag = $('boss-day-tag');
            if (dayTag) dayTag.textContent = cSnap.dayTag || '';
            const escBanner = $('boss-escape-banner');
            if (escBanner) {
              if (cSnap.escape?.active) {
                escBanner.hidden = false;
                escBanner.classList.toggle('open', !cSnap.escape.alarmOnQuota);
                const tCopy = COPY[state.lang];
                const dist = cSnap.escape.exitDist != null ? ` (${Math.round(cSnap.escape.exitDist)}m)` : '';
                escBanner.textContent = cSnap.escape.alarmOnQuota
                  ? `${tCopy.escapeBanner} · ${Math.ceil(cSnap.escape.remainingSec || 0)}s${dist}`
                  : `${tCopy.escapeOpenBanner}${dist}`;
              } else {
                escBanner.hidden = true;
              }
            }
            const strikesEl = $('boss-strikes');
            strikesEl.textContent = `⚠ ${cSnap.strikes}/${cSnap.maxStrikes}`;
            strikesEl.classList.toggle('danger', cSnap.strikes >= cSnap.maxStrikes - 1);
            $('boss-quota').textContent = `${state.lang === 'en' ? 'Quota' : 'Cuota'}: $${Math.round(st.destroyedValue).toLocaleString()} / $${cSnap.cashQuota.toLocaleString()}`;
            const badge = $('boss-state-badge');
            const bState = cSnap.boss?.state || 'absent';
            const stateLabels = state.lang === 'en'
              ? { absent: 'AWAY', entering: 'ENTERING!', patrol: 'PATROL', investigating: 'CHECKING NOISE', chasing: 'SPOTTED!', scared: 'SCARED!' }
              : { absent: 'AUSENTE', entering: '¡ENTRANDO!', patrol: 'PATRULLANDO', investigating: 'INVESTIGANDO', chasing: '¡TE VIO!', scared: '¡HUYENDO!' };
            badge.textContent = stateLabels[bState] || bState.toUpperCase();
            badge.className = `boss-badge${bState === 'chasing' ? ' alert' : (bState === 'investigating' || bState === 'entering') ? ' warn' : bState === 'scared' ? ' scared' : ''}`;
            $('boss-noise-fill').style.width = `${Math.min(100, Math.round(cSnap.noise || 0))}%`;
            const radarEl = $('boss-radar');
            if (radarEl) {
              if (cSnap.radar && (cSnap.radar.boss || cSnap.radar.camera)) {
                radarEl.hidden = false;
                const tCopy = COPY[state.lang];
                const parts = [];
                if (cSnap.radar.boss) parts.push(`${tCopy.radarBoss}: ${Math.round(cSnap.radar.boss.dist)}m`);
                if (cSnap.radar.camera) parts.push(`${tCopy.radarCam}: ${Math.round(cSnap.radar.camera.dist)}m`);
                radarEl.textContent = `RADAR · ${parts.join(' | ')}`;
              } else {
                radarEl.hidden = true;
              }
            }
            const objList = $('boss-objectives');
            if (objList) {
              objList.innerHTML = cSnap.objectives
                .map((o) => `<li class="${o.completed ? 'done' : o.failed ? 'failed' : ''}">${o.completed ? '✓' : o.failed ? '✕' : '•'} ${o.label}</li>`)
                .join('');
            }
            const mischiefList = $('boss-mischief');
            if (mischiefList) {
              mischiefList.innerHTML = (cSnap.mischiefTasks || [])
                .map((m) => `<li class="${m.completed ? 'done' : ''}">${m.completed ? '☑' : '☐'} ${m.label}</li>`)
                .join('');
            }
            const usbEl = $('boss-usb-status');
            if (usbEl) {
              if (cSnap.usbInfo?.usb) {
                usbEl.hidden = false;
                const tCopy = COPY[state.lang];
                usbEl.textContent = cSnap.usbCollected
                  ? `✓ ${tCopy.usbFound}`
                  : cSnap.usbDropped
                    ? `◆ ${tCopy.usbDropped}`
                    : `◇ ${tCopy.usbPending}`;
              } else {
                usbEl.hidden = true;
              }
            }
            const pBtn = $('boss-pretend-btn');
            if (pBtn) {
              pBtn.hidden = !cSnap.canPretend;
              pBtn.classList.toggle('active', cSnap.pretending);
              pBtn.textContent = cSnap.pretending
                ? (state.lang === 'en' ? '[X] Working… (stay still)' : '[X] Disimulando… (quieto)')
                : (state.lang === 'en' ? '[X] Pretend to work' : '[X] Disimular trabajo');
            }
          }
        }
      }
    }
    hud.render(dt, {
      screen: 'playing',
      copy: COPY[state.lang],
      lang: state.lang,
      isTouch: state.isTouch,
      online: multiplayer.active,
      mode: state.mode,
      elapsedRun: state.elapsedRun,
      timeRemaining: state.timeRemaining,
      destroyedValue: st.destroyedValue,
      destroyedCount: st.destroyedCount,
      totalCount: st.totalCount,
      percent: st.percent,
      shardsCount: debris.getTotalCount(),
      fps,
      combo: state.combo,
      fury: state.fury,
      furyActive: state.furyActive,
      furyTimeLeft: state.furyTimeLeft,
      aimX: window.innerWidth * 0.5,
      aimY: window.innerHeight * 0.5,
      charge,
      targetProp: state.targetProp,
      rival,
      turnHint: !rival && multiplayer.turnHint(),
      holdingProp: isHolding,
    });
  } else if (state.screen === 'photo' || state.screen === 'map') {
    if (multiplayer.active) {
      stepWorld(dt, null);
    }
    // Show the operator rig in photo mode and on the map.
    weapons.playerRig.visible = !multiplayer.down;
    weapons.playerRig.position.set(state.playerPos.x, 0, state.playerPos.z);
    weapons.playerRig.rotation.y = state.yaw;
    weapons.viewRig.visible = false;

    const sinPhi = Math.sin(orbit.phi);
    camera.position.set(
      orbit.target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * Math.cos(orbit.phi),
      orbit.target.z + orbit.radius * sinPhi * Math.cos(orbit.theta)
    );
    camera.lookAt(orbit.target);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const desiredFov = state.screen === 'map'
      ? (aspect < 1 ? Math.min(68, 48 + (1 - aspect) * 34) : 48)
      : (aspect < 1 ? Math.min(74, 56 + (1 - aspect) * 30) : 56);
    if (camera.fov !== desiredFov) {
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    }
    const maxCeil = state.roomId === 'real_office' ? 3.45 : 4.85;
    env.setCeilingVisible(state.screen !== 'map' && camera.position.y < maxCeil);
    env.updateAtmosphere(dt, elapsed);
    hud.render(dt, { screen: state.screen });
  }
  if (multiplayer.active) multiplayer.update(dt, now);
  env.render(destruction.props);
}

requestAnimationFrame(loop);

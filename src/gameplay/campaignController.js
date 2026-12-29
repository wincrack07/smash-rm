import {
  BossModeSimulation,
  MATERIAL_NOISE_MULTIPLIERS,
  WORK_DESK_RADIUS,
  calculateWeaponNoise,
  findNearbyWorkDesk,
} from './bossMode.js';
import { ContractTracker, OBJECTIVE_TYPE, getDailyChallenge } from './contracts.js';
import { SecurityCameraSystem, assignPropModifiers, resolvePropDamage } from './hazards.js';
import { getLevelConfig } from './levels.js';
import { createBossVisuals } from './bossVisuals.js';
import {
  EscapePhaseController,
  IntercomEngine,
  MischiefTracker,
  assignLoreUsbCarrier,
  evaluateStoryEnding,
  getStoryChapter,
  loadStoryState,
  recordStoryProgress,
  saveStoryState,
} from './narrative.js';
import { combineModifiers } from './shopUpgrades.js';

const CAMPAIGN_STORAGE_KEY = 'smash_rm_campaign_progress_v1';

export function loadCampaignProgress() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CAMPAIGN_STORAGE_KEY) || '{}');
    return {
      unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
      bestRanks: parsed.bestRanks && typeof parsed.bestRanks === 'object' ? parsed.bestRanks : {},
    };
  } catch {
    return { unlockedLevel: 1, bestRanks: {} };
  }
}

export function saveCampaignProgress(progress) {
  try {
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {}
}

export function getTodayDateStr() {
  return new Date().toISOString().slice(0, 10);
}

export function createCampaignController(
  scene,
  { onToast, onPropRepaired, onRunEnd, onAlertFlash, onIntercom, onAlarmStart, onUsbCollected } = {},
) {
  const visuals = createBossVisuals(scene);

  let active = false;
  let isDaily = false;
  let dailyDate = null;
  let levelConfig = null;
  let bossSim = null;
  let cameraSystem = null;
  let contract = null;
  let pretending = false;
  let crouching = false;
  let ended = false;
  let lang = 'es';
  let stressLabel = 'EL JEFE';

  let operatorId = 'volt';
  let ownedUpgrades = [];
  let activeModifiers = combineModifiers(operatorId, ownedUpgrades, { passivesEnabled: true });
  let chapter = null;
  let mischief = null;
  let intercom = new IntercomEngine();
  let escapeCtrl = null;
  let usbInfo = { usb: null, carrierPropId: null, droppedPos: null, collected: false };
  let storyState = loadStoryState();
  let lastElapsed = 0;
  let lastPlayerPos = null;
  let lastProps = [];
  let lastDestroyedValue = 0;
  let alarmAnnounced = false;
  let quotaToastShown = false;

  function setLoadout({ operatorId: nextOp, ownedUpgrades: nextOwned } = {}) {
    if (typeof nextOp === 'string' && nextOp.trim()) {
      operatorId = nextOp.trim().toLowerCase();
    }
    if (Array.isArray(nextOwned)) {
      ownedUpgrades = Array.from(new Set(nextOwned.filter((id) => typeof id === 'string' && id)));
    }
    activeModifiers = combineModifiers(operatorId, ownedUpgrades, { passivesEnabled: true });
    return activeModifiers;
  }

  function emitIntercom(category, { force = false } = {}) {
    if (!intercom) return null;
    const msg = intercom.trigger(category, {
      lang,
      elapsed: lastElapsed,
      stressName: stressLabel,
      force,
    });
    if (msg) onIntercom?.(msg);
    return msg;
  }

  function collectUsb() {
    if (!usbInfo.usb || usbInfo.collected) return false;
    usbInfo.collected = true;
    usbInfo.droppedPos = null;
    visuals.setLoreUsb(false);
    mischief?.recordEvent('collect_usb');
    storyState = recordStoryProgress(storyState, { usbId: usbInfo.usb.id });
    saveStoryState(storyState);
    onUsbCollected?.(usbInfo.usb);
    emitIntercom('usbFound', { force: true });
    onToast?.(
      lang === 'en'
        ? `USB recovered: ${usbInfo.usb.titleEn}`
        : `¡USB recuperada: ${usbInfo.usb.titleEs}!`,
    );
    return true;
  }

  function setStressPerson(stressPerson, language = lang) {
    lang = language;
    const activePerson = Boolean(stressPerson && stressPerson.enabled && (stressPerson.name || stressPerson.photoDataUrl));
    stressLabel = activePerson && stressPerson.name
      ? stressPerson.name.toUpperCase()
      : (lang === 'en' ? 'THE BOSS' : 'EL JEFE');
    visuals.setStressPerson(stressPerson, lang);
  }

  function reset() {
    active = false;
    isDaily = false;
    dailyDate = null;
    levelConfig = null;
    bossSim = null;
    cameraSystem = null;
    contract = null;
    pretending = false;
    crouching = false;
    ended = false;
    chapter = null;
    mischief = null;
    intercom.reset();
    escapeCtrl = null;
    usbInfo = { usb: null, carrierPropId: null, droppedPos: null, collected: false };
    lastElapsed = 0;
    lastPlayerPos = null;
    lastProps = [];
    lastDestroyedValue = 0;
    alarmAnnounced = false;
    quotaToastShown = false;
    visuals.clear();
  }

  function prepareLevel(levelNumber = 1, { daily = false, dateStr = null, language = 'es', operatorId: nextOp, ownedUpgrades: nextOwned } = {}) {
    reset();
    lang = language;
    storyState = loadStoryState();
    setLoadout({ operatorId: nextOp, ownedUpgrades: nextOwned });
    isDaily = Boolean(daily);
    if (isDaily) {
      dailyDate = dateStr || getTodayDateStr();
      const dailyCfg = getDailyChallenge(dailyDate);
      const diffToLevel = { standard: 2, hard: 3, extreme: 5 };
      const base = getLevelConfig(diffToLevel[dailyCfg.difficulty] || 3);
      const dailyQuotaObj = dailyCfg.contract?.objectives?.find((o) => o.type === OBJECTIVE_TYPE.CASH_QUOTA);
      levelConfig = {
        ...base,
        roomId: dailyCfg.roomId,
        cashQuota: dailyQuotaObj?.target ?? base.cashQuota,
        name: {
          es: `Desafío Diario · ${dailyDate}`,
          en: `Daily Challenge · ${dailyDate}`,
        },
        dailySeed: dailyCfg.seed,
        dailyContract: dailyCfg.contract,
        dailyHazards: dailyCfg.hazards || null,
        hazardFlags: {
          ...base.hazardFlags,
          cameras: (dailyCfg.hazards?.cameras?.count || 0) > 0,
          armoredProps: (dailyCfg.hazards?.modifiers?.armoredCount || 0) > 0,
          trapProps: (dailyCfg.hazards?.modifiers?.trapCount || 0) > 0,
          forcedNight: Boolean(dailyCfg.hazards?.nightMode),
        },
      };
      chapter = getStoryChapter(levelConfig.id);
      return {
        roomId: levelConfig.roomId,
        seed: dailyCfg.seed,
        levelConfig,
        chapter,
        forcedNight: Boolean(levelConfig.hazardFlags.forcedNight),
      };
    }

    levelConfig = getLevelConfig(levelNumber);
    chapter = getStoryChapter(levelConfig.id);
    return {
      roomId: levelConfig.roomId,
      seed: `LVL${levelConfig.id}`,
      levelConfig,
      chapter,
      forcedNight: Boolean(levelConfig.hazardFlags.forcedNight),
    };
  }

  function startWithProps(props, seed, language = 'es', loadout = null) {
    if (!levelConfig) return;
    lang = language;
    storyState = loadStoryState();
    if (loadout && typeof loadout === 'object') {
      setLoadout(loadout);
    } else {
      activeModifiers = combineModifiers(operatorId, ownedUpgrades, { passivesEnabled: true });
    }
    if (!chapter) chapter = getStoryChapter(levelConfig.id);

    active = true;
    ended = false;
    pretending = false;
    crouching = false;
    lastElapsed = 0;
    lastProps = Array.isArray(props) ? props : [];
    lastDestroyedValue = 0;
    alarmAnnounced = false;
    quotaToastShown = false;

    const flags = levelConfig.hazardFlags || {};
    const dailyMods = levelConfig.dailyHazards?.modifiers;
    assignPropModifiers(props, {
      seed,
      roomId: levelConfig.roomId,
      armoredCount: dailyMods?.armoredCount ?? (flags.armoredProps ? 4 : 0),
      trapCount: dailyMods?.trapCount ?? (flags.trapProps ? 2 : 0),
      priorityCount: dailyMods?.priorityCount ?? (levelConfig.id >= 2 ? 3 : 0),
    });

    // Boost HP on armored props so normal hits require more effort while charged/sledge breaks them
    for (const p of props) {
      if (p.modifier === 'armored') {
        p.maxHp = Math.round((p.maxHp || 60) * 1.9);
        p.hp = p.maxHp;
      }
    }

    const usbAssigned = assignLoreUsbCarrier(props, levelConfig.id, seed);
    usbInfo = {
      usb: usbAssigned.usb,
      carrierPropId: usbAssigned.carrierPropId,
      droppedPos: null,
      collected: false,
    };

    bossSim = new BossModeSimulation({
      level: levelConfig,
      seed,
      maxStrikes: 3 + (activeModifiers.extraStrikes || 0),
      droneStunSec: 3.0 * (activeModifiers.droneStunMult || 1),
    });

    const dailyCamCfg = levelConfig.dailyHazards?.cameras;
    const cameraCount = dailyCamCfg?.count ?? (levelConfig.id >= 5 ? 3 : 2);
    cameraSystem = flags.cameras
      ? new SecurityCameraSystem({
          roomId: levelConfig.roomId,
          seed,
          count: cameraCount,
          sweepSpeedMult: dailyCamCfg?.sweepSpeedMult ?? 1,
          detectionTime: (dailyCamCfg?.detectionTime ?? 1.2) * (activeModifiers.cameraDetectMult || 1),
        })
      : null;

    const priorityCount = props.filter((p) => p.modifier === 'priority').length;
    const trapCount = props.filter((p) => p.modifier === 'trap').length;

    const objectives = levelConfig.dailyContract?.objectives || [
      {
        id: 'quota',
        type: OBJECTIVE_TYPE.CASH_QUOTA,
        target: levelConfig.cashQuota,
        required: true,
        labelEs: `Cuota: $${levelConfig.cashQuota.toLocaleString()}`,
        labelEn: `Quota: $${levelConfig.cashQuota.toLocaleString()}`,
      },
      ...(priorityCount > 0 ? [{
        id: 'priority',
        type: OBJECTIVE_TYPE.PRIORITY_TARGETS,
        target: priorityCount,
        required: false,
        labelEs: `Objetivos clave (${priorityCount})`,
        labelEn: `Priority targets (${priorityCount})`,
      }] : []),
      ...(trapCount > 0 ? [{
        id: 'no_traps',
        type: OBJECTIVE_TYPE.TRAPS_UNTOUCHED,
        target: 0,
        required: false,
        labelEs: 'Sin romper trampas rojas',
        labelEn: 'Keep red traps intact',
      }] : []),
      {
        id: 'stealth',
        type: OBJECTIVE_TYPE.STEALTH_ZERO_ALERTS,
        target: 0,
        required: false,
        labelEs: 'Sigilo sin alertas',
        labelEn: 'Zero-alert stealth',
      },
    ];

    contract = new ContractTracker({
      id: isDaily ? `daily_${dailyDate}` : `level_${levelConfig.id}`,
      titleEs: levelConfig.name.es,
      titleEn: levelConfig.name.en,
      objectives,
    });

    mischief = new MischiefTracker(chapter.mischiefTasks);
    intercom = new IntercomEngine();
    escapeCtrl = new EscapePhaseController({ ...chapter.escapeConfig, mode: 'solo' });

    visuals.setExitZone(false);
    visuals.setLoreUsb(false);
    visuals.syncPropMarkers(props);
    emitIntercom('levelStart', { force: true });
  }

  function setCrouching(next) {
    crouching = Boolean(next);
  }

  function computeCanPretend(snap, playerPos, props) {
    if (snap?.player?.canPretendToWork) return true;
    const bonus = activeModifiers.pretendRadiusBonus || 0;
    if (bonus > 0 && playerPos && Array.isArray(props)) {
      return Boolean(findNearbyWorkDesk(playerPos, props, WORK_DESK_RADIUS + bonus));
    }
    return false;
  }

  function togglePretend() {
    if (!active || !bossSim) return false;
    const snap = bossSim.getSnapshot();
    const canPretend = computeCanPretend(snap, lastPlayerPos, lastProps);
    if (!canPretend) {
      onToast?.(lang === 'en' ? 'Move near an intact desk to pretend to work' : 'Acércate a un escritorio intacto para disimular');
      return false;
    }
    pretending = !pretending;
    if (pretending) {
      mischief?.recordEvent('pretend_work');
      emitIntercom('pretendWork');
      onToast?.(lang === 'en' ? 'Pretending to work… stay still!' : 'Disimulando que trabajas… ¡quieto!');
    }
    return pretending;
  }

  function onWeaponSwing({ weaponId, playerPos, ray, chargedRatio = 0, isCrit = false }) {
    if (!active || !bossSim) return;
    pretending = false;

    const dir = ray ? { x: ray.direction.x, y: ray.direction.y, z: ray.direction.z } : null;
    const reachBonus = activeModifiers.reachBonus || 0;

    // Interrupt nearby repair drones on melee swing
    const interrupted = bossSim.interruptRepairDrone(
      { x: playerPos.x, z: playerPos.z },
      dir ? { x: dir.x, z: dir.z } : null,
      { weaponId, reach: (weaponId === 'sledge' ? 3.2 : 2.6) + reachBonus },
    );
    if (interrupted?.length) {
      mischief?.recordEvent('stun_drone');
      emitIntercom('droneStunned');
      onToast?.(lang === 'en' ? 'Repair drone stunned!' : '¡Dron reparador interrumpido!');
    }

    // Check ranged / Steel Ball camera disable
    if (cameraSystem && ray) {
      const cams = cameraSystem.getCameras();
      const baseReach = weaponId === 'launcher' ? 20 : 4.2 + reachBonus;
      const maxDist = Math.max(baseReach, activeModifiers.cameraDisableReach || 0);
      const camDamage = activeModifiers.cameraOneShot ? 100 : 100;
      for (const cam of cams) {
        if (cam.disabled) continue;
        const dx = cam.position.x - ray.origin.x;
        const dy = cam.position.y - ray.origin.y;
        const dz = cam.position.z - ray.origin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > maxDist || dist < 0.01) continue;
        const dot = (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z) / dist;
        if (dot > (weaponId === 'launcher' || maxDist > 10 ? 0.94 : 0.88)) {
          const evs = cameraSystem.damageCamera(cam.id, camDamage, { weaponId });
          for (const ev of evs) {
            if (ev.type === 'cameraDisabled') {
              contract?.recordCameraDisabled(ev);
              mischief?.recordEvent('disable_camera');
              emitIntercom('cameraDisabled');
              onToast?.(lang === 'en' ? 'Security camera disabled!' : '¡Cámara de seguridad destruida!');
            }
          }
          break;
        }
      }
    }

    if (weaponId === 'launcher' && ray) {
      // Steel ball acts as a noise lure ahead of the player
      const baseLure = 54 * (MATERIAL_NOISE_MULTIPLIERS.metal ?? 1.3) + (activeModifiers.lureIntensityBonus || 0);
      bossSim.emitNoise({
        x: playerPos.x + ray.direction.x * 5.5,
        z: playerPos.z + ray.direction.z * 5.5,
        baseNoise: Math.min(100, Math.round(baseLure * 10) / 10),
        isLure: true,
        durationSec: 7.0 * (activeModifiers.lureDurationMult || 1),
        source: 'steel_ball',
      });
    } else {
      const rawNoise = calculateWeaponNoise(weaponId, 'wood', {
        charge: isCrit ? 1 : chargedRatio,
        destroyed: false,
      });
      bossSim.emitNoise({
        x: playerPos.x,
        z: playerPos.z,
        baseNoise: rawNoise * (activeModifiers.noiseMult || 1),
        source: weaponId,
      });
    }
  }

  function onPropDestroyed(prop, pos, { weaponId = 'bat', chargedRatio = 0, isExplosion = false } = {}) {
    if (!active || !bossSim) return;
    if (isExplosion) {
      bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
    } else {
      const rawNoise = calculateWeaponNoise(weaponId, prop.material || 'wood', {
        charge: chargedRatio,
        destroyed: true,
      });
      bossSim.emitNoise({
        x: pos.x,
        z: pos.z,
        baseNoise: rawNoise * (activeModifiers.noiseMult || 1),
        source: weaponId,
      });
    }

    mischief?.recordPropDestroyed(prop, { wasArmored: Boolean(prop.armored) });

    if (prop.hasLoreUsb && !usbInfo.collected) {
      const close = lastPlayerPos != null
        && Math.hypot(lastPlayerPos.x - pos.x, lastPlayerPos.z - pos.z) <= 2.6;
      if (close) {
        collectUsb();
      } else {
        usbInfo.droppedPos = { x: pos.x, z: pos.z };
        visuals.setLoreUsb(true, usbInfo.droppedPos, lastElapsed);
        onToast?.(
          lang === 'en'
            ? 'USB dropped! Walk over it to pick it up!'
            : '¡Cayó la USB! ¡Acércate para recogerla!',
        );
      }
    }

    const res = contract?.recordPropDestroyed(prop);
    if (res?.trapTriggered) {
      // Breaking a forbidden trap triggers an immediate noise spike so Boss rushes in
      bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
      onAlertFlash?.('#f33919');
      emitIntercom('trapBreak');
      onToast?.(lang === 'en' ? 'TRAP TRIGGERED! The Boss heard that!' : '¡TRAMPA ACTIVADA! ¡El Jefe viene corriendo!');
    } else if (prop.type === 'office_printer') {
      emitIntercom('printerBreak');
    } else if (prop.priorityTarget || prop.modifier === 'priority') {
      emitIntercom('priorityBreak');
    }
  }

  function onExplosion(pos) {
    if (!active || !bossSim) return;
    bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
    mischief?.recordEvent('trigger_explosion');
    emitIntercom('co2Blast');
    if (cameraSystem) {
      const radius = 5.5 * (activeModifiers.explosionRadiusMult || 1);
      for (const cam of cameraSystem.getCameras()) {
        if (cam.disabled) continue;
        const d = Math.hypot(cam.position.x - pos.x, cam.position.z - pos.z);
        if (d < radius) {
          const evs = cameraSystem.damageCamera(cam.id, 100, { cause: 'explosion' });
          for (const ev of evs) {
            if (ev.type === 'cameraDisabled') {
              contract?.recordCameraDisabled(ev);
              mischief?.recordEvent('disable_camera');
              emitIntercom('cameraDisabled');
            }
          }
        }
      }
    }
  }

  function onFuryActivated() {
    if (!active || !bossSim) return;
    bossSim.activateRage();
    mischief?.recordEvent('activate_fury');
    emitIntercom('fury');
    onToast?.(lang === 'en' ? `RAGE! ${stressLabel} is terrified!` : `¡FURIA! ¡${stressLabel} sale corriendo!`);
  }

  function finishRun({ passed, reason = null, bonusCash = 0, snap = null }) {
    if (ended) return;
    ended = true;
    const gradeObj = contract?.evaluateGrade(lang) || { grade: passed ? 'C' : 'F' };
    const s = snap || bossSim?.getSnapshot();
    const grade = passed ? gradeObj.grade : 'F';
    const strikes = s?.strikes ?? 0;
    const stealth = strikes === 0 && (contract?.cameraAlerts || 0) === 0;

    if (passed && !isDaily) {
      const prog = loadCampaignProgress();
      prog.unlockedLevel = Math.max(prog.unlockedLevel, levelConfig.id + 1);
      prog.bestRanks[levelConfig.id] = grade;
      saveCampaignProgress(prog);
    }

    const baseCash = Math.max(0, Math.round((lastDestroyedValue || s?.cashEarned || 0) + bonusCash));
    const rankBonus = passed ? ({ S: 900, A: 600, B: 350, C: 150 }[grade] || 0) : 0;
    const walletDelta = passed ? Math.round(baseCash * 0.5 + rankBonus) : Math.round(baseCash * 0.15);

    const collectedUsbs = usbInfo.collected && usbInfo.usb?.id
      ? Array.from(new Set([...(storyState.collectedUsbs || []), usbInfo.usb.id]))
      : (storyState.collectedUsbs || []);

    const ending = evaluateStoryEnding({
      passed,
      reason,
      levelId: levelConfig.id,
      collectedUsbs,
    });

    storyState = recordStoryProgress(storyState, {
      walletDelta,
      collectedUsbs,
      completedMischief: mischief ? mischief.getCompletedIds() : [],
      endingId: ending?.id || null,
      lastDayPlayed: levelConfig.id,
    });
    saveStoryState(storyState);

    visuals.setExitZone(false);
    visuals.setLoreUsb(false);

    onRunEnd?.({
      passed,
      reason,
      grade,
      levelConfig,
      isDaily,
      dailyDate,
      stealth,
      strikes,
      bonusCash,
      walletDelta,
      wallet: storyState.wallet,
      ending,
      storyState,
      usbCollected: usbInfo.collected,
      usbInfo: { ...usbInfo },
      mischiefTasks: mischief ? mischief.getTasks(lang) : [],
    });
  }

  function step(dt, elapsed, { playerPos, props, destroyedValue, moveSpeed = 0 }) {
    if (!active || !bossSim || ended) return null;
    lastElapsed = elapsed;
    lastPlayerPos = playerPos;
    lastProps = props;
    lastDestroyedValue = destroyedValue;
    if (moveSpeed > 0.4) pretending = false;

    // Dropped floating Lore USB auto-pickup
    if (usbInfo.droppedPos && !usbInfo.collected) {
      const dist = Math.hypot(playerPos.x - usbInfo.droppedPos.x, playerPos.z - usbInfo.droppedPos.z);
      if (dist <= 1.9) {
        collectUsb();
      } else {
        visuals.setLoreUsb(true, usbInfo.droppedPos, elapsed);
      }
    } else {
      visuals.setLoreUsb(false);
    }

    const bossEvents = bossSim.step(dt, {
      player: {
        x: playerPos.x,
        z: playerPos.z,
        crouching,
        pretendingToWork: pretending,
      },
      props,
      cashEarned: destroyedValue,
    });

    for (const ev of bossEvents) {
      if (ev.type === 'bossEntering') {
        onAlertFlash?.('#f59e0b');
        emitIntercom('bossEntering');
        onToast?.(lang === 'en' ? `${stressLabel} IS HERE! Hide or press [X] at a desk!` : `¡LLEGÓ ${stressLabel}! Escóndete o pulsa [X] en un escritorio`);
      } else if (ev.type === 'playerSpotted') {
        onAlertFlash?.('#f33919');
        contract?.recordCameraAlert();
        emitIntercom('bossCaught');
        onToast?.(
          lang === 'en'
            ? `CAUGHT BY ${stressLabel}! Strike ${ev.strikes}/${ev.maxStrikes} — Maintenance incoming!`
            : `¡TE VIO ${stressLabel}! Aviso ${ev.strikes}/${ev.maxStrikes} — ¡Vienen a reconstruir!`,
        );
      } else if (ev.type === 'propRepaired' && ev.propId != null) {
        onPropRepaired?.(ev.propId);
        onToast?.(lang === 'en' ? 'Maintenance reconstructed an object!' : '¡Mantenimiento reconstruyó un objeto!');
      } else if (ev.type === 'levelFailed' || ev.type === 'levelCompleted') {
        finishRun({
          passed: ev.type === 'levelCompleted',
          reason: ev.reason || null,
          bonusCash: 0,
          snap: bossSim.getSnapshot(),
        });
      }
    }

    // Security cameras tick
    if (cameraSystem && !ended) {
      const occluders = props.filter((p) => !p.destroyed);
      const camEvents = cameraSystem.update(dt, { x: playerPos.x, y: playerPos.y, z: playerPos.z }, occluders);
      for (const ev of camEvents) {
        if (ev.type === 'cameraAlert') {
          contract?.recordCameraAlert();
          emitIntercom('cameraAlert');
          bossSim.registerExplosion({ position: { x: playerPos.x, z: playerPos.z } });
          onAlertFlash?.('#f33919');
          onToast?.(lang === 'en' ? 'CAMERA ALERT! Boss incoming!' : '¡CÁMARA TE DETECTÓ! ¡Viene el Jefe!');
        }
      }
    }

    // Post-quota alarm / extraction zone flow
    if (
      !ended
      && escapeCtrl
      && escapeCtrl.enabled
      && !escapeCtrl.active
      && !escapeCtrl.completed
      && !escapeCtrl.timedOut
      && destroyedValue >= levelConfig.cashQuota
    ) {
      const triggered = escapeCtrl.triggerAlarm(elapsed);
      if (triggered) {
        if (escapeCtrl.alarmOnQuota && !alarmAnnounced) {
          alarmAnnounced = true;
          onAlarmStart?.();
          onAlertFlash?.('#f33919');
          emitIntercom('alarmEscape', { force: true });
        } else if (!escapeCtrl.alarmOnQuota && !quotaToastShown) {
          quotaToastShown = true;
          onToast?.(
            lang === 'en'
              ? 'Quota met! Head to the green Exit or keep smashing.'
              : '¡Cuota cumplida! Sal por la puerta verde o sigue rompiendo.',
          );
        }
      }
    }

    if (!ended && escapeCtrl && escapeCtrl.active) {
      visuals.setExitZone(true, escapeCtrl.exitPos, elapsed);
      const escEv = escapeCtrl.step(dt, [{ id: 'local', x: playerPos.x, z: playerPos.z, alive: true }]);
      if (escEv?.type === 'escapeSuccess') {
        emitIntercom('escapeSuccess', { force: true });
        finishRun({
          passed: true,
          reason: 'escaped',
          bonusCash: escEv.bonusCash || 0,
          snap: bossSim.getSnapshot(),
        });
      } else if (escEv?.type === 'escapeTimeout') {
        finishRun({
          passed: false,
          reason: 'escape_timeout',
          bonusCash: 0,
          snap: bossSim.getSnapshot(),
        });
      }
    } else {
      visuals.setExitZone(false);
    }

    const snap = bossSim.getSnapshot();
    visuals.update(elapsed, snap, cameraSystem ? cameraSystem.getCameras() : []);

    let radar = null;
    if (activeModifiers.bossRadar || activeModifiers.cameraRadar) {
      radar = { boss: null, camera: null };
      if (activeModifiers.bossRadar && snap.boss && snap.boss.state !== 'absent') {
        const dx = snap.boss.x - playerPos.x;
        const dz = snap.boss.z - playerPos.z;
        radar.boss = {
          state: snap.boss.state,
          dist: Number(Math.hypot(dx, dz).toFixed(2)),
          angleRad: Number(Math.atan2(dz, dx).toFixed(3)),
          x: snap.boss.x,
          z: snap.boss.z,
        };
      }
      if (activeModifiers.cameraRadar && cameraSystem) {
        let nearest = null;
        for (const cam of cameraSystem.getCameras()) {
          if (cam.disabled) continue;
          const dx = cam.position.x - playerPos.x;
          const dz = cam.position.z - playerPos.z;
          const dist = Math.hypot(dx, dz);
          if (!nearest || dist < nearest.dist) {
            nearest = {
              id: cam.id,
              dist: Number(dist.toFixed(2)),
              angleRad: Number(Math.atan2(dz, dx).toFixed(3)),
              detection: cam.detection,
              x: cam.position.x,
              z: cam.position.z,
            };
          }
        }
        radar.camera = nearest;
      }
    }

    const camDetect = cameraSystem ? cameraSystem.getMaxDetection() : 0;
    const canPretend = computeCanPretend(snap, playerPos, props);

    return {
      active: true,
      isDaily,
      level: levelConfig,
      boss: snap.boss,
      noise: snap.noise.level,
      strikes: snap.strikes,
      maxStrikes: snap.maxStrikes,
      timeRemainingSec: snap.timeRemainingSec,
      cashQuota: levelConfig.cashQuota,
      canPretend,
      pretending: snap.player.pretendingToWork || (pretending && canPretend),
      crouching,
      dronesCount: snap.repairDrones.length,
      camerasActive: cameraSystem ? cameraSystem.getActiveCount() : 0,
      maxCamDetection: camDetect,
      cameraDetection: camDetect,
      objectives: contract ? (contract.getProgress(lang)?.objectives || []) : [],
      dayTag: chapter ? (lang === 'en' ? chapter.dayTagEn : chapter.dayTagEs) : '',
      floorLabel: chapter ? (lang === 'en' ? chapter.floorLabelEn : chapter.floorLabelEs) : '',
      chapter,
      mischiefTasks: mischief ? mischief.getTasks(lang) : [],
      usbCollected: usbInfo.collected,
      usbDropped: Boolean(usbInfo.droppedPos && !usbInfo.collected),
      usbInfo: { ...usbInfo },
      escape: escapeCtrl ? escapeCtrl.getSnapshot(playerPos) : null,
      radar,
      modifiers: activeModifiers,
    };
  }

  return {
    get active() { return active; },
    get levelConfig() { return levelConfig; },
    get isDaily() { return isDaily; },
    get dailyDate() { return dailyDate; },
    visuals,
    getActiveModifiers: () => activeModifiers,
    setLoadout,
    getStoryState: () => storyState,
    prepareLevel,
    startWithProps,
    setStressPerson,
    reset,
    setCrouching,
    togglePretend,
    onWeaponSwing,
    onPropDestroyed,
    onExplosion,
    onFuryActivated,
    step,
    resolvePropDamage,
  };
}

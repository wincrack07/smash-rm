import { BossModeSimulation } from './bossMode.js';
import { ContractTracker, OBJECTIVE_TYPE, getDailyChallenge } from './contracts.js';
import { SecurityCameraSystem, assignPropModifiers, resolvePropDamage } from './hazards.js';
import { getLevelConfig } from './levels.js';
import { createBossVisuals } from './bossVisuals.js';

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

export function createCampaignController(scene, { onToast, onPropRepaired, onRunEnd, onAlertFlash } = {}) {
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
    visuals.clear();
  }

  function prepareLevel(levelNumber = 1, { daily = false, dateStr = null, language = 'es' } = {}) {
    reset();
    lang = language;
    isDaily = Boolean(daily);
    if (isDaily) {
      dailyDate = dateStr || getTodayDateStr();
      const dailyCfg = getDailyChallenge(dailyDate);
      const tierToLevel = { rookie: 1, standard: 2, veteran: 3, elite: 4, nightmare: 5 };
      const base = getLevelConfig(tierToLevel[dailyCfg.difficultyTier] || 3);
      levelConfig = {
        ...base,
        roomId: dailyCfg.roomId,
        name: {
          es: `Desafío Diario · ${dailyDate}`,
          en: `Daily Challenge · ${dailyDate}`,
        },
        dailySeed: dailyCfg.seed,
        dailyContract: dailyCfg.contract,
        hazardFlags: {
          ...base.hazardFlags,
          cameras: Boolean(dailyCfg.hazards?.cameras),
          armoredProps: Boolean(dailyCfg.hazards?.armoredProps),
          trapProps: Boolean(dailyCfg.hazards?.trapProps),
          forcedNight: Boolean(dailyCfg.hazards?.nightMode),
        },
      };
      return {
        roomId: levelConfig.roomId,
        seed: dailyCfg.seed,
        levelConfig,
        forcedNight: Boolean(levelConfig.hazardFlags.forcedNight),
      };
    }

    levelConfig = getLevelConfig(levelNumber);
    return {
      roomId: levelConfig.roomId,
      seed: `LVL${levelConfig.id}`,
      levelConfig,
      forcedNight: Boolean(levelConfig.hazardFlags.forcedNight),
    };
  }

  function startWithProps(props, seed, language = 'es') {
    if (!levelConfig) return;
    lang = language;
    active = true;
    ended = false;
    pretending = false;
    crouching = false;

    const flags = levelConfig.hazardFlags || {};
    assignPropModifiers(props, {
      seed,
      armoredCount: flags.armoredProps ? 4 : 0,
      trapCount: flags.trapProps ? 2 : 0,
      priorityCount: levelConfig.id >= 2 ? 3 : 0,
    });

    // Boost HP on armored props so normal hits require more effort while charged/sledge breaks them
    for (const p of props) {
      if (p.modifier === 'armored') {
        p.maxHp = Math.round((p.maxHp || 60) * 1.9);
        p.hp = p.maxHp;
      }
    }

    bossSim = new BossModeSimulation({ level: levelConfig, seed });
    cameraSystem = flags.cameras
      ? new SecurityCameraSystem({ roomId: levelConfig.roomId, seed, count: levelConfig.id >= 5 ? 3 : 2 })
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
        type: OBJECTIVE_TYPE.NO_TRAP_BROKEN,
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

    visuals.syncPropMarkers(props);
  }

  function setCrouching(next) {
    crouching = Boolean(next);
  }

  function togglePretend() {
    if (!active || !bossSim) return false;
    const snap = bossSim.getSnapshot();
    if (!snap.player.canPretendToWork) {
      onToast?.(lang === 'en' ? 'Move near an intact desk to pretend to work' : 'Acércate a un escritorio intacto para disimular');
      return false;
    }
    pretending = !pretending;
    if (pretending) {
      onToast?.(lang === 'en' ? 'Pretending to work… stay still!' : 'Disimulando que trabajas… ¡quieto!');
    }
    return pretending;
  }

  function onWeaponSwing({ weaponId, playerPos, ray, chargedRatio = 0, isCrit = false }) {
    if (!active || !bossSim) return;
    pretending = false;

    const dir = ray ? { x: ray.direction.x, y: ray.direction.y, z: ray.direction.z } : null;

    // Interrupt nearby repair drones on melee swing
    const interrupted = bossSim.interruptRepairDrone(
      { x: playerPos.x, z: playerPos.z },
      dir ? { x: dir.x, z: dir.z } : null,
      { weaponId, reach: weaponId === 'sledge' ? 3.2 : 2.6 },
    );
    if (interrupted?.length) {
      onToast?.(lang === 'en' ? 'Repair drone stunned!' : '¡Dron reparador interrumpido!');
    }

    // Check ranged / Steel Ball camera disable
    if (cameraSystem && ray) {
      const cams = cameraSystem.getCameras();
      for (const cam of cams) {
        if (cam.disabled) continue;
        const dx = cam.position.x - ray.origin.x;
        const dy = cam.position.y - ray.origin.y;
        const dz = cam.position.z - ray.origin.z;
        const dist = Math.hypot(dx, dy, dz);
        const maxDist = weaponId === 'launcher' ? 20 : 4.2;
        if (dist > maxDist || dist < 0.01) continue;
        const dot = (dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z) / dist;
        if (dot > (weaponId === 'launcher' ? 0.94 : 0.88)) {
          const evs = cameraSystem.damageCamera(cam.id, 100, { weaponId });
          for (const ev of evs) {
            if (ev.type === 'cameraDisabled') {
              contract?.recordCameraDisabled(ev);
              onToast?.(lang === 'en' ? 'Security camera disabled!' : '¡Cámara de seguridad destruida!');
            }
          }
          break;
        }
      }
    }

    if (weaponId === 'launcher' && ray) {
      // Steel ball acts as a noise lure ahead of the player
      bossSim.registerSteelBallImpact({
        position: {
          x: playerPos.x + ray.direction.x * 5.5,
          z: playerPos.z + ray.direction.z * 5.5,
        },
        material: 'metal',
      });
    } else {
      bossSim.registerWeaponHit({
        weaponId,
        material: 'wood',
        position: { x: playerPos.x, z: playerPos.z },
        charge: isCrit ? 1 : chargedRatio,
        destroyed: false,
      });
    }
  }

  function onPropDestroyed(prop, pos, { weaponId = 'bat', chargedRatio = 0, isExplosion = false } = {}) {
    if (!active || !bossSim) return;
    if (isExplosion) {
      bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
    } else {
      bossSim.registerWeaponHit({
        weaponId,
        material: prop.material || 'wood',
        position: { x: pos.x, z: pos.z },
        charge: chargedRatio,
        destroyed: true,
      });
    }

    const res = contract?.recordPropDestroyed(prop);
    if (res?.trapTriggered) {
      // Breaking a forbidden trap triggers an immediate noise spike so Boss rushes in
      bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
      onAlertFlash?.('#f33919');
      onToast?.(lang === 'en' ? 'TRAP TRIGGERED! The Boss heard that!' : '¡TRAMPA ACTIVADA! ¡El Jefe viene corriendo!');
    }
  }

  function onExplosion(pos) {
    if (!active || !bossSim) return;
    bossSim.registerExplosion({ position: { x: pos.x, z: pos.z } });
    if (cameraSystem) {
      for (const cam of cameraSystem.getCameras()) {
        if (cam.disabled) continue;
        const d = Math.hypot(cam.position.x - pos.x, cam.position.z - pos.z);
        if (d < 5.5) {
          const evs = cameraSystem.damageCamera(cam.id, 100, { cause: 'explosion' });
          for (const ev of evs) {
            if (ev.type === 'cameraDisabled') contract?.recordCameraDisabled(ev);
          }
        }
      }
    }
  }

  function onFuryActivated() {
    if (!active || !bossSim) return;
    bossSim.activateRage();
    onToast?.(lang === 'en' ? `RAGE! ${stressLabel} is terrified!` : `¡FURIA! ¡${stressLabel} sale corriendo!`);
  }

  function step(dt, elapsed, { playerPos, props, destroyedValue, moveSpeed = 0 }) {
    if (!active || !bossSim || ended) return null;
    if (moveSpeed > 0.4) pretending = false;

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
      if (ev.type === 'bossEntered') {
        onAlertFlash?.('#f59e0b');
        onToast?.(lang === 'en' ? `${stressLabel} IS HERE! Hide or press [X] at a desk!` : `¡LLEGÓ ${stressLabel}! Escóndete o pulsa [X] en un escritorio`);
      } else if (ev.type === 'strikeAdded') {
        onAlertFlash?.('#f33919');
        contract?.recordCameraAlert();
        onToast?.(
          lang === 'en'
            ? `CAUGHT BY ${stressLabel}! Strike ${ev.strikes}/${ev.maxStrikes} — Maintenance incoming!`
            : `¡TE VIO ${stressLabel}! Aviso ${ev.strikes}/${ev.maxStrikes} — ¡Vienen a reconstruir!`,
        );
      } else if (ev.type === 'propRepaired' && ev.propId != null) {
        onPropRepaired?.(ev.propId);
        onToast?.(lang === 'en' ? 'Maintenance reconstructed an object!' : '¡Mantenimiento reconstruyó un objeto!');
      } else if (ev.type === 'levelFailed' || ev.type === 'levelCompleted') {
        ended = true;
        const gradeObj = contract?.evaluateGrade(lang) || { grade: ev.rank || 'C' };
        const snap = bossSim.getSnapshot();
        const passed = ev.type === 'levelCompleted';
        if (passed && !isDaily) {
          const prog = loadCampaignProgress();
          prog.unlockedLevel = Math.max(prog.unlockedLevel, levelConfig.id + 1);
          prog.bestRanks[levelConfig.id] = gradeObj.grade;
          saveCampaignProgress(prog);
        }
        onRunEnd?.({
          passed,
          reason: ev.reason || null,
          grade: passed ? gradeObj.grade : 'F',
          levelConfig,
          isDaily,
          dailyDate,
          stealth: snap.strikes === 0 && (contract?.cameraAlerts || 0) === 0,
          strikes: snap.strikes,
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
          bossSim.registerExplosion({ position: { x: playerPos.x, z: playerPos.z } });
          onAlertFlash?.('#f33919');
          onToast?.(lang === 'en' ? 'CAMERA ALERT! Boss incoming!' : '¡CÁMARA TE DETECTÓ! ¡Viene el Jefe!');
        }
      }
    }

    const snap = bossSim.getSnapshot();
    visuals.update(elapsed, snap, cameraSystem ? cameraSystem.getCameras() : []);

    // Auto-complete if player hits quota AND clears all required objectives early with 100% destruction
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
      canPretend: snap.player.canPretendToWork,
      pretending: snap.player.pretendingToWork,
      crouching,
      dronesCount: snap.repairDrones.length,
      camerasActive: cameraSystem ? cameraSystem.getActiveCount() : 0,
      maxCamDetection: cameraSystem ? cameraSystem.getMaxDetection() : 0,
      objectives: contract ? (contract.getProgress(lang)?.objectives || []) : [],
    };
  }

  return {
    get active() { return active; },
    get levelConfig() { return levelConfig; },
    get isDaily() { return isDaily; },
    get dailyDate() { return dailyDate; },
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

import { Vector3 } from 'three';
import { createConnection, lastSession } from './connection.js';
import { createCombatEffects } from './combatEffects.js';
import { createAvatars } from './avatars.js';
import { createRoomUi } from './roomUi.js';
import { MP_COPY } from './copy.js';
import { COLORS, rounded, normalizeCode, validCode, ROUND_MS, MAX_DROPS, POSE_INTERVAL_MS, resolveVariant } from './protocol.js';
import { spawnSupplyDrop } from '../rooms/roomLayouts.js';
import { QUICK_CHATS } from '../gameplay/infiltratorMode.js';

const $ = (id) => document.getElementById(id);

export function createMultiplayer({
  state, scene, camera, weapons, sound, destruction, hud, env, debris, haptic,
  warmRoom, loadRoom, setScreen, finishRun, showToast, applyCopy, furyEffects,
  visuals, onReleasePointer, onEnterPointer, onOpenCoopShop, onCloseCoopShop, onOperatorChange,
}) {
  let room = null, self = null, previousPose = null, lastSent = 0;
  let latencyMs = 80;
  let myRole = null;
  let lastInfPhase = null;
  let lastCoopPhase = null;
  let lastMeetingChatLen = -1;
  let lastMeetingVoteKey = '';
  let lastLightsForced = false;
  let savedNightBeforeLights = false;
  let alarmSirenTimer = 0;
  let lastCoopHudAt = 0;
  let lastInfHudAt = 0;
  const avatars = createAvatars(scene, weapons);
  const effects = createCombatEffects({ state, weapons, hud, env, debris, sound, haptic });
  const countdown = document.getElementById('countdown');
  const t = () => MP_COPY[state.lang];
  const host = () => room && room.host === self;
  const me = () => room?.players.find((p) => p.id === self);
  const net = createConnection({
    onMessage,
    onStatus: (key) => ui.status(key),
    onLatency(ms) { latencyMs = ms; ui.latency(ms); },
    onError(reason) {
      if (room) {
        const code = room.code;
        leave();
        ui.entry(true, code);
      }
      ui.error(reason);
    },
  });

  const ui = createRoomUi(state, {
    enter(params) { sound.unlock(); net.open(params); },
    change: (operator) => send('operator', { operator }),
    leave, start, end: () => send('end'), pause: () => setScreen('paused'), toast: showToast,
    onOperatorChange,
  });

  function clearModeOverlays() {
    myRole = null;
    lastInfPhase = null;
    lastCoopPhase = null;
    lastMeetingChatLen = -1;
    lastMeetingVoteKey = '';
    if (lastLightsForced) {
      lastLightsForced = false;
      env.setNightMode(savedNightBeforeLights);
    }
    const infHud = $('infiltrator-hud');
    if (infHud) infHud.hidden = true;
    const meetingModal = $('modal-meeting');
    if (meetingModal) meetingModal.classList.remove('open');
    const vig = $('alarm-vignette');
    if (vig) vig.classList.remove('alarm', 'blackout');
    onCloseCoopShop?.();
    visuals?.clear();
  }

  function updateUrl(code) {
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    if (code) url.searchParams.set('sala', code);
    else url.searchParams.delete('sala');
    history.replaceState(null, '', url);
  }

  function init() {
    const code = normalizeCode(new URL(location.href).searchParams.get('sala') || '');
    if (!code) return;
    ui.entry(true, code);
    if (!validCode(code)) return ui.error('invalid');
    const saved = lastSession();
    if (saved?.code === code && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
      net.open(saved);
    }
  }

  function leave() {
    const wasPlaying = room && room.phase !== 'lobby';
    net.leave();
    avatars.clear();
    effects.reset();
    clearModeOverlays();
    room = self = null;
    ui.render(null, null);
    updateUrl(null);
    if (wasPlaying) {
      setScreen('landing');
      applyCopy();
    }
  }

  function send(type, fields) {
    if (room && me()) return net.send(type, { round: room.round, revision: me().revision, ...fields });
  }

  function start() {
    if (host()) send('start');
    else showToast(t().hostOnly);
  }

  function drop() {
    if (!host()) return showToast(t().hostOnly);
    if (room.drops.length >= MAX_DROPS) return showToast(t().limit);
    if (room.mode === 'free') send('drop');
  }

  function syncRoster(msg) {
    const wasHost = host();
    if (msg.type === 'roster' && room.phase === 'playing') {
      const arriving = msg.players.find((p) => !room.players.some((old) => p.id === old.id));
      const leaving = room.players.find((p) => !msg.players.some((next) => p.id === next.id));
      if (arriving) showToast(arriving.name + ' ' + t().connected);
      if (leaving) showToast(leaving.name + ' ' + t().left);
    }
    room.players = msg.players;
    room.host = msg.host;
    if (!wasHost && host() && room.phase === 'playing') showToast(t().newHost);
    if (room.phase !== 'lobby') {
      const infPlayers = room.infiltrator?.players;
      const merged = infPlayers
        ? room.players.map((p) => {
            const st = infPlayers.find((ip) => ip.id === p.id);
            return st ? { ...p, ejected: st.ejected, pretending: st.pretending, weaponHidden: st.weaponHidden } : p;
          })
        : room.players;
      avatars.setRoster(merged, self);
      const player = me();
      if (player) {
        state.bestCombo = player.bestCombo;
        state.fury = player.fury;
        state.furyTimeLeft = Math.max(0, player.furyUntil - net.now()) / 1000;
        state.furyActive = state.furyTimeLeft > 0;
      }
    }
    if (msg.type === 'frame') ui.updateScores();
    else ui.render(room, self);
  }

  function applyModePropTags() {
    if (room?.infiltrator?.vipPropIds) {
      const vipSet = new Set(room.infiltrator.vipPropIds);
      for (const p of destruction.props) {
        p.vipTarget = vipSet.has(p.id);
      }
      visuals?.syncPropMarkers(destruction.props);
    } else if (room?.coopShift?.propModifiers) {
      const modMap = new Map(room.coopShift.propModifiers.map((m) => [m.id, m.modifier]));
      for (const p of destruction.props) {
        p.modifier = modMap.get(p.id) || null;
        p.armored = p.modifier === 'armored';
        p.isTrap = p.modifier === 'trap';
        p.priorityTarget = p.modifier === 'priority';
      }
      visuals?.syncPropMarkers(destruction.props);
    }
  }

  function bindMeetingUi() {
    const quickEl = $('meeting-quick-chats');
    if (quickEl && !quickEl.dataset.bound) {
      quickEl.dataset.bound = '1';
      for (const q of QUICK_CHATS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quick-chat-pill';
        b.dataset.quickId = q.id;
        b.textContent = state.lang === 'en' ? q.en : q.es;
        b.onclick = () => sendChat(state.lang === 'en' ? q.en : q.es);
        quickEl.append(b);
      }
    }
    const skipBtn = $('meeting-skip-btn');
    if (skipBtn && !skipBtn.dataset.bound) {
      skipBtn.dataset.bound = '1';
      skipBtn.onclick = () => castVote('skip');
    }
    const chatForm = $('meeting-chat-form');
    if (chatForm && !chatForm.dataset.bound) {
      chatForm.dataset.bound = '1';
      chatForm.onsubmit = (e) => {
        e.preventDefault();
        const inp = $('meeting-chat-input');
        const txt = inp.value.trim();
        if (!txt) return;
        sendChat(txt);
        inp.value = '';
      };
    }
    const taskBtn = $('inf-task-btn');
    if (taskBtn && !taskBtn.dataset.bound) {
      taskBtn.dataset.bound = '1';
      taskBtn.onclick = () => interactInfiltrator();
    }
    const reportBtn = $('inf-report-btn');
    if (reportBtn && !reportBtn.dataset.bound) {
      reportBtn.dataset.bound = '1';
      reportBtn.onclick = () => callMeeting();
    }
    const pretendBtn = $('inf-pretend-btn');
    if (pretendBtn && !pretendBtn.dataset.bound) {
      pretendBtn.dataset.bound = '1';
      pretendBtn.onclick = () => togglePretend();
    }
    const sabLights = $('inf-sab-lights');
    if (sabLights && !sabLights.dataset.bound) {
      sabLights.dataset.bound = '1';
      sabLights.onclick = () => triggerSabotage('lights');
    }
    const sabCo2 = $('inf-sab-co2');
    if (sabCo2 && !sabCo2.dataset.bound) {
      sabCo2.dataset.bound = '1';
      sabCo2.onclick = () => triggerSabotage('co2');
    }
    const hideBtn = $('inf-hide-weapon');
    if (hideBtn && !hideBtn.dataset.bound) {
      hideBtn.dataset.bound = '1';
      hideBtn.onclick = () => toggleHideWeapon();
    }
  }

  function getInfiltratorContext() {
    const inf = room?.infiltrator;
    if (!inf || inf.phase !== 'playing') return {};
    const px = state.playerPos.x, pz = state.playerPos.z;
    let fixType = null;
    if (inf.sabotage?.type === 'lights' && inf.lightsSwitch) {
      if (Math.hypot(px - inf.lightsSwitch.x, pz - inf.lightsSwitch.z) <= 2.4) fixType = 'lights';
    } else if (inf.sabotage?.type === 'co2' && inf.co2Valve) {
      if (Math.hypot(px - inf.co2Valve.x, pz - inf.co2Valve.z) <= 2.4) fixType = 'co2';
    }
    let stationId = null;
    const assigned = myRole?.assignedTasks || [];
    const doneSet = new Set(myRole?.completedTasks || []);
    for (const id of assigned) {
      if (doneSet.has(id)) continue;
      const st = inf.stations?.find((s) => s.id === id);
      if (st && Math.hypot(px - st.x, pz - st.z) <= 2.4) { stationId = id; break; }
    }
    const reportedSet = new Set(inf.reportedVipPropIds || []);
    let canReport = false;
    for (const id of (inf.brokenVipPropIds || [])) {
      if (reportedSet.has(id)) continue;
      const prop = destruction.props[id - 1];
      if (prop && Math.hypot(px - prop.position.x, pz - prop.position.z) <= 3.8) { canReport = true; break; }
    }
    const meInf = inf.players?.find((p) => p.id === self);
    const canEmergency = Boolean(
      inf.meetingButton
      && !meInf?.emergencyUsed
      && inf.sabotage?.type !== 'co2'
      && net.now() >= (inf.meetingCooldownUntil || 0)
      && Math.hypot(px - inf.meetingButton.x, pz - inf.meetingButton.z) <= 2.8,
    );
    return { fixType, stationId, canReport, canEmergency };
  }

  function renderInfiltratorHud() {
    const inf = room?.infiltrator;
    const hudEl = $('infiltrator-hud');
    if (!hudEl) return;
    if (!inf || room.phase !== 'playing') {
      hudEl.hidden = true;
      return;
    }
    bindMeetingUi();
    hudEl.hidden = false;
    const copy = t();
    const isSab = myRole?.role === 'saboteur';
    const meInf = inf.players?.find((p) => p.id === self);
    const badge = $('inf-role-badge');
    badge.textContent = !meInf?.alive ? copy.ghostTag : isSab ? copy.roleSaboteur : copy.roleEmployee;
    badge.classList.toggle('saboteur', Boolean(isSab && meInf?.alive));
    $('inf-role-sub').textContent = isSab ? copy.roleSaboteurSub : copy.roleEmployeeSub;
    $('inf-vip-count').textContent = `${copy.vipLabel}: ${inf.vipRemaining}/${inf.vipTotal}`;
    $('inf-tasks-label').textContent = copy.tasksLabel;
    $('inf-tasks-fill').style.width = `${inf.taskProgress || 0}%`;
    $('inf-tasks-pct').textContent = `${inf.taskProgress || 0}%`;

    const sabBanner = $('inf-sabotage-banner');
    if (inf.sabotage) {
      const rem = Math.max(0, Math.ceil((inf.sabotage.endsAt - net.now()) / 1000));
      sabBanner.hidden = false;
      sabBanner.textContent = (inf.sabotage.type === 'lights' ? copy.lightsOutBanner : copy.co2Banner) + ` (${rem}s)`;
    } else {
      sabBanner.hidden = true;
    }

    const listEl = $('inf-task-list');
    const assigned = myRole?.assignedTasks || [];
    const doneSet = new Set(myRole?.completedTasks || []);
    listEl.innerHTML = assigned.map((id) => {
      const st = inf.stations?.find((s) => s.id === id);
      const label = st ? (state.lang === 'en' ? st.nameEn : st.nameEs) : id;
      const done = doneSet.has(id);
      return `<li class="${done ? 'done' : ''}">${done ? '✓' : '•'} ${label}</li>`;
    }).join('');

    const ctx = getInfiltratorContext();
    const taskBtn = $('inf-task-btn');
    if (ctx.fixType) {
      taskBtn.hidden = false;
      taskBtn.textContent = ctx.fixType === 'lights' ? copy.fixLightsPrompt : copy.fixCo2Prompt;
    } else if (ctx.stationId && !isSab) {
      taskBtn.hidden = false;
      taskBtn.textContent = copy.taskPrompt;
    } else {
      taskBtn.hidden = true;
    }
    const reportBtn = $('inf-report-btn');
    if (ctx.canReport) {
      reportBtn.hidden = false;
      reportBtn.textContent = copy.reportPrompt;
    } else if (ctx.canEmergency) {
      reportBtn.hidden = false;
      reportBtn.textContent = copy.emergencyPrompt;
    } else {
      reportBtn.hidden = true;
    }
    const pretendBtn = $('inf-pretend-btn');
    pretendBtn.classList.toggle('active', Boolean(meInf?.pretending));
    pretendBtn.textContent = meInf?.pretending ? copy.pretendingLabel : copy.pretendPrompt;

    const sabOnCd = net.now() < (inf.sabotageCooldownUntil || 0) || Boolean(inf.sabotage);
    $('inf-sab-lights').hidden = !isSab || !meInf?.alive;
    $('inf-sab-lights').disabled = sabOnCd;
    $('inf-sab-lights').textContent = copy.sabLights;
    $('inf-sab-co2').hidden = !isSab || !meInf?.alive;
    $('inf-sab-co2').disabled = sabOnCd;
    $('inf-sab-co2').textContent = copy.sabCo2;
    $('inf-hide-weapon').hidden = !isSab || !meInf?.alive;
    $('inf-hide-weapon').textContent = meInf?.weaponHidden ? copy.showWeapon : copy.hideWeapon;

    const vig = $('alarm-vignette');
    if (vig) {
      const lightsOut = inf.sabotage?.type === 'lights';
      const co2Active = inf.sabotage?.type === 'co2';
      vig.classList.toggle('blackout', Boolean(lightsOut && !isSab));
      vig.classList.toggle('alarm', Boolean(co2Active));
      if (lightsOut && !lastLightsForced) {
        lastLightsForced = true;
        savedNightBeforeLights = state.night;
        env.setNightMode(true);
      } else if (!lightsOut && lastLightsForced) {
        lastLightsForced = false;
        env.setNightMode(savedNightBeforeLights);
      }
    }

    const meetingModal = $('modal-meeting');
    if (inf.phase === 'meeting' || inf.phase === 'vote_result') {
      if (lastInfPhase !== inf.phase) {
        if (inf.phase === 'meeting') sound.playMeetingBell?.();
        lastInfPhase = inf.phase;
        onReleasePointer?.();
        lastMeetingChatLen = -1;
        lastMeetingVoteKey = '';
      }
      meetingModal.classList.add('open');
      $('meeting-title').textContent = copy.meetingTitle;
      $('meeting-subtitle').textContent = inf.meeting?.reason === 'report' ? copy.meetingReportSub : copy.meetingEmergencySub;
      const targetEnd = inf.phase === 'meeting' ? inf.meeting?.endsAt : inf.lastResult?.endsAt;
      const rem = Math.max(0, Math.ceil(((targetEnd || net.now()) - net.now()) / 1000));
      $('meeting-timer').textContent = `${rem}s`;

      const resBanner = $('meeting-result-banner');
      if (inf.phase === 'vote_result' && inf.lastResult) {
        resBanner.hidden = false;
        if (inf.lastResult.ejectedId != null) {
          resBanner.textContent = `${inf.lastResult.ejectedName || ''} ${copy.meetingEjected} (${(inf.lastResult.revealedRole || '').toUpperCase()})`;
        } else {
          resBanner.textContent = copy.meetingNoEject;
        }
      } else {
        resBanner.hidden = true;
      }

      const votes = inf.meeting?.votes || {};
      const myVoted = Object.prototype.hasOwnProperty.call(votes, String(self));
      const canVote = inf.phase === 'meeting' && Boolean(meInf?.alive) && !myVoted;
      const voteKey = `${inf.phase}:${Object.keys(votes).sort().join(',')}:${myVoted}:${canVote}`;
      if (voteKey !== lastMeetingVoteKey) {
        lastMeetingVoteKey = voteKey;
        const rosterEl = $('meeting-roster');
        rosterEl.replaceChildren(...room.players.map((pl) => {
          const st = inf.players?.find((ip) => ip.id === pl.id);
          const li = document.createElement('li');
          li.className = `meeting-player-row${!st?.alive ? ' dead' : ''}`;
          const nameSpan = document.createElement('span');
          const votedMark = Object.prototype.hasOwnProperty.call(votes, String(pl.id)) ? ' ✓' : '';
          nameSpan.textContent = `${pl.name}${pl.id === self ? ' (' + copy.you + ')' : ''}${!st?.alive ? ' · ' + copy.ghostTag : ''}${votedMark}`;
          nameSpan.style.color = COLORS[pl.slot];
          li.append(nameSpan);
          if (st?.alive && inf.phase === 'meeting') {
            const vb = document.createElement('button');
            vb.type = 'button';
            vb.className = 'meeting-vote-btn';
            vb.disabled = !canVote;
            vb.textContent = myVoted ? copy.meetingVoted : (state.lang === 'en' ? 'Vote' : 'Votar');
            vb.onclick = () => castVote(pl.id);
            li.append(vb);
          }
          return li;
        }));
      }
      const skipBtn = $('meeting-skip-btn');
      skipBtn.disabled = !canVote;
      skipBtn.textContent = myVoted ? copy.meetingVoted : copy.meetingSkip;
      $('meeting-chat-input').placeholder = copy.meetingPlaceholder;
      $('meeting-chat-send').textContent = copy.meetingSend;

      const chatArr = inf.meeting?.chat || [];
      if (chatArr.length !== lastMeetingChatLen) {
        lastMeetingChatLen = chatArr.length;
        const logEl = $('meeting-chat-log');
        logEl.replaceChildren(...chatArr.map((c) => {
          const author = room.players.find((pl) => pl.id === c.playerId);
          const li = document.createElement('li');
          const strong = document.createElement('strong');
          strong.textContent = (author?.name || '?') + ':';
          li.append(strong, document.createTextNode(' ' + c.text));
          return li;
        }));
        logEl.scrollTop = logEl.scrollHeight;
      }
    } else {
      if (lastInfPhase === 'meeting' || lastInfPhase === 'vote_result') {
        meetingModal.classList.remove('open');
        if (state.screen === 'playing') onEnterPointer?.();
      }
      lastInfPhase = inf.phase;
    }
  }

  function renderCoopShiftHud() {
    const cs = room?.coopShift;
    const bHud = $('boss-hud');
    if (!cs || room.phase !== 'playing') {
      if (lastCoopPhase === 'shop') {
        onCloseCoopShop?.();
        lastCoopPhase = null;
      }
      return;
    }
    const copy = t();
    if (bHud) {
      bHud.hidden = false;
      $('boss-lvl-title').textContent = cs.levelName?.[state.lang] || `${copy.dayLabel} ${cs.day}`;
      const dayTag = $('boss-day-tag');
      if (dayTag) dayTag.textContent = state.lang === 'en' ? cs.dayTagEn : cs.dayTagEs;
      const strikesEl = $('boss-strikes');
      strikesEl.textContent = `⚠ ${cs.strikes}/${cs.maxStrikes}`;
      strikesEl.classList.toggle('danger', cs.strikes >= cs.maxStrikes - 1);
      $('boss-quota').textContent = `${state.lang === 'en' ? 'Quota' : 'Cuota'}: $${Math.round(cs.cashEarned).toLocaleString()} / $${cs.cashQuota.toLocaleString()}`;
      const badge = $('boss-state-badge');
      const bState = cs.boss?.state || 'absent';
      const stateLabels = state.lang === 'en'
        ? { absent: 'AWAY', entering: 'ENTERING!', patrol: 'PATROL', investigating: 'CHECKING NOISE', chasing: 'SPOTTED!', scared: 'SCARED!' }
        : { absent: 'AUSENTE', entering: '¡ENTRANDO!', patrol: 'PATRULLANDO', investigating: 'INVESTIGANDO', chasing: '¡TE VIO!', scared: '¡HUYENDO!' };
      badge.textContent = stateLabels[bState] || bState.toUpperCase();
      badge.className = `boss-badge${bState === 'chasing' ? ' alert' : (bState === 'investigating' || bState === 'entering') ? ' warn' : bState === 'scared' ? ' scared' : ''}`;
      $('boss-noise-fill').style.width = `${Math.min(100, Math.round(cs.noise?.level || 0))}%`;
      const escBanner = $('boss-escape-banner');
      if (escBanner) {
        if (cs.phase === 'escape') {
          escBanner.hidden = false;
          escBanner.classList.remove('open');
          escBanner.textContent = `${copy.coopEscapeBanner} · ${Math.ceil(cs.escapeRemainingSec || 0)}s`;
        } else {
          escBanner.hidden = true;
        }
      }
      const myFlag = cs.playerFlags?.find((f) => f.id === self);
      const pBtn = $('boss-pretend-btn');
      if (pBtn) {
        pBtn.hidden = !myFlag?.canPretend;
        pBtn.classList.toggle('active', Boolean(myFlag?.pretending));
        pBtn.textContent = myFlag?.pretending ? copy.pretendingLabel : copy.pretendPrompt;
      }
    }

    const vig = $('alarm-vignette');
    if (vig) vig.classList.toggle('alarm', cs.phase === 'escape');

    if (cs.phase === 'escape' && lastCoopPhase !== 'escape') {
      sound.playAlarmSiren?.();
      hud.triggerFlash('#f33919', 0.35);
    }
    if (cs.phase === 'shop') {
      if (lastCoopPhase !== 'shop') {
        onReleasePointer?.();
      }
      onOpenCoopShop?.({
        wallet: cs.teamWallet,
        ownedUpgrades: cs.ownedUpgrades || [],
        isHost: host(),
        day: cs.day,
        shopEndsAt: cs.shopEndsAt,
        onBuy: (upgradeId) => send('buy_upgrade', { upgradeId }),
        onNextDay: () => send('next_day'),
      });
    } else if (lastCoopPhase === 'shop') {
      onCloseCoopShop?.();
      if (state.screen === 'playing') onEnterPointer?.();
    }
    lastCoopPhase = cs.phase;
  }

  function interactInfiltrator() {
    const ctx = getInfiltratorContext();
    if (ctx.fixType) {
      send('fix_sabotage');
      return true;
    }
    if (ctx.stationId && myRole?.role === 'employee') {
      send('task_complete', { stationId: ctx.stationId });
      if (myRole.completedTasks && !myRole.completedTasks.includes(ctx.stationId)) {
        myRole.completedTasks.push(ctx.stationId);
      }
      sound.playUsbPickup?.();
      return true;
    }
    return false;
  }

  function triggerSabotage(sabotageType) {
    if (room?.infiltrator && myRole?.role === 'saboteur') send('sabotage', { sabotageType });
  }

  function callMeeting() {
    const ctx = getInfiltratorContext();
    if (ctx.canReport) send('report', { isReport: true });
    else if (ctx.canEmergency) send('report', { isReport: false });
  }

  function togglePretend() {
    if (room?.infiltrator || room?.coopShift) send('pretend');
  }

  function toggleHideWeapon() {
    if (room?.infiltrator && myRole?.role === 'saboteur') send('toggle_hide_weapon');
  }

  function setCrouch(crouching) {
    if (room?.coopShift) send('crouch', { crouching: Boolean(crouching) });
  }

  function sendChat(text) {
    if (room?.infiltrator?.phase === 'meeting') send('meeting_chat', { text });
  }

  function castVote(targetId) {
    if (room?.infiltrator?.phase === 'meeting') send('vote', { targetId });
  }

  function enterState(next) {
    const resuming = room?.round === next.round && room.phase === 'playing' && (!next.coopShift || next.coopShift.day === room.coopShift?.day);
    room = next;
    updateUrl(room.code);
    if (room.phase === 'lobby') {
      clearModeOverlays();
      ui.render(room, self);
      const prepare = () => {
        if (room === next && room.phase === 'lobby') warmRoom(room.roomId, room.seed);
      };
      if (window.requestIdleCallback) window.requestIdleCallback(prepare, { timeout: 500 });
      else setTimeout(prepare, 120);
      return;
    }
    const previousScreen = state.screen;
    previousPose = null;
    avatars.clear();
    effects.reset();
    if (!room.infiltrator) {
      const infHud = $('infiltrator-hud');
      if (infHud) infHud.hidden = true;
    }
    if (!room.coopShift || room.coopShift.phase !== 'shop') {
      onCloseCoopShop?.();
    }
    state.mode = room.mode;
    loadRoom(room.roomId, room.seed);
    for (const seed of room.drops) destruction.addProps(spawnSupplyDrop(room.seed, seed));
    destruction.applyFrame(room, self, true);
    applyModePropTags();
    const player = me();
    if (player) {
      state.playerPos.set(player.x, 1.62, player.z);
      state.yaw = player.yaw;
      state.pitch = player.pitch;
      weapons.setWeapon(player.weapon);
    }
    syncRoster(room);
    applyCopy();
    if (room.phase === 'ended') return finish();
    setScreen(resuming && previousScreen === 'paused' ? 'paused' : 'playing');
    if (room.infiltrator) renderInfiltratorHud();
    if (room.coopShift) renderCoopShiftHud();
    clock();
  }

  function finish() {
    room.phase = 'ended';
    effects.reset();
    countdown.hidden = true;
    if (lastLightsForced) {
      lastLightsForced = false;
      env.setNightMode(savedNightBeforeLights);
    }
    const infHud = $('infiltrator-hud');
    if (infHud) infHud.hidden = true;
    const vig = $('alarm-vignette');
    if (vig) vig.classList.remove('alarm', 'blackout');
    $('modal-meeting')?.classList.remove('open');
    onCloseCoopShop?.();
    if (room.infiltrator) {
      const copy = t();
      const win = room.infiltrator.winner === 'employees' ? copy.infWinEmployees : copy.infWinSaboteurs;
      const reasonMap = {
        tasks_complete: copy.reasonTasks,
        vip_destroyed: copy.reasonVip,
        co2_critical: copy.reasonCo2,
        saboteurs_ejected: copy.reasonEjected,
        outnumbered: copy.reasonOutnumbered,
      };
      showToast(`${win} ${reasonMap[room.infiltrator.winReason] || ''}`);
    }
    state.elapsedRun = Math.max(0, room.endAt - room.startAt) / 1000;
    ui.render(room, self);
    finishRun();
  }

  function onMessage(msg) {
    if (msg.type === 'welcome') {
      self = msg.self;
      enterState(msg.state);
      return;
    }
    if (msg.type === 'role') {
      myRole = msg;
      if (room?.infiltrator) renderInfiltratorHud();
      return;
    }
    if (!room || (msg.type === 'frame' && msg.round !== room.round)) return;
    switch (msg.type) {
      case 'state': enterState(msg); return;
      case 'pose': avatars.pose(msg.id, msg.pose); return;
      case 'swing':
        if (msg.id === self) me().shieldUntil = 0;
        else {
          avatars.swing(msg.id, msg.pose);
          if (msg.action !== 'pickup') sound.playSwing(msg.pose[4] === 'sledge');
        }
        return;
      case 'frame':
        destruction.applyFrame(msg, self);
        if (msg.infiltrator) {
          room.infiltrator = msg.infiltrator;
          renderInfiltratorHud();
        }
        if (msg.coopShift) {
          room.coopShift = msg.coopShift;
          renderCoopShiftHud();
        }
        for (const ev of msg.combat || []) {
          effects.hit(ev, msg.players, self);
          if (ev.target === self) previousPose = null;
        }
        for (const ev of msg.modeEvents || []) {
          if (ev.type === 'vipDestroyed') {
            sound.playAlarmSiren?.();
            showToast(state.lang === 'en' ? 'VIP target destroyed!' : '¡Objetivo VIP destruido!');
          } else if (ev.type === 'sabotageStarted') {
            sound.playAlarmSiren?.();
          } else if (ev.type === 'propRepaired') {
            showToast(state.lang === 'en' ? 'Maintenance restored an object!' : '¡Mantenimiento reconstruyó un objeto!');
          } else if (ev.type === 'purchase' || ev.type === 'upgradeBought') {
            sound.playPurchase?.();
          }
        }
        if (state.screen === 'map' || state.screen === 'photo') updateStats();
        break;
      case 'drop':
        room.drops.push(msg.seed);
        destruction.addProps(spawnSupplyDrop(room.seed, msg.seed));
        ui.render(room, self);
        showToast(t().drop);
        return;
      case 'ended':
        room.endAt = msg.endAt;
        room.results = msg.results;
        syncRoster(msg);
        finish();
        return;
      case 'fury':
        if (msg.id === self) furyEffects();
        break;
    }
    if (msg.players) syncRoster(msg);
  }

  function updateStats() {
    const st = destruction.getStats();
    const stats = document.getElementById(state.screen + '-stats');
    stats.textContent = state.screen === 'map'
      ? st.remainingCount + '/' + st.totalCount + ' ' + (state.lang === 'es' ? 'INTACTOS' : 'INTACT')
      : '$' + st.destroyedValue.toLocaleString() + ' · ' + Math.round(st.percent) + '%';
  }

  function clock() {
    if (room?.phase !== 'playing') return;
    const now = net.now();
    if (room.combat) effects.update(me(), now);
    const elapsed = now - room.startAt;
    state.elapsedRun = Math.max(0, elapsed / 1000);
    state.timeRemaining = Math.max(0, ROUND_MS / 1000 - state.elapsedRun);
    state.furyTimeLeft = Math.max(0, (me()?.furyUntil || 0) - now) / 1000;
    state.furyActive = state.furyTimeLeft > 0;
    const label = elapsed < 0 ? String(Math.ceil(-elapsed / 1000)) : elapsed < 660 ? t().go : '';
    if (countdown.textContent !== label) {
      countdown.textContent = label;
      if (label && !state.reducedMotion) {
        countdown.animate([{ scale: '1.45', opacity: 0.3 }, { scale: '1', opacity: 1 }], { duration: 190, easing: 'ease-out' });
      }
    }
    const hide = !label || state.screen !== 'playing' || !net.ready;
    if (countdown.hidden !== hide) countdown.hidden = hide;
  }

  function ready() {
    if (!net.ready || room?.phase !== 'playing' || !me() || me().hp <= 0 || net.now() < room.startAt) return false;
    if (room.infiltrator) {
      if (room.infiltrator.phase !== 'playing') return false;
      const st = room.infiltrator.players?.find((p) => p.id === self);
      if (st && !st.alive) return false;
    }
    if (room.coopShift && room.coopShift.phase === 'shop') return false;
    return room.mode !== 'timed60' || net.now() < room.startAt + ROUND_MS;
  }

  function pose() {
    return [rounded(state.playerPos.x), rounded(state.playerPos.z),
      rounded(state.yaw % (Math.PI * 2)), rounded(state.pitch), weapons.getActiveId()];
  }

  function update(dt, now) {
    if (room?.phase !== 'playing') return;
    avatars.update(dt, net.now(), camera, state.reducedMotion);
    if (room.infiltrator) {
      visuals?.syncInfiltratorVisuals(now / 1000, room.infiltrator, myRole);
      if (now - lastInfHudAt > 200) {
        lastInfHudAt = now;
        renderInfiltratorHud();
      }
    } else if (room.coopShift) {
      visuals?.update(now / 1000, { boss: room.coopShift.boss, repairDrones: room.coopShift.repairDrones || [] }, room.coopShift.cameras || []);
      visuals?.setExitZone(room.coopShift.phase === 'escape', room.coopShift.exitPos, now / 1000);
      if (room.coopShift.phase === 'escape') {
        alarmSirenTimer += dt;
        if (alarmSirenTimer >= 2.2) {
          alarmSirenTimer = 0;
          sound.playAlarmSiren?.();
        }
      } else {
        alarmSirenTimer = 0;
      }
      if (now - lastCoopHudAt > 180) {
        lastCoopHudAt = now;
        renderCoopShiftHud();
      }
    }
    if (state.screen !== 'playing' || !ready() || now - lastSent < POSE_INTERVAL_MS) return;
    const next = pose();
    lastSent = now;
    if (previousPose && next.every((v, i) => previousPose[i] === v)) return;
    if (send('move', { pose: next })) previousPose = next;
  }

  function target(ray, maxDistance) {
    if (!room?.combat || !me().hp) return null;
    const hit = avatars.target(ray, maxDistance);
    if (!hit) return null;
    const p = hit.player;
    return { point: hit.point, name: p.name, status: p.shieldUntil > net.now() ? t().shield : t().hp + ' ' + p.hp };
  }

  const aim = new Vector3();
  function attack(ray, charge, throwing = false) {
    if (!ready()) return;
    aim.copy(ray.direction);
    if (state.cameraMode !== 0) {
      const prop = destruction.raycastProps(ray, 12);
      const hit = target(ray, prop?.dist) ?? prop;
      if (hit) aim.subVectors(hit.point, state.playerPos).normalize();
    }
    send(throwing ? 'throw' : 'swing', { pose: pose(), dir: aim.toArray().map(rounded), charge });
  }

  return {
    init, leave, clock, update, start, drop, attack, ready, target, translate: ui.translate,
    slide(step, dt) { if (room?.combat) avatars.slide(state.playerPos, step, dt, latencyMs); },
    turnHint: () => room?.combat && me().hp > 0 && avatars.turnHint(camera),
    charge: () => send('charge'), fury: () => send('fury'),
    interactInfiltrator, triggerSabotage, callMeeting, togglePretend, toggleHideWeapon, setCrouch, sendChat, castVote,
    get active() { return Boolean(room); },
    get variant() { return room ? resolveVariant(room) : null; },
    get isInfiltrator() { return Boolean(room?.infiltrator); },
    get isCoopShift() { return Boolean(room?.coopShift); },
    get isSaboteur() { return myRole?.role === 'saboteur'; },
    get roomState() { return room; },
    get self() { return self; },
    get down() { return room?.combat && !me().hp; },
  };
}

import { COLORS, MAX_PLAYERS, MAX_DROPS, OPERATORS, KO_TARGET, rankPlayers, normalizeCode, validCode, resolveVariant } from './protocol.js';
import { MP_COPY } from './copy.js';
import { COPY, ROOM_PRESETS, GAME_MODES } from '../utils/i18n.js';
import { getOperatorProfile } from '../gameplay/shopUpgrades.js';

const $ = (id) => document.getElementById(id);
const nameKey = 'smash_rm_nickname';
const money = (value) => '$' + value.toLocaleString();

export function createRoomUi(state, handlers) {
  const dialog = $('room-dialog');
  const form = $('room-form');
  const name = $('player-name');
  const code = $('room-code-input');
  const lobby = $('room-lobby');
  let joining = false;
  let room = null;
  let self = null;
  const copy = () => MP_COPY[state.lang];
  try { name.value = localStorage.getItem(nameKey) || ''; } catch {}

  let operator = OPERATORS[0].id;
  let variant = 'duel';
  try {
    const saved = localStorage.getItem('smash_rm_operator');
    if (OPERATORS.some((op) => op.id === saved)) operator = saved;
  } catch {}

  function portrait(id) {
    const index = Math.max(0, OPERATORS.findIndex((op) => op.id === id));
    const icon = document.createElement('i');
    icon.className = 'operator-art';
    icon.style.backgroundPositionX = (index * 100 / (OPERATORS.length - 1)) + '%';
    icon.title = OPERATORS[index].name;
    return icon;
  }

  function select(id) {
    operator = id;
    for (const tile of document.querySelectorAll('[data-operator]')) {
      tile.setAttribute('aria-pressed', String(tile.dataset.operator === id));
    }
    const hint = $('operator-passive-hint');
    if (hint) {
      const prof = getOperatorProfile(id);
      const isEn = state.lang === 'en';
      hint.textContent = `${isEn ? prof.roleEn : prof.roleEs} · ${copy().passiveLabel}: ${isEn ? prof.passiveNameEn : prof.passiveNameEs} — ${isEn ? prof.passiveDescEn : prof.passiveDescEs}`;
    }
  }

  for (const list of [$('operator-picker'), $('lobby-picker')]) {
    for (const op of OPERATORS) {
      const prof = getOperatorProfile(op.id);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.dataset.operator = op.id;
      tile.title = `${prof.passiveNameEs}: ${prof.passiveDescEs}`;
      tile.style.setProperty('--accent', op.color);
      tile.append(portrait(op.id), op.name);
      tile.onclick = () => {
        select(op.id);
        try { localStorage.setItem('smash_rm_operator', op.id); } catch {}
        if (room?.phase === 'lobby') handlers.change(op.id);
        handlers.onOperatorChange?.(op.id);
      };
      list.append(tile);
    }
  }
  select(operator);

  function objective(activeVariant, mode) {
    const t = copy();
    if (activeVariant === 'infiltrator') return t.infiltratorRule;
    if (activeVariant === 'coop_shift') return t.coopShiftRule;
    if (activeVariant === 'coop') return t.teamwork;
    return mode === 'timed60' ? t.timedDuel : mode === 'clear' ? t.clearDuel : t.race;
  }

  function variantLabel(activeVariant) {
    const t = copy();
    if (activeVariant === 'infiltrator') return t.infiltrator;
    if (activeVariant === 'coop_shift') return t.coopShift;
    return activeVariant === 'coop' ? t.coop : t.duel;
  }

  function rules(nextVariant) {
    variant = nextVariant;
    $('rule-duel').setAttribute('aria-pressed', String(variant === 'duel'));
    $('rule-coop').setAttribute('aria-pressed', String(variant === 'coop'));
    $('rule-infiltrator').setAttribute('aria-pressed', String(variant === 'infiltrator'));
    $('rule-coop-shift').setAttribute('aria-pressed', String(variant === 'coop_shift'));
    $('rule-detail').textContent = objective(variant, state.mode);
  }
  $('rule-duel').onclick = () => rules('duel');
  $('rule-coop').onclick = () => rules('coop');
  $('rule-infiltrator').onclick = () => rules('infiltrator');
  $('rule-coop-shift').onclick = () => rules('coop_shift');

  function context({ roomId, mode, seed }) {
    const field = state.lang === 'en' ? 'labelEn' : 'labelEs';
    const place = ROOM_PRESETS.find((r) => r.id === roomId)[field];
    const rule = GAME_MODES.find((m) => m.id === mode)[field];
    return [place, rule, seed && seed !== 'DEMO' ? '#' + seed : ''].filter(Boolean).join(' · ');
  }

  function entry(join, prefill = '') {
    joining = join;
    const t = copy();
    $('menu-popover').classList.remove('open');
    form.hidden = false;
    lobby.hidden = true;
    $('change-operator').open = false;
    $('room-rules').hidden = $('rule-detail').hidden = join;
    rules(variant);
    select(operator);
    $('room-title').textContent = $('room-submit').textContent = join ? t.join : t.create;
    $('room-config').textContent = join ? t.invite : context({ ...state, seed: $('seed-input').value.trim().toUpperCase() });
    $('room-code-field').hidden = !join;
    code.value = prefill;
    $('room-error').hidden = true;
    status('');
    if (!dialog.open) dialog.showModal();
    if (!state.isTouch) (join && name.value && !prefill ? code : name).focus();
    else $('room-close').focus();
  }

  function status(key) {
    const message = key ? copy()[key] : '';
    $('room-submit').disabled = Boolean(key);
    $('lobby-start').disabled = Boolean(key);
    $('room-status').hidden = !message;
    $('room-status').textContent = message;
    $('reconnect').hidden = !message || dialog.open;
    $('reconnect').textContent = message;
  }

  function latency(ms) {
    $('room-ping').textContent = ms + ' ms';
    $('room-ping').hidden = false;
  }

  function error(reason) {
    status('');
    $('room-error').textContent = copy()[reason] || copy().unavailable;
    $('room-error').hidden = false;
  }

  function renderRoster(list, players, inLobby = false, scoresOnly = false) {
    const live = list.id === 'live-scores';
    const scoreText = p => room.combat
      ? p.kos + ' KO' + (live ? '' : ' · ' + money(p.score))
      : money(p.score);
    // Most hits only change health. Keep existing portraits, names and
    // badges in the DOM unless players actually move in the standings.
    if (scoresOnly && players.length === list.children.length &&
        players.every((p, i) => list.children[i].dataset.player === String(p.id))) {
      players.forEach((p, i) => {
        const label = list.children[i].lastElementChild;
        const next = scoreText(p);
        if (label.textContent !== next) label.textContent = next;
      });
      return;
    }
    const t = copy();
    const nodes = players.map((p) => {
      const row = document.createElement(live ? 'span' : 'li');
      row.dataset.player = p.id;
      row.style.setProperty('--player', COLORS[p.slot]);
      if (live) row.className = 'live-row';
      else {
        const icon = portrait(p.operator);
        row.append(icon);
      }
      const label = document.createElement('span');
      label.textContent = p.name + (self === p.id ? ' (' + t.you + ')' : '');
      row.append(label);
      if (room.host === p.id && !live && list.id !== 'final-players') {
        const host = document.createElement('small');
        host.textContent = t.host;
        row.append(host);
      }
      if (!inLobby) {
        const score = document.createElement('strong');
        score.textContent = scoreText(p);
        row.append(score);
      }
      return row;
    });
    list.replaceChildren(...nodes);
  }

  function render(current, playerId) {
    room = current;
    self = playerId;
    const t = copy(), solo = COPY[state.lang];
    const host = room && room.host === self;
    $('room-hud').hidden = $('pause-room').hidden = $('final-players').hidden = !room;
    $('pause-restart-btn').hidden = $('inv-again-btn').hidden = Boolean(room && !host);
    $('room-end').hidden = !host;
    $('pause-crate-btn').hidden = Boolean(room && (!host || room.mode !== 'free' || room.drops.length >= MAX_DROPS));
    $('pause-leave-btn').textContent = room ? t.leave : solo.leaveRoom;
    $('pause-title').textContent = room ? t.room + ' · ' + t.live : solo.pausedTitle;
    $('pause-restart-btn').textContent = room ? t.restart : solo.restart;
    $('invoice-title').textContent = room ? t.result : solo.invoiceTitle;
    $('inv-total-label').textContent = room && !room.combat ? t.team : t.total;
    $('inv-lbl-combo').textContent = room ? t.personal : solo.bestComboLabel;
    $('inv-lbl-shards').parentNode.hidden = Boolean(room);
    $('inv-lbl-time').textContent = solo.timeLabel;
    $('inv-lbl-pct').textContent = t.destruction;
    $('inv-again-btn').textContent = room ? t.replay : solo.playAgain;
    $('inv-home-btn').textContent = room ? t.leave : solo.backHome;
    $('replay-note').hidden = !room || host;
    $('vitals').hidden = !room?.combat;
    $('duel-winner').hidden = !room?.combat || room.phase !== 'ended';
    if (!room) {
      $('ko-overlay').hidden = $('ko-feed').hidden = $('room-ping').hidden = true;
      dialog.close();
      $('countdown').hidden = true;
      status('');
      return;
    }
    const count = room.players.length + '/' + MAX_PLAYERS;
    code.value = room.code;
    if (room.phase === 'lobby') {
      form.hidden = true;
      lobby.hidden = false;
      $('room-title').textContent = t.lobby;
      $('room-code').textContent = room.code;
      $('room-code').title = t.copy;
      const me = room.players.find((p) => p.id === self);
      if (me) select(me.operator);
      const activeVariant = resolveVariant(room);
      const rule = variantLabel(activeVariant);
      $('lobby-config').textContent = rule + ' · ' + context(room);
      $('lobby-rules').textContent = objective(activeVariant, room.mode);
      $('lobby-count').textContent = count;
      $('lobby-start').hidden = !host;
      $('lobby-note').textContent = host ? t.share : t.waiting;
      renderRoster($('lobby-players'), room.players, true);
      if (!dialog.open) dialog.showModal();
      return;
    }
    dialog.close();
    $('hud-room-code').textContent = room.code;
    $('hud-room-count').textContent = count;
    $('room-hud').title = t.ready;
    $('pause-room-code').textContent = room.code;
    $('pause-room-code').title = t.copy;
    updateScores(false);
  }

  function updateScores(scoresOnly = true) {
    const t = copy();
    const ranked = rankPlayers(room);
    if (room.combat) {
      const p = room.players.find((player) => player.id === self);
      const portraitSlot = $('my-operator');
      if (portraitSlot.dataset.character !== p.operator) {
        portraitSlot.dataset.character = p.operator;
        portraitSlot.replaceChildren(portrait(p.operator));
      }
      $('life-fill').style.width = p.hp + '%';
      $('life-fill').style.background = p.hp <= 30 ? '#ff6647' : COLORS[p.slot];
      $('ko-count').textContent = p.kos + (room.mode === 'free' ? '/' + KO_TARGET : '') + ' KO';
      if (room.phase === 'ended') {
        const [first, second] = ranked;
        const tied = !first || (first.kos === second?.kos && first.score === second.score);
        $('duel-winner').textContent = tied ? t.tie : t.winner + ' · ' + first.name + ' · ' + first.kos + ' KO';
      }
    }
    renderRoster($('live-scores'), ranked, false, scoresOnly);
    renderRoster($('pause-players'), ranked, false, scoresOnly);
    if (room.phase === 'ended') renderRoster($('final-players'), ranked);
  }

  function translate() {
    const t = copy();
    document.querySelectorAll('[data-mp]').forEach((node) => { node.textContent = t[node.dataset.mp]; });
    name.placeholder = t.namePlaceholder;
    $('room-close').ariaLabel = t.close;
    render(room, self);
  }

  $('create-room').onclick = () => entry(false);
  $('join-room').onclick = () => entry(true);
  $('room-close').onclick = $('lobby-leave').onclick = handlers.leave;
  dialog.oncancel = (event) => { event.preventDefault(); handlers.leave(); };
  $('lobby-start').onclick = () => handlers.start();
  $('room-end').onclick = () => handlers.end();
  $('room-hud').onclick = handlers.pause;
  code.addEventListener('input', () => {
    let text = code.value;
    if (/^https?:/i.test(text)) {
      try { text = new URL(text).searchParams.get('sala') || ''; } catch {}
    }
    code.value = normalizeCode(text);
    $('room-error').hidden = true;
  });

  form.onsubmit = (e) => {
    e.preventDefault();
    if ($('room-submit').disabled) return;
    if (joining && !validCode(code.value)) {
      error('invalid');
      code.focus();
      return;
    }
    $('room-error').hidden = true;
    try { localStorage.setItem(nameKey, name.value.trim()); } catch {}
    const mode = ['free', 'timed60', 'clear'].includes(state.mode) ? state.mode : 'free';
    const settings = {
      roomId: variant === 'coop_shift' ? 'real_office' : state.roomId,
      mode: variant === 'infiltrator' || variant === 'coop_shift' ? 'free' : mode,
      seed: $('seed-input').value,
      combat: variant === 'duel',
    };
    if (variant === 'infiltrator' || variant === 'coop_shift') {
      settings.variant = variant;
    }
    handlers.enter({
      code: joining ? code.value : null,
      name: name.value.trim(),
      operator,
      settings,
    });
  };

  for (const btn of document.querySelectorAll('[data-copy]')) {
    btn.onclick = async () => {
      const link = btn.dataset.copy === 'link';
      const value = link ? location.origin + '/?sala=' + room.code : room.code;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const input = document.createElement('input');
        input.value = value;
        (dialog.open ? dialog : document.body).append(input);
        input.select();
        const ok = document.execCommand('copy');
        input.remove();
        if (!ok) { window.prompt(copy()[link ? 'link' : 'copy'], value); return; }
      }
      const label = copy()[link ? 'linked' : 'copied'];
      if (dialog.open) {
        $('room-status').textContent = label;
        $('room-status').hidden = false;
        setTimeout(() => { if ($('room-status').textContent === label) $('room-status').hidden = true; }, 1800);
      } else handlers.toast(label);
    };
  }

  return { entry, status, latency, error, render, updateScores, translate };
}

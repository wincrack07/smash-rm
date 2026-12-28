import { Vector3 } from 'three';
import { MP_COPY } from './copy.js';
import { OPERATORS } from './protocol.js';

export function createCombatEffects({ state, weapons, hud, env, debris, sound, haptic }) {
  const overlay = document.getElementById('ko-overlay');
  const feed = document.getElementById('ko-feed');
  const timer = document.getElementById('ko-timer');
  const caption = document.getElementById('ko-caption');
  const life = document.getElementById('life-label');
  let feedTimer;

  function reset() {
    clearTimeout(feedTimer);
    overlay.hidden = feed.hidden = true;
    caption.textContent = '';
    document.body.classList.remove('knocked-out');
  }

  function hit(ev, players, self) {
    const t = MP_COPY[state.lang];
    const target = players.find((p) => p.id === ev.target);
    const source = players.find((p) => p.id === ev.actor);
    if (!target) return;
    const color = OPERATORS.find((op) => op.id === target.operator)?.color || '#d2ff47';
    const pos = new Vector3(ev.x, 1.15, ev.z);
    const mine = target.id === self;
    const spawn = ev.type === 'spawn';
    if (mine) {
      state.playerPos.set(target.x, 1.62, target.z);
      if (spawn || ev.ko) {
        weapons.cancelCharge();
        state.combo = state.comboTimer = 0;
        sound.setCombo(0);
        state.yaw = target.yaw;
        state.pitch = target.pitch;
      }
      if (spawn) {
        hud.triggerFlash('#2cf2ff', 0.2);
      } else {
        hud.triggerFlash('#ff3b19', state.reducedMotion ? 0.13 : 0.52);
        if (!state.reducedMotion) state.shake = 0.2;
        haptic(ev.ko ? [30, 30, 40] : 20);
        if (ev.ko) caption.textContent = source ? t.down + ' ' + source.name : '';
      }
    }
    if (!mine && !spawn && ev.actor === self) {
      hud.addFloatingText(ev.ko ? t.ko : '−' + ev.loss, target.name, ev.ko ? '#d2ff47' : '#ffffff', 0, -34);
      hud.confirmHit(ev.ko);
      haptic(ev.ko ? [14, 16, 20] : 12);
    }
    if (!spawn && ev.ko) {
      const badge = document.createElement('b');
      badge.textContent = 'KO';
      feed.replaceChildren(source?.name || 'CO₂', badge, target.name);
      feed.hidden = false;
      clearTimeout(feedTimer);
      feedTimer = setTimeout(() => { feed.hidden = true; }, 2600);
    }
    sound.playImpact('metal', Boolean(ev.ko), true);
    env.spawnImpactLight(pos, color, ev.ko ? 18 : 6, 0.18);
    if (!mine || ev.ko) {
      debris.burst(pos, 'metal', new Vector3(0, 0.35, 0), {
        count: ev.ko ? 34 : 5, sparks: ev.ko ? 45 : 10, dust: 2,
        spread: ev.ko ? 0.72 : 0.22, power: ev.ko ? 1.55 : 0.5,
        color, sparkColor: color, qualityScale: state.graphics === 'low' ? 0.55 : 1,
      });
    }
  }

  function update(player, now) {
    const t = MP_COPY[state.lang];
    const text = player.shieldUntil > now ? t.shield : t.hp + ' ' + player.hp;
    if (life.textContent !== text) life.textContent = text;
    const down = !player.hp;
    if (overlay.hidden === down) {
      overlay.hidden = !down;
      document.body.classList.toggle('knocked-out', down);
    }
    if (down) {
      const remaining = Math.max(0, player.respawnAt - now) / 1000;
      const line = t.respawn + ' ' + remaining.toFixed(1) + 's';
      if (timer.textContent !== line) timer.textContent = line;
    }
  }
  return { hit, update, reset };
}

export function createHudCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  // Small independent drawing surfaces. Moving the mouse shouldn't require
  // clearing and uploading a transparent 4K canvas to repaint the reticle.
  function makeLayer() {
    const layer = document.createElement('canvas');
    layer.className = 'hud-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.hidden = true;
    canvas.before(layer);
    return layer.getContext('2d');
  }
  const score = makeLayer(), gauge = makeLayer(), aim = makeLayer();
  const floatingTexts = [];
  let marker = 0;
  let knockout = false;
  let flashAlpha = 0;
  let flashColor = '#d2ff47';
  let lastGauge, lastAim, lastEffects, lastScore;
  let aimWidth, aimX, aimY;
  canvas.hidden = true;

  function invalidate() {
    lastGauge = lastAim = lastEffects = lastScore = aimX = aimY = undefined;
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    const dpr = w <= 760 ? 1 : Math.min(devicePixelRatio || 1, 1.25);
    function size(context, width, height) {
      const el = context.canvas;
      el.width = Math.ceil(width * dpr);
      el.height = Math.ceil(height * dpr);
      el.style.width = width + 'px';
      el.style.height = height + 'px';
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    aimWidth = Math.min(w, 430);
    size(aim, aimWidth, 82);
    size(score, Math.min(w, 308), 104);
    size(gauge, 200, 54);
    gauge.canvas.style.transform = 'translate(' + (w - 218) + 'px,' + (h - 72) + 'px)';
    size(ctx, w, h);
    invalidate();
  }

  function addFloatingText(text, subText, color = '#d2ff47', xOff = 0, yOff = 0) {
    const rawX = window.innerWidth * 0.5 + xOff;
    const clampedX = Math.max(72, Math.min(Math.max(72, window.innerWidth - 72), rawX));
    if (floatingTexts.length >= 8) floatingTexts.shift();
    const popup = {
      text,
      subText: subText || '',
      color,
      x: clampedX,
      y: window.innerHeight * 0.44 + yOff,
      vy: -78,
      life: 0,
      maxLife: 0.95,
    };
    floatingTexts.push(popup);
    return popup;
  }

  function addReward(amount, label, color) {
    // A single sweep can break many props and also hit a player. Sum the
    // rewards off-center so the player damage marker stays readable.
    let reward = floatingTexts.find(f => f.amount && f.life < 0.14);
    if (!reward) {
      for (const f of floatingTexts) if (f.amount) f.y -= 32;
      reward = addFloatingText('', label, color, -Math.min(110, innerWidth * 0.25));
      reward.amount = 0;
    }
    reward.amount += amount;
    reward.text = '+$' + reward.amount.toLocaleString();
    if (label) reward.subText = label;
  }

  function triggerFlash(color = '#d2ff47', alpha = 0.24) {
    flashColor = color;
    flashAlpha = Math.max(flashAlpha, alpha);
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    const whole = Math.floor(r).toString().padStart(2, '0');
    const ms = Math.floor((r - Math.floor(r)) * 1000).toString().padStart(3, '0');
    return `${m}:${whole}.${ms}`;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.closePath();
  }

  function drawScore(ctx, state, w, isCompact, tlY, tlH) {
    const isCountdown = state.mode === 'timed60' || state.mode === 'campaign' || state.mode === 'daily';
    const seconds = isCountdown ? state.timeRemaining : state.elapsedRun;
    const key = [Math.floor(seconds * 20), state.destroyedCount, state.totalCount, state.shardsCount, state.fury, state.fps].join('/');
    if (key === lastScore) return;
    lastScore = key;
    ctx.clearRect(0, 0, 308, 104);
    // Top-left glass telemetry pill (Chronometer + Value + % bar)
    const tlX = isCompact ? 10 : 18;
    const tlW = isCompact ? Math.min(168, Math.max(142, w - 204)) : Math.min(286, w - 160);
    ctx.save();
    drawRoundedRect(ctx, tlX, tlY, tlW, tlH, isCompact ? 12 : 14);
    ctx.fillStyle = 'rgba(1, 38, 36, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 255, 71, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const padX = isCompact ? 10 : 14;
    const clockText = isCountdown ? formatTime(state.timeRemaining) : formatTime(state.elapsedRun);
    ctx.fillStyle = isCountdown && state.timeRemaining < 10 ? '#f33919' : '#fcfcf9';
    ctx.font = isCompact ? '400 20px "Anton", sans-serif' : '400 28px "Anton", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(clockText, tlX + padX, tlY + (isCompact ? 8 : 10));

    ctx.fillStyle = '#d2ff47';
    ctx.font = isCompact ? '400 20px "Anton", sans-serif' : '400 28px "Anton", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`$${Math.round(state.destroyedValue).toLocaleString()}`, tlX + tlW - padX, tlY + (isCompact ? 8 : 10));

    // Destruction progress bar
    const barX = tlX + padX;
    const barY = tlY + (isCompact ? 38 : 50);
    const barW = tlW - padX * 2;
    const barH = isCompact ? 6 : 8;
    drawRoundedRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();

    const pct = Math.max(0, Math.min(100, state.percent));
    if (pct > 0) {
      drawRoundedRect(ctx, barX, barY, Math.max(barH, barW * (pct / 100)), barH, barH / 2);
      ctx.fillStyle = pct >= 99.5 ? '#d2ff47' : '#f33919';
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(235,245,242,0.8)';
    ctx.font = isCompact ? '600 9px "IBM Plex Mono", monospace' : '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    let count = state.destroyedCount + '/' + state.totalCount + ' OBJ';
    if (!isCompact) count += ' · ' + state.shardsCount + ' FRAG';
    if (state.fps) count += ' · ' + state.fps + ' FPS';
    ctx.fillText(count,
      tlX + padX,
      tlY + (isCompact ? 48 : 63)
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d2ff47';
    ctx.fillText(`${Math.round(pct)}%`, tlX + tlW - padX, tlY + (isCompact ? 48 : 63));

    // Slim fury meter strip on compact screens so charge is always visible at a glance
    if (isCompact) {
      const fY = tlY + 61;
      const fRatio = Math.max(0, Math.min(1, state.furyActive ? state.furyTimeLeft / 7 : state.fury / 100));
      drawRoundedRect(ctx, barX, fY, barW, 4, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      if (fRatio > 0.01) {
        drawRoundedRect(ctx, barX, fY, Math.max(4, barW * fRatio), 4, 2);
        ctx.fillStyle = state.fury >= 100 || state.furyActive ? '#d2ff47' : '#2cf2ff';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawAim(ctx, dt, state) {
    const w = aimWidth;
    const left = Math.max(0, Math.min(innerWidth - w, state.aimX - w / 2));
    const rx = state.aimX - left;
    const ry = 27;
    if (aimX !== left || aimY !== state.aimY) {
      aimX = left;
      aimY = state.aimY;
      ctx.canvas.style.transform = 'translate3d(' + left + 'px,' + (aimY - ry) + 'px,0)';
    }
    const t = state.copy;
    const key = [rx, state.charge, marker, state.targetProp?.id, state.rival?.name, state.rival?.status,
      state.holdingProp, state.isTouch, state.lang].join('/');
    if (key === lastAim) return;
    lastAim = key;
    ctx.clearRect(0, 0, w, 82);
    // Center dynamic reticle & charge ring
    ctx.save();
    const aimed = state.rival || state.targetProp;
    const baseR = aimed ? 16 : 11;
    const ringR = baseR - state.charge * 5;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(6, ringR), 0, Math.PI * 2);
    // Keep the reticle readable over a sunlit window or a white monitor.
    ctx.strokeStyle = 'rgba(5, 25, 25, 0.5)';
    ctx.lineWidth = aimed ? 4 : 3;
    ctx.stroke();
    ctx.strokeStyle = state.charge >= 0.62 ? '#d2ff47' : state.rival ? '#ff5938' : state.targetProp ? '#f33919' : '#fcfcf9';
    ctx.lineWidth = aimed ? 2.4 : 1.7;
    ctx.stroke();

    if (marker > 0) {
      marker = Math.max(0, marker - dt);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.strokeStyle = knockout ? '#d2ff47' : '#fff';
      ctx.shadowColor = '#092922';
      ctx.shadowBlur = 3;
      ctx.lineWidth = knockout ? 4 : 2.5;
      ctx.globalAlpha = Math.min(1, marker * 9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(7, 7);
        ctx.lineTo(16, 16);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Charge arc progress
    if (state.charge > 0.03) {
      ctx.strokeStyle = state.charge >= 0.62 ? '#d2ff47' : '#f33919';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(rx, ry, ringR + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.charge);
      ctx.stroke();
    }

    // Center dot
    ctx.fillStyle = state.charge >= 0.62 ? '#d2ff47' : '#fcfcf9';
    ctx.beginPath();
    ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(5, 25, 25, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fill();

    // Target prop mono label (clamped so it never clips off portrait screen edges)
    if (state.rival || (state.targetProp && !state.holdingProp)) {
      const tag = state.rival
        ? state.rival.name + ' · ' + state.rival.status
        : (state.lang === 'en' ? state.targetProp.nameEn : state.targetProp.nameEs).toUpperCase() + ' · $' + state.targetProp.value;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = Math.min(w - 20, ctx.measureText(tag).width + 18);
      const lx = Math.max(10 + tw / 2, Math.min(w - 10 - tw / 2, rx));
      drawRoundedRect(ctx, lx - tw / 2, ry + 26, tw, 24, 6);
      ctx.fillStyle = 'rgba(1, 38, 36, 0.85)';
      ctx.fill();
      ctx.fillStyle = '#fcfcf9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, lx, ry + 38.5, tw - 10);
    } else if (state.holdingProp) {
      const tag = state.isTouch ? t.holdingTouch : t.holding;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = Math.min(w - 20, ctx.measureText(tag).width + 20);
      const lx = Math.max(10 + tw / 2, Math.min(w - 10 - tw / 2, rx));
      drawRoundedRect(ctx, lx - tw / 2, ry + 26, tw, 24, 6);
      ctx.fillStyle = '#d2ff47';
      ctx.fill();
      ctx.fillStyle = '#092922';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, lx, ry + 38.5, tw - 10);
    }
    ctx.restore();
  }

  function drawGauge(ctx, state) {
    const value = state.furyActive ? -1 - Math.round(state.furyTimeLeft * 100 / 7) : state.fury;
    if (lastGauge === value) return;
    lastGauge = value;
    ctx.clearRect(0, 0, 200, 54);
    const gx = 0, gy = 0, gw = 200, gh = 54;
    ctx.save();
    drawRoundedRect(ctx, gx, gy, gw, gh, 14);
    ctx.fillStyle = 'rgba(1, 38, 36, 0.80)';
    ctx.fill();
    const isFull = state.fury >= 100 || state.furyActive;
    ctx.fillStyle = isFull ? '#d2ff47' : 'rgba(235,245,242,0.85)';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(state.furyActive ? 'OVERDRIVE ×2' : isFull ? '[E] READY!' : 'FURIA / BOOST', gx + 14, gy + 11);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(state.furyActive ? (state.furyTimeLeft / 7) * 100 : state.fury)}%`, gx + gw - 14, gy + 11);

    const mbX = gx + 14;
    const mbY = gy + 30;
    const mbW = gw - 28;
    drawRoundedRect(ctx, mbX, mbY, mbW, 11, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    const fillRatio = state.furyActive ? state.furyTimeLeft / 7 : state.fury / 100;
    if (fillRatio > 0.01) {
      drawRoundedRect(ctx, mbX, mbY, Math.max(10, mbW * fillRatio), 11, 5);
      ctx.fillStyle = isFull ? '#d2ff47' : '#2cf2ff';
      ctx.fill();
    }
    ctx.restore();
  }

  function render(dt, state) {
    if (state.screen !== 'playing') {
      if (!score.canvas.hidden) {
        canvas.hidden = score.canvas.hidden = gauge.canvas.hidden = aim.canvas.hidden = true;
        invalidate();
      }
      return;
    }
    const w = innerWidth, h = innerHeight;
    const t = state.copy;
    const isCompact = w < 700 || h < 500;
    const tlY = (isCompact ? 10 : 16) + (state.safeTop || 0);
    const tlH = isCompact ? 68 : 82;
    if (score.canvas.hidden) score.canvas.hidden = aim.canvas.hidden = false;
    const hideGauge = state.isTouch || isCompact;
    if (gauge.canvas.hidden !== hideGauge) gauge.canvas.hidden = hideGauge;
    drawScore(score, state, w, isCompact, tlY, tlH);
    if (!hideGauge) drawGauge(gauge, state);
    drawAim(aim, dt, state);

    // Reserve the full overlay for bursts, floating scores and banners.
    const animated = flashAlpha > 0.005 || state.furyActive || floatingTexts.length > 0;
    const hint = state.turnHint;
    const visible = animated || state.combo >= 2 || state.fury >= 100 || Boolean(hint);
    if (!visible) {
      if (!canvas.hidden) canvas.hidden = true;
      lastEffects = undefined;
      return;
    }
    const key = [state.combo, state.fury, state.lang, state.isTouch, hint?.right, hint?.name, hint?.color].join('/');
    if (!animated && key === lastEffects) return;
    lastEffects = animated ? undefined : key;
    if (canvas.hidden) canvas.hidden = false;
    ctx.clearRect(0, 0, w, h);

    // Impact / Fury edge flash
    if (flashAlpha > 0.005) {
      flashAlpha = Math.max(0, flashAlpha - dt * 1.6);
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, flashColor);
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Fury active lime vignette pulse
    if (state.furyActive) {
      const pulse = 0.12 + Math.sin(performance.now() * 0.012) * 0.06;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(210,255,71,${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Top-center dynamic combo / fury banner
    if (state.combo >= 2 || state.furyActive || state.fury >= 100) {
      ctx.save();
      const label = state.furyActive
        ? `${t.furyActive} · ${state.furyTimeLeft.toFixed(1)}s`
        : state.fury >= 100
          ? (state.isTouch ? t.furyReadyTouch : t.furyReady)
          : `×${state.combo} ${t.streak}`;
      ctx.font = isCompact ? '600 11.5px "IBM Plex Mono", monospace' : '600 13px "IBM Plex Mono", monospace';
      const maxTw = Math.max(120, w - 24);
      const tw = Math.min(maxTw, ctx.measureText(label).width + (isCompact ? 24 : 32));
      const bh = isCompact ? 28 : 34;
      const bx = (w - tw) / 2;
      const by = isCompact ? tlY + tlH + (state.online && w < 650 ? 81 : 8) : 18;
      drawRoundedRect(ctx, bx, by, tw, bh, bh / 2);
      ctx.fillStyle = state.furyActive || state.fury >= 100 ? '#d2ff47' : 'rgba(243, 57, 25, 0.94)';
      ctx.fill();
      ctx.fillStyle = state.furyActive || state.fury >= 100 ? '#092922' : '#fcfcf9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, by + bh / 2 + 0.5, maxTw - 14);
      ctx.restore();
    }

    if (state.turnHint) {
      const { right, name, color } = state.turnHint;
      ctx.save();
      ctx.font = '600 12px "Instrument Sans", sans-serif';
      const width = Math.min(isCompact ? 93 : 145, 36 + ctx.measureText(name).width);
      const x = right ? w - width - 10 : 10;
      const y = Math.round(h * 0.47);
      drawRoundedRect(ctx, x, y - 14, width, 28, 10);
      ctx.fillStyle = 'rgba(1, 38, 36, .84)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, x + width / 2 + (right ? -6 : 6), y, width - 30);
      ctx.translate(right ? x + width - 10 : x + 10, y);
      ctx.scale(right ? 1 : -1, 1);
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(1, 0);
      ctx.lineTo(-4, 5);
      ctx.strokeStyle = color;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Floating score popups
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.life += dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = isCompact ? '400 22px "Anton", sans-serif' : '400 26px "Anton", sans-serif';
      ctx.fillStyle = '#092922';
      ctx.fillText(f.text, f.x + 2, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      if (f.subText) {
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#fcfcf9';
        ctx.fillText(f.subText, f.x, f.y + 20);
      }
      ctx.restore();
      if (f.life >= f.maxLife) floatingTexts.splice(i, 1);
    }
  }

  function confirmHit(ko) { marker = ko ? 0.42 : 0.23; knockout = ko; }
  function reset() { invalidate(); marker = flashAlpha = 0; floatingTexts.length = 0; }
  return { resize, addFloatingText, addReward, triggerFlash, confirmHit, reset, render };
}

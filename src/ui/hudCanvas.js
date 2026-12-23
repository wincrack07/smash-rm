export function createHudCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const floatingTexts = [];
  let flashAlpha = 0;
  let flashColor = '#d2ff47';
  let wasCleared = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wasCleared = false;
  }

  function addFloatingText(text, subText, color = '#d2ff47', xOff = 0, yOff = 0) {
    floatingTexts.push({
      text,
      subText: subText || '',
      color,
      x: window.innerWidth * 0.5 + xOff + (Math.random() - 0.5) * 90,
      y: window.innerHeight * 0.44 + yOff + (Math.random() - 0.5) * 40,
      vy: -78,
      life: 0,
      maxLife: 0.95,
    });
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

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.closePath();
  }

  function render(dt, state) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (state.screen !== 'playing') {
      if (!wasCleared) {
        ctx.clearRect(0, 0, w, h);
        wasCleared = true;
      }
      return;
    }
    wasCleared = false;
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

    const t = state.copy;

    // Top-left glass telemetry pill (Chronometer + Value + % bar)
    const tlX = 18;
    const tlY = 16;
    const tlW = Math.min(286, w - 160);
    const tlH = 82;
    ctx.save();
    drawRoundedRect(tlX, tlY, tlW, tlH, 14);
    ctx.fillStyle = 'rgba(1, 38, 36, 0.80)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 255, 71, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const clockText = state.mode === 'timed60' ? formatTime(state.timeRemaining) : formatTime(state.elapsedRun);
    ctx.fillStyle = state.mode === 'timed60' && state.timeRemaining < 10 ? '#f33919' : '#fcfcf9';
    ctx.font = '400 28px "Anton", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(clockText, tlX + 14, tlY + 10);

    ctx.fillStyle = '#d2ff47';
    ctx.font = '400 28px "Anton", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`$${Math.round(state.destroyedValue).toLocaleString()}`, tlX + tlW - 14, tlY + 10);

    // Destruction progress bar
    const barX = tlX + 14;
    const barY = tlY + 50;
    const barW = tlW - 28;
    drawRoundedRect(barX, barY, barW, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();

    const pct = Math.max(0, Math.min(100, state.percent));
    if (pct > 0) {
      drawRoundedRect(barX, barY, Math.max(8, barW * (pct / 100)), 8, 4);
      ctx.fillStyle = pct >= 99.5 ? '#d2ff47' : '#f33919';
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(235,245,242,0.8)';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${state.destroyedCount}/${state.totalCount} OBJ · ${state.shardsCount} FRAG`, tlX + 14, tlY + 63);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d2ff47';
    ctx.fillText(`${Math.round(pct)}%`, tlX + tlW - 14, tlY + 63);
    ctx.restore();

    // Top-center dynamic combo / fury banner
    if (state.combo >= 2 || state.furyActive || state.fury >= 100) {
      ctx.save();
      const label = state.furyActive
        ? `${t.furyActive} · ${state.furyTimeLeft.toFixed(1)}s`
        : state.fury >= 100
          ? t.furyReady
          : `×${state.combo} ${t.streak}`;
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(label).width + 32;
      const bx = (w - tw) / 2;
      const by = 18;
      drawRoundedRect(bx, by, tw, 34, 17);
      ctx.fillStyle = state.furyActive || state.fury >= 100 ? '#d2ff47' : 'rgba(243, 57, 25, 0.94)';
      ctx.fill();
      ctx.fillStyle = state.furyActive || state.fury >= 100 ? '#092922' : '#fcfcf9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, by + 17.5);
      ctx.restore();
    }

    // Center dynamic reticle & charge ring
    const rx = state.aimX;
    const ry = state.aimY;
    ctx.save();
    const baseR = state.targetProp ? 16 : 11;
    const ringR = baseR - state.charge * 5;
    ctx.strokeStyle = state.charge >= 0.62 ? '#d2ff47' : state.targetProp ? '#f33919' : 'rgba(252,252,249,0.78)';
    ctx.lineWidth = state.targetProp ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(6, ringR), 0, Math.PI * 2);
    ctx.stroke();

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
    ctx.fill();

    // Target prop mono label
    if (state.targetProp && !state.holdingProp) {
      const pName = (state.lang === 'en' ? state.targetProp.nameEn : state.targetProp.nameEs).toUpperCase();
      const tag = `${pName} · $${state.targetProp.value}`;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(tag).width + 18;
      drawRoundedRect(rx - tw / 2, ry + 26, tw, 24, 6);
      ctx.fillStyle = 'rgba(1, 38, 36, 0.85)';
      ctx.fill();
      ctx.fillStyle = '#fcfcf9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, rx, ry + 38.5);
    } else if (state.holdingProp) {
      const tag = t.holding;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(tag).width + 20;
      drawRoundedRect(rx - tw / 2, ry + 26, tw, 24, 6);
      ctx.fillStyle = '#d2ff47';
      ctx.fill();
      ctx.fillStyle = '#092922';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, rx, ry + 38.5);
    }
    ctx.restore();

    // Bottom-right Fury / Overdrive gauge (like git.gp drift boost meter)
    const gw = Math.min(200, w * 0.42);
    const gh = 54;
    const gx = w - gw - 18;
    const gy = h - gh - 18;
    ctx.save();
    drawRoundedRect(gx, gy, gw, gh, 14);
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
    drawRoundedRect(mbX, mbY, mbW, 11, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    const fillRatio = state.furyActive ? state.furyTimeLeft / 7 : state.fury / 100;
    if (fillRatio > 0.01) {
      drawRoundedRect(mbX, mbY, Math.max(10, mbW * fillRatio), 11, 5);
      ctx.fillStyle = isFull ? '#d2ff47' : '#2cf2ff';
      ctx.fill();
    }
    ctx.restore();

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
      ctx.font = '400 26px "Anton", sans-serif';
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

  return { resize, addFloatingText, triggerFlash, render };
}

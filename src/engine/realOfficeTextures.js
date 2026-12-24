import * as THREE from 'three';
import { createRng, hashString } from '../utils/prng.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalize(canvas, { repeatX = 1, repeatY = 1, srgb = true, anisotropy = null } = {}) {
  const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 760 || navigator.maxTouchPoints > 0);
  const aniso = anisotropy ?? (isMobile ? 2 : 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

export function createOfficeTileFloorTextures(isNight = false) {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  const { canvas: rCanvas, ctx: rCtx } = makeCanvas(size, size);
  const { canvas: bCanvas, ctx: bCtx } = makeCanvas(size, size);
  const rng = createRng(isNight ? 9102 : 9101);

  const tiles = 2; // 2x2 large-format matte graphite porcelain tiles per repeat
  const step = size / tiles;
  const baseR = isNight ? 28 : 54;
  const baseG = isNight ? 32 : 57;
  const baseB = isNight ? 36 : 60;

  rCtx.fillStyle = isNight ? '#6e6e6e' : '#969696';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const jitter = Math.floor((rng() - 0.5) * 8);
      ctx.fillStyle = `rgb(${baseR + jitter},${baseG + jitter},${baseB + jitter})`;
      ctx.fillRect(tx * step, ty * step, step, step);

      // Subtle porcelain sheen variation
      const rv = (isNight ? 98 : 138) + Math.floor((rng() - 0.5) * 26);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4);
    }
  }

  // Micro mineral grain + faint scuffing
  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2.5;
    const bright = rng() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, s, s);
  }

  // Grout lines
  ctx.strokeStyle = isNight ? '#0e1114' : '#24272a';
  ctx.lineWidth = 3;
  bCtx.strokeStyle = '#323232';
  bCtx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    bCtx.beginPath(); bCtx.moveTo(p, 0); bCtx.lineTo(p, size); bCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, p); bCtx.lineTo(size, p); bCtx.stroke();
  }

  return {
    map: finalize(canvas, { repeatX: 5, repeatY: 4, srgb: true }),
    roughnessMap: finalize(rCanvas, { repeatX: 5, repeatY: 4, srgb: false }),
    bumpMap: finalize(bCanvas, { repeatX: 5, repeatY: 4, srgb: false }),
  };
}

export function createConcreteCeilingTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  const rng = createRng(5521);
  ctx.fillStyle = '#8b8b84';
  ctx.fillRect(0, 0, size, size);

  // Subtle formwork panel bands
  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + rng() * 0.05})`;
    ctx.fillRect(0, y, size, 128);
    ctx.fillStyle = 'rgba(40,40,36,0.22)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 256) {
    ctx.fillStyle = 'rgba(40,40,36,0.18)';
    ctx.fillRect(x, 0, 2, size);
  }
  // Mottled concrete blotches
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 8 + rng() * 28;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,245,0.035)' : 'rgba(30,30,26,0.045)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(canvas, { repeatX: 3, repeatY: 3, srgb: true });
}

export function createPanamaSkylineTexture(isNight = false) {
  const w = 1024;
  const h = 512;
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(isNight ? 3132 : 3131);

  // Sky gradient — bright hazy tropical Panama City day or crisp city night
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  if (isNight) {
    sky.addColorStop(0, '#07111c');
    sky.addColorStop(0.55, '#13243b');
    sky.addColorStop(1, '#263447');
  } else {
    sky.addColorStop(0, '#dce5ec');
    sky.addColorStop(0.45, '#edf1f2');
    sky.addColorStop(1, '#f4ede1');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft daylight clouds or distant moon glow
  if (!isNight) {
    for (let i = 0; i < 14; i++) {
      const cx = rng() * w;
      const cy = 40 + rng() * 140;
      const rx = 50 + rng() * 110;
      const ry = 18 + rng() * 28;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rng() * 0.5})`;
      ctx.fillRect(rng() * w, rng() * 160, 1.5, 1.5);
    }
  }

  // Far hazy skyline silhouettes
  for (let i = 0; i < 28; i++) {
    const bw = 28 + rng() * 52;
    const bx = (i / 28) * w - 12 + (rng() - 0.5) * 20;
    const bh = 90 + rng() * 210;
    const by = h * 0.73 - bh;
    ctx.fillStyle = isNight ? '#0e1b2a' : '#c8d1d4';
    ctx.fillRect(bx, by, bw, bh + 120);
  }

  // Closer warm beige/glass high-rises matching IMG_8865.MOV frames 2, 3, 4, 8
  const paletteDay = ['#d8ceb8', '#b9c8d0', '#e2dfd6', '#9fb0ba', '#cabda6'];
  const paletteNight = ['#121d28', '#162430', '#101a24', '#1a2733'];
  for (let i = 0; i < 22; i++) {
    const bw = 38 + rng() * 58;
    const bx = i * 48 - 10 + (rng() - 0.5) * 16;
    const bh = 110 + rng() * 245;
    const by = h * 0.76 - bh;
    ctx.fillStyle = isNight ? paletteNight[i % paletteNight.length] : paletteDay[i % paletteDay.length];
    ctx.fillRect(bx, by, bw, bh + 80);

    // Side shadow depth
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.35)' : 'rgba(65,78,86,0.18)';
    ctx.fillRect(bx + bw - 8, by, 8, bh + 80);

    // Window grid
    const cols = Math.max(3, Math.floor((bw - 12) / 9));
    const rows = Math.floor(bh / 12);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = bx + 6 + c * 9;
        const wy = by + 8 + r * 12;
        if (isNight) {
          const v = rng();
          if (v > 0.72) ctx.fillStyle = '#ffdca0';
          else if (v > 0.58) ctx.fillStyle = '#9be7ff';
          else ctx.fillStyle = 'rgba(28,46,60,0.45)';
        } else {
          ctx.fillStyle = rng() > 0.3 ? 'rgba(92,115,126,0.42)' : 'rgba(235,244,248,0.5)';
        }
        ctx.fillRect(wx, wy, 5.5, 7);
      }
    }
  }

  // Lower city strip: green tropical trees & avenue
  ctx.fillStyle = isNight ? '#0e1518' : '#7f8688';
  ctx.fillRect(0, h * 0.76, w, h * 0.24);
  for (let i = 0; i < 42; i++) {
    const tx = rng() * w;
    const ty = h * 0.77 + rng() * 34;
    const tr = 12 + rng() * 24;
    ctx.fillStyle = isNight ? '#0e231c' : (i % 2 === 0 ? '#607a52' : '#758f63');
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Avenue & street lights
  ctx.fillStyle = isNight ? '#1b2024' : '#585c5e';
  ctx.fillRect(0, h * 0.87, w, h * 0.13);
  if (isNight) {
    for (let x = 20; x < w; x += 64) {
      ctx.fillStyle = 'rgba(255,214,140,0.65)';
      ctx.fillRect(x, h * 0.89, 10, 4);
      ctx.fillStyle = 'rgba(255,75,65,0.6)';
      ctx.fillRect(x + 28, h * 0.92, 12, 3);
    }
  }

  return finalize(canvas, { srgb: true });
}

export function createGrafanaTvTexture(cracked = false) {
  const w = 1024;
  const h = 576;
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(6501);

  // Dark Grafana canvas background
  ctx.fillStyle = '#181b1f';
  ctx.fillRect(0, 0, w, h);

  // Top KPI stat cards strip matching IMG_8865.MOV frames 2, 4, 5, 6
  const cards = [
    { label: 'Latency P95', val: '9.31ms', bg: '#73bf69', fg: '#ffffff' },
    { label: 'Latency P99', val: '28.3ms', bg: '#73bf69', fg: '#ffffff' },
    { label: 'Client Req/s', val: '189 req/s', bg: '#22252b', fg: '#c8f2b8' },
    { label: 'API Ops/s', val: '129 req/s', bg: '#22252b', fg: '#a9e7c5' },
    { label: 'HTTP 5xx', val: '121', bg: '#e02f44', fg: '#ffffff' },
    { label: 'Slow Queries', val: '305', bg: '#f2cc0c', fg: '#1e1f22' },
  ];
  const cw = (w - 40 - (cards.length - 1) * 10) / cards.length;
  cards.forEach((c, idx) => {
    const x = 20 + idx * (cw + 10);
    ctx.fillStyle = c.bg;
    ctx.fillRect(x, 20, cw, 92);
    ctx.fillStyle = idx === 5 ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.82)';
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(c.label, x + 12, 42);
    ctx.fillStyle = c.fg;
    ctx.font = '700 28px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(c.val, x + cw / 2, 84);
  });

  // 4 dark monitoring chart panels
  const panelTitles = [
    'API Latency (ms)',
    'Client Errors & Retries',
    'Service Health Index',
    'Queue Depth / Deploy Spikes',
  ];
  const pw = (w - 50) / 2;
  const ph = 208;
  for (let p = 0; p < 4; p++) {
    const px = 20 + (p % 2) * (pw + 10);
    const py = 128 + Math.floor(p / 2) * (ph + 12);
    ctx.fillStyle = '#1f2329';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#303640';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, pw, ph);

    ctx.fillStyle = '#d8dee9';
    ctx.font = '600 14px ui-sans-serif, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(panelTitles[p], px + 14, py + 24);

    // Subtle chart grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let gy = py + 48; gy < py + ph - 32; gy += 32) {
      ctx.beginPath(); ctx.moveTo(px + 14, gy); ctx.lineTo(px + pw - 14, gy); ctx.stroke();
    }

    const baseLine = py + ph - 36;
    const plotW = pw - 32;
    if (p === 0 || p === 3) {
      // Bright yellow spike bars
      const bars = 26;
      const bw = plotW / bars - 4;
      for (let b = 0; b < bars; b++) {
        const spike = rng() > 0.72 ? 40 + rng() * 72 : 4 + rng() * 16;
        ctx.fillStyle = p === 3 && b > 14 && b < 17 ? '#f2cc0c' : '#e0e645';
        ctx.fillRect(px + 16 + b * (bw + 4), baseLine - spike, bw, spike);
      }
      ctx.strokeStyle = '#73bf69';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const gx = px + 16 + (i / 30) * plotW;
        const gy = baseLine - 18 - rng() * 24;
        if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
      }
      ctx.stroke();
    } else if (p === 1) {
      // Filled green + yellow line chart
      ctx.fillStyle = 'rgba(115, 191, 105, 0.28)';
      ctx.beginPath();
      ctx.moveTo(px + 16, baseLine);
      for (let i = 0; i <= 36; i++) {
        const gx = px + 16 + (i / 36) * plotW;
        const gy = baseLine - 34 - Math.sin(i * 0.45) * 16 - rng() * 44;
        ctx.lineTo(gx, gy);
      }
      ctx.lineTo(px + 16 + plotW, baseLine);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8be682';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      // Smooth warm amber area chart
      ctx.fillStyle = 'rgba(242, 204, 12, 0.22)';
      ctx.beginPath();
      ctx.moveTo(px + 16, baseLine);
      for (let i = 0; i <= 36; i++) {
        const gx = px + 16 + (i / 36) * plotW;
        const gy = baseLine - 22 - Math.cos(i * 0.3) * 12 - rng() * 20;
        ctx.lineTo(gx, gy);
      }
      ctx.lineTo(px + 16 + plotW, baseLine);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f2cc0c';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Legend row
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '400 10px ui-monospace, monospace';
    ctx.fillText('13:00      14:00      15:00      16:00      17:00', px + 26, py + ph - 14);
  }

  if (cracked) {
    drawWebCrack(ctx, w * 0.46, h * 0.42, rng);
  }

  return finalize(canvas, { srgb: true });
}

export function createRealMonitorTexture(variant = 0, seedText = 'DEMO', cracked = false) {
  const w = 512;
  const h = 320;
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(variant * 73 + hashString(seedText));
  const tag = String(seedText || 'PROD').toUpperCase().slice(0, 14);

  if (variant % 5 === 0) {
    // Purple/blue desktop wallpaper with crisp "invu" logo (frames 3, 11, 12)
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2a2257');
    g.addColorStop(0.55, '#3b4a9a');
    g.addColorStop(1, '#583d8a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(rng() * w, 0);
      ctx.lineTo(rng() * w, h);
      ctx.stroke();
    }
    ctx.fillStyle = '#fcfcf9';
    ctx.font = '700 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('invu', w / 2, h / 2 - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '500 13px ui-monospace, monospace';
    ctx.fillText(`DESKTOP · ${tag}`, w / 2, h / 2 + 42);
    // Taskbar + desktop icons
    ctx.fillStyle = 'rgba(18,18,26,0.78)';
    ctx.fillRect(0, h - 26, w, 26);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(18, 22 + i * 38, 20, 20);
    }
  } else if (variant % 5 === 1) {
    // Dark IDE / code terminal (frame 11)
    ctx.fillStyle = '#18191e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#21232b';
    ctx.fillRect(0, 0, 96, h);
    ctx.fillStyle = '#2a2d36';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#c5c9d4';
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.fillText(`src/${tag.toLowerCase()}.ts — editor`, 112, 18);
    const colors = ['#73bf69', '#82aaff', '#ffcb6b', '#f07178', '#c792ea', '#d6deeb'];
    for (let y = 46; y < h - 18; y += 14) {
      const indent = (rng() > 0.6 ? 20 : rng() > 0.3 ? 10 : 0);
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fillRect(112 + indent, y, 40 + rng() * 190, 5);
      if (rng() > 0.45) {
        ctx.fillStyle = 'rgba(214,222,235,0.55)';
        ctx.fillRect(260 + rng() * 60, y, 30 + rng() * 95, 5);
      }
    }
  } else if (variant % 5 === 2) {
    // White/orange POS tablet UI (frame 11)
    ctx.fillStyle = '#f8f8f6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#ff6b4a';
    ctx.fillRect(16, 12, 74, 16);
    ctx.fillStyle = '#222';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`POS CHECKOUT · ${tag}`, 108, 25);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const x = 18 + c * 92;
        const y = 58 + r * 78;
        ctx.fillStyle = (r + c) % 3 === 0 ? '#ffe5de' : '#eef1f4';
        ctx.fillRect(x, y, 82, 66);
        ctx.fillStyle = (r + c) % 3 === 0 ? '#e85d3c' : '#55606e';
        ctx.fillRect(x + 10, y + 42, 46, 8);
      }
    }
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(392, 54, 106, 250);
    ctx.fillStyle = '#73bf69';
    ctx.fillRect(402, 260, 86, 32);
  } else if (variant % 5 === 3) {
    // Clean light web app / document with purple top bar (frame 2)
    ctx.fillStyle = '#fdfdfd';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7568b5';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#f1f3f5';
    ctx.fillRect(14, 48, 120, 252);
    ctx.fillStyle = '#e2e6ea';
    for (let y = 58; y < 290; y += 26) {
      ctx.fillRect(156, y, 160 + rng() * 170, 9);
    }
    ctx.fillStyle = '#d2ff47';
    ctx.fillRect(390, 56, 94, 24);
  } else {
    // Dual-pane terminal / git logs
    ctx.fillStyle = '#151921';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#252b3b';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#d2ff47';
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.fillText(`$ tail -f ${tag.toLowerCase()}.log`, 14, 18);
    ctx.font = '400 12px ui-monospace, monospace';
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#73bf69' : i === 9 ? '#f33919' : '#b7c2d6';
      ctx.fillText(`[OK] sync service #${100 + i}  (${Math.floor(rng() * 48)}ms)`, 16, 52 + i * 19);
    }
  }

  if (cracked) {
    drawWebCrack(ctx, w * 0.5, h * 0.5, rng);
  }
  return finalize(canvas, { srgb: true });
}

function drawWebCrack(ctx, cx, cy, rng) {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 54, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 15; i++) {
    let ang = (i / 15) * Math.PI * 2 + (rng() - 0.5) * 0.2;
    let x = cx;
    let y = cy;
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      const dist = 28 + rng() * 55;
      ang += (rng() - 0.5) * 0.35;
      x += Math.cos(ang) * dist;
      y += Math.sin(ang) * dist;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function createAquamanPosterTexture() {
  const w = 256;
  const h = 360;
  const { canvas, ctx } = makeCanvas(w, h);
  // White printed paper border (frame 10)
  ctx.fillStyle = '#f2f1ec';
  ctx.fillRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#c8d6df');
  bg.addColorStop(0.45, '#537b8e');
  bg.addColorStop(1, '#1a3845');
  ctx.fillStyle = bg;
  ctx.fillRect(10, 10, w - 20, h - 20);

  // Dramatic splash burst
  ctx.fillStyle = 'rgba(235,248,255,0.55)';
  ctx.beginPath();
  ctx.arc(98, 175, 58, 0, Math.PI * 2);
  ctx.fill();

  // Hero silhouette with golden trident
  ctx.fillStyle = '#2d4745';
  ctx.fillRect(114, 118, 48, 96); // torso
  ctx.fillStyle = '#d39f49';
  ctx.fillRect(118, 126, 40, 62); // gold armor
  ctx.fillStyle = '#2a4f4a';
  ctx.fillRect(114, 214, 20, 88); // leg L
  ctx.fillRect(142, 214, 20, 88); // leg R
  ctx.fillStyle = '#c89167';
  ctx.beginPath(); ctx.arc(138, 96, 22, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillStyle = '#2b2016';
  ctx.beginPath(); ctx.arc(138, 92, 24, Math.PI, Math.PI * 2); ctx.fill(); // hair
  // Golden trident angled across chest
  ctx.strokeStyle = '#f0c558';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(46, 176); ctx.lineTo(192, 106); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(186, 94); ctx.lineTo(208, 98); ctx.moveTo(192, 106); ctx.lineTo(212, 104); ctx.moveTo(194, 116); ctx.lineTo(210, 116); ctx.stroke();
  // Water foam stream
  ctx.strokeStyle = '#eaf7ff';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(116, 148); ctx.quadraticCurveTo(72, 132, 34, 106); ctx.stroke();

  return finalize(canvas, { srgb: true });
}

export function createStripedShirtTexture() {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#f0eee7';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#232528';
  for (let y = 0; y < size; y += 16) {
    ctx.fillRect(0, y, size, 5);
  }
  return finalize(canvas, { repeatX: 2, repeatY: 2, srgb: true });
}

export function createGraphicSweaterTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = '#eeece6';
  ctx.fillRect(0, 0, size, size);
  // Stylized monochrome graphic portrait print (frames 1, 11, 12)
  ctx.strokeStyle = '#1f2124';
  ctx.fillStyle = '#1f2124';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(128, 128, 66, 0.2, Math.PI * 1.4); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(106, 114, 14, 6, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(152, 116, 13, 6, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(108, 162); ctx.quadraticCurveTo(132, 174, 152, 158); ctx.stroke();
  // Sleeves abstract brushstrokes
  ctx.fillRect(10, 22, 36, 180);
  ctx.fillRect(212, 38, 34, 170);
  return finalize(canvas, { srgb: true });
}

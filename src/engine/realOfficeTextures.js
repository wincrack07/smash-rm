import * as THREE from 'three';
import { packFloorDetail } from './textures.js';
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
  const { ctx: rCtx } = makeCanvas(size, size);
  const { ctx: bCtx } = makeCanvas(size, size);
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
    normalMap: packFloorDetail(bCtx, rCtx, { repeatX: 5, repeatY: 4 }),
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
  // Both skies use the same buildings, lights and shoreline. Changing the
  // time of day should never move a landmark across the window.
  const { canvas, ctx } = makeCanvas(2048, 1024);
  const w = 1024,
    h = 512;
  ctx.scale(2, 2);
  const rng = createRng(3131);
  const lights = createRng(8972);
  const color = (day, night) => (isNight ? night : day);
  function gradient(y1, y2, stops) {
    const g = ctx.createLinearGradient(0, y1, 0, y2);
    stops.forEach(([position, tint]) => g.addColorStop(position, tint));
    return g;
  }
  function glow(x, y, radius, tint) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, tint);
    g.addColorStop(1, tint.slice(0, 7) + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  ctx.fillStyle = gradient(0, 352, [
    [0, color('#2678ba', '#050e25')],
    [0.54, color('#6bbfe6', '#182959')],
    [0.82, color('#ffe6bc', '#583469')],
    [1, color('#ffd098', '#ef897d')],
  ]);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 56; i++) {
    const x = rng() * w,
      y = 80 + rng() * 195,
      width = 10 + rng() * 44;
    ctx.fillStyle = color('rgba(255,249,224,0.25)', 'rgba(114,135,209,0.11)');
    ctx.beginPath();
    ctx.ellipse(x, y, width, 0.5 + rng() * 4, -0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isNight) {
    ctx.fillStyle = '#c7d8ff';
    for (let i = 0; i < 126; i++) ctx.fillRect(lights() * w, lights() * 238, 0.8, 0.8);
  }
  glow(411, 211, 112, color('#ffe0a6ed', '#b4cdff77'));
  ctx.fillStyle = color('#fffde6', '#f9faff');
  ctx.beginPath();
  ctx.arc(411, 211, isNight ? 10 : 15, 0, Math.PI * 2);
  ctx.fill();

  // Distant headlands and high-rises recede into the haze beyond the bay.
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    ctx.moveTo(0, 365);
    for (let x = 0; x <= w + 20; x += 14) {
      ctx.lineTo(x, 305 + layer * 15 + 8 * Math.sin(0.04 * x) + 12 * Math.sin(x * 0.021 + layer) + rng() * 9);
    }
    ctx.lineTo(w + 20, 365);
    ctx.fillStyle = layer ? color('#86a6b5', '#263758') : color('#acbdc5', '#464373');
    ctx.fill();
  }
  ctx.fillStyle = color('#a8bbc3', '#2d3960');
  for (let i = 0; i < 138; i++) {
    const bh = 8 + rng() * 64;
    ctx.fillRect(i * 7.5, 344 - bh, 3 + rng() * 10, bh);
  }
  ctx.fillStyle = gradient(340, h, [
    [0, color('#b0e1e5', '#3c4c78')],
    [0.23, color('#50a9be', '#152c52')],
    [1, color('#247a91', '#0a1b36')],
  ]);
  ctx.fillRect(0, 340, w, h - 340);
  for (let i = 0; i < 740; i++) {
    const x = rng() * w,
      y = 341 + rng() * 114;
    ctx.fillStyle =
      Math.abs(x - 411) < rng() * 72 ? color('#fff1cebd', '#ffc4a8aa') : color('#e4f9ff75', '#88c0f64a');
    ctx.fillRect(x, y, 1 + rng() * 11, 0.25 + rng() * 1.2);
  }

  // Slim towers with lit sides, setbacks, balconies, rooftop tanks and aerials.
  const glass = ['#578197', '#79a9bd', '#5c91ae', '#598e9c', '#83b0c7'];
  for (let i = 0; i < 27; i++) {
    const x = i * 39 - 10 + rng() * 7,
      width = 12 + rng() * 26;
    const bh = 48 + rng() * 135,
      y = 386 - bh;
    const face = width * 0.72;
    const curtain = i % 3 === 0;
    ctx.fillStyle = gradient(y, 386, [
      [0, color(glass[i % glass.length], '#23365a')],
      [1, color('#42667b', '#0c1b33')],
    ]);
    ctx.fillRect(x, y, width, bh);
    ctx.fillStyle = color('#355a71', '#0a1530');
    ctx.fillRect(x + face, y, width - face, bh);
    ctx.fillRect(x + width * 0.21, y - 4, width * 0.62, 4);
    ctx.fillStyle = color('#e2d7c3', '#2c4567');
    ctx.fillRect(x, y, 1.8, bh);
    ctx.fillRect(x, y, width, 1.3);
    ctx.fillRect(x + face - 1, y, 1.2, bh);
    if (i % 3 !== 0) {
      ctx.fillStyle = color('#547083', '#162440');
      ctx.fillRect(x + width * 0.59, y - 12, 0.9, 10);
      if (isNight) {
        ctx.fillStyle = '#ff8a66';
        ctx.fillRect(x + width * 0.59, y - 12, 1, 1.6);
        glow(x + width * 0.59, y - 12, 4, '#ff5246a8');
      }
    }
    for (let row = y + 4; row < 380; row += 5.2) {
      if (!curtain) {
        ctx.fillStyle = color('#d7d3c4', '#364965');
        ctx.fillRect(x - 0.6, row + 2.4, face + 1.2, 1.2);
      }
      for (let col = x + 2; col < x + width - 3; col += 4.4) {
        const v = lights();
        ctx.fillStyle = isNight
          ? v < 0.25
            ? '#ffd597'
            : v < 0.41
              ? '#84e2ff'
              : '#162541'
          : v < 0.28
            ? 'rgba(252,249,222,0.51)'
            : 'rgba(171,228,245,0.33)';
        ctx.fillRect(col, row, 2.9, 2.1);
      }
    }
    ctx.fillStyle = color('rgba(248,221,184,0.14)', 'rgba(124,169,255,0.07)');
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + face, y);
    ctx.lineTo(x + face, y + bh * 0.22);
    ctx.lineTo(x, y + bh * 0.71);
    ctx.fill();
  }
  ctx.fillStyle = gradient(370, 420, [
    [0, 'transparent'],
    [1, color('#1c6271', '#07132a')],
  ]);
  ctx.fillRect(0, 370, w, 142);
  for (let i = 0; i < 170; i++) {
    const x = rng() * w,
      y = 380 + rng() * 42,
      radius = 4 + rng() * 15;
    ctx.fillStyle = color(i % 2 ? '#42867a' : '#36766b', i % 2 ? '#0d3640' : '#0a2833');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color('#84ae73', '#19505a');
    ctx.beginPath();
    ctx.arc(x - 2, y - radius * 0.35, radius * 0.63, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color('#486575', '#122039');
  ctx.fillRect(0, 419, w, 93);
  for (let x = 0; x < w; x += 25) {
    ctx.fillStyle = color('#bfd3d0', '#435475');
    ctx.fillRect(x, 442, 13, 1.25);
    if (isNight) glow(x, 421, 13, '#ffb770ac');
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
    // Game wallpaper on office desktops.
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
    ctx.fillText('SMASH.RM', w / 2, h / 2 - 8);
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

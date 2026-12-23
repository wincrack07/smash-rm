import * as THREE from 'three';
import { createRng, hashString } from '../utils/prng.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTextures(isNight = false) {
  const size = 1024;
  const outSize = 512;
  const scale = outSize / size;
  const { canvas, ctx } = makeCanvas(outSize, outSize);
  const { canvas: rCanvas, ctx: rCtx } = makeCanvas(outSize, outSize);
  const { canvas: bCanvas, ctx: bCtx } = makeCanvas(outSize, outSize);
  ctx.scale(scale, scale);
  rCtx.scale(scale, scale);
  bCtx.scale(scale, scale);
  const rng = createRng(isNight ? 4202 : 4201);

  // Base architectural dark asphalt-concrete inspired by git.gp
  ctx.fillStyle = isNight ? '#1d2b30' : '#252c2d';
  ctx.fillRect(0, 0, size, size);

  rCtx.fillStyle = isNight ? '#3a3a3a' : '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Micro aggregate noise
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 3.5;
    const v = rng() > 0.5 ? 255 : 0;
    const a = rng() * (isNight ? 0.05 : 0.075);
    ctx.fillStyle = `rgba(${v},${v},${v},${a})`;
    ctx.fillRect(x, y, s, s);
    bCtx.fillStyle = v > 128 ? 'rgba(200,200,200,0.22)' : 'rgba(60,60,60,0.22)';
    bCtx.fillRect(x, y, s, s);
  }

  // Wet/polished patches for Night reflections or wear marks for Day
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 50 + rng() * 140;
    const ry = 40 + rng() * 110;
    const g = rCtx.createRadialGradient(x, y, 8, x, y, Math.max(rx, ry));
    if (isNight) {
      g.addColorStop(0, 'rgba(22,22,22,0.85)');
      g.addColorStop(1, 'rgba(70,70,70,0)');
    } else {
      g.addColorStop(0, 'rgba(110,110,110,0.45)');
      g.addColorStop(1, 'rgba(190,190,190,0)');
    }
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    rCtx.fill();

    const gc = ctx.createRadialGradient(x, y, 8, x, y, Math.max(rx, ry));
    gc.addColorStop(0, isNight ? 'rgba(10,20,25,0.35)' : 'rgba(22,27,28,0.25)');
    gc.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gc;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scuff / rubber-like drag marks across center
  ctx.strokeStyle = isNight ? 'rgba(4,9,11,0.45)' : 'rgba(12,16,16,0.32)';
  for (let i = 0; i < 16; i++) {
    ctx.lineWidth = 2 + rng() * 7;
    ctx.beginPath();
    const x0 = 120 + rng() * (size - 240);
    const y0 = 120 + rng() * (size - 240);
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(
      x0 + (rng() - 0.5) * 180,
      y0 + (rng() - 0.5) * 180,
      x0 + (rng() - 0.5) * 260,
      y0 + (rng() - 0.5) * 260
    );
    ctx.stroke();
  }

  // Concrete slab expansion seams (4x4 grid)
  const step = size / 4;
  ctx.strokeStyle = isNight ? 'rgba(6,10,12,0.85)' : 'rgba(14,18,18,0.68)';
  ctx.lineWidth = 3;
  bCtx.strokeStyle = '#202020';
  bCtx.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    bCtx.beginPath(); bCtx.moveTo(p, 0); bCtx.lineTo(p, size); bCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, p); bCtx.lineTo(size, p); bCtx.stroke();
  }

  // Emerald perimeter run-off apron (signature git.gp palette)
  const pad = 64;
  ctx.strokeStyle = isNight ? '#0d5e48' : '#178962';
  ctx.lineWidth = 48;
  ctx.strokeRect(pad * 0.5, pad * 0.5, size - pad, size - pad);

  // FIA-style red/white safety curbing ticks around inner zone
  const curb = 78;
  const segCount = 16;
  const inner = size - curb * 2;
  const segLen = inner / segCount;
  for (let i = 0; i < segCount; i++) {
    const color = i % 2 === 0 ? '#f33919' : '#f4f2e8';
    ctx.fillStyle = color;
    const x = curb + i * segLen;
    ctx.fillRect(x, curb - 12, segLen, 12);
    ctx.fillRect(x, size - curb, segLen, 12);
    ctx.fillRect(curb - 12, x, 12, segLen);
    ctx.fillRect(size - curb, x, 12, segLen);
  }

  // Subtle center crosshair + stencil
  ctx.strokeStyle = isNight ? 'rgba(44,242,255,0.22)' : 'rgba(252,252,249,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(curb + 10, curb + 10, inner - 20, inner - 20);
  ctx.setLineDash([14, 14]);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 165, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.fillStyle = isNight ? 'rgba(210,255,71,0.26)' : 'rgba(252,252,249,0.24)';
  ctx.font = '700 44px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BAY 01 · SMASH.RM', size / 2, size - curb - 26);
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('DANGER · DEMOLITION ZONE', size / 2, curb + 44);
  ctx.restore();

  return {
    map: finalizeTexture(canvas, { srgb: true }),
    roughnessMap: finalizeTexture(rCanvas, { srgb: false }),
    bumpMap: finalizeTexture(bCanvas, { srgb: false }),
  };
}

export function createWallTexture(seedLabel = 'BAY 01', isNight = false) {
  const w = 1024;
  const h = 512;
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.scale(0.5, 0.5);
  const rng = createRng(hashString(seedLabel) + (isNight ? 9 : 1));

  // Architectural concrete upper + dark forest acoustic lower
  ctx.fillStyle = isNight ? '#152427' : '#d2d8d0';
  ctx.fillRect(0, 0, w, h);

  // Lower acoustic paneling (#0f3b33 inspired by git.gp ink-green)
  const splitY = 305;
  ctx.fillStyle = isNight ? '#0a2220' : '#0f3b33';
  ctx.fillRect(0, splitY, w, h - splitY);

  // Vertical acoustic slats
  for (let x = 0; x < w; x += 24) {
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.28)' : 'rgba(5,20,17,0.22)';
    ctx.fillRect(x, splitY, 4, h - splitY);
    ctx.fillStyle = isNight ? 'rgba(44,242,255,0.03)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x + 4, splitY, 2, h - splitY);
  }

  // Sand concrete pilasters & panel seams
  ctx.strokeStyle = isNight ? 'rgba(6,14,16,0.65)' : 'rgba(80,92,84,0.35)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= w; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, splitY);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 150);
  ctx.lineTo(w, 150);
  ctx.stroke();

  // Horizontal subtle speckle
  for (let i = 0; i < 550; i++) {
    const x = rng() * w;
    const y = rng() * splitY;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Safety stripe divider
  ctx.fillStyle = '#f33919';
  ctx.fillRect(0, splitY - 12, w, 12);
  ctx.fillStyle = '#d2ff47';
  for (let x = 0; x < w; x += 64) {
    ctx.fillRect(x, splitY - 12, 18, 12);
  }

  // Editorial wall stencil
  const cleanLabel = String(seedLabel || 'DEMO').toUpperCase().slice(0, 18);
  ctx.fillStyle = isNight ? 'rgba(235,250,248,0.62)' : 'rgba(9,41,34,0.52)';
  ctx.font = '700 46px "Anton", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SECTOR // ${cleanLabel}`, 44, 118);

  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = isNight ? 'rgba(44,242,255,0.75)' : 'rgba(9,41,34,0.55)';
  ctx.fillText('SMASH.RM · DEMOLITION LAB · EYE PROTECTION REQUIRED', 44, 185);

  // Subtle vertical red index bars like git.gp rear wing
  ctx.fillStyle = '#f33919';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(w - 110 + i * 24, 72, 12, 54);
  }

  return finalizeTexture(canvas, { srgb: true });
}

export function createSkylineWindowTexture(isNight = false) {
  const w = 1024;
  const h = 512;
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.scale(0.5, 0.5);
  const rng = createRng(isNight ? 8808 : 8801);

  // Horizon sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (isNight) {
    grad.addColorStop(0, '#07131c');
    grad.addColorStop(0.58, '#17233a');
    grad.addColorStop(0.84, '#4c324a');
    grad.addColorStop(1, '#092427');
  } else {
    grad.addColorStop(0, '#bcd1cc');
    grad.addColorStop(0.6, '#d9e3dc');
    grad.addColorStop(1, '#8fb4aa');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Distant emerald-glass towers inspired directly by git.gp commit skyline
  const count = 18;
  for (let i = 0; i < count; i++) {
    const bw = 46 + rng() * 58;
    const bx = i * 58 - 10 + (rng() - 0.5) * 14;
    const bh = 160 + rng() * 290;
    const by = h - bh;

    ctx.fillStyle = isNight ? '#09232a' : (i % 3 === 0 ? '#1b6d55' : '#2f8268');
    ctx.fillRect(bx, by, bw, bh);

    // Concrete structural fin
    ctx.fillStyle = isNight ? '#1b353c' : '#b2bcad';
    ctx.fillRect(bx + 4, by, 5, bh);

    // Window grid
    const cols = Math.max(3, Math.floor((bw - 12) / 11));
    const rows = Math.floor((bh - 16) / 14);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = bx + 12 + c * 10;
        const wy = by + 10 + r * 14;
        if (isNight) {
          const lit = rng();
          if (lit > 0.72) ctx.fillStyle = '#ffe1a6';
          else if (lit > 0.56) ctx.fillStyle = '#57f2ff';
          else ctx.fillStyle = 'rgba(20,58,66,0.65)';
        } else {
          ctx.fillStyle = rng() > 0.45 ? 'rgba(210,242,230,0.42)' : 'rgba(12,52,42,0.38)';
        }
        ctx.fillRect(wx, wy, 7, 9);
      }
    }

    // Subtle cyan roof trim at night
    if (isNight) {
      ctx.fillStyle = rng() > 0.4 ? '#2cf2ff' : '#d2ff47';
      ctx.fillRect(bx, by, bw, 3);
    }
  }

  return finalizeTexture(canvas, { srgb: true });
}

export function createScreenTexture(variant = 0, seedText = 'PROD', cracked = false) {
  const w = 512;
  const h = 320;
  const { canvas, ctx } = makeCanvas(384, 240);
  ctx.scale(0.75, 0.75);
  const rng = createRng(variant * 101 + hashString(seedText));
  const tag = String(seedText || 'DEADLINE').toUpperCase().slice(0, 14);

  if (variant % 6 === 0) {
    // Error 500 deploy screen
    ctx.fillStyle = '#0c1f1d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f33919';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#fcfcf9';
    ctx.font = '700 22px "IBM Plex Mono", monospace';
    ctx.fillText('HTTP 500 · BUILD FAILED', 22, 31);
    ctx.fillStyle = '#d2ff47';
    ctx.font = '700 44px "Anton", sans-serif';
    ctx.fillText(`FATAL: ${tag}`, 24, 118);
    ctx.fillStyle = '#a8c2bc';
    ctx.font = '400 16px "IBM Plex Mono", monospace';
    const lines = [
      '> git push --force origin main',
      'ERR! Cannot read properties of null',
      'ERR! Retry 9/9 timed out (4201ms)',
      'Suggested fix: SMASH MONITOR NOW',
    ];
    lines.forEach((l, idx) => ctx.fillText(l, 24, 168 + idx * 30));
  } else if (variant % 6 === 1) {
    // KPI chart gone red
    ctx.fillStyle = '#f6f3e8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#092922';
    ctx.font = '700 24px "Instrument Sans", sans-serif';
    ctx.fillText(`Q4 REPORT · ${tag}`, 24, 42);
    ctx.strokeStyle = '#d6d4c8';
    ctx.lineWidth = 2;
    for (let y = 80; y < 270; y += 46) {
      ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(488, y); ctx.stroke();
    }
    ctx.strokeStyle = '#f33919';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(30, 100);
    for (let i = 1; i <= 9; i++) {
      ctx.lineTo(30 + i * 50, 95 + i * 19 + (rng() - 0.5) * 28);
    }
    ctx.stroke();
    ctx.fillStyle = '#f33919';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText('-98.4%', 340, 88);
  } else if (variant % 6 === 2) {
    // Neon matrix / retro terminal
    ctx.fillStyle = '#041413';
    ctx.fillRect(0, 0, w, h);
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    for (let y = 26; y < h; y += 22) {
      ctx.fillStyle = rng() > 0.78 ? '#d2ff47' : '#1fa87a';
      let line = '';
      for (let x = 0; x < 34; x++) line += rng() > 0.5 ? '1' : '0';
      ctx.fillText(line, 18, y);
    }
    ctx.fillStyle = 'rgba(4,20,19,0.78)';
    ctx.fillRect(72, 110, 368, 92);
    ctx.strokeStyle = '#d2ff47';
    ctx.lineWidth = 3;
    ctx.strokeRect(72, 110, 368, 92);
    ctx.fillStyle = '#d2ff47';
    ctx.font = '700 34px "Anton", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DELETE ${tag}?`, w / 2, 168);
  } else if (variant % 6 === 3) {
    // Arcade game screen
    ctx.fillStyle = '#081421';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d2ff47';
    ctx.font = '700 38px "Anton", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SMASH GP · 1989', w / 2, 68);
    // Perspective grid floor
    ctx.strokeStyle = '#2cf2ff';
    ctx.lineWidth = 2;
    for (let x = -4; x <= 4; x++) {
      ctx.beginPath(); ctx.moveTo(w / 2 + x * 18, 160); ctx.lineTo(w / 2 + x * 92, 320); ctx.stroke();
    }
    for (let y = 170; y < 320; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.fillStyle = '#f33919';
    ctx.fillRect(w / 2 - 42, 200, 84, 34);
    ctx.fillStyle = '#fcfcf9';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText('INSERT COIN', w / 2, 128);
  } else if (variant % 6 === 4) {
    // Calendar full of meetings
    ctx.fillStyle = '#fcfcf9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#092922';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#d2ff47';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.fillText(`CALENDAR · ${tag}`, 16, 26);
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 5; r++) {
        ctx.fillStyle = rng() > 0.25 ? '#f33919' : '#178962';
        ctx.fillRect(16 + c * 96, 54 + r * 50, 88, 42);
        ctx.fillStyle = '#fcfcf9';
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillText('SYNC', 26 + c * 96, 78 + r * 50);
      }
    }
  } else {
    // Classic CRT test bars
    const colors = ['#f6f3e8', '#d2ff47', '#2cf2ff', '#178962', '#f33919', '#092922'];
    const bw = w / colors.length;
    colors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * bw, 0, bw + 1, h);
    });
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(0, h / 2 - 28, w, 56);
    ctx.fillStyle = '#fcfcf9';
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('NO SIGNAL', w / 2, h / 2 + 10);
  }

  // Scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);

  if (cracked) {
    drawCrackOverlay(ctx, w, h, w * (0.35 + rng() * 0.3), h * (0.35 + rng() * 0.3), rng);
  }

  return finalizeTexture(canvas, { srgb: true });
}

function drawCrackOverlay(ctx, w, h, cx, cy, rng) {
  ctx.save();
  // Dark shattered impact core
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
  g.addColorStop(0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.4, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();

  const rays = 14;
  for (let i = 0; i < rays; i++) {
    let ang = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    let x = cx;
    let y = cy;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(210,255,250,0.72)';
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      const dist = 24 + rng() * 38;
      ang += (rng() - 0.5) * 0.4;
      x += Math.cos(ang) * dist;
      y += Math.sin(ang) * dist;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function createCrackTexture() {
  const size = 512;
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.scale(0.5, 0.5);
  const rng = createRng(7711);
  ctx.clearRect(0, 0, size, size);
  drawCrackOverlay(ctx, size, size, size * 0.5, size * 0.5, rng);
  // Concentric spiderweb rings
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  for (const r of [36, 78, 128, 185]) {
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += Math.PI / 7) {
      const rr = r + (rng() - 0.5) * 14;
      const px = size / 2 + Math.cos(a) * rr;
      const py = size / 2 + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  return finalizeTexture(canvas, { srgb: true });
}

export function createWoodTexture() {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const rng = createRng(3312);
  ctx.fillStyle = '#9c6e44';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const shade = Math.sin(y * 0.08 + rng() * 0.4) * 18;
    ctx.fillStyle = `rgb(${150 + shade},${106 + shade * 0.7},${64 + shade * 0.4})`;
    ctx.fillRect(0, y, size, 2);
  }
  ctx.strokeStyle = 'rgba(60,36,16,0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 64);
    ctx.lineTo(size, i * 64);
    ctx.stroke();
  }
  return finalizeTexture(canvas, { repeatX: 2, repeatY: 1, srgb: true });
}

export function createCeramicTexture(style = 0) {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const palettes = [
    ['#f6f3e8', '#178962', '#092922'],
    ['#f3ede0', '#f33919', '#2b1e16'],
    ['#e4f1ec', '#0f4c45', '#d2ff47'],
  ];
  const p = palettes[style % palettes.length];
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = p[1];
  ctx.fillRect(0, 48, size, 26);
  ctx.fillRect(0, 178, size, 22);
  ctx.fillStyle = p[2];
  for (let x = 0; x < size; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 16, 102);
    ctx.lineTo(x + 32, 128);
    ctx.lineTo(x + 16, 154);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(canvas, { srgb: true });
}

export function createPaperTexture(seedText = 'MEMO') {
  const w = 128;
  const h = 160;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#fcfcf9';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f33919';
  ctx.fillRect(14, 16, 62, 12);
  ctx.fillStyle = '#092922';
  ctx.font = '700 11px "IBM Plex Mono", monospace';
  ctx.fillText(String(seedText || 'URGENT').toUpperCase().slice(0, 10), 14, 46);
  ctx.fillStyle = '#8b9995';
  for (let y = 62; y < 142; y += 12) {
    ctx.fillRect(14, y, y % 24 === 0 ? 96 : 74, 4);
  }
  return finalizeTexture(canvas, { srgb: true });
}

export function createBatTexture() {
  const w = 512;
  const h = 256;
  const { canvas, ctx } = makeCanvas(w, h);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#eef2ef');
  grad.addColorStop(0.5, '#b4beb9');
  grad.addColorStop(1, '#dce2de');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Racing red band + SMASH.RM logo like git.gp rear wing
  ctx.fillStyle = '#092922';
  ctx.fillRect(120, 0, 260, h);
  ctx.fillStyle = '#f33919';
  ctx.fillRect(102, 0, 18, h);
  ctx.fillRect(380, 0, 18, h);
  ctx.fillStyle = '#d2ff47';
  ctx.fillRect(94, 0, 8, h);
  ctx.fillRect(398, 0, 8, h);

  ctx.fillStyle = '#fcfcf9';
  ctx.font = '700 44px "Anton", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('||| SMASH.RM |||', 250, h / 2);

  return finalizeTexture(canvas, { srgb: true });
}

export function createPosterTexture(seedText = 'MONDAY', variant = 0) {
  const w = 384;
  const h = 512;
  const { canvas, ctx } = makeCanvas(w, h);
  const label = String(seedText || 'STRESS').toUpperCase().slice(0, 14);
  ctx.fillStyle = variant % 2 === 0 ? '#f6f3e8' : '#092922';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = variant % 2 === 0 ? '#092922' : '#d2ff47';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = variant % 2 === 0 ? '#f33919' : '#d2ff47';
  ctx.beginPath();
  ctx.arc(w / 2, 165, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = variant % 2 === 0 ? '#092922' : '#fcfcf9';
  ctx.font = '700 54px "Anton", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BREAK', w / 2, 315);
  ctx.fillText('THIS.', w / 2, 372);

  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillStyle = variant % 2 === 0 ? '#178962' : '#d2ff47';
  ctx.fillText(`REF: ${label}`, w / 2, 434);

  return finalizeTexture(canvas, { srgb: true });
}

export function createChevronTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#092922';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d2ff47';
  ctx.lineWidth = 20;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(86, 22);
  ctx.lineTo(38, 64);
  ctx.lineTo(86, 106);
  ctx.stroke();
  return finalizeTexture(canvas, { srgb: true });
}

export function createMarqueeTexture() {
  const w = 512;
  const h = 128;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#092922';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f33919';
  ctx.fillRect(0, 0, 42, h);
  ctx.fillRect(w - 42, 0, 42, h);
  ctx.fillStyle = '#d2ff47';
  ctx.font = '700 66px "Anton", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SMASH GP', w / 2, h / 2 + 4);
  return finalizeTexture(canvas, { srgb: true });
}

export function createDustTexture() {
  const size = 64;
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(canvas, { srgb: true });
}

export function createFloorDecalTexture(type = 'scorch') {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const rng = createRng(type === 'scorch' ? 11 : type === 'water' ? 22 : 33);
  ctx.clearRect(0, 0, size, size);

  if (type === 'scorch') {
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    g.addColorStop(0, 'rgba(8,8,8,0.86)');
    g.addColorStop(0.5, 'rgba(24,18,14,0.52)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'water') {
    ctx.fillStyle = 'rgba(72,190,220,0.42)';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 68 + rng() * 44;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Crack + scattered fine glass dust
    ctx.strokeStyle = 'rgba(220,250,248,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(128 + Math.cos(a) * (40 + rng() * 75), 128 + Math.sin(a) * (40 + rng() * 75));
      ctx.stroke();
    }
  }
  return finalizeTexture(canvas, { srgb: true });
}

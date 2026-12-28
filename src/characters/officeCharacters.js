import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createStripedShirtTexture,
  createGraphicSweaterTexture,
} from '../engine/realOfficeTextures.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

export const CHAR_NAMES_KEY = 'smash_rm_char_names_v1';

export const CHARACTER_DEFS = [
  {
    id: 'char_1',
    defaultName: 'Ana',
    hintEs: 'Camisa rayas · Puerta',
    hintEn: 'Striped shirt · Door',
    dot: '#e6e4dd',
    skin: '#d9ac8a',
    hair: '#1f1916',
    hairStyle: 'ponytail',
    shirtType: 'striped',
    pants: '#2c3e52',
    seated: true,
    glasses: false,
    pos: [-3.65, 0, 2.0],
    yaw: -Math.PI / 2,
    propAction: 'phone',
  },
  {
    id: 'char_2',
    defaultName: 'Sofía',
    hintEs: 'Cabello rizado · Centro',
    hintEn: 'Curly hair · Center',
    dot: '#282a2e',
    skin: '#c79772',
    hair: '#181311',
    hairStyle: 'curly',
    shirtType: 'graphic',
    pants: '#23262b',
    seated: true,
    glasses: false,
    pos: [-3.65, 0, -0.35],
    yaw: -Math.PI / 2,
    propAction: 'typing',
  },
  {
    id: 'char_3',
    defaultName: 'Valeria',
    hintEs: 'Blusa coral · Ventana',
    hintEn: 'Coral top · Window',
    dot: '#d95338',
    skin: '#e0b898',
    hair: '#221a16',
    hairStyle: 'ponytail',
    shirtType: 'coral',
    pants: '#263447',
    seated: true,
    glasses: false,
    pos: [-3.65, 0, -2.15],
    yaw: -Math.PI / 2,
    propAction: 'typing',
  },
  {
    id: 'char_4',
    defaultName: 'Carlos',
    hintEs: 'Hoodie verde · Fondo',
    hintEn: 'Green hoodie · Back',
    dot: '#2f4536',
    skin: '#cfa17d',
    hair: '#1b1816',
    hairStyle: 'short',
    shirtType: 'hoodie_green',
    pants: '#344c6b',
    seated: false,
    glasses: true,
    pos: [-4.6, 0, -3.55],
    yaw: 0.55,
    propAction: 'standing',
  },
  {
    id: 'char_5',
    defaultName: 'Mateo',
    hintEs: 'Hoodie negro · MacBook',
    hintEn: 'Black hoodie · MacBook',
    dot: '#303338',
    skin: '#c89b78',
    hair: '#161412',
    hairStyle: 'short',
    shirtType: 'hoodie_dark',
    pants: '#2b2e33',
    seated: true,
    glasses: false,
    pos: [-1.45, 0, 1.45],
    yaw: Math.PI / 2,
    propAction: 'typing',
  },
];

const QUOTES_ES = [
  '¡NO HICE GIT PUSH!',
  '¡MIS CAMBIOS!',
  '¡CERO ERRORES EN GRAFANA!',
  '¡EL ALIEN NO!',
  '¡ME VOY A HOME OFFICE!',
  '¡LLAMEN A RRHH!',
  '¡ESO ESTABA EN PROD!',
  '¡ESQUIVADO!',
];
const QUOTES_EN = [
  'I DIDN\'T GIT PUSH!',
  'MY UNSAVED WORK!',
  'GRAFANA IS ALL RED!',
  'NOT THE ALIEN!',
  'GOING REMOTE TODAY!',
  'CALLING HR!',
  'THAT WAS ON PROD!',
  'DODGED!',
];

export function loadCharacterNames() {
  const out = {};
  CHARACTER_DEFS.forEach((c) => { out[c.id] = c.defaultName; });
  try {
    const saved = JSON.parse(localStorage.getItem(CHAR_NAMES_KEY) || '{}');
    for (const c of CHARACTER_DEFS) {
      if (typeof saved[c.id] === 'string' && saved[c.id].trim()) {
        out[c.id] = saved[c.id].trim().slice(0, 18);
      }
    }
  } catch {}
  return out;
}

export function saveCharacterNames(names) {
  try {
    localStorage.setItem(CHAR_NAMES_KEY, JSON.stringify(names));
  } catch {}
}

function makeNameSprite(nameText) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  drawNameCanvas(ctx, nameText, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.95, 0.225, 1);
  sprite.renderOrder = 10;
  return { sprite, canvas, ctx, tex };
}

function drawNameCanvas(ctx, text, w, h) {
  ctx.clearRect(0, 0, w, h);
  const label = String(text || 'Invitado').trim().slice(0, 18);
  ctx.font = '700 28px "Instrument Sans", system-ui, sans-serif';
  const tw = Math.min(w - 28, Math.max(108, ctx.measureText(label).width + 44));
  const x = (w - tw) / 2;
  const y = 12;
  const bh = 52;
  ctx.beginPath();
  ctx.roundRect(x, y, tw, bh, 26);
  ctx.fillStyle = 'rgba(1, 38, 36, 0.88)';
  ctx.fill();
  ctx.strokeStyle = '#d2ff47';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fcfcf9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, y + bh / 2 + 1);
}

function makeBubbleSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.38, 0.275, 1);
  sprite.visible = false;
  sprite.renderOrder = 11;
  return { sprite, canvas, ctx, tex };
}

function drawBubbleCanvas(ctx, text, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.font = '700 23px "IBM Plex Mono", ui-monospace, monospace';
  const tw = Math.min(w - 24, Math.max(150, ctx.measureText(text).width + 38));
  const x = (w - tw) / 2;
  const y = 10;
  const bh = 54;
  ctx.beginPath();
  ctx.roundRect(x, y, tw, bh, 14);
  ctx.fillStyle = '#fcfcf9';
  ctx.fill();
  ctx.strokeStyle = '#092922';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Small speech tail
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + bh - 1);
  ctx.lineTo(w / 2, y + bh + 12);
  ctx.lineTo(w / 2 + 8, y + bh - 1);
  ctx.fillStyle = '#fcfcf9';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#092922';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, y + bh / 2 + 1);
}

function buildCharacterMesh(def, textures) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: def.skin, roughness: 0.62, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: def.hair, roughness: 0.78, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: def.pants, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.65 });
  const darkShoeMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#191421', roughness: 0.15 });

  let shirtMat;
  if (def.shirtType === 'striped') {
    shirtMat = new THREE.MeshStandardMaterial({ map: textures.striped, roughness: 0.84 });
  } else if (def.shirtType === 'graphic') {
    shirtMat = new THREE.MeshStandardMaterial({ map: textures.graphic, roughness: 0.82 });
  } else if (def.shirtType === 'coral') {
    shirtMat = new THREE.MeshStandardMaterial({ color: '#d8553a', roughness: 0.82 });
  } else if (def.shirtType === 'hoodie_green') {
    shirtMat = new THREE.MeshStandardMaterial({ color: '#2b3e31', roughness: 0.88 });
  } else {
    shirtMat = new THREE.MeshStandardMaterial({ color: '#2c2f34', roughness: 0.86 });
  }

  const hipY = def.seated ? 0.56 : 0.86;

  // Pelvis & legs
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), pantsMat);
  pelvis.position.set(0, hipY, 0);
  bodyPivot.add(pelvis);

  for (const side of [-1, 1]) {
    const legX = side * 0.095;
    if (def.seated) {
      // Thigh forward, shin down to floor
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.36, 10), pantsMat);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(legX, hipY - 0.01, -0.18);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.44, 10), pantsMat);
      shin.position.set(legX, 0.26, -0.34);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), def.shirtType === 'striped' ? shoeMat : darkShoeMat);
      shoe.position.set(legX, 0.04, -0.4);
      bodyPivot.add(thigh, shin, shoe);
    } else {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.052, 0.78, 10), pantsMat);
      leg.position.set(legX, 0.44, 0);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
      shoe.position.set(legX, 0.04, -0.04);
      bodyPivot.add(leg, shoe);
    }
  }

  // Torso & shoulders (rounded realistic silhouette)
  const torsoY = hipY + 0.32;
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.5, 0.22, 1, 0.061), shirtMat);
  torso.position.set(0, torsoY, 0);
  bodyPivot.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.08, 12), shirtMat);
  collar.position.set(0, torsoY + 0.27, 0);
  bodyPivot.add(collar);

  if (def.shirtType.startsWith('hoodie')) {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), shirtMat);
    hood.scale.set(1.2, 0.8, 0.75);
    hood.position.set(0, torsoY + 0.23, 0.11);
    bodyPivot.add(hood);
  }

  // Shoulders + articulated arms
  const armPivots = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), shirtMat);
    sh.position.set(side * 0.21, torsoY + 0.19, 0);
    bodyPivot.add(sh);

    const piv = new THREE.Group();
    piv.position.set(side * 0.22, torsoY + 0.18, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.28, 10), shirtMat);
    upper.position.set(0, -0.14, 0);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.26, 10), def.shirtType === 'striped' || def.shirtType === 'coral' ? skinMat : shirtMat);
    fore.position.set(0, -0.28, -0.11);
    fore.rotation.x = Math.PI * 0.42;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 5), skinMat);
    hand.position.set(0, -0.31, -0.24);
    piv.add(upper, fore, hand);

    if (def.propAction === 'standing') {
      piv.rotation.x = 0.08;
      piv.rotation.z = side * -0.06;
    } else if (def.propAction === 'phone') {
      piv.rotation.x = -0.58;
      piv.rotation.y = side * -0.26;
    } else {
      piv.rotation.x = -0.35;
      piv.rotation.y = side * -0.14;
    }
    bodyPivot.add(piv);
    armPivots.push(piv);
  }

  // Tiny phone held by Ana (Frame 1)
  if (def.propAction === 'phone') {
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.012, 0.13),
      new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.2, metalness: 0.7 })
    );
    phone.position.set(0, torsoY + 0.06, -0.36);
    phone.rotation.x = 0.35;
    bodyPivot.add(phone);
  }

  // Neck + sculpted head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.11, 10), skinMat);
  neck.position.set(0, torsoY + 0.32, 0);
  bodyPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, torsoY + 0.46, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  headPivot.add(head);

  // Subtle nose + ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.042, 6), skinMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.005, -0.125);
  headPivot.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), skinMat);
    ear.position.set(sx * 0.118, 0, 0.01);
    headPivot.add(ear);
  }

  // Eyes
  for (const sx of [-0.042, 0.042]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 5), eyeMat);
    eye.position.set(sx, 0.015, -0.113);
    eye.scale.y = 1.2;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.005, 5, 4), shoeMat);
    glint.position.set(sx - 0.003, 0.022, -0.128);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.009), hairMat);
    brow.position.set(sx, 0.044, -0.11);
    brow.rotation.y = sx * -8;
    brow.rotation.z = sx * 2.3;
    headPivot.add(eye, glint, brow);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.004, 4, 9, 1.65), eyeMat);
  smile.position.set(0, -0.022, -0.117);
  smile.rotation.z = -Math.PI / 2 - 0.825;
  headPivot.add(smile);

  // Glasses for Carlos (Frame 9)
  if (def.glasses) {
    const gMat = new THREE.MeshStandardMaterial({ color: '#14171a', metalness: 0.48 });
    for (const sx of [-0.042, 0.042]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 4, 12), gMat);
      rim.position.set(sx, 0.02, -0.124);
      headPivot.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.006, 0.006), gMat);
    bridge.position.set(0, 0.024, -0.125);
    headPivot.add(bridge);
  }

  // Detailed hairstyles matching IMG_8865.MOV
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.136, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  cap.position.set(0, 0.022, 0.012);
  cap.rotation.x = 0.43;
  headPivot.add(cap);

  if (def.hairStyle === 'ponytail') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), hairMat);
    bun.position.set(0, 0.02, 0.14);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.024, 0.2, 8), hairMat);
    tail.position.set(0, -0.06, 0.17);
    tail.rotation.x = -0.3;
    headPivot.add(bun, tail);
  } else if (def.hairStyle === 'curly') {
    // Rich voluminous curly hair clusters (Sofía in Frames 1, 11, 12)
    const curlCoords = [
      [-0.12, 0.02, 0.06], [0.12, 0.02, 0.06],
      [-0.13, -0.06, 0.05], [0.13, -0.06, 0.05],
      [-0.11, -0.14, 0.07], [0.11, -0.14, 0.07],
      [0, 0.09, 0.06], [-0.08, 0.11, 0.03], [0.08, 0.11, 0.03],
      [0, -0.04, 0.13], [-0.07, -0.12, 0.11], [0.07, -0.12, 0.11],
      [0, -0.18, 0.09],
    ];
    const curlGeo = new THREE.SphereGeometry(0.068, 8, 5);
    for (const [cx, cy, cz] of curlCoords) {
      const puff = new THREE.Mesh(curlGeo, hairMat);
      puff.position.set(cx, cy, cz);
      headPivot.add(puff);
    }
  } else {
    // Short neat back hair
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.14, 0.08, 1, 0.04), hairMat);
    back.position.set(0, 0.0, 0.095);
    headPivot.add(back);
  }

  if (def.shirtType === 'hoodie_dark') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.153, 0.014, 6, 14, Math.PI), darkShoeMat);
    band.position.y = 0.013;
    headPivot.add(band);
    const accent = new THREE.MeshStandardMaterial({ color: '#56e1bd', roughness: 0.25, metalness: 0.35 });
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.052, 14), darkShoeMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.143, 0, 0);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 4, 14), accent);
      stripe.position.set(side * 0.17, 0, 0);
      stripe.rotation.y = Math.PI / 2;
      headPivot.add(cup, stripe);
    }
  }

  // Merge static sub-meshes per animated pivot (keeps breathing, head-turn, typing & panic intact)
  mergeGroupMeshes(bodyPivot, { recursive: false });
  mergeGroupMeshes(headPivot, { recursive: false });
  for (const piv of armPivots) {
    mergeGroupMeshes(piv, { recursive: false });
  }

  // Only core torso/legs cast shadows (cuts ~120 character shadow draws down to ~10)
  for (const c of bodyPivot.children) {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = false;
    }
  }

  const labelY = def.seated ? 1.56 : 1.94;
  return { root, bodyPivot, headPivot, armPivots, labelY };
}

export function createOfficeCharacters(scene) {
  const container = new THREE.Group();
  container.visible = false;
  scene.add(container);

  const textures = {
    striped: createStripedShirtTexture(),
    graphic: createGraphicSweaterTexture(),
  };

  let names = loadCharacterNames();
  const actors = CHARACTER_DEFS.map((def) => {
    const built = buildCharacterMesh(def, textures);
    built.root.position.set(def.pos[0], def.pos[1], def.pos[2]);
    built.root.rotation.y = def.yaw;
    container.add(built.root);

    const badge = makeNameSprite(names[def.id]);
    badge.sprite.position.set(0, built.labelY, 0);
    built.root.add(badge.sprite);

    const bubble = makeBubbleSprite();
    bubble.sprite.position.set(0, built.labelY + 0.42, 0);
    built.root.add(bubble.sprite);

    return {
      def,
      ...built,
      badge,
      bubble,
      baseYaw: def.yaw,
      basePos: new THREE.Vector3(def.pos[0], def.pos[1], def.pos[2]),
      panicTimer: 0,
      bubbleTimer: 0,
      dodgeOffset: 0,
      phase: Math.random() * Math.PI * 2,
    };
  });

  function setVisible(v) {
    container.visible = Boolean(v);
  }

  function updateNames(nextNames) {
    names = { ...names, ...nextNames };
    for (const a of actors) {
      drawNameCanvas(a.badge.ctx, names[a.def.id] || a.def.defaultName, a.badge.canvas.width, a.badge.canvas.height);
      a.badge.tex.needsUpdate = true;
    }
  }

  function triggerReaction(worldPos, lang = 'es', forcedQuote = null, radius = 4.6) {
    if (!container.visible) return;
    const pool = lang === 'en' ? QUOTES_EN : QUOTES_ES;
    for (const a of actors) {
      const dist = a.root.position.distanceTo(worldPos);
      // One bubble per actor for a chain reaction, even if many props break.
      if (dist <= radius && (forcedQuote || a.bubbleTimer < 2.15)) {
        a.panicTimer = 2.4;
        a.bubbleTimer = 2.6;
        const txt = forcedQuote || pool[Math.floor(Math.random() * pool.length)];
        drawBubbleCanvas(a.bubble.ctx, txt, a.bubble.canvas.width, a.bubble.canvas.height);
        a.bubble.tex.needsUpdate = true;
        a.bubble.sprite.visible = true;
      }
    }
  }

  function checkSwingDodge(swingOrigin, lang = 'es') {
    if (!container.visible) return;
    const msg = lang === 'en' ? 'DODGED! GOING REMOTE!' : '¡ESQUIVADO! HOME OFFICE';
    for (const a of actors) {
      if (a.root.position.distanceTo(swingOrigin) < 2.15 && a.panicTimer < 0.8) {
        a.dodgeOffset = (Math.random() > 0.5 ? 1 : -1) * 0.42;
        triggerReaction(a.root.position, lang, msg, 1.8);
      }
    }
  }

  function update(dt, elapsed) {
    if (!container.visible) return;
    for (const a of actors) {
      if (a.bubbleTimer > 0) {
        a.bubbleTimer -= dt;
        if (a.bubbleTimer <= 0) a.bubble.sprite.visible = false;
      }

      if (a.panicTimer > 0) {
        a.panicTimer -= dt;
        // Startled arms up + slight swivel on chair
        const wave = Math.sin(elapsed * 18 + a.phase);
        a.armPivots[0].rotation.x = -2.45 + wave * 0.25;
        a.armPivots[1].rotation.x = -2.45 - wave * 0.25;
        a.headPivot.rotation.y = Math.sin(elapsed * 9 + a.phase) * 0.28;
        a.root.rotation.y = a.baseYaw + Math.sin(elapsed * 11 + a.phase) * 0.16;
        a.bodyPivot.position.y = Math.abs(Math.sin(elapsed * 12 + a.phase)) * 0.05;
      } else {
        // Calm idle office motion (typing / glancing at screen / breathing)
        a.bodyPivot.position.y = Math.sin(elapsed * 2.1 + a.phase) * 0.008;
        a.headPivot.rotation.y = Math.sin(elapsed * 0.7 + a.phase) * 0.14;
        a.root.rotation.y += (a.baseYaw - a.root.rotation.y) * Math.min(1, dt * 5);
        if (a.def.propAction === 'typing') {
          a.armPivots[0].rotation.x = -0.35 + Math.sin(elapsed * 9 + a.phase) * 0.05;
          a.armPivots[1].rotation.x = -0.35 + Math.cos(elapsed * 10 + a.phase) * 0.05;
        } else if (a.def.propAction === 'phone') {
          a.armPivots[0].rotation.x = -0.58 + Math.sin(elapsed * 2.2) * 0.03;
          a.armPivots[1].rotation.x = -0.58;
        } else {
          a.armPivots[0].rotation.x = 0.08;
          a.armPivots[1].rotation.x = 0.08;
        }
      }

      // Smoothly return from dodge shift
      a.dodgeOffset *= Math.pow(0.08, dt);
      a.root.position.x = a.basePos.x + Math.cos(a.baseYaw) * a.dodgeOffset;
      a.root.position.z = a.basePos.z - Math.sin(a.baseYaw) * a.dodgeOffset;
    }
  }

  return {
    container,
    setVisible,
    updateNames,
    triggerReaction,
    checkSwingDodge,
    update,
    getActors: () => actors,
    getNames: () => ({ ...names }),
  };
}

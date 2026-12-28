import * as THREE from 'three';

export const CUSTOM_PERSONA_KEY = 'smash_rm_custom_persona_v1';
export const MAX_PERSONA_NAME = 20;

export function sanitizePersonaName(value, fallback = '') {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_PERSONA_NAME);
  return cleaned || fallback;
}

export function defaultPersona() {
  return {
    player: {
      name: '',
      photoDataUrl: null,
    },
    stressPerson: {
      enabled: false,
      name: '',
      photoDataUrl: null,
    },
  };
}

export function normalizePersona(raw) {
  const base = defaultPersona();
  if (!raw || typeof raw !== 'object') return base;
  const p = raw.player && typeof raw.player === 'object' ? raw.player : {};
  const s = raw.stressPerson && typeof raw.stressPerson === 'object' ? raw.stressPerson : {};
  const validImg = (v) => (typeof v === 'string' && v.startsWith('data:image/') && v.length < 400000 ? v : null);
  return {
    player: {
      name: sanitizePersonaName(p.name, ''),
      photoDataUrl: validImg(p.photoDataUrl),
    },
    stressPerson: {
      enabled: Boolean(s.enabled),
      name: sanitizePersonaName(s.name, ''),
      photoDataUrl: validImg(s.photoDataUrl),
    },
  };
}

export function loadCustomPersona() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_PERSONA_KEY) || 'null');
    return normalizePersona(raw);
  } catch {
    return defaultPersona();
  }
}

export function saveCustomPersona(persona) {
  const normalized = normalizePersona(persona);
  try {
    localStorage.setItem(CUSTOM_PERSONA_KEY, JSON.stringify(normalized));
  } catch {}
  return normalized;
}

export function isStressPersonActive(persona) {
  const s = persona?.stressPerson;
  return Boolean(s && s.enabled && (s.name || s.photoDataUrl));
}

export function getStressPersonLabel(persona, lang = 'es') {
  if (isStressPersonActive(persona) && persona.stressPerson.name) {
    return persona.stressPerson.name;
  }
  return lang === 'en' ? 'THE BOSS' : 'EL JEFE';
}

/**
 * Center-crops and compresses an uploaded image File into a 256x256 JPEG data URL.
 */
export function processPhotoFile(file, size = 256) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('not_an_image'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) * 0.5;
        const sy = (img.height - minSide) * 0.5;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function drawFallbackFace(ctx, size, label, accent) {
  ctx.fillStyle = '#092922';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, size - 16, size - 16);
  const initials = (label || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';
  ctx.fillStyle = accent;
  ctx.font = `800 ${Math.round(size * 0.42)}px "Anton", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, size * 0.5, size * 0.52);
}

/**
 * Builds a Three.js CanvasTexture showing either the uploaded photo or a crisp monogram badge.
 */
export function createFaceTexture(photoDataUrl, label = '?', accent = '#d2ff47') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFallbackFace(ctx, size, label, accent);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  if (photoDataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      // Subtle frame so it pops cleanly in 3D lighting
      ctx.strokeStyle = accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, size - 8, size - 8);
      tex.needsUpdate = true;
    };
    img.src = photoDataUrl;
  }
  return tex;
}

/**
 * Builds a floating 3D nameplate Sprite.
 */
export function createNameplateSprite(text, { bg = '#092922', border = '#d2ff47', color = '#fcfcf9' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 512, 112);
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;

  const r = 24;
  ctx.beginPath();
  ctx.moveTo(12 + r, 14);
  ctx.lineTo(500 - r, 14);
  ctx.quadraticCurveTo(500, 14, 500, 14 + r);
  ctx.lineTo(500, 98 - r);
  ctx.quadraticCurveTo(500, 98, 500 - r, 98);
  ctx.lineTo(12 + r, 98);
  ctx.quadraticCurveTo(12, 98, 12, 98 - r);
  ctx.lineTo(12, 14 + r);
  ctx.quadraticCurveTo(12, 14, 12 + r, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, MAX_PERSONA_NAME).toUpperCase(), 256, 57);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.45, 0.32, 1);
  return sprite;
}

/**
 * Builds a smashable 3D Stress Standee prop with the stress person's photo & name.
 * Compatible with createSimulation / createDestructionEngine props.
 */
export function createStressStandeeProp(stressPerson, { x = 0, z = -1.6, rotY = 0, id = 9901 } = {}) {
  const label = sanitizePersonaName(stressPerson?.name, 'MI ESTRÉS');
  const mesh = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({ color: '#1b2430', roughness: 0.5, metalness: 0.2 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#f33919', roughness: 0.4 });
  const faceTex = createFaceTexture(stressPerson?.photoDataUrl, label, '#f33919');
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex });

  // Base stand
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.42), frameMat);
  base.position.set(0, 0.04, 0);
  mesh.add(base);

  // Post
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.38, 0.08), frameMat);
  post.position.set(0, 0.72, -0.05);
  mesh.add(post);

  // Portrait board
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 0.07), accentMat);
  board.position.set(0, 1.24, 0);
  mesh.add(board);

  // Front & back photo face
  const facePlaneGeo = new THREE.PlaneGeometry(0.74, 0.74);
  const frontFace = new THREE.Mesh(facePlaneGeo, faceMat);
  frontFace.position.set(0, 1.28, 0.04);
  mesh.add(frontFace);

  const backFace = new THREE.Mesh(facePlaneGeo, faceMat);
  backFace.position.set(0, 1.28, -0.04);
  backFace.rotation.y = Math.PI;
  mesh.add(backFace);

  // Floating nameplate above standee
  const plate = createNameplateSprite(label, { bg: '#f33919', border: '#d2ff47', color: '#fcfcf9' });
  plate.position.set(0, 1.98, 0);
  plate.scale.set(1.25, 0.28, 1);
  mesh.add(plate);

  mesh.position.set(x, 0, z);
  mesh.rotation.y = rotY;

  const prop = {
    id,
    type: 'stress_standee',
    nameEs: `Objetivo: ${label}`,
    nameEn: `Target: ${label}`,
    material: 'wood',
    value: 750,
    maxHp: 55,
    hp: 55,
    mass: 1.4,
    halfExtents: new THREE.Vector3(0.45, 0.92, 0.24),
    supportTopY: 0,
    liftable: true,
    hanging: false,
    wallMounted: false,
    explosive: false,
    destroyed: false,
    hissing: false,
    hissTimer: 0,
    grounded: true,
    supportedBy: null,
    position: new THREE.Vector3(x, 0, z),
    rotation: new THREE.Euler(0, rotY, 0),
    velocity: new THREE.Vector3(),
    angVelocity: new THREE.Vector3(),
    heldBy: null,
    mesh,
    extraDebris: 'paper',
    updateVisualDamage(ratio) {
      if (ratio < 0.7) {
        board.rotation.z = (1 - ratio) * 0.14;
      }
    },
    getStateLabel() {
      if (this.destroyed) return 'destroyed';
      return this.hp < this.maxHp ? 'damaged' : 'intact';
    },
  };

  return prop;
}

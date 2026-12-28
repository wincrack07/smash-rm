import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';
import { OPERATORS } from '../multiplayer/protocol.js';

const kits = new Map();

// Armor is cosmetic. Every rig uses the same skeleton and collision volume.
// Merge each kit once, then share geometry and materials across replicas.
function buildKit({ id, color }) {
  const root = new THREE.Group();
  root.name = 'kit';
  const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.21 });
  const carbon = new THREE.MeshStandardMaterial({ color: '#16222c', roughness: 0.42, metalness: 0.26 });
  const face = new THREE.MeshStandardMaterial({ color: '#0a1420', roughness: 0.18, metalness: 0.45 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#9aacb8', roughness: 0.26, metalness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const white = new THREE.MeshBasicMaterial({ color: '#f0ffff', toneMapped: false });
  function add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    root.add(m);
    return m;
  }
  const box = (w, h, d, r, ...args) => add(r <= 0.009
    ? new THREE.BoxGeometry(w, h, d)
    : new RoundedBoxGeometry(w, h, d, 1, r), ...args);
  const disc = (r, depth, ...args) => add(new THREE.CylinderGeometry(r, r, depth, 16), ...args);
  const fin = (r, height, ...args) => add(new THREE.ConeGeometry(r, height, 4), ...args);
  const half = Math.PI / 2;
  const sides = [-1, 1];
  const h = 1.60;
  // Jointed shoulder shells, chest plate, respirator collar and back battery.
  box(0.49, 0.29, 0.31, 0.055, carbon, 0, 1.20, 0);
  box(0.33, 0.16, 0.055, 0.025, shell, 0, 1.205, -0.155);
  box(0.21, 0.076, 0.025, 0.009, face, 0, 1.205, -0.189);
  box(0.14, 0.021, 0.01, 0.004, glow, 0, 1.205, -0.204);
  box(0.34, 0.41, 0.14, 0.036, carbon, 0, 1.09, 0.19);
  box(0.27, 0.16, 0.04, 0.02, shell, 0, 1.15, 0.26);
  disc(0.192, 0.082, carbon, 0, 1.365, 0);
  for (const side of sides) {
    box(0.17, 0.155, 0.26, 0.044, shell, side * 0.288, 1.295, 0, 0, 0, -side * 0.24);
    box(0.098, 0.032, 0.016, 0.005, carbon, side * 0.286, 1.30, -0.125, 0, 0, -side * 0.24);
    box(0.057, 0.24, 0.06, 0.016, carbon, side * 0.17, 1.245, -0.146, 0, 0, side * 0.25);
    box(0.023, 0.22, 0.01, 0.002, glow, side * 0.094, 1.13, 0.285);
  }

  // All operators face -Z. Their helmets, sensors and crests identify them at distance.
  box(0.45, 0.438, 0.437, 0.16, shell, 0, h, 0);
  box(0.425, 0.236, 0.166, 0.072, face, 0, h - 0.009, -0.153);
  box(0.315, 0.074, 0.18, 0.03, carbon, 0, h - 0.142, -0.115);
  for (const side of sides) {
    disc(0.094, 0.05, carbon, side * 0.224, h - 0.005, 0, 0, 0, half);
    disc(0.061, 0.022, shell, side * 0.254, h - 0.005, 0, 0, 0, half);
    disc(0.028, 0.026, glow, side * 0.257, h - 0.005, 0, 0, 0, half);
    box(0.055, 0.013, 0.014, 0.004, chrome, side * 0.107, h - 0.144, -0.206);
  }
  if (id === 'volt') {
    // Construction visor with three raised hard-hat ribs and a striped brim.
    box(0.508, 0.047, 0.36, 0.021, shell, 0, h + 0.104, -0.09, -0.08);
    for (const x of [-0.084, 0, 0.084]) box(0.04, 0.09, 0.295, 0.02, shell, x, h + 0.19, -0.01);
    for (let i = -2; i < 3; i++) box(0.035, 0.042, 0.009, 0.003, carbon, i * 0.071, h + 0.094, -0.27, 0, 0, -0.52);
    for (const side of sides) box(0.118, 0.035, 0.02, 0.01, glow, side * 0.085, h, -0.236, 0, 0, side * 0.16);
  } else if (id === 'glitch') {
    // Long swept antennae and a scanning monocular display.
    for (const side of sides) {
      box(0.05, 0.282, 0.083, 0.018, carbon, side * 0.232, h + 0.144, 0.071, 0.64, 0, -side * 0.18);
      box(0.024, 0.19, 0.012, 0.005, glow, side * 0.247, h + 0.20, 0.048, 0.64, 0, -side * 0.18);
    }
    box(0.356, 0.026, 0.014, 0.006, glow, 0, h, -0.236);
    disc(0.077, 0.02, glow, -0.034, h, -0.245, half);
    disc(0.054, 0.022, carbon, -0.034, h, -0.258, half);
    disc(0.031, 0.024, white, -0.034, h, -0.27, half);
  } else if (id === 'blaze') {
    for (let i = -2; i < 3; i++) {
      fin(0.083, 0.245 - Math.abs(i) * 0.04, i === 0 ? glow : shell, 0, h + 0.265 - Math.abs(i) * 0.022, i * 0.083, 0.35 + i * 0.34, 0.8);
    }
    for (const side of sides) {
      box(0.15, 0.042, 0.017, 0.006, glow, side * 0.088, h, -0.235, 0, 0, side * 0.37);
      box(0.034, 0.206, 0.092, 0.012, carbon, side * 0.112, h + 0.143, 0.101, 1.0);
    }
    for (const x of [-0.04, 0, 0.04]) box(0.018, 0.076, 0.032, 0.006, chrome, x, h - 0.105, -0.222);
  } else if (id === 'luna') {
    for (const side of sides) {
      fin(0.129, 0.25, shell, side * 0.163, h + 0.225, 0, 0, Math.PI / 4, -side * 0.19);
      fin(0.075, 0.16, carbon, side * 0.166, h + 0.219, -0.071, 0, Math.PI / 4, -side * 0.19);
      box(0.046, 0.104, 0.019, 0.019, glow, side * 0.087, h + 0.01, -0.238);
      for (const d of [-1, 1]) box(0.064, 0.008, 0.013, 0.004, white, side * 0.158, h - 0.063 + d * 0.016, -0.228, 0, 0, side * d * 0.25);
    }
    box(0.03, 0.03, 0.02, 0.004, white, 0, h - 0.04, -0.237, 0, 0, 0.78);
  } else if (id === 'echo') {
    // Twin radio probes and round goggles.
    for (const side of sides) {
      disc(0.014, 0.22, carbon, side * 0.13, h + 0.25, 0, 0, 0, -side * 0.37);
      add(new THREE.SphereGeometry(0.05, 10, 8), glow, side * 0.17, h + 0.355, 0);
      disc(0.094, 0.062, carbon, side * 0.102, h, -0.225, half);
      disc(0.075, 0.028, glow, side * 0.102, h, -0.255, half);
      disc(0.048, 0.025, face, side * 0.102, h, -0.26, half);
      disc(0.017, 0.025, white, side * 0.102 - 0.011, h + 0.019, -0.269, half);
    }
  } else {
    for (const side of sides) {
      for (let i = 0; i < 3; i++) {
        fin(0.076, 0.196, i === 1 ? glow : shell, side * (0.246 + i * 0.008), h + 0.198 - i * 0.097, 0.051, 0.5, 0.1, -side * (0.74 + i * 0.31));
      }
      for (const d of [-1, 1]) box(0.115, 0.028, 0.018, 0.007, glow, side * 0.092, h, -0.239, 0, 0, d * 0.78);
    }
    box(0.142, 0.025, 0.38, 0.01, carbon, 0, h + 0.216, 0);
  }
  mergeGroupMeshes(root);
  // Preserve visor reflections when Auto simplifies the room lighting.
  root.traverse(mesh => {
    if (mesh.isMesh) mesh.userData.fullLighting = true;
  });
  return root;
}

export function equipOperator(rig, id) {
  if (rig.userData.operator === id) return;
  rig.userData.operator = id;
  const old = rig.getObjectByName('kit');
  if (old) rig.remove(old);
  const op = OPERATORS.find((entry) => entry.id === id);
  rig.getObjectByName('stock').visible = !op;
  if (!op) return;
  if (!kits.has(id)) kits.set(id, buildKit(op));
  rig.add(kits.get(id).clone());
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createBatTexture } from '../engine/textures.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

import { equipOperator } from '../characters/operators.js';
import { WEAPON_SPECS } from './specs.js';

// A compact articulated gauntlet for the first-person view. It shares the
// weapon pivot, so the fingers remain wrapped around the shaft mid-swing.
function buildGlove() {
  const hand = new THREE.Group();
  const carbon = new THREE.MeshStandardMaterial({ color: '#152531', roughness: 0.58 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#0b121b', roughness: 0.78 });
  const plate = new THREE.MeshStandardMaterial({ color: '#465563', roughness: 0.34, metalness: 0.65 });
  const trim = new THREE.MeshBasicMaterial({ color: '#d2ff47' });
  function pad(mat, x, y, z, w, h, d, bevel, tilt = 0) {
    const part = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, bevel), mat);
    part.position.set(x, y, z);
    part.rotation.z = tilt;
    hand.add(part);
    return part;
  }
  pad(rubber, 0.056, 0.174, -0.002, 0.131, 0.166, 0.14, 0.039, 0.08);
  pad(carbon, 0.125, 0.115, 0.042, 0.2, 0.148, 0.15, 0.032, -0.57);
  pad(plate, 0.141, 0.135, 0.119, 0.103, 0.084, 0.022, 0.01, -0.58);
  pad(trim, 0.148, 0.138, 0.131, 0.064, 0.012, 0.004, 0.002, -0.58);
  pad(rubber, 0.234, 0.048, 0.078, 0.12, 0.18, 0.19, 0.022, -0.57);
  pad(trim, 0.22, 0.057, 0.077, 0.014, 0.182, 0.195, 0.006, -0.57);
  pad(carbon, 0.31, -0.012, 0.123, 0.22, 0.19, 0.21, 0.032, -0.62);
  for (let i = 0; i < 4; i++) {
    const y = 0.113 + i * 0.038;
    pad(rubber, -0.028, y, 0.002, 0.075, 0.037, 0.092, 0.017);
    pad(plate, -0.029, y + 0.002, 0.045, 0.057, 0.029, 0.02, 0.008);
    pad(carbon, 0.023, y, 0.04, 0.053, 0.036, 0.037, 0.012);
  }
  pad(carbon, 0.031, 0.227, 0.07, 0.118, 0.055, 0.056, 0.021, -0.44);
  pad(plate, 0.013, 0.241, 0.092, 0.067, 0.039, 0.017, 0.007, -0.44);
  mergeGroupMeshes(hand);
  return { hand, trim };
}

function buildWeaponMesh(id, batTex, detailed = false) {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2424', roughness: 0.5, metalness: 0.65 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#f33919', roughness: 0.36, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d7e0dc', roughness: 0.18, metalness: 0.92 });
  const limeMat = new THREE.MeshStandardMaterial({
    color: '#d2ff47',
    emissive: '#9fd81b',
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });

  if (id === 'bat') {
    const batMat = new THREE.MeshStandardMaterial({ map: batTex, roughness: 0.28, metalness: 0.72 });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.34, 14), redMat);
    grip.position.y = 0.17;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.028, 14), darkMat);
    knob.position.y = 0.01;
    const taper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.022, 0.28, 18), chromeMat);
    taper.position.y = 0.48;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.042, 0.5, 24), batMat);
    barrel.position.y = 0.87;
    barrel.rotation.y = Math.PI - 0.14;
    if (detailed) {
      for (const [y, r, mat] of [
        [0.32, 0.027, darkMat],
        [0.35, 0.028, limeMat],
        [0.62, 0.045, darkMat],
        [1.12, 0.063, darkMat],
      ]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.021, 22), mat);
        collar.position.y = y;
        g.add(collar);
      }
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.061, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2), limeMat);
    cap.position.y = 1.12;
    g.add(knob, grip, taper, barrel, cap);
  } else if (id === 'sledge') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.08, 12), redMat);
    shaft.position.y = 0.54;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.031, 0.34, 12), darkMat);
    grip.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.36, 8), darkMat);
    head.rotation.z = Math.PI / 2;
    head.position.y = 1.04;
    const faceL = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.035, 8), chromeMat);
    faceL.rotation.z = Math.PI / 2;
    faceL.position.set(-0.18, 1.04, 0);
    const faceR = faceL.clone();
    faceR.position.x = 0.18;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.05, 8), limeMat);
    band.rotation.z = Math.PI / 2;
    band.position.y = 1.04;
    if (detailed) {
      for (const side of [-1, 1]) {
        for (const [x, r, w, mat] of [
          [0.139, 0.092, 0.018, chromeMat],
          [0.12, 0.091, 0.012, redMat],
          [0.05, 0.091, 0.008, limeMat],
        ]) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 8), mat);
          ring.position.set(x * side, 1.04, 0);
          ring.rotation.z = Math.PI / 2;
          g.add(ring);
        }
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.012, 6), darkMat);
        bolt.position.set(0.198 * side, 1.04, 0);
        bolt.rotation.z = Math.PI / 2;
        g.add(bolt);
      }
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.032, 0.13, 10), chromeMat);
      socket.position.y = 0.923;
      g.add(socket);
    }
    g.add(shaft, grip, head, faceL, faceR, band);
  } else if (id === 'crowbar') {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 6), redMat);
    bar.position.y = 0.43;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 20, Math.PI), redMat);
    hook.position.set(0.075, 0.86, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 4), chromeMat);
    tip.position.set(0, -0.02, 0);
    tip.rotation.x = Math.PI;
    const gripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 6), darkMat);
    gripBand.position.y = 0.22;
    if (detailed) {
      for (const y of [0.34, 0.37]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 8), limeMat);
        band.position.y = y;
        g.add(band);
      }
      const claw = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.084, 6), chromeMat);
      claw.position.set(0.145, 0.82, 0);
      claw.rotation.z = -0.12;
      g.add(claw);
    }
    g.add(bar, hook, tip, gripBand);
  } else {
    // In first person the launch cradle raises the ball above the HUD.
    const height = detailed ? 0.56 : 0.22;
    if (detailed) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.4, 16), darkMat);
      grip.position.y = 0.2;
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.056, 0.096, 16), chromeMat);
      socket.position.y = 0.384;
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.136, 0.038, 16), darkMat);
      lip.position.y = 0.44;
      const light = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.122, 0.015, 16), limeMat);
      light.position.y = 0.42;
      g.add(grip, socket, lip, light);
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), darkMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.018, 8, 22), limeMat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.012, 8, 22), redMat);
    ball.position.y = ring.position.y = ring2.position.y = height;
    ring2.rotation.x = Math.PI / 2;
    g.add(ball, ring, ring2);
  }
  mergeGroupMeshes(g);
  return g;
}

export function createWeaponSystem(scene, camera) {
  const batTex = createBatTexture();

  // First-person viewmodel rig attached to camera (scaled & angled so full weapon head stays visible)
  const viewRig = new THREE.Group();
  viewRig.position.set(0.42, -0.56, -0.78);
  viewRig.scale.setScalar(0.62);
  camera.add(viewRig);
  const { hand, trim } = buildGlove();
  viewRig.add(hand);

  const fpModels = {
    bat: buildWeaponMesh('bat', batTex, true),
    sledge: buildWeaponMesh('sledge', batTex, true),
    crowbar: buildWeaponMesh('crowbar', batTex, true),
    launcher: buildWeaponMesh('launcher', batTex, true),
  };
  Object.values(fpModels).forEach((m) => {
    m.visible = false;
    viewRig.add(m);
  });

  // Glowing swing trail arc in FP
  const trailMat = new THREE.MeshBasicMaterial({
    color: '#d2ff47',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailMesh = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 20, 1, -0.8, 1.8), trailMat);
  trailMesh.position.set(0, 0.04, -0.95);
  trailMesh.rotation.x = -0.35;
  camera.add(trailMesh);

  // Stylized 3D Demolition Operator Rig (visible in 3rd-person, wide chase & Photo Mode!)
  const playerRig = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: '#142624', roughness: 0.6, metalness: 0.25 });
  const vestMat = new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.5, metalness: 0.35 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#f33919', roughness: 0.22, metalness: 0.38 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#091817', roughness: 0.06, metalness: 0.94 });
  const limeAccent = new THREE.MeshStandardMaterial({ color: '#d2ff47', emissive: '#a4d91a', emissiveIntensity: 0.45 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.6, 0.26), vestMat);
  torso.position.y = 1.05;
  const shoulderGeo = new THREE.SphereGeometry(0.11, 12, 12);
  const shL = new THREE.Mesh(shoulderGeo, suitMat);
  shL.position.set(-0.27, 1.28, 0);
  const shR = shL.clone();
  shR.position.x = 0.27;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.06, 0.27), limeAccent);
  stripe.position.y = 1.15;
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.12), suitMat);
  backPack.position.set(0, 1.08, 0.17);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.74, 10), suitMat);
  legL.position.set(-0.13, 0.37, 0);
  const legR = legL.clone();
  legR.position.x = 0.13;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 20), helmetMat);
  head.position.y = 1.56;
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.11, 18, 1, false, Math.PI * 0.68, Math.PI * 0.64), visorMat);
  visor.position.set(0, 1.56, 0);
  // Sleek fitted racing stripe hugging helmet curvature
  const helmStripe = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.018, 8, 28, Math.PI * 0.92), limeAccent);
  helmStripe.position.set(0, 1.56, 0);
  helmStripe.rotation.y = Math.PI / 2;
  helmStripe.rotation.z = Math.PI * 0.04;
  const armPivot = new THREE.Group();
  armPivot.position.set(0.32, 1.24, -0.05);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.46, 10), suitMat);
  arm.position.set(0, -0.18, -0.08);
  arm.rotation.x = Math.PI * 0.3;
  armPivot.add(arm);

  const tpWeaponHolder = new THREE.Group();
  tpWeaponHolder.position.set(0.02, -0.22, -0.28);
  tpWeaponHolder.rotation.x = -Math.PI * 0.35;
  armPivot.add(tpWeaponHolder);

  const tpModels = {
    bat: buildWeaponMesh('bat', batTex),
    sledge: buildWeaponMesh('sledge', batTex),
    crowbar: buildWeaponMesh('crowbar', batTex),
    launcher: buildWeaponMesh('launcher', batTex),
  };
  Object.entries(tpModels).forEach(([id, m]) => {
    m.name = id;
    m.visible = false;
    tpWeaponHolder.add(m);
  });

  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.44, 10), suitMat);
  armL.position.set(-0.32, 1.06, -0.04);
  armL.rotation.x = 0.2;

  // Named pivots let other operators reuse these geometries and weapon models.
  head.name = 'helmet';
  stripe.name = 'stripe';
  helmStripe.name = 'helmStripe';
  legL.name = 'legL';
  legR.name = 'legR';
  armPivot.name = 'arm';
  tpWeaponHolder.name = 'weapons';
  const stock = new THREE.Group();
  stock.name = 'stock';
  stock.add(head, visor, helmStripe);
  playerRig.add(torso, shL, shR, backPack, stripe, legL, legR, stock, armPivot, armL);
  playerRig.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    part.userData.fullLighting = true;
  });
  scene.add(playerRig);

  let activeId = 'bat';
  let swingTimer = 0;
  let swingDuration = 0.26;
  let nextAttack = 0;
  let chargeStart = 0;
  let swingSide = 1;
  let charge = 0;
  let isCharging = false;

  // Trajectory arc dots for launcher preview
  const dotCount = 12;
  const arcDots = [];
  const dotGeo = new THREE.SphereGeometry(0.04, 8, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: '#d2ff47', transparent: true, opacity: 0.72 });
  for (let i = 0; i < dotCount; i++) {
    const d = new THREE.Mesh(dotGeo, dotMat);
    d.visible = false;
    scene.add(d);
    arcDots.push(d);
  }

  function setWeapon(id) {
    if (!WEAPON_SPECS[id]) return;
    activeId = id;
    for (const k of Object.keys(fpModels)) {
      fpModels[k].visible = k === id;
      tpModels[k].visible = k === id;
    }
  }
  setWeapon('bat');

  // The simulated frame step is capped. Timings for player input must keep
  // real time even when a device drops frames during a large explosion.
  const chargeAt = (now) => Math.min(1, (now - chargeStart) * 0.00145);
  function startCharge() {
    const now = performance.now();
    if (now < nextAttack || isCharging) return;
    chargeStart = now;
    isCharging = true;
  }

  function releaseAttack() {
    const now = performance.now();
    if (now < nextAttack) return null;
    const spec = WEAPON_SPECS[activeId];
    const chargedRatio = isCharging ? chargeAt(now) : 0;
    isCharging = false;
    charge = 0;
    swingSide *= -1;
    swingDuration = spec.cooldown * 0.85;
    swingTimer = swingDuration;
    nextAttack = now + spec.cooldown * 1000;
    trailMat.opacity = chargedRatio > 0.65 ? 0.9 : 0.48;
    trailMat.color.set(chargedRatio > 0.65 ? '#d2ff47' : '#fcfcf9');
    trailMesh.rotation.z = swingSide > 0 ? 0.15 : -0.15;
    return { spec, chargedRatio, isChargedCrit: chargedRatio >= 0.62 };
  }

  function cancelCharge() {
    isCharging = false;
    charge = 0;
  }

  function update(dt, elapsed, { playerPos, playerYaw, moveSpeed, showTP, furyActive, camDir, aspect = 1.6 }) {
    if (isCharging) charge = chargeAt(performance.now());
    if (swingTimer > 0) swingTimer = Math.max(0, swingTimer - dt);

    // Trail fade
    if (trailMat.opacity > 0) trailMat.opacity = Math.max(0, trailMat.opacity - dt * 4.5);

    // Portrait framing adjustment so weapon stays visible inside narrow phone frustums
    const xFactor = aspect < 1.1 ? Math.max(0.42, aspect / 1.1) : 1;
    const zExtra = (1 - xFactor) * 0.14;
    viewRig.scale.setScalar(aspect < 0.85 ? 0.52 : 0.62);

    // First-person viewmodel animation
    viewRig.visible = !showTP;
    trailMesh.visible = !showTP && trailMat.opacity > 0;
    const bob = Math.min(1, moveSpeed / 4.5);
    const bobX = Math.cos(elapsed * 8.5) * 0.015 * bob;
    const bobY = Math.abs(Math.sin(elapsed * 8.5)) * 0.018 * bob;

    if (swingTimer > 0) {
      const t = 1 - swingTimer / swingDuration;
      const slash = Math.sin(t * Math.PI);
      viewRig.position.set((0.42 - slash * 0.56 * (swingSide > 0 ? 1 : 0.72)) * xFactor, -0.46 - slash * 0.04, -0.72 - slash * 0.18 - zExtra);
      viewRig.rotation.set(-0.52 - slash * 0.78, slash * 1.25 * swingSide, 0.28 + slash * 0.95 * swingSide);
      armPivot.rotation.set(-0.6 - slash * 1.2, slash * 0.9 * swingSide, 0);
    } else if (isCharging) {
      const pull = charge;
      viewRig.position.set((0.48 + pull * 0.12) * xFactor, -0.5 + pull * 0.1, -0.72 + pull * 0.14 - zExtra);
      viewRig.rotation.set(-0.24 + pull * 0.35, -0.35 - pull * 0.4, -0.14 - pull * 0.28);
      armPivot.rotation.set(0.35 + pull * 0.5, -0.35 * pull, 0);
    } else {
      viewRig.position.set(0.46 * xFactor + bobX, -0.506 + bobY, -0.77 - zExtra);
      // Tilt the barrel away from the reticle in portrait, especially when
      // holding the wide hammer head in front of another player.
      viewRig.rotation.set(-0.34, -0.22, 0.26 * xFactor - 0.115 * (1 - xFactor));
      armPivot.rotation.set(Math.sin(elapsed * 8.5) * 0.12 * bob, 0, 0);
    }

    // Launcher dotted trajectory preview
    const showArc = activeId === 'launcher' && (isCharging || !showTP) && camDir;
    if (showArc && isCharging) {
      const start = playerPos.clone().addScaledVector(camDir, 0.7);
      start.y -= 0.08;
      const vel = camDir.clone().multiplyScalar(17.8 + charge * 4.5);
      vel.y += 2.2;
      for (let i = 0; i < dotCount; i++) {
        const t = (i + 1) * 0.065;
        arcDots[i].position.set(
          start.x + vel.x * t,
          Math.max(0.05, start.y + vel.y * t - 0.5 * 16.5 * t * t),
          start.z + vel.z * t
        );
        arcDots[i].visible = true;
      }
    } else {
      for (const d of arcDots) d.visible = false;
    }

    // Update 3rd-person operator rig
    playerRig.visible = showTP;
    playerRig.position.set(playerPos.x, 0, playerPos.z);
    playerRig.rotation.y = playerYaw;
    const stride = Math.sin(elapsed * 10) * 0.42 * bob;
    legL.rotation.x = stride;
    legR.rotation.x = -stride;
    stripe.material.emissiveIntensity = furyActive ? 1.8 : 0.35;
    helmStripe.material.emissiveIntensity = furyActive ? 1.8 : 0.35;
  }

  return {
    setWeapon,
    setPlayerColor(color, operator = null) {
      equipOperator(playerRig, operator);
      trim.color.set(color || '#d2ff47');
      helmetMat.color.set(color || '#f33919');
      limeAccent.color.set(color || '#d2ff47');
      limeAccent.emissive.set(color || '#a4d91a');
    },
    getActiveId: () => activeId,
    getSpec: () => WEAPON_SPECS[activeId],
    startCharge,
    releaseAttack,
    cancelCharge,
    reset() {
      cancelCharge();
      nextAttack = swingTimer = trailMat.opacity = 0;
    },
    getCharge: () => charge,
    isCharging: () => isCharging,
    update,
    playerRig,
    viewRig,
  };
}

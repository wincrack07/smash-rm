import * as THREE from 'three';
import { createFaceTexture, createNameplateSprite } from '../characters/customPersona.js';

function createVisionConeGeometry(range, halfAngleRad, segments = 14) {
  const positions = [0, 0.04, 0];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = -halfAngleRad + t * halfAngleRad * 2;
    positions.push(Math.sin(angle) * range, 0.04, Math.cos(angle) * range);
  }
  for (let i = 1; i <= segments; i++) {
    indices.push(0, i, i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBossMesh() {
  const root = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({ color: '#1b2430', roughness: 0.55, metalness: 0.15 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.7 });
  const tieMat = new THREE.MeshStandardMaterial({ color: '#f33919', roughness: 0.4, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e8bea2', roughness: 0.65 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#0b0f14', roughness: 0.18, metalness: 0.85 });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.14, 0.39, 0);
  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.14, 0.39, 0);
  root.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.3), suitMat);
  torso.position.set(0, 1.14, 0);
  root.add(torso);

  // Shirt & red tie
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.32), shirtMat);
  shirt.position.set(0, 1.24, 0.01);
  root.add(shirt);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.33), tieMat);
  tie.position.set(0, 1.18, 0.015);
  root.add(tie);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.15, 0.64, 0.16);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.37, 1.12, 0);
  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.37, 1.12, 0);
  root.add(leftArm, rightArm);

  // Head + shades
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), skinMat);
  head.position.set(0, 1.72, 0);
  root.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.36), suitMat);
  hair.position.set(0, 1.9, 0);
  root.add(hair);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.06), visorMat);
  shades.position.set(0, 1.74, 0.17);
  root.add(shades);

  // Alert beacon above head
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#d2ff47' });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), beaconMat);
  beacon.position.set(0, 2.25, 0);
  root.add(beacon);

  // Optional custom photo face plane + floating nameplate
  const facePlateMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), facePlateMat);
  facePlate.position.set(0, 1.72, 0.185);
  facePlate.visible = false;
  root.add(facePlate);

  root.userData = { leftLeg, rightLeg, leftArm, rightArm, beacon, beaconMat, shades, facePlate, facePlateMat, nameplate: null };
  return root;
}

function buildDroneMesh() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#10352d', roughness: 0.3, metalness: 0.7 });
  const ringMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#d2ff47' });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), bodyMat);
  body.position.y = 1.15;
  root.add(body);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 20), ringMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 1.15;
  root.add(ring);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), eyeMat);
  eye.position.set(0, 1.15, 0.24);
  root.add(eye);

  // Repair beam down to prop
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8', transparent: true, opacity: 0.42, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.05, 12, 1, true), beamMat);
  beam.position.y = 0.55;
  beam.visible = false;
  root.add(beam);

  root.userData = { ring, eyeMat, beam, beamMat };
  return root;
}

function buildCameraMesh() {
  const root = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.65 });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });

  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), housingMat);
  root.add(mount);

  const head = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.36), housingMat);
  body.position.z = 0.18;
  head.add(body);

  const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), ledMat);
  led.position.set(0, 0.04, 0.37);
  head.add(led);

  const coneMat = new THREE.MeshBasicMaterial({
    color: '#22c55e', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.6, 12, 1, true), coneMat);
  cone.rotation.x = -Math.PI * 0.5;
  cone.position.z = 2.45;
  head.add(cone);

  root.add(head);
  root.userData = { head, ledMat, cone, coneMat };
  return root;
}

export function createBossVisuals(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const bossMesh = buildBossMesh();
  bossMesh.visible = false;
  group.add(bossMesh);

  let coneMesh = null;
  let coneMat = null;
  let lastConeKey = '';

  const droneMeshes = new Map();
  const cameraMeshes = new Map();
  const propMarkers = new Map();

  function ensureBossCone(range, halfAngleRad) {
    const key = `${range.toFixed(2)}:${halfAngleRad.toFixed(3)}`;
    if (key === lastConeKey && coneMesh) return;
    if (coneMesh) {
      group.remove(coneMesh);
      coneMesh.geometry.dispose();
    }
    coneMat = new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    coneMesh = new THREE.Mesh(createVisionConeGeometry(range, halfAngleRad), coneMat);
    coneMesh.visible = false;
    group.add(coneMesh);
    lastConeKey = key;
  }

  function syncPropMarkers(props) {
    clearPropMarkers();
    if (!Array.isArray(props)) return;
    for (const p of props) {
      if (!p || p.destroyed || !p.modifier) continue;
      let color = null;
      if (p.modifier === 'priority') color = '#d2ff47';
      else if (p.modifier === 'trap') color = '#f33919';
      else if (p.modifier === 'armored') color = '#38bdf8';
      if (!color) continue;

      const r = Math.max(0.32, Math.min(1.1, Math.hypot(p.halfExtents?.x || 0.4, p.halfExtents?.z || 0.4)));
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.84, r, 20), mat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(p.position.x, 0.035, p.position.z);
      group.add(ring);
      propMarkers.set(p.id, { ring, prop: p });
    }
  }

  function clearPropMarkers() {
    for (const { ring } of propMarkers.values()) {
      group.remove(ring);
      ring.geometry.dispose();
      ring.material.dispose();
    }
    propMarkers.clear();
  }

  function syncCameras(cameras = []) {
    const seen = new Set();
    for (const cam of cameras) {
      seen.add(cam.id);
      let mesh = cameraMeshes.get(cam.id);
      if (!mesh) {
        mesh = buildCameraMesh();
        group.add(mesh);
        cameraMeshes.set(cam.id, mesh);
      }
      mesh.position.set(cam.position.x, cam.position.y, cam.position.z);
      const { head, ledMat, cone, coneMat: cMat } = mesh.userData;
      head.rotation.order = 'YXZ';
      head.rotation.y = cam.yaw;
      head.rotation.x = -(cam.pitch || -0.35);

      if (cam.disabled) {
        ledMat.color.set('#475569');
        cone.visible = false;
      } else {
        cone.visible = true;
        const alertColor = cam.detection > 0.45 ? '#f33919' : cam.detection > 0.05 ? '#f59e0b' : '#22c55e';
        ledMat.color.set(alertColor);
        cMat.color.set(alertColor);
        cMat.opacity = 0.14 + cam.detection * 0.25;
      }
    }
    for (const [id, mesh] of cameraMeshes) {
      if (!seen.has(id)) {
        group.remove(mesh);
        cameraMeshes.delete(id);
      }
    }
  }

  function update(elapsed, bossSnap, cameras = []) {
    // Boss visual + floor vision cone
    if (bossSnap && bossSnap.boss && bossSnap.boss.state !== 'absent') {
      const b = bossSnap.boss;
      bossMesh.visible = true;
      bossMesh.position.set(b.x, 0, b.z);
      bossMesh.rotation.y = b.facingRad || 0;

      const { leftLeg, rightLeg, leftArm, rightArm, beacon, beaconMat } = bossMesh.userData;
      const walkSwing = b.state === 'chasing' || b.state === 'scared' ? Math.sin(elapsed * 14) * 0.55 : Math.sin(elapsed * 7) * 0.28;
      leftLeg.rotation.x = walkSwing;
      rightLeg.rotation.x = -walkSwing;
      leftArm.rotation.x = -walkSwing * 0.8;
      rightArm.rotation.x = walkSwing * 0.8;
      beacon.rotation.y = elapsed * 3.5;

      const stateColor =
        b.state === 'chasing' ? '#f33919' :
        b.state === 'investigating' ? '#f59e0b' :
        b.state === 'scared' ? '#38bdf8' : '#d2ff47';
      beaconMat.color.set(stateColor);

      ensureBossCone(b.visionRange || 8.5, b.visionHalfAngleRad || 0.65);
      if (coneMesh && coneMat) {
        coneMesh.visible = b.state !== 'scared';
        coneMesh.position.set(b.x, 0, b.z);
        coneMesh.rotation.y = b.facingRad || 0;
        coneMat.color.set(stateColor);
        coneMat.opacity = b.state === 'chasing' ? 0.34 : b.state === 'investigating' ? 0.28 : 0.18;
      }
    } else {
      bossMesh.visible = false;
      if (coneMesh) coneMesh.visible = false;
    }

    // Repair Drones
    const drones = bossSnap?.repairDrones || [];
    const seenDrones = new Set();
    for (const d of drones) {
      seenDrones.add(d.id);
      let mesh = droneMeshes.get(d.id);
      if (!mesh) {
        mesh = buildDroneMesh();
        group.add(mesh);
        droneMeshes.set(d.id, mesh);
      }
      mesh.visible = true;
      mesh.position.set(d.x, Math.sin(elapsed * 5 + d.id) * 0.08, d.z);
      const { ring, eyeMat, beam } = mesh.userData;
      ring.rotation.z = elapsed * 6;
      beam.visible = d.state === 'repairing';
      eyeMat.color.set(d.state === 'stunned' ? '#f33919' : d.state === 'repairing' ? '#38bdf8' : '#d2ff47');
    }
    for (const [id, mesh] of droneMeshes) {
      if (!seenDrones.has(id)) {
        group.remove(mesh);
        droneMeshes.delete(id);
      }
    }

    // Security Cameras
    syncCameras(cameras);

    // Update prop markers visibility
    for (const { ring, prop } of propMarkers.values()) {
      ring.visible = !prop.destroyed;
      if (!prop.destroyed) {
        ring.position.set(prop.position.x, 0.035, prop.position.z);
        ring.material.opacity = 0.45 + Math.sin(elapsed * 4) * 0.22;
      }
    }
  }

  function setStressPerson(stressPerson, lang = 'es') {
    const { shades, facePlate, facePlateMat } = bossMesh.userData;
    if (bossMesh.userData.nameplate) {
      bossMesh.remove(bossMesh.userData.nameplate);
      bossMesh.userData.nameplate.material?.map?.dispose();
      bossMesh.userData.nameplate.material?.dispose();
      bossMesh.userData.nameplate = null;
    }
    const active = Boolean(stressPerson && stressPerson.enabled && (stressPerson.name || stressPerson.photoDataUrl));
    const label = active && stressPerson.name ? stressPerson.name : (lang === 'en' ? 'THE BOSS' : 'EL JEFE');

    if (active && stressPerson.photoDataUrl) {
      if (facePlateMat.map) facePlateMat.map.dispose();
      facePlateMat.map = createFaceTexture(stressPerson.photoDataUrl, label, '#f33919');
      facePlateMat.needsUpdate = true;
      facePlate.visible = true;
      if (shades) shades.visible = false;
    } else {
      facePlate.visible = false;
      if (shades) shades.visible = true;
    }

    const plate = createNameplateSprite(label, { bg: '#f33919', border: '#d2ff47', color: '#fcfcf9' });
    plate.position.set(0, 2.55, 0);
    plate.scale.set(1.3, 0.28, 1);
    bossMesh.add(plate);
    bossMesh.userData.nameplate = plate;
  }

  function clear() {
    bossMesh.visible = false;
    if (coneMesh) coneMesh.visible = false;
    for (const mesh of droneMeshes.values()) group.remove(mesh);
    droneMeshes.clear();
    for (const mesh of cameraMeshes.values()) group.remove(mesh);
    cameraMeshes.clear();
    clearPropMarkers();
  }

  return { group, syncPropMarkers, setStressPerson, update, clear };
}

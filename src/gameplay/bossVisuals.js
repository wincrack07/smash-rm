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

function buildBeaconMesh({ ringInner = 0.7, ringOuter = 0.92, color = '#d2ff47', pillarHeight = 1.55, pillarTop = 0.14, pillarBot = 0.28, label = '', labelScale = [0.82, 0.18, 1], bg = '#092922', textColor = null } = {}) {
  const root = new THREE.Group();

  const ringMat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringInner, ringOuter, 22), ringMat);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.04;
  root.add(ring);

  const pillarMat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(pillarTop, pillarBot, pillarHeight, 14, 1, true), pillarMat);
  pillar.position.y = pillarHeight * 0.5;
  root.add(pillar);

  let badge = null;
  if (label) {
    badge = createNameplateSprite(label, { bg, border: color, color: textColor || color });
    badge.position.set(0, pillarHeight + 0.3, 0);
    badge.scale.set(labelScale[0], labelScale[1], labelScale[2]);
    root.add(badge);
  }

  root.userData = { ring, ringMat, pillar, pillarMat, badge };
  root.visible = false;
  return root;
}

function buildExitZoneMesh() {
  const root = new THREE.Group();

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#d2ff47', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.9, 28), ringMat);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.045;
  root.add(ring);

  const cylMat = new THREE.MeshBasicMaterial({
    color: '#d2ff47', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false,
  });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 2.8, 24, 1, true), cylMat);
  cyl.position.y = 1.4;
  root.add(cyl);

  const plate = createNameplateSprite('SALIDA / EXIT', { bg: '#092922', border: '#d2ff47', color: '#d2ff47' });
  plate.position.set(0, 3.05, 0);
  plate.scale.set(1.55, 0.34, 1);
  root.add(plate);

  root.userData = { ring, ringMat, cyl, cylMat, plate };
  root.visible = false;
  return root;
}

function buildLoreUsbMesh() {
  const root = new THREE.Group();

  const spinner = new THREE.Group();
  spinner.rotation.set(0.32, 0, 0.24);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#0b2530', emissive: '#37eaff', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.65,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.34), bodyMat);
  spinner.add(body);

  const plugMat = new THREE.MeshStandardMaterial({
    color: '#ffda58', emissive: '#ffda58', emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.9,
  });
  const plug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.1), plugMat);
  plug.position.set(0, 0, 0.22);
  spinner.add(plug);

  root.add(spinner);

  const haloMat = new THREE.MeshBasicMaterial({
    color: '#d2ff47', transparent: true, opacity: 0.85,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 24), haloMat);
  root.add(halo);

  const plate = createNameplateSprite('USB', { bg: '#092922', border: '#37eaff', color: '#37eaff' });
  plate.position.set(0, 0.56, 0);
  plate.scale.set(0.78, 0.17, 1);
  root.add(plate);

  root.userData = { spinner, halo, haloMat, plate };
  root.visible = false;
  return root;
}

function buildMeetingBeaconMesh() {
  const root = buildBeaconMesh({
    ringInner: 0.75,
    ringOuter: 1.0,
    color: '#f33919',
    pillarHeight: 1.65,
    pillarTop: 0.12,
    pillarBot: 0.24,
    label: 'JUNTA',
    labelScale: [0.92, 0.2, 1],
    bg: '#3f0c06',
    textColor: '#fcfcf9',
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: '#fcfcf9', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
  });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), innerMat);
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.045;
  root.add(innerRing);
  root.userData.innerRing = innerRing;
  root.userData.innerMat = innerMat;
  return root;
}

export function createBossVisuals(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const bossMesh = buildBossMesh();
  bossMesh.visible = false;
  group.add(bossMesh);

  // Pre-allocate reusable hidden beacon groups so gameplay toggles cause 0 WebGL shader compiles.
  const exitGroup = buildExitZoneMesh();
  group.add(exitGroup);

  const usbGroup = buildLoreUsbMesh();
  group.add(usbGroup);

  const stationPool = Array.from({ length: 5 }, () => {
    const station = buildBeaconMesh({
      ringInner: 0.65,
      ringOuter: 0.85,
      color: '#d2ff47',
      pillarHeight: 1.55,
      pillarTop: 0.14,
      pillarBot: 0.28,
      label: 'E',
      labelScale: [0.72, 0.16, 1],
      bg: '#092922',
      textColor: '#d2ff47',
    });
    group.add(station);
    return station;
  });

  const lightsBeacon = buildBeaconMesh({
    ringInner: 0.7,
    ringOuter: 0.92,
    color: '#f59e0b',
    pillarHeight: 1.45,
    pillarTop: 0.12,
    pillarBot: 0.24,
    label: 'LUZ',
    labelScale: [0.85, 0.19, 1],
    bg: '#382204',
    textColor: '#f59e0b',
  });
  group.add(lightsBeacon);

  const co2Beacon = buildBeaconMesh({
    ringInner: 0.7,
    ringOuter: 0.92,
    color: '#f33919',
    pillarHeight: 1.65,
    pillarTop: 0.14,
    pillarBot: 0.28,
    label: 'CO₂',
    labelScale: [0.85, 0.19, 1],
    bg: '#3f0c06',
    textColor: '#f33919',
  });
  group.add(co2Beacon);

  const meetingBeacon = buildMeetingBeaconMesh();
  group.add(meetingBeacon);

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

  function addPropRing(key, prop, radius, color, baseOpacity, pulseAmp, pulseSpeed, yOffset = 0.035) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: baseOpacity, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.84, radius, 22), mat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(prop.position.x, yOffset, prop.position.z);
    group.add(ring);
    propMarkers.set(key, { ring, prop, baseOpacity, pulseAmp, pulseSpeed, yOffset });
  }

  function syncPropMarkers(props) {
    clearPropMarkers();
    if (!Array.isArray(props)) return;
    for (const p of props) {
      if (!p || p.destroyed) continue;
      const r = Math.max(0.32, Math.min(1.1, Math.hypot(p.halfExtents?.x || 0.4, p.halfExtents?.z || 0.4)));
      if (p.vipTarget) {
        addPropRing(`${p.id}_vip`, p, r * 1.06, '#ffda58', 0.62, 0.28, 5.5, 0.04);
      } else if (p.modifier === 'priority') {
        addPropRing(p.id, p, r, '#d2ff47', 0.48, 0.24, 4, 0.035);
      } else if (p.modifier === 'trap') {
        addPropRing(p.id, p, r, '#f33919', 0.52, 0.24, 4.5, 0.035);
      } else if (p.modifier === 'armored') {
        addPropRing(p.id, p, r, '#38bdf8', 0.46, 0.2, 3.6, 0.035);
      }
      if (p.hasLoreUsb) {
        addPropRing(`${p.id}_usb`, p, r * 1.18, '#37eaff', 0.34, 0.26, 6.2, 0.048);
      }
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
      head.rotation.y = Math.PI / 2 - (cam.yaw || 0);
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
      bossMesh.rotation.y = Math.PI / 2 - (b.facingRad || 0);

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
        coneMesh.rotation.y = Math.PI / 2 - (b.facingRad || 0);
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
    for (const { ring, prop, baseOpacity = 0.45, pulseAmp = 0.22, pulseSpeed = 4, yOffset = 0.035 } of propMarkers.values()) {
      ring.visible = !prop.destroyed;
      if (!prop.destroyed) {
        ring.position.set(prop.position.x, yOffset, prop.position.z);
        ring.material.opacity = baseOpacity + Math.sin(elapsed * pulseSpeed) * pulseAmp;
      }
    }
  }

  function setExitZone(visible, pos = null, elapsed = 0) {
    exitGroup.visible = Boolean(visible && pos);
    if (!exitGroup.visible) return;
    exitGroup.position.set(pos.x, 0, pos.z);
    const pulse = Math.sin(elapsed * 4.2);
    const scale = 1 + pulse * 0.045;
    const { ring, ringMat, cylMat, plate } = exitGroup.userData;
    ring.scale.set(scale, scale, 1);
    ringMat.opacity = 0.62 + pulse * 0.22;
    cylMat.opacity = 0.14 + pulse * 0.07;
    plate.position.y = 3.05 + pulse * 0.08;
  }

  function setLoreUsb(visible, pos = null, elapsed = 0) {
    usbGroup.visible = Boolean(visible && pos);
    if (!usbGroup.visible) return;
    usbGroup.position.set(pos.x, 0.72 + Math.sin(elapsed * 3.2) * 0.12, pos.z);
    const { spinner, halo } = usbGroup.userData;
    spinner.rotation.y = elapsed * 2.2;
    halo.rotation.x = Math.PI * 0.5 + Math.sin(elapsed * 2.4) * 0.45;
    halo.rotation.y = elapsed * 2.8;
  }

  function syncInfiltratorVisuals(elapsed, infSnap, rolePayload = null) {
    if (!infSnap) {
      for (const s of stationPool) s.visible = false;
      lightsBeacon.visible = false;
      co2Beacon.visible = false;
      meetingBeacon.visible = false;
      return;
    }

    const stations = Array.isArray(infSnap.stations) ? infSnap.stations : [];
    const isEmployee = rolePayload?.role === 'employee';
    const assigned = new Set(Array.isArray(rolePayload?.assignedTasks) ? rolePayload.assignedTasks : []);
    const completed = new Set(Array.isArray(rolePayload?.completedTasks) ? rolePayload.completedTasks : []);
    const pulse = Math.sin(elapsed * 4.4);

    for (let i = 0; i < stationPool.length; i++) {
      const node = stationPool[i];
      const st = stations[i];
      if (!st) {
        node.visible = false;
        continue;
      }
      const isAssigned = assigned.has(st.id);
      const isDone = completed.has(st.id);
      const { ringMat, pillarMat, badge } = node.userData;

      if (isEmployee && isAssigned) {
        if (isDone) {
          node.visible = false;
          continue;
        }
        node.visible = true;
        node.position.set(st.x, 0, st.z);
        ringMat.color.set('#d2ff47');
        pillarMat.color.set('#d2ff47');
        ringMat.opacity = 0.68 + pulse * 0.22;
        pillarMat.opacity = 0.18 + pulse * 0.08;
        if (badge) {
          badge.visible = true;
          badge.position.y = 1.85 + pulse * 0.08;
        }
      } else {
        node.visible = true;
        node.position.set(st.x, 0, st.z);
        ringMat.color.set('#37eaff');
        pillarMat.color.set('#37eaff');
        ringMat.opacity = isEmployee ? 0.16 : 0.2;
        pillarMat.opacity = isEmployee ? 0.04 : 0.06;
        if (badge) badge.visible = false;
      }
    }

    if (infSnap.meetingButton) {
      meetingBeacon.visible = true;
      meetingBeacon.position.set(infSnap.meetingButton.x, 0, infSnap.meetingButton.z);
      const mPulse = Math.sin(elapsed * 3.8);
      meetingBeacon.userData.ringMat.opacity = 0.58 + mPulse * 0.24;
      meetingBeacon.userData.innerMat.opacity = 0.55 + mPulse * 0.2;
      meetingBeacon.userData.pillarMat.opacity = 0.14 + mPulse * 0.06;
      if (meetingBeacon.userData.badge) {
        meetingBeacon.userData.badge.position.y = 1.95 + mPulse * 0.06;
      }
    } else {
      meetingBeacon.visible = false;
    }

    const activeSabotage = infSnap.sabotage?.type || null;
    if (infSnap.lightsSwitch) {
      lightsBeacon.visible = true;
      lightsBeacon.position.set(infSnap.lightsSwitch.x, 0, infSnap.lightsSwitch.z);
      const urgent = activeSabotage === 'lights';
      const lPulse = Math.sin(elapsed * 7.5);
      lightsBeacon.userData.ringMat.opacity = urgent ? (0.7 + lPulse * 0.25) : 0.22;
      lightsBeacon.userData.pillarMat.opacity = urgent ? (0.24 + lPulse * 0.1) : 0.05;
      if (lightsBeacon.userData.badge) {
        lightsBeacon.userData.badge.visible = urgent;
        lightsBeacon.userData.badge.position.y = 1.75 + lPulse * 0.08;
      }
    } else {
      lightsBeacon.visible = false;
    }

    if (infSnap.co2Valve && activeSabotage === 'co2') {
      co2Beacon.visible = true;
      co2Beacon.position.set(infSnap.co2Valve.x, 0, infSnap.co2Valve.z);
      const cPulse = Math.sin(elapsed * 9.5);
      co2Beacon.userData.ringMat.opacity = 0.72 + cPulse * 0.26;
      co2Beacon.userData.pillarMat.opacity = 0.26 + cPulse * 0.12;
      if (co2Beacon.userData.badge) {
        co2Beacon.userData.badge.visible = true;
        co2Beacon.userData.badge.position.y = 1.95 + cPulse * 0.09;
      }
    } else {
      co2Beacon.visible = false;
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
    exitGroup.visible = false;
    usbGroup.visible = false;
    for (const s of stationPool) s.visible = false;
    lightsBeacon.visible = false;
    co2Beacon.visible = false;
    meetingBeacon.visible = false;
    for (const mesh of droneMeshes.values()) group.remove(mesh);
    droneMeshes.clear();
    for (const mesh of cameraMeshes.values()) group.remove(mesh);
    cameraMeshes.clear();
    clearPropMarkers();
  }

  return {
    group,
    syncPropMarkers,
    setStressPerson,
    setExitZone,
    setLoreUsb,
    syncInfiltratorVisuals,
    update,
    clear,
  };
}

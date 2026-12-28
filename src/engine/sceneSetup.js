import * as THREE from 'three';
import {
  createFloorTextures,
  createWallTexture,
  createSkylineWindowTexture,
  createChevronTexture,
  createDustTexture,
} from './textures.js';
import { createRealOfficeArchitecture } from './realOfficeEnv.js';
import { createAutoQuality } from './autoQuality.js';
import { createFastLighting } from './fastLighting.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

import { ROOM_W, ROOM_D, ROOM_H } from '../rooms/dimensions.js';
export { ROOM_W, ROOM_D, ROOM_H };

export function createRoomEnvironment(canvas, initialSeed = 'DEMO', initialQuality = 'auto', initialNight = false) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: initialQuality === 'high',
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false, // Photo Mode renders synchronously right before toDataURL
  });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c6d8d2');
  scene.fog = new THREE.FogExp2('#c6d8d2', 0.016);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 90);
  camera.position.set(0, 1.66, 4.4);

  const fast = createFastLighting();
  let pmrem = null;
  let envDay = null;
  let envNight = null;

  // Lights
  const hemi = new THREE.HemisphereLight('#f2faf6', '#2c403c', 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff6e8', 2.2);
  sun.position.set(5.5, 11, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 28;
  const sc = 8.5;
  sun.shadow.camera.left = -sc;
  sun.shadow.camera.right = sc;
  sun.shadow.camera.top = sc;
  sun.shadow.camera.bottom = -sc;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const rim = new THREE.DirectionalLight('#7cebd0', 0.65);
  rim.position.set(-7, 4, -6);
  scene.add(rim);

  // Night warm overhead practical lights (hidden in Day mode so shader skips them)
  const nightSpots = [];
  for (const x of [-3.6, 3.6]) {
    const p = new THREE.PointLight('#ffd6a6', 0, 14, 1.6);
    p.position.set(x, 4.15, -0.5);
    p.visible = false;
    scene.add(p);
    nightSpots.push(p);
  }
  const nightCyanGlow = new THREE.PointLight('#2cf2ff', 0, 18, 1.5);
  nightCyanGlow.position.set(0, 0.9, -4.4);
  nightCyanGlow.visible = false;
  scene.add(nightCyanGlow);

  // Keep the light count constant. Changing it in the middle of a swing
  // recompiles every lit material just as the first debris appears.
  const impact = new THREE.PointLight('#d2ff47', 0, 7, 2);
  scene.add(impact);
  let impactLife = 0, impactDuration = 1, impactPeak = 0;
  function spawnImpactLight(pos, color = '#d2ff47', intensity = 7, duration = 0.14) {
    if (intensity < impact.intensity) return;
    impact.color.set(color);
    impact.position.set(pos.x, Math.max(0.25, pos.y), pos.z);
    impact.intensity = impactPeak = intensity;
    impactLife = impactDuration = duration;
    fast.flash(impact);
  }

  // Room architecture
  const roomGroup = new THREE.Group();
  const ceilingGroup = new THREE.Group(); // Hidden automatically in Map Mode (M)
  scene.add(roomGroup);
  scene.add(ceilingGroup);

  const realOffice = createRealOfficeArchitecture(scene);
  let archMode = null; // Defer environment maps until the chosen room is visible.
  let ceilingVisible = true;

  const floorTexDay = createFloorTextures(false);
  let floorTexNight = null;
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexDay.map,
    roughnessMap: floorTexDay.roughnessMap,
    bumpMap: floorTexDay.bumpMap,
    bumpScale: 0.02,
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.45,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Sub-floor apron slab so overhead map looks solid and architectural
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.85, metalness: 0.1 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.8, 0.36, ROOM_D + 0.8), plinthMat);
  plinth.position.y = -0.19;
  roomGroup.add(plinth);

  // Walls
  let currentSeedLabel = initialSeed;
  let wallTexDay = createWallTexture(initialSeed, false);
  let wallTexNight = null;
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTexDay,
    roughness: 0.82,
    metalness: 0.05,
  });

  const makeWall = (w, h, x, y, z, ry) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wallMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
    return mesh;
  };

  makeWall(ROOM_W + 0.3, ROOM_H, 0, ROOM_H / 2, -ROOM_D / 2 - 0.15, 0); // North
  makeWall(ROOM_W + 0.3, ROOM_H, 0, ROOM_H / 2, ROOM_D / 2 + 0.15, Math.PI); // South
  makeWall(ROOM_D + 0.3, ROOM_H, -ROOM_W / 2 - 0.15, ROOM_H / 2, 0, Math.PI / 2); // West
  makeWall(ROOM_D + 0.3, ROOM_H, ROOM_W / 2 + 0.15, ROOM_H / 2, 0, -Math.PI / 2); // East

  // Architectural sand-concrete corner & bay columns
  const colMat = new THREE.MeshStandardMaterial({ color: '#b2bcad', roughness: 0.78, metalness: 0.08 });
  const colPositions = [
    [-ROOM_W / 2 + 0.12, -ROOM_D / 2 + 0.12],
    [ROOM_W / 2 - 0.12, -ROOM_D / 2 + 0.12],
    [-ROOM_W / 2 + 0.12, ROOM_D / 2 - 0.12],
    [ROOM_W / 2 - 0.12, ROOM_D / 2 - 0.12],
    [0, -ROOM_D / 2 + 0.08],
    [-ROOM_W / 2 + 0.08, 0],
    [ROOM_W / 2 - 0.08, 0],
  ];
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, ROOM_H, 0.38), colMat);
    col.position.set(cx, ROOM_H / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    roomGroup.add(col);
  }

  // Tall north industrial skyline window (signature git.gp skyline outside)
  const skyDayTex = createSkylineWindowTexture(false);
  let skyNightTex = null;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyDayTex });
  const skyWindow = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.35), skyMat);
  skyWindow.renderOrder = 1;
  skyWindow.position.set(0, 3.25, -ROOM_D / 2 + 0.03);
  roomGroup.add(skyWindow);

  // Steel window mullions over the skyline view
  const mullionMat = new THREE.MeshStandardMaterial({ color: '#0b2220', roughness: 0.45, metalness: 0.7 });
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 0.14), mullionMat);
  frameTop.position.set(0, 4.44, -ROOM_D / 2 + 0.06);
  const frameBot = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 0.18), mullionMat);
  frameBot.position.set(0, 2.06, -ROOM_D / 2 + 0.06);
  roomGroup.add(frameTop, frameBot);
  for (const mx of [-4.32, -2.16, 0, 2.16, 4.32]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.48, 0.14), mullionMat);
    m.position.set(mx, 3.25, -ROOM_D / 2 + 0.06);
    roomGroup.add(m);
  }

  // South observation window + blinking REC indicator
  const obsGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.35),
    new THREE.MeshStandardMaterial({
      color: '#0d2624',
      roughness: 0.08,
      metalness: 0.85,
      envMapIntensity: 1.2,
    })
  );
  obsGlass.position.set(0, 3.1, ROOM_D / 2 - 0.03);
  obsGlass.rotation.y = Math.PI;
  roomGroup.add(obsGlass);

  const recDotMat = new THREE.MeshBasicMaterial({ color: '#f33919' });
  const recDot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), recDotMat);
  recDot.position.set(1.65, 3.92, ROOM_D / 2 - 0.08);
  roomGroup.add(recDot);

  // Decorative tool rack on west wall
  const rack = new THREE.Group();
  rack.position.set(-ROOM_W / 2 + 0.09, 1.65, 2.8);
  rack.rotation.y = Math.PI / 2;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.15, 0.06),
    new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.7, metalness: 0.3 })
  );
  rack.add(board);
  const railMat = new THREE.MeshStandardMaterial({ color: '#d2ff47', roughness: 0.35, metalness: 0.5 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.08), railMat);
  rail.position.y = 0.48;
  rack.add(rail);
  for (let i = 0; i < 4; i++) {
    const silhouette = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.72 - (i % 2) * 0.14, 0.05),
      new THREE.MeshStandardMaterial({ color: i === 1 ? '#f33919' : '#c6cfca', roughness: 0.4, metalness: 0.75 })
    );
    silhouette.position.set(-0.58 + i * 0.38, -0.05, 0.05);
    rack.add(silhouette);
  }
  roomGroup.add(rack);

  // Corner glowing chevron safety signs (git.gp nod)
  const chevTex = createChevronTexture();
  const chevMat = new THREE.MeshStandardMaterial({
    map: chevTex,
    emissiveMap: chevTex,
    emissive: new THREE.Color('#d2ff47'),
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const chevPos = [
    [-ROOM_W / 2 + 0.05, 1.15, -3.5, Math.PI / 2],
    [ROOM_W / 2 - 0.05, 1.15, -3.5, -Math.PI / 2],
    [-ROOM_W / 2 + 0.05, 1.15, -1.2, Math.PI / 2],
    [ROOM_W / 2 - 0.05, 1.15, -1.2, -Math.PI / 2],
  ];
  for (const [x, y, z, ry] of chevPos) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), chevMat);
    sign.position.set(x, y, z);
    sign.rotation.y = ry;
    roomGroup.add(sign);
  }

  // Cyan perimeter LED base strips (signature Night Race glow from git.gp)
  const ledStripMat = new THREE.MeshBasicMaterial({ color: '#2cf2ff' });
  const ledHalos = [];
  const makeStrip = (w, d, x, z) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), ledStripMat);
    strip.position.set(x, 0.09, z);
    roomGroup.add(strip);
    ledHalos.push(strip);
  };
  makeStrip(ROOM_W - 0.35, 0.06, 0, -ROOM_D / 2 + 0.06);
  makeStrip(ROOM_W - 0.35, 0.06, 0, ROOM_D / 2 - 0.06);
  makeStrip(0.06, ROOM_D - 0.35, -ROOM_W / 2 + 0.06, 0);
  makeStrip(0.06, ROOM_D - 0.35, ROOM_W / 2 - 0.06, 0);

  // Subtle floor additive glow strips in night mode
  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: '#2cf2ff',
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const makeGlowStrip = (w, d, x, z) => {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorGlowMat);
    g.rotation.x = -Math.PI / 2;
    g.position.set(x, 0.008, z);
    roomGroup.add(g);
  };
  makeGlowStrip(ROOM_W - 0.4, 0.72, 0, -ROOM_D / 2 + 0.38);
  makeGlowStrip(ROOM_W - 0.4, 0.72, 0, ROOM_D / 2 - 0.38);
  makeGlowStrip(0.72, ROOM_D - 0.4, -ROOM_W / 2 + 0.38, 0);
  makeGlowStrip(0.72, ROOM_D - 0.4, ROOM_W / 2 - 0.38, 0);

  // Steel base guardrails / skirting
  const railBaseMat = new THREE.MeshStandardMaterial({ color: '#1b3531', roughness: 0.45, metalness: 0.55 });
  const skirtN = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.24, 0.14), railBaseMat);
  skirtN.position.set(0, 0.12, -ROOM_D / 2 + 0.07);
  const skirtS = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.24, 0.14), railBaseMat);
  skirtS.position.set(0, 0.12, ROOM_D / 2 - 0.07);
  const skirtW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, ROOM_D), railBaseMat);
  skirtW.position.set(-ROOM_W / 2 + 0.07, 0.12, 0);
  const skirtE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, ROOM_D), railBaseMat);
  skirtE.position.set(ROOM_W / 2 - 0.07, 0.12, 0);
  roomGroup.add(skirtN, skirtS, skirtW, skirtE);

  // Ceiling + industrial trusses + skylight volumetric shafts (hidden in Room Map)
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#263432', roughness: 0.9, side: THREE.DoubleSide });
  const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W + 0.4, ROOM_D + 0.4), ceilMat);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.y = ROOM_H;
  ceilingGroup.add(ceilMesh);

  const trussMat = new THREE.MeshStandardMaterial({ color: '#122220', roughness: 0.55, metalness: 0.72 });
  for (let z = -4.2; z <= 4.21; z += 2.8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.26, 0.22), trussMat);
    beam.position.set(0, ROOM_H - 0.18, z);
    ceilingGroup.add(beam);
  }
  // Skylight panels & translucent sunbeams for Day mode
  const skylightMat = new THREE.MeshBasicMaterial({ color: '#e6f3ef' });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#eef8e8',
    transparent: true,
    opacity: 0.042,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dayBeams = [];
  for (const sx of [-3.4, 0, 3.4]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 4.4), skylightMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(sx, ROOM_H - 0.02, -0.5);
    ceilingGroup.add(panel);

    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.35, 4.8, 12, 1, true), beamMat);
    cone.position.set(sx, ROOM_H - 2.45, -0.5);
    cone.rotation.z = -0.14;
    ceilingGroup.add(cone);
    dayBeams.push(cone);
  }

  // Caged overhead warm practical light tubes
  const tubeMat = new THREE.MeshBasicMaterial({ color: '#fff3da' });
  for (const lx of [-3.6, 3.6]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.34), trussMat);
    housing.position.set(lx, ROOM_H - 0.45, -0.5);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.16), tubeMat);
    tube.position.set(lx, ROOM_H - 0.52, -0.5);
    ceilingGroup.add(housing, tube);
  }

  floor.userData.noMerge = true;
  recDot.userData.noMerge = true;
  dayBeams.forEach((b) => { b.userData.noMerge = true; });
  mergeGroupMeshes(roomGroup);
  mergeGroupMeshes(ceilingGroup);

  // Ambient floating dust motes (golden in Day, cyan-lime in Night)
  const dustCount = 72;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * (ROOM_W - 1.2);
    dustPositions[i * 3 + 1] = 0.4 + Math.random() * (ROOM_H - 0.9);
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * (ROOM_D - 1.2);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.12,
    map: createDustTexture(),
    color: '#ffe6a3',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // A single translucent draw grounds furniture in Auto without rendering
  // the room a second time from the sun's point of view.
  const contacts = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: dustMat.map, color: 0x000000, transparent: true, depthWrite: false, opacity: 0.54 }),
    64,
  );
  contacts.frustumCulled = false;
  contacts.count = 0;
  contacts.renderOrder = -1;
  scene.add(contacts);
  const contactMatrix = new THREE.Matrix4(), contactScale = new THREE.Vector3();
  const contactCache = [];
  function updateContacts(props) {
    let count = 0;
    if (graphicsMode === 'auto') {
      for (const p of props) {
        if (p.destroyed || p.heldBy || p.position.y > 0.04 || p.hanging || p.wallMounted) continue;
        if (count === contacts.instanceMatrix.count) break;
        contactScale.set(p.halfExtents.x * 1.7 + 0.1, 1, p.halfExtents.z * 1.7 + 0.1);
        contactMatrix.makeRotationY(p.rotation.y).scale(contactScale).setPosition(p.position.x, 0.005, p.position.z);
        if (!contactCache[count]?.equals(contactMatrix)) {
          (contactCache[count] ??= new THREE.Matrix4()).copy(contactMatrix);
          contacts.setMatrixAt(count, contactMatrix);
          contacts.instanceMatrix.needsUpdate = true;
        }
        count++;
      }
    }
    contacts.count = count;
  }

  let isNightMode = initialNight;
  let graphicsMode = initialQuality;
  let envOfficeDay = null;
  let envOfficeNight = null;

  function ensureNightAssets() {
    if (!floorTexNight) floorTexNight = createFloorTextures(true);
    if (!wallTexNight) wallTexNight = createWallTexture(currentSeedLabel, true);
    if (!skyNightTex) skyNightTex = createSkylineWindowTexture(true);
  }

  function applyVisibility() {
    const isReal = archMode === 'real_office';
    roomGroup.visible = !isReal;
    ceilingGroup.visible = !isReal && ceilingVisible;
    realOffice.group.visible = isReal;
    realOffice.ceilingGroup.visible = isReal && ceilingVisible;
  }

  function setNightMode(enabled) {
    isNightMode = Boolean(enabled);
    if (!archMode) return;
    realOffice.setNightMode(isNightMode);
    const low = graphicsMode !== 'high';
    if (!low && !pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    if (low) scene.environment = null;
    else if (archMode === 'real_office') {
      scene.environment = isNightMode
        ? (envOfficeNight ??= buildOfficeEnvMap(pmrem, true))
        : (envOfficeDay ??= buildOfficeEnvMap(pmrem, false));
    } else {
      scene.environment = isNightMode
        ? (envNight ??= buildProceduralEnvMap(pmrem, true))
        : (envDay ??= buildProceduralEnvMap(pmrem, false));
    }

    if (archMode === 'real_office') {
      if (isNightMode) {
        scene.background.set('#0a1522');
        scene.fog.color.set('#0e1722');
        scene.fog.density = 0.008;
        hemi.color.set('#a8c4e0');
        hemi.groundColor.set('#22272c');
        hemi.intensity = 0.72 + (low ? 0.65 : 0);
        sun.color.set('#b8d2ff');
        sun.intensity = 0.65;
        sun.position.set(8, 8, -7);
        rim.color.set('#ffd9a0');
        rim.intensity = 0.55;
        nightSpots.forEach((p, idx) => {
          p.color.set('#ffe4bc');
          p.position.set(idx === 0 ? -2.2 : 2.8, 3.35, -0.8);
          p.visible = true;
          p.intensity = 15;
        });
        nightCyanGlow.visible = false;
        nightCyanGlow.intensity = 0;
        dustPoints.visible = false;
        renderer.toneMappingExposure = 1.12;
      } else {
        scene.background.set('#dfe7ec');
        scene.fog.color.set('#e8ecef');
        scene.fog.density = 0.004;
        hemi.color.set('#f7f8fa');
        hemi.groundColor.set('#4c5054');
        hemi.intensity = 1.25 + (low ? 0.65 : 0);
        sun.color.set('#fff9ef');
        sun.intensity = 1.95;
        sun.position.set(9.5, 9.5, -6.5);
        rim.color.set('#e5eef6');
        rim.intensity = 0.62;
        nightSpots.forEach((p) => { p.intensity = 0; p.visible = false; });
        nightCyanGlow.intensity = 0;
        nightCyanGlow.visible = false;
        dustPoints.visible = false;
        renderer.toneMappingExposure = 1.02;
      }
      fast.setup(sun, isNightMode, true);
      applyVisibility();
      return;
    }

    // Stylized Demolition Bay lighting
    sun.position.set(5.5, 11, 4.2);
    if (isNightMode) {
      ensureNightAssets();
      scene.background.set('#061318');
      scene.fog.color.set('#081a21');
      scene.fog.density = 0.022;
      hemi.color.set('#5c96aa');
      hemi.groundColor.set('#142a30');
      hemi.intensity = 0.82 + (low ? 0.65 : 0);
      sun.color.set('#7dc3ff');
      sun.intensity = 0.68;
      rim.color.set('#2cf2ff');
      rim.intensity = 1.0;
      nightSpots.forEach((p, idx) => {
        p.color.set('#ffd6a6');
        p.position.set(idx === 0 ? -3.6 : 3.6, 4.15, -0.5);
        p.visible = true;
        p.intensity = 22;
      });
      nightCyanGlow.visible = true;
      nightCyanGlow.intensity = 11;
      floorMat.map = floorTexNight.map;
      floorMat.roughnessMap = floorTexNight.roughnessMap;
      floorMat.bumpMap = floorTexNight.bumpMap;
      floorMat.roughness = 0.3;
      floorMat.metalness = 0.28;
      floorMat.envMapIntensity = 1.3;
      wallMat.map = wallTexNight;
      skyMat.map = skyNightTex;
      chevMat.emissiveIntensity = 1.65;
      ledStripMat.color.set('#2cf2ff');
      floorGlowMat.opacity = 0.28;
      skylightMat.color.set('#0d1c29');
      tubeMat.color.set('#ffdfa8');
      dayBeams.forEach((b) => { b.visible = false; });
      dustMat.color.set('#44f5ff');
      dustMat.opacity = 0.5;
      dustPoints.visible = graphicsMode !== 'low' && auto.scale === 1;
      renderer.toneMappingExposure = 1.18;
    } else {
      scene.background.set('#c6d8d2');
      scene.fog.color.set('#c6d8d2');
      scene.fog.density = 0.015;
      hemi.color.set('#f2faf6');
      hemi.groundColor.set('#2c403c');
      hemi.intensity = 1.18 + (low ? 0.65 : 0);
      sun.color.set('#fff6e8');
      sun.intensity = 2.25;
      rim.color.set('#7cebd0');
      rim.intensity = 0.65;
      nightSpots.forEach((p) => { p.intensity = 0; p.visible = false; });
      nightCyanGlow.intensity = 0;
      nightCyanGlow.visible = false;
      floorMat.map = floorTexDay.map;
      floorMat.roughnessMap = floorTexDay.roughnessMap;
      floorMat.bumpMap = floorTexDay.bumpMap;
      floorMat.roughness = 0.72;
      floorMat.metalness = 0.08;
      floorMat.envMapIntensity = 0.48;
      wallMat.map = wallTexDay;
      skyMat.map = skyDayTex;
      chevMat.emissiveIntensity = 0.35;
      ledStripMat.color.set('#1f7d6e');
      floorGlowMat.opacity = 0.04;
      skylightMat.color.set('#e8f4f0');
      tubeMat.color.set('#e6ecea');
      dayBeams.forEach((b) => { b.visible = true; });
      dustMat.color.set('#ffe6a3');
      dustMat.opacity = 0.4;
      dustPoints.visible = graphicsMode !== 'low' && auto.scale === 1;
      renderer.toneMappingExposure = 1.06;
    }
    floorMat.needsUpdate = true;
    wallMat.needsUpdate = true;
    skyMat.needsUpdate = true;
    fast.setup(sun, isNightMode, false);
    applyVisibility();
  }

  function setArchitectureMode(mode) {
    const next = mode === 'real_office' ? 'real_office' : 'bay';
    if (next === archMode) {
      applyVisibility();
      return;
    }
    archMode = next;
    setNightMode(isNightMode);
  }

  function setCeilingVisible(v) {
    ceilingVisible = Boolean(v);
    applyVisibility();
  }

  function updateSeedLabel(seedLabel) {
    if (seedLabel === currentSeedLabel && wallTexDay) return;
    currentSeedLabel = seedLabel;
    const prevDay = wallTexDay;
    const prevNight = wallTexNight;
    wallTexDay = createWallTexture(seedLabel, false);
    wallTexNight = isNightMode ? createWallTexture(seedLabel, true) : null;
    wallMat.map = isNightMode ? wallTexNight : wallTexDay;
    wallMat.needsUpdate = true;
    if (prevDay) prevDay.dispose();
    if (prevNight) prevNight.dispose();
  }

  const auto = createAutoQuality();

  function pixelRatio() {
    const pixels = Math.max(1, window.innerWidth * window.innerHeight);
    const mobile = window.innerWidth <= 760 || window.matchMedia?.('(pointer: coarse)').matches;
    const dpr = window.devicePixelRatio || 1;
    if (graphicsMode === 'high') return Math.min(dpr, 1.75, Math.sqrt(2750000 / pixels));
    if (graphicsMode === 'low') return Math.min(0.8, Math.sqrt(300000 / pixels));
    const base = Math.min(dpr, mobile ? 1.1 : 1.2, Math.sqrt((mobile ? 510000 : 980000) / pixels));
    return base * auto.scale;
  }

  function applyGraphicsQuality(mode) {
    const previous = graphicsMode;
    graphicsMode = mode || 'auto';
    auto.reset();
    const high = graphicsMode === 'high';
    impact.visible = high;
    renderer.shadowMap.enabled = high;
    sun.shadow.mapSize.set(1024, 1024);
    if (sun.shadow.map && !high) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.setPixelRatio(pixelRatio());
    dustPoints.visible = archMode !== 'real_office' && graphicsMode !== 'low';
    if ((previous === 'high') !== high) setNightMode(isNightMode);
  }

  function adaptQuality(dt) {
    if (graphicsMode !== 'auto' || !auto.sample(dt)) return false;
    renderer.setPixelRatio(pixelRatio());
    dustPoints.visible = archMode !== 'real_office' && auto.scale === 1;
    return true;
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(w, h, pixelRatio());
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
  }

  function render(props) {
    updateContacts(props);
    if (graphicsMode === 'high') renderer.render(scene, camera);
    else fast.render(renderer, scene, camera);
  }

  function updateAtmosphere(dt, elapsed) {
    recDotMat.color.set(Math.sin(elapsed * 4.5) > 0 ? '#f33919' : '#4a120a');
    if (dustPoints.visible) {
      const pos = dustGeo.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        pos[i * 3 + 1] += Math.sin(elapsed * 0.7 + i) * dt * 0.08;
        pos[i * 3] += Math.cos(elapsed * 0.4 + i * 1.3) * dt * 0.04;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    if (impactLife > 0) {
      impactLife = Math.max(0, impactLife - dt);
      impact.intensity = impactPeak * (impactLife / impactDuration);
      fast.flash(impact);
    }
  }

  applyGraphicsQuality(initialQuality);

  return {
    renderer, render,
    scene,
    camera,
    roomGroup,
    ceilingGroup,
    spawnImpactLight,
    setNightMode,
    setArchitectureMode,
    setCeilingVisible,
    updateSeedLabel,
    applyGraphicsQuality,
    adaptQuality,
    getRenderScale: () => auto.scale,
    resize,
    updateAtmosphere,
    isNight: () => isNightMode,
    getArchitectureMode: () => archMode,
    getGraphicsMode: () => graphicsMode,
  };
}

function buildOfficeEnvMap(pmrem, isNight) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isNight ? '#151922' : '#e6eaee');
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({ color: isNight ? '#3a424d' : '#ffffff', side: THREE.DoubleSide })
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 5;
  envScene.add(ceil);

  // Bright panoramic window reflection strip
  const win = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 4),
    new THREE.MeshBasicMaterial({ color: isNight ? '#24344c' : '#f4f8fc', side: THREE.DoubleSide })
  );
  win.position.set(6, 2, -4);
  win.lookAt(0, 1.5, 0);
  envScene.add(win);

  const floorRef = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({ color: isNight ? '#16191e' : '#404448', side: THREE.DoubleSide })
  );
  floorRef.rotation.x = -Math.PI / 2;
  floorRef.position.y = -2;
  envScene.add(floorRef);

  const rt = pmrem.fromScene(envScene, 0.05);
  return rt.texture;
}

function buildProceduralEnvMap(pmrem, isNight) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isNight ? '#08171d' : '#c8ddd6');

  const panelGeo = new THREE.PlaneGeometry(10, 2.5);
  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: isNight ? '#1b3642' : '#f4faf7', side: THREE.DoubleSide })
  );
  topLight.rotation.x = Math.PI / 2;
  topLight.position.y = 6;
  envScene.add(topLight);

  if (isNight) {
    const cyanA = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: '#2cf2ff', side: THREE.DoubleSide }));
    cyanA.position.set(0, 1.2, -6);
    const limeB = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.2), new THREE.MeshBasicMaterial({ color: '#d2ff47', side: THREE.DoubleSide }));
    limeB.position.set(6, 2.6, 0);
    limeB.rotation.y = Math.PI / 2;
    const redC = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.2), new THREE.MeshBasicMaterial({ color: '#f33919', side: THREE.DoubleSide }));
    redC.position.set(-6, 2.2, 0);
    redC.rotation.y = Math.PI / 2;
    envScene.add(cyanA, limeB, redC);
  } else {
    const warm = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: '#fff3dd', side: THREE.DoubleSide }));
    warm.position.set(5, 4, 4);
    warm.lookAt(0, 0, 0);
    envScene.add(warm);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  return rt.texture;
}

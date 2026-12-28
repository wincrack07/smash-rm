import * as THREE from 'three';
import {
  createFloorTextures,
  createWallTexture,
  createChevronTexture,
  createDustTexture,
} from './textures.js';
import { createPanamaSkylineTexture } from './realOfficeTextures.js';
import { createRealOfficeArchitecture } from './realOfficeEnv.js';
import { createAutoQuality, renderRatio } from './autoQuality.js';
import { createBabylonRenderer } from './babylonRenderer.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

import { ROOM_W, ROOM_D, ROOM_H } from '../rooms/dimensions.js';
export { ROOM_W, ROOM_D, ROOM_H };

export function createRoomEnvironment(canvas, initialSeed = 'DEMO', initialQuality = 'auto', initialNight = false) {
  const renderer = createBabylonRenderer(canvas, initialQuality);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c6d8d2');
  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.085, 90);
  camera.position.set(0, 1.66, 4.4);

  const impactColor = new THREE.Color(), impactPosition = new THREE.Vector3();
  let impactLife = 0, impactDuration = 1, impactPeak = 0;
  function spawnImpactLight(pos, color = '#d2ff47', intensity = 7, duration = 0.14) {
    if (intensity < impactPeak * impactLife / impactDuration) return;
    impactColor.set(color);
    impactPosition.set(pos.x, Math.max(0.25, pos.y), pos.z);
    impactPeak = intensity;
    impactLife = impactDuration = duration;
    renderer.flash(impactPosition, impactColor, intensity);
  }

  // Room architecture
  const roomGroup = new THREE.Group();
  const ceilingGroup = new THREE.Group(); // Hidden automatically in Map Mode (M)
  scene.add(roomGroup);
  scene.add(ceilingGroup);

  // Reuse one panorama per time of day across the five room layouts.
  const skyDayTex = createPanamaSkylineTexture(false);
  let skyNightTex;
  const skyline = night => night ? (skyNightTex ??= createPanamaSkylineTexture(true)) : skyDayTex;
  const realOffice = createRealOfficeArchitecture(scene, skyline);
  let archMode = null;
  let ceilingVisible = true;

  const floorTexDay = createFloorTextures(false);
  let floorTexNight = null;
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexDay.map,
    normalMap: floorTexDay.normalMap,
    roughness: 0.72,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Sub-floor apron slab so overhead map looks solid and architectural
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.85, metalness: 0.1 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.8, 0.36, ROOM_D + 0.8), plinthMat);
  plinth.userData.noMerge = true;
  plinth.renderOrder = 2;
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
    [-ROOM_W / 2 + 0.08, 0],
    [ROOM_W / 2 - 0.08, 0],
  ];
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, ROOM_H, 0.38), colMat);
    col.position.set(cx, ROOM_H / 2, cz);
    col.userData.noMerge = true;
    col.castShadow = true;
    col.receiveShadow = true;
    roomGroup.add(col);
  }

  // The narrow north window frames the waterfront at the center of the panorama.
  const skyMat = new THREE.MeshBasicMaterial({ map: skyDayTex });
  const skyWindow = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.35), skyMat);
  const windowUV = skyWindow.geometry.getAttribute('uv');
  for (let i = 0; i < windowUV.count; i++) {
    windowUV.setXY(i, 0.07 + 0.82 * windowUV.getX(i), 0.25 + 0.45 * windowUV.getY(i));
  }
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
  const makeStrip = (w, d, x, z) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), ledStripMat);
    strip.position.set(x, 0.09, z);
    roomGroup.add(strip);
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

  // Ceiling + industrial trusses and skylights (hidden in Room Map)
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
  // Skylight panels. Their pools of light are evaluated on the room surfaces.
  const skylightMat = new THREE.MeshBasicMaterial({ color: '#e6f3ef' });
  for (const sx of [-3.4, 0, 3.4]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 4.4), skylightMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(sx, ROOM_H - 0.02, -0.5);
    ceilingGroup.add(panel);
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

  // A single translucent draw adds soft contact shadows under furniture.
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
    if (graphicsMode !== 'low') {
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

  function ensureNightAssets() {
    if (!floorTexNight) floorTexNight = createFloorTextures(true);
    if (!wallTexNight) wallTexNight = createWallTexture(currentSeedLabel, true);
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
    const office = archMode === 'real_office';
    renderer.setLight(isNightMode, office);
    dustPoints.visible = !office && graphicsMode !== 'low';
    if (office) {
      realOffice.setNightMode(isNightMode);
      scene.background.set(isNightMode ? '#091a32' : '#b6d4e9');
      applyVisibility();
      return;
    }
    scene.background.set(isNightMode ? '#081520' : '#c6d8d2');
    if (isNightMode) {
      ensureNightAssets();
      floorMat.map = floorTexNight.map;
      floorMat.normalMap = floorTexNight.normalMap;
      floorMat.roughness = 0.3;
      floorMat.metalness = 0.28;
      wallMat.map = wallTexNight;
      skyMat.map = skyline(true);
      chevMat.emissiveIntensity = 1.65;
      ledStripMat.color.set('#2cf2ff');
      floorGlowMat.opacity = 0.28;
      skylightMat.color.set('#0d1c29');
      tubeMat.color.set('#ffdfa8');
      dustMat.color.set('#44f5ff');
      dustMat.opacity = 0.5;
    } else {
      floorMat.map = floorTexDay.map;
      floorMat.normalMap = floorTexDay.normalMap;
      floorMat.roughness = 0.72;
      floorMat.metalness = 0.08;
      wallMat.map = wallTexDay;
      skyMat.map = skyDayTex;
      chevMat.emissiveIntensity = 0.35;
      ledStripMat.color.set('#1f7d6e');
      floorGlowMat.opacity = 0.04;
      skylightMat.color.set('#e8f4f0');
      tubeMat.color.set('#e6ecea');
      dustMat.color.set('#ffe6a3');
      dustMat.opacity = 0.4;
    }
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

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const mobile = w <= 760 || window.matchMedia?.('(pointer: coarse)').matches;
    const dpr = window.devicePixelRatio || 1;
    const ratio = renderRatio(graphicsMode, w, h, dpr, mobile, auto.scale);
    renderer.resize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)));
  }

  function applyGraphicsQuality(mode) {
    graphicsMode = mode || 'auto';
    auto.reset();
    renderer.setQuality(graphicsMode);
    dustPoints.visible = archMode !== 'real_office' && graphicsMode !== 'low';
    resize();
  }

  function adaptQuality(dt) {
    if (graphicsMode !== 'auto' || !auto.sample(dt)) return false;
    renderer.setQuality(graphicsMode, auto.scale);
    resize();
    dustPoints.visible = archMode !== 'real_office' && auto.scale === 1;
    return true;
  }

  function render(props, warm = false) {
    updateContacts(props);
    renderer.render(scene, camera, warm);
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
      renderer.flash(impactPosition, impactColor, impactPeak * (impactLife / impactDuration));
    }
  }

  applyGraphicsQuality(initialQuality);

  return {
    render,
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

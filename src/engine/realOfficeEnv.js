import * as THREE from 'three';
import {
  createOfficeTileFloorTextures,
  createConcreteCeilingTexture,
} from './realOfficeTextures.js';
import { ROOM_W, ROOM_D } from '../rooms/dimensions.js';
import { createDustTexture } from './textures.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

export const OFFICE_H = 3.88;

export function createRealOfficeArchitecture(scene, skyline) {
  const group = new THREE.Group();
  const ceilingGroup = new THREE.Group();
  group.visible = false;
  ceilingGroup.visible = false;
  scene.add(group);
  scene.add(ceilingGroup);

  const floorTexDay = createOfficeTileFloorTextures(false);
  let floorTexNight = null;
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexDay.map,
    normalMap: floorTexDay.normalMap,
    roughness: 0.56,
    metalness: 0.1,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W + 0.4, ROOM_D + 0.4), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData.noMerge = true;
  group.add(floor);

  // Dark gray architectural plinth underneath for clean overhead map
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_W + 0.8, 0.34, ROOM_D + 0.8),
    new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.85 })
  );
  plinth.userData.noMerge = true;
  plinth.renderOrder = 2;
  plinth.position.y = -0.18;
  group.add(plinth);

  // Clear glazing, frosted partitions and roller shades.
  const wallWhiteMat = new THREE.MeshStandardMaterial({ color: '#efefeb', roughness: 0.88, metalness: 0.02 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#1e2124', roughness: 0.52, metalness: 0.25 });
  const aluBlackMat = new THREE.MeshStandardMaterial({ color: '#171a1c', roughness: 0.34, metalness: 0.72 });
  const glassClearMat = new THREE.MeshLambertMaterial({
    color: '#dcebf0',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glassFrostedMat = new THREE.MeshLambertMaterial({
    color: '#e2e6e5',
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
  });
  const blindMat = new THREE.MeshLambertMaterial({
    color: '#eee6d4',
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
  });

  // === WEST WALL (x = -7): Frosted glass partition + double doors leading to lit hallway ===
  const corridorFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, ROOM_D + 0.4),
    new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.65 })
  );
  corridorFloor.rotation.x = -Math.PI / 2;
  corridorFloor.position.set(-ROOM_W / 2 - 1.3, -0.005, 0);
  group.add(corridorFloor);

  const corridorBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, OFFICE_H, ROOM_D + 0.4),
    new THREE.MeshStandardMaterial({ color: '#e6e4dc', roughness: 0.9 })
  );
  corridorBack.position.set(-ROOM_W / 2 - 2.6, OFFICE_H / 2, 0);
  group.add(corridorBack);

  // Subtle hallway warm light tint (no extra PointLight for perf)
  const hallGlowMat = new THREE.MeshBasicMaterial({ color: '#fff3d8' });
  const hallGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 4.5),
    hallGlowMat
  );
  hallGlow.rotation.x = Math.PI / 2;
  hallGlow.position.set(-ROOM_W / 2 - 1.3, OFFICE_H - 0.12, 1.0);
  group.add(hallGlow);

  // Upper white header transom above glass wall
  const westHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, ROOM_D + 0.2), wallWhiteMat);
  westHeader.position.set(-ROOM_W / 2, OFFICE_H - 0.46, 0);
  group.add(westHeader);

  // Top & bottom aluminum tracks
  const westBotTrack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, ROOM_D), aluBlackMat);
  westBotTrack.position.set(-ROOM_W / 2, 0.04, 0);
  const westTopTrack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, ROOM_D), aluBlackMat);
  westTopTrack.position.set(-ROOM_W / 2, 2.94, 0);
  group.add(westBotTrack, westTopTrack);

  // Glass panels & vertical mullions (doorway opening between z = 1.6 and z = 3.8)
  const doorZStart = 1.8;
  const doorZEnd = 4.0;
  const mullionZs = [-6.0, -4.0, -2.0, 0.0, doorZStart, 2.9, doorZEnd, 6.0];
  for (const mz of mullionZs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.98, 0.09), aluBlackMat);
    m.position.set(-ROOM_W / 2, 1.49, mz);
    group.add(m);
  }
  // Frosted bays
  const addWestBay = (z0, z1, isDoor = false) => {
    const len = z1 - z0;
    const zc = (z0 + z1) / 2;
    const frostH = isDoor ? 0 : 2.15;
    if (!isDoor) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.06, frostH), glassFrostedMat);
      f.position.set(-ROOM_W / 2, 0.08 + frostH / 2, zc);
      f.rotation.y = Math.PI / 2;
      group.add(f);
      const topClear = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.06, 2.92 - 0.08 - frostH), glassClearMat);
      topClear.position.set(-ROOM_W / 2, 0.08 + frostH + (2.92 - 0.08 - frostH) / 2, zc);
      topClear.rotation.y = Math.PI / 2;
      group.add(topClear);
    } else {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, 2.84), glassClearMat);
      d.position.set(-ROOM_W / 2, 1.5, zc);
      d.rotation.y = Math.PI / 2;
      group.add(d);
    }
  };
  addWestBay(-6.0, -4.0);
  addWestBay(-4.0, -2.0);
  addWestBay(-2.0, 0.0);
  addWestBay(0.0, doorZStart);
  addWestBay(doorZStart, 2.9, true);
  addWestBay(2.9, doorZEnd, true);
  addWestBay(doorZEnd, 6.0);

  // Iconic long black tubular vertical handles on double glass door (frame 1, 12)
  for (const hz of [2.78, 3.02]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 10), aluBlackMat);
    handle.position.set(-ROOM_W / 2 + 0.08, 1.24, hz);
    group.add(handle);
    for (const sy of [0.92, 1.56]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.028), aluBlackMat);
      post.position.set(-ROOM_W / 2 + 0.04, sy, hz);
      group.add(post);
    }
  }

  // === NORTH WALL (z = -6): Frosted glass west section (-7..-1.2) + straight glass window with cream blinds (-1.2..2.0) ===
  const northFrostW = 5.8;
  const northHeader = new THREE.Mesh(new THREE.BoxGeometry(northFrostW, 0.92, 0.14), wallWhiteMat);
  northHeader.position.set(-ROOM_W / 2 + northFrostW / 2, OFFICE_H - 0.46, -ROOM_D / 2);
  group.add(northHeader);
  const northFrost = new THREE.Mesh(new THREE.PlaneGeometry(northFrostW - 0.1, 2.86), glassFrostedMat);
  northFrost.position.set(-ROOM_W / 2 + northFrostW / 2, 1.48, -ROOM_D / 2);
  group.add(northFrost);
  for (const nx of [-7.0, -4.1, -1.2]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.98, 0.09), aluBlackMat);
    m.position.set(nx, 1.49, -ROOM_D / 2);
    group.add(m);
  }
  // White structural wall pilaster between frosted partition & panoramic blinds (Frame 10 wall for Aquaman poster!)
  const posterWall = new THREE.Mesh(new THREE.BoxGeometry(1.15, OFFICE_H, 0.24), wallWhiteMat);
  posterWall.position.set(-1.15, OFFICE_H / 2, -ROOM_D / 2 + 0.06);
  posterWall.receiveShadow = true;
  group.add(posterWall);
  const posterSkirt = new THREE.Mesh(new THREE.BoxGeometry(1.17, 0.15, 0.26), skirtMat);
  posterSkirt.position.set(-1.15, 0.075, -ROOM_D / 2 + 0.06);
  group.add(posterSkirt);

  // Light switch next to Aquaman poster wall (Frame 10 detail)
  const lightSwitch = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.12, 0.02),
    new THREE.MeshStandardMaterial({ color: '#e2e2dd', roughness: 0.4 })
  );
  lightSwitch.position.set(-0.85, 1.26, -ROOM_D / 2 + 0.19);
  group.add(lightSwitch);

  // Straight panoramic window with cream roller blinds (-0.55..2.0)
  const straightWinW = 2.6;
  const nWinGlass = new THREE.Mesh(new THREE.PlaneGeometry(straightWinW, OFFICE_H - 0.18), glassClearMat);
  nWinGlass.position.set(0.72, (OFFICE_H - 0.18) / 2 + 0.08, -ROOM_D / 2);
  group.add(nWinGlass);
  const nWinSkirt = new THREE.Mesh(new THREE.BoxGeometry(straightWinW + 0.2, 0.14, 0.16), skirtMat);
  nWinSkirt.position.set(0.72, 0.07, -ROOM_D / 2);
  group.add(nWinSkirt);
  // Lift the roller shade above eye height for a clear sightline to the skyline.
  const nBlind = new THREE.Mesh(new THREE.PlaneGeometry(straightWinW - 0.08, OFFICE_H * 0.38), blindMat);
  nBlind.position.set(0.72, OFFICE_H * 0.81, -ROOM_D / 2 + 0.06);
  group.add(nBlind);
  const nBlindBar = new THREE.Mesh(new THREE.BoxGeometry(straightWinW - 0.06, 0.04, 0.04), aluBlackMat);
  nBlindBar.position.set(0.72, OFFICE_H * 0.62, -ROOM_D / 2 + 0.06);
  group.add(nBlindBar);
  for (const mx of [-0.56, 0.72, 2.0]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, OFFICE_H, 0.1), aluBlackMat);
    m.position.set(mx, OFFICE_H / 2, -ROOM_D / 2);
    group.add(m);
  }

  // === CURVED PANORAMIC CORNER WINDOW (Frames 2, 3, 4, 5, 6, 8) ===
  const curveCenterX = 2.0;
  const curveCenterZ = -1.0;
  const curveR = 5.0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const a0 = -Math.PI / 2 + (i / segs) * (Math.PI / 2);
    const a1 = -Math.PI / 2 + ((i + 1) / segs) * (Math.PI / 2);
    const am = (a0 + a1) / 2;
    const x0 = curveCenterX + Math.cos(a0) * curveR;
    const z0 = curveCenterZ + Math.sin(a0) * curveR;
    const x1 = curveCenterX + Math.cos(a1) * curveR;
    const z1 = curveCenterZ + Math.sin(a1) * curveR;
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const xm = (x0 + x1) / 2;
    const zm = (z0 + z1) / 2;
    const rotY = -am - Math.PI / 2;

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(segLen, OFFICE_H - 0.14), glassClearMat);
    pane.position.set(xm, OFFICE_H / 2, zm);
    pane.rotation.y = rotY;
    group.add(pane);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.04, 0.15, 0.16), skirtMat);
    sill.position.set(xm, 0.075, zm);
    sill.rotation.y = rotY;
    group.add(sill);

    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.085, OFFICE_H, 0.12), aluBlackMat);
    mullion.position.set(x1, OFFICE_H / 2, z1);
    mullion.rotation.y = rotY;
    group.add(mullion);

    // First curved bay gets a roller blind half-down for authentic transition
    if (i === 0) {
      const cb = new THREE.Mesh(new THREE.PlaneGeometry(segLen - 0.06, OFFICE_H * 0.44), blindMat);
      cb.position.set(xm - Math.cos(am) * 0.06, OFFICE_H - (OFFICE_H * 0.44) / 2, zm - Math.sin(am) * 0.06);
      cb.rotation.y = rotY;
      group.add(cb);
    }
  }

  // Straight East wall south of curved window (z = -1.0 to +6.0)
  const eastWallLen = 7.0;
  const eastWinGlass = new THREE.Mesh(new THREE.PlaneGeometry(eastWallLen, OFFICE_H - 0.16), glassClearMat);
  eastWinGlass.position.set(ROOM_W / 2, OFFICE_H / 2, -1.0 + eastWallLen / 2);
  eastWinGlass.rotation.y = -Math.PI / 2;
  group.add(eastWinGlass);
  const eastSill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, eastWallLen), skirtMat);
  eastSill.position.set(ROOM_W / 2, 0.075, -1.0 + eastWallLen / 2);
  group.add(eastSill);
  for (const ez of [1.3, 3.65, 5.95]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, OFFICE_H, 0.085), aluBlackMat);
    m.position.set(ROOM_W / 2, OFFICE_H / 2, ez);
    group.add(m);
  }

  // South wall behind player
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.3, OFFICE_H, 0.24), wallWhiteMat);
  southWall.position.set(0, OFFICE_H / 2, ROOM_D / 2 + 0.12);
  southWall.receiveShadow = true;
  group.add(southWall);
  const southSkirt = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W + 0.2, 0.15, 0.26), skirtMat);
  southSkirt.position.set(0, 0.075, ROOM_D / 2 + 0.1);
  group.add(southSkirt);

  // Exterior Panama City panoramic cyclorama wrapping North & East
  const skyMat = new THREE.MeshBasicMaterial({ map: skyline(false), side: THREE.BackSide });
  const cyclorama = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 11.5, 36, 1, true, Math.PI * 0.45, Math.PI * 1.1),
    skyMat
  );
  cyclorama.position.set(1.0, 3.4, -0.5);
  cyclorama.renderOrder = 1; // Shade the skyline only through visible windows.
  group.add(cyclorama);

  // === CENTRAL WHITE STRUCTURAL COLUMN (holds Grafana TV in Frames 2, 4, 5, 6) ===
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.86, OFFICE_H, 0.86), wallWhiteMat);
  col.position.set(2.35, OFFICE_H / 2, -2.55);
  col.userData.noMerge = true;
  col.castShadow = true;
  col.receiveShadow = true;
  group.add(col);
  const colSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.15, 0.89), skirtMat);
  colSkirt.position.set(2.35, 0.075, -2.55);
  group.add(colSkirt);

  // === REALISTIC SPLIT CEILING (hidden in Room Map M) ===
  // 1) Exposed concrete slab + white HVAC ducts on west/mid side
  const concreteTex = createConcreteCeilingTexture();
  const concreteMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.92, side: THREE.DoubleSide });
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W + 0.4, ROOM_D + 0.4), concreteMat);
  slab.rotation.x = Math.PI / 2;
  slab.position.y = OFFICE_H;
  ceilingGroup.add(slab);

  // White HVAC rectangular ducts running across concrete zone (Frame 2, 9, 11)
  const hvacMat = new THREE.MeshStandardMaterial({ color: '#e4e5e0', roughness: 0.65, metalness: 0.12 });
  const ventMat = new THREE.MeshStandardMaterial({ color: '#53626a', roughness: 0.5 });
  for (const dx of [-3.4, -1.0]) {
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, ROOM_D - 1.2), hvacMat);
    duct.position.set(dx, OFFICE_H - 0.24, -0.2);
    ceilingGroup.add(duct);
    // Air diffuser vents
    for (const vz of [-3.6, 0.8, 3.8]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), ventMat);
      vent.position.set(dx, OFFICE_H - 0.415, vz);
      ceilingGroup.add(vent);
      for (let i = -3; i <= 3; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.032), hvacMat);
        fin.rotation.x = -0.45;
        fin.position.set(dx, OFFICE_H - 0.44, vz + i * 0.065);
        ceilingGroup.add(fin);
      }
    }
  }

  // Suspended linear LED office light bars (Frame 11)
  const linearLedMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const linearBarCoords = [
    [-2.4, -1.2],
    [-2.4, 2.2],
    [0.2, 1.8],
  ];
  for (const [lx, lz] of linearBarCoords) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.088, 2.64), aluBlackMat);
    frame.position.set(lx, OFFICE_H - 0.43, lz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 2.6), linearLedMat);
    bar.position.set(lx, OFFICE_H - 0.48, lz);
    ceilingGroup.add(frame, bar);
    for (const end of [-1, 1]) {
      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.39, 0.009), aluBlackMat);
      cable.position.set(lx, OFFICE_H - 0.19, lz + end * 1.12);
      ceilingGroup.add(cable);
    }
  }

  // 2) Smooth white gypsum drop ceiling over curved corner with warm recessed downlights (Frames 4, 5, 6)
  const gypsum = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.38, 7.6), wallWhiteMat);
  gypsum.position.set(3.4, OFFICE_H - 0.18, -2.2);
  ceilingGroup.add(gypsum);
  const downlightMat = new THREE.MeshBasicMaterial({ color: '#fff3d4' });
  const spillMat = new THREE.MeshBasicMaterial({
    map: createDustTexture(), color: '#ffe7b6', transparent: true,
    blending: THREE.AdditiveBlending, opacity: 0.25, depthWrite: false,
  });
  for (const [dx, dz] of [[1.4, -1.0], [3.6, -1.0], [5.1, -1.6], [2.4, -4.4], [4.4, -3.8]]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.126, 0.035, 20), aluBlackMat);
    rim.position.set(dx, OFFICE_H - 0.375, dz);
    const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 20), downlightMat);
    dl.position.set(dx, OFFICE_H - 0.38, dz);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.24), spillMat);
    spill.position.set(dx, OFFICE_H - 0.405, dz);
    spill.rotation.x = Math.PI / 2;
    ceilingGroup.add(rim, dl, spill);
  }

  // Collapse static office mullions, glass bays, sills, ducts, vents, and LED bars into minimal draw calls
  mergeGroupMeshes(group);
  mergeGroupMeshes(ceilingGroup);

  function ensureNight() {
    if (!floorTexNight) floorTexNight = createOfficeTileFloorTextures(true);
  }

  function setNightMode(isNight) {
    if (isNight) {
      ensureNight();
      floorMat.map = floorTexNight.map;
      floorMat.normalMap = floorTexNight.normalMap;
      floorMat.roughness = 0.42;
      floorMat.metalness = 0.2;
      skyMat.map = skyline(true);
      blindMat.color.set('#3f464d');
      hallGlowMat.color.set('#ffd9a0');
      linearLedMat.color.set('#e8f4ff');
      downlightMat.color.set('#ffd9a0');
    } else {
      floorMat.map = floorTexDay.map;
      floorMat.normalMap = floorTexDay.normalMap;
      floorMat.roughness = 0.56;
      floorMat.metalness = 0.1;
      skyMat.map = skyline(false);
      blindMat.color.set('#eee6d4');
      hallGlowMat.color.set('#fff5e0');
      linearLedMat.color.set('#ffffff');
      downlightMat.color.set('#fff5dc');
    }
    floorMat.needsUpdate = true;
    skyMat.needsUpdate = true;
  }

  return {
    group,
    ceilingGroup,
    setNightMode,
  };
}

import * as THREE from 'three';
import {
  createScreenTexture,
  createCrackTexture,
  createWoodTexture,
  createCeramicTexture,
  createPosterTexture,
  createMarqueeTexture,
} from '../engine/textures.js';
import { buildRealOfficeProp } from './realOfficeProps.js';
import { mergeGroupMeshes } from '../utils/meshOptimize.js';

let cachedAssets = null;
let propIdSeq = 1;

function getSharedAssets(seedText) {
  if (cachedAssets && cachedAssets.seedText === seedText) return cachedAssets;
  const woodTex = createWoodTexture();
  const crackTex = createCrackTexture();
  const marqueeTex = createMarqueeTexture();
  const screens = [];
  const screensCracked = new Array(6).fill(null);
  for (let i = 0; i < 6; i++) {
    screens.push(createScreenTexture(i, seedText, false));
  }
  const ceramicTex = [0, 1, 2].map((s) => createCeramicTexture(s));
  const posterTex = [0, 1].map((v) => createPosterTexture(seedText, v));

  cachedAssets = {
    seedText,
    woodMat: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.04 }),
    darkMetalMat: new THREE.MeshStandardMaterial({ color: '#1b2626', roughness: 0.36, metalness: 0.78 }),
    steelMat: new THREE.MeshStandardMaterial({ color: '#b4bfbc', roughness: 0.28, metalness: 0.85 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: '#e4ebe8', roughness: 0.14, metalness: 0.94 }),
    plasticDarkMat: new THREE.MeshStandardMaterial({ color: '#222a2a', roughness: 0.56, metalness: 0.12 }),
    plasticLightMat: new THREE.MeshStandardMaterial({ color: '#e2dfd4', roughness: 0.58, metalness: 0.04 }),
    inkMat: new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.5, metalness: 0.18 }),
    redMat: new THREE.MeshStandardMaterial({ color: '#f33919', roughness: 0.35, metalness: 0.28 }),
    limeMat: new THREE.MeshStandardMaterial({ color: '#d2ff47', emissive: '#a4d91a', emissiveIntensity: 0.55, roughness: 0.3 }),
    glassClearMat: new THREE.MeshStandardMaterial({
      color: '#d8f6f2',
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.14,
      envMapIntensity: 1.2,
      side: THREE.DoubleSide,
    }),
    glassGreenMat: new THREE.MeshStandardMaterial({
      color: '#16855c',
      transparent: true,
      opacity: 0.78,
      roughness: 0.12,
      metalness: 0.12,
    }),
    glassAmberMat: new THREE.MeshStandardMaterial({
      color: '#c46a18',
      transparent: true,
      opacity: 0.82,
      roughness: 0.14,
      metalness: 0.1,
    }),
    glassBlueMat: new THREE.MeshStandardMaterial({
      color: '#2d9fd4',
      transparent: true,
      opacity: 0.62,
      roughness: 0.1,
      metalness: 0.12,
    }),
    crackTex,
    marqueeTex,
    screens,
    getCrackedScreen(idx) {
      const i = idx % 6;
      if (!screensCracked[i]) screensCracked[i] = createScreenTexture(i, seedText, true);
      return screensCracked[i];
    },
    ceramicMats: ceramicTex.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.2, metalness: 0.05 })),
    posterTex,
  };
  return cachedAssets;
}

function enableShadows(group, meta) {
  const maxDim = meta?.halfExtents
    ? Math.max(meta.halfExtents.x, meta.halfExtents.y, meta.halfExtents.z)
    : 0.2;
  const allowCast = maxDim >= 0.36 && !meta?.wallMounted && !meta?.hanging;
  group.traverse((child) => {
    if (child.isMesh) {
      const geo = child.geometry;
      if (geo && !geo.boundingSphere) geo.computeBoundingSphere();
      const r = geo?.boundingSphere?.radius ?? 0.2;
      child.castShadow = allowCast && r >= 0.24;
      child.receiveShadow = r >= 0.45;
    }
  });
}

function addCrackPlane(parent, w, h, x, y, z, ry, crackTex) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
  );
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.visible = false;
  parent.add(m);
  return m;
}

export function createProp(type, opts = {}) {
  const seedText = opts.seedText || 'DEMO';
  const assets = getSharedAssets(seedText);
  const variant = opts.variant ?? 0;
  const g = new THREE.Group();
  let meta = {
    type,
    nameEs: 'Objeto',
    nameEn: 'Object',
    material: 'wood',
    value: 100,
    maxHp: 30,
    mass: 10,
    liftable: true,
    supportTopY: null,
    halfExtents: new THREE.Vector3(0.3, 0.3, 0.3),
    extraDebris: null,
    hanging: false,
    wallMounted: false,
    explosive: false,
  };
  let crackMeshes = [];
  let screenMat = null;
  let screenVariant = variant;
  let onRealCrackScreen = null;

  switch (type) {
    case 'office_desk': {
      meta = { ...meta, nameEs: 'Escritorio de Roble', nameEn: 'Oak Desk', material: 'wood', value: 450, maxHp: 90, mass: 36, liftable: false, supportTopY: 0.78, halfExtents: new THREE.Vector3(1.1, 0.39, 0.5) };
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.0), assets.woodMat);
      top.position.y = 0.74;
      g.add(top);
      // Steel frame legs
      for (const lx of [-0.98, 0.98]) {
        for (const lz of [-0.42, 0.42]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), assets.darkMetalMat);
          leg.position.set(lx, 0.36, lz);
          g.add(leg);
        }
      }
      // Drawer pedestal
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.86), assets.inkMat);
      ped.position.set(0.72, 0.38, 0);
      g.add(ped);
      for (const dy of [0.22, 0.4, 0.58]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.04), assets.steelMat);
        handle.position.set(0.72, dy, 0.44);
        g.add(handle);
      }
      // Modesty back panel
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.42, 0.04), assets.woodMat);
      back.position.set(-0.08, 0.52, -0.42);
      g.add(back);
      break;
    }

    case 'glass_table': {
      meta = { ...meta, nameEs: 'Mesa de Cristal', nameEn: 'Glass Table', material: 'glass', value: 520, maxHp: 42, mass: 26, liftable: false, supportTopY: 0.76, halfExtents: new THREE.Vector3(1.05, 0.38, 0.58) };
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 1.15), assets.glassClearMat.clone());
      top.position.y = 0.735;
      g.add(top);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.04, 1.09), assets.darkMetalMat);
      frame.position.y = 0.695;
      // Cutout frame look using 4 rails
      g.remove(frame);
      for (const sz of [-0.52, 0.52]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.04, 0.05), assets.chromeMat);
        r.position.set(0, 0.695, sz);
        g.add(r);
      }
      for (const sx of [-1.0, 1.0]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 1.09), assets.chromeMat);
        r.position.set(sx, 0.695, 0);
        g.add(r);
      }
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-0.48, 0.48]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.7, 10), assets.chromeMat);
          leg.position.set(lx, 0.35, lz);
          g.add(leg);
        }
      }
      const c = addCrackPlane(g, 1.4, 0.95, 0, 0.765, 0, 0, assets.crackTex);
      c.rotation.x = -Math.PI / 2;
      crackMeshes.push(c);
      break;
    }

    case 'metal_shelf': {
      meta = { ...meta, nameEs: 'Estantería Industrial', nameEn: 'Industrial Shelf', material: 'metal', value: 380, maxHp: 82, mass: 28, liftable: false, supportTopY: 1.56, halfExtents: new THREE.Vector3(0.92, 0.85, 0.28) };
      for (const lx of [-0.88, 0.88]) {
        for (const lz of [-0.24, 0.24]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.66, 0.05), assets.inkMat);
          post.position.set(lx, 0.83, lz);
          g.add(post);
        }
      }
      for (const sy of [0.18, 0.82, 1.52]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.045, 0.54), assets.steelMat);
        shelf.position.y = sy;
        g.add(shelf);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.04, 0.02), assets.redMat);
        lip.position.set(0, sy + 0.02, 0.26);
        g.add(lip);
      }
      break;
    }

    case 'glass_wall': {
      meta = { ...meta, nameEs: 'Mampara de Cristal', nameEn: 'Glass Partition', material: 'glass', value: 600, maxHp: 38, mass: 34, liftable: false, halfExtents: new THREE.Vector3(1.15, 1.1, 0.09) };
      const pane = new THREE.Mesh(new THREE.BoxGeometry(2.18, 2.04, 0.035), assets.glassClearMat.clone());
      pane.position.y = 1.08;
      g.add(pane);
      // Aluminum mullions
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.09, 0.11), assets.darkMetalMat);
      top.position.y = 2.12;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.14), assets.darkMetalMat);
      bot.position.y = 0.06;
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.16, 0.11), assets.darkMetalMat);
      left.position.set(-1.12, 1.08, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.16, 0.11), assets.darkMetalMat);
      right.position.set(1.12, 1.08, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.08, 0.042), assets.limeMat);
      stripe.position.y = 1.08;
      g.add(top, bot, left, right, stripe);
      crackMeshes.push(addCrackPlane(g, 1.75, 1.65, 0, 1.08, 0.03, 0, assets.crackTex));
      crackMeshes.push(addCrackPlane(g, 1.75, 1.65, 0, 1.08, -0.03, Math.PI, assets.crackTex));
      break;
    }

    case 'ultrawide_monitor': {
      meta = { ...meta, nameEs: 'Monitor Ultrawide', nameEn: 'Ultrawide Monitor', material: 'electronics', value: 580, maxHp: 28, mass: 7.5, halfExtents: new THREE.Vector3(0.46, 0.28, 0.14) };
      screenVariant = variant;
      screenMat = new THREE.MeshStandardMaterial({
        map: assets.screens[screenVariant % 6],
        emissiveMap: assets.screens[screenVariant % 6],
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.45,
        roughness: 0.18,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.22), assets.darkMetalMat);
      base.position.y = 0.0125;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.05), assets.darkMetalMat);
      neck.position.set(0, 0.13, -0.06);
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 0.045), assets.plasticDarkMat);
      chassis.position.set(0, 0.34, 0.01);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.33), screenMat);
      panel.position.set(0, 0.34, 0.036);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.01), assets.limeMat);
      led.position.set(0.34, 0.165, 0.036);
      g.add(base, neck, chassis, panel, led);
      crackMeshes.push(addCrackPlane(g, 0.72, 0.32, 0, 0.34, 0.042, 0, assets.crackTex));
      break;
    }

    case 'crt_monitor': {
      meta = { ...meta, nameEs: 'Monitor CRT Retro', nameEn: 'Retro CRT TV', material: 'electronics', value: 320, maxHp: 38, mass: 16, halfExtents: new THREE.Vector3(0.28, 0.25, 0.26) };
      screenVariant = variant;
      screenMat = new THREE.MeshStandardMaterial({
        map: assets.screens[screenVariant % 6],
        emissiveMap: assets.screens[screenVariant % 6],
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.48,
        roughness: 0.16,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.38), assets.plasticLightMat);
      body.position.set(0, 0.25, 0.02);
      const hump = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.2), assets.plasticLightMat);
      hump.position.set(0, 0.26, -0.22);
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.36, 0.04), assets.plasticDarkMat);
      bezel.position.set(0, 0.27, 0.21);
      const tube = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.3), screenMat);
      tube.position.set(0, 0.27, 0.233);
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.02), assets.redMat);
      btn.position.set(0.18, 0.07, 0.218);
      g.add(body, hump, bezel, tube, btn);
      crackMeshes.push(addCrackPlane(g, 0.36, 0.28, 0, 0.27, 0.24, 0, assets.crackTex));
      break;
    }

    case 'pc_tower': {
      meta = { ...meta, nameEs: 'Torre Gaming RGB', nameEn: 'Gaming PC Tower', material: 'electronics', value: 640, maxHp: 46, mass: 12, halfExtents: new THREE.Vector3(0.14, 0.26, 0.25) };
      const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.46), assets.darkMetalMat);
      caseBody.position.y = 0.25;
      // Tempered glass side panel showing interior GPU & glowing fan
      const side = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.44), assets.glassClearMat);
      side.position.set(0.123, 0.25, 0);
      side.rotation.y = Math.PI / 2;
      const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 20), assets.limeMat);
      fanRing.position.set(0.112, 0.34, 0.1);
      fanRing.rotation.y = Math.PI / 2;
      const gpu = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.26), assets.redMat);
      gpu.position.set(0.04, 0.22, -0.02);
      const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.42, 0.015), new THREE.MeshBasicMaterial({ color: '#2cf2ff' }));
      frontStrip.position.set(-0.08, 0.25, 0.233);
      g.add(caseBody, side, fanRing, gpu, frontStrip);
      break;
    }

    case 'office_printer': {
      meta = { ...meta, nameEs: 'Impresora de Oficina', nameEn: 'Office Printer', material: 'electronics', value: 490, maxHp: 42, mass: 14, halfExtents: new THREE.Vector3(0.32, 0.21, 0.26), extraDebris: 'paper' };
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.46), assets.plasticLightMat);
      lower.position.y = 0.12;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.44), assets.plasticDarkMat);
      upper.position.set(0, 0.31, -0.01);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.22), assets.plasticLightMat);
      tray.position.set(0, 0.14, 0.28);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.2), new THREE.MeshStandardMaterial({ color: '#fcfcf9', roughness: 0.9 }));
      paper.position.set(0, 0.17, 0.26);
      const topPaper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.015, 0.18), new THREE.MeshStandardMaterial({ color: '#fcfcf9', roughness: 0.9 }));
      topPaper.position.set(0, 0.4, -0.14);
      topPaper.rotation.x = 0.25;
      const status = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.02), assets.redMat);
      status.position.set(0.18, 0.28, 0.225);
      g.add(lower, upper, tray, paper, topPaper, status);
      break;
    }

    case 'mechanical_keyboard': {
      meta = { ...meta, nameEs: 'Teclado Mecánico', nameEn: 'Mech Keyboard', material: 'electronics', value: 160, maxHp: 18, mass: 1.8, halfExtents: new THREE.Vector3(0.22, 0.03, 0.09), extraDebris: 'keys' };
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.032, 0.16), assets.darkMetalMat);
      frame.position.y = 0.016;
      g.add(frame);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 11; c++) {
          const isAccent = (r === 0 && c === 0) || (r === 2 && c === 10);
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(0.029, 0.018, 0.026),
            isAccent ? assets.redMat : c === 5 && r === 3 ? assets.limeMat : assets.plasticLightMat
          );
          cap.position.set(-0.18 + c * 0.036, 0.036, -0.05 + r * 0.033);
          g.add(cap);
        }
      }
      break;
    }

    case 'glass_bottle': {
      const bottleMats = [assets.glassGreenMat, assets.glassAmberMat, assets.glassClearMat];
      meta = { ...meta, nameEs: 'Botella de Cristal', nameEn: 'Glass Bottle', material: 'glass', value: 35, maxHp: 10, mass: 0.9, halfExtents: new THREE.Vector3(0.055, 0.165, 0.055) };
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.048, 0.0),
        new THREE.Vector2(0.05, 0.14),
        new THREE.Vector2(0.044, 0.19),
        new THREE.Vector2(0.019, 0.24),
        new THREE.Vector2(0.019, 0.31),
        new THREE.Vector2(0.023, 0.325),
        new THREE.Vector2(0.016, 0.33),
      ];
      const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), bottleMats[variant % bottleMats.length]);
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0515, 0.0515, 0.08, 12, 1, true),
        new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? '#f6f3e8' : '#092922', roughness: 0.85, side: THREE.DoubleSide })
      );
      label.position.y = 0.09;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.024, 10), variant % 2 === 0 ? assets.redMat : assets.limeMat);
      cap.position.y = 0.325;
      g.add(lathe, label, cap);
      break;
    }

    case 'wine_crate_rack': {
      meta = { ...meta, nameEs: 'Caja de Botellas', nameEn: 'Bottle Crate', material: 'wood', value: 180, maxHp: 34, mass: 9, halfExtents: new THREE.Vector3(0.26, 0.16, 0.19), extraDebris: 'glass' };
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.36), assets.woodMat);
      box.position.y = 0.09;
      g.add(box);
      for (let i = 0; i < 6; i++) {
        const bx = -0.15 + (i % 3) * 0.15;
        const bz = i < 3 ? -0.075 : 0.075;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.24, 10), i % 2 === 0 ? assets.glassGreenMat : assets.glassAmberMat);
        neck.position.set(bx, 0.19, bz);
        g.add(neck);
      }
      break;
    }

    case 'ceramic_vase': {
      meta = { ...meta, nameEs: 'Jarrón de Porcelana', nameEn: 'Ceramic Vase', material: 'ceramic', value: 240, maxHp: 20, mass: 4.5, halfExtents: new THREE.Vector3(0.14, 0.26, 0.14) };
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.09, 0.0),
        new THREE.Vector2(0.14, 0.14),
        new THREE.Vector2(0.15, 0.27),
        new THREE.Vector2(0.085, 0.39),
        new THREE.Vector2(0.07, 0.45),
        new THREE.Vector2(0.1, 0.51),
        new THREE.Vector2(0.086, 0.515),
      ];
      const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), assets.ceramicMats[variant % assets.ceramicMats.length]);
      g.add(vase);
      break;
    }

    case 'plate_stack': {
      meta = { ...meta, nameEs: 'Pila de Platos', nameEn: 'Plate Stack', material: 'ceramic', value: 140, maxHp: 16, mass: 3.5, halfExtents: new THREE.Vector3(0.16, 0.11, 0.16) };
      for (let i = 0; i < 6; i++) {
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(0.155, 0.11, 0.026, 16),
          assets.ceramicMats[(variant + i) % assets.ceramicMats.length]
        );
        plate.position.y = 0.015 + i * 0.029;
        g.add(plate);
      }
      break;
    }

    case 'coffee_mug': {
      meta = { ...meta, nameEs: 'Taza de Café', nameEn: 'Coffee Mug', material: 'ceramic', value: 28, maxHp: 8, mass: 0.45, halfExtents: new THREE.Vector3(0.06, 0.06, 0.06) };
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.105, 14), variant % 2 === 0 ? assets.plasticLightMat : assets.redMat);
      mug.position.y = 0.052;
      const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.041, 12), new THREE.MeshStandardMaterial({ color: '#3b2414', roughness: 0.1 }));
      coffee.rotation.x = -Math.PI / 2;
      coffee.position.y = 0.102;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12, Math.PI), assets.inkMat);
      handle.position.set(0.048, 0.054, 0);
      handle.rotation.z = -Math.PI / 2;
      g.add(mug, coffee, handle);
      break;
    }

    case 'arcade_cabinet': {
      meta = { ...meta, nameEs: 'Máquina Arcade', nameEn: 'Arcade Cabinet', material: 'electronics', value: 950, maxHp: 78, mass: 58, liftable: false, halfExtents: new THREE.Vector3(0.42, 0.92, 0.4) };
      screenVariant = 3;
      screenMat = new THREE.MeshStandardMaterial({
        map: assets.screens[3],
        emissiveMap: assets.screens[3],
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.65,
        roughness: 0.18,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.05, 0.7), assets.inkMat);
      base.position.y = 0.525;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.56), assets.inkMat);
      upper.position.set(0, 1.43, -0.07);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.34), assets.redMat);
      panel.position.set(0, 1.02, 0.25);
      panel.rotation.x = 0.2;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), screenMat);
      screen.position.set(0, 1.38, 0.215);
      screen.rotation.x = -0.18;
      const marquee = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.2, 0.08),
        new THREE.MeshBasicMaterial({ map: assets.marqueeTex })
      );
      marquee.position.set(0, 1.72, 0.21);
      // Joystick & buttons
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), assets.chromeMat);
      stick.position.set(-0.2, 1.11, 0.3);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), assets.redMat);
      ball.position.set(-0.2, 1.16, 0.3);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 10), i % 2 === 0 ? assets.limeMat : assets.redMat);
        b.position.set(0.04 + i * 0.07, 1.07, 0.28 + (i % 2) * 0.04);
        g.add(b);
      }
      // Side stripe accents
      for (const sx of [-0.386, 0.386]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.014, 1.78, 0.05), assets.redMat);
        trim.position.set(sx, 0.92, 0.24);
        g.add(trim);
      }
      g.add(base, upper, panel, screen, marquee, stick, ball);
      crackMeshes.push(addCrackPlane(g, 0.56, 0.4, 0, 1.38, 0.225, 0, assets.crackTex));
      break;
    }

    case 'acoustic_guitar': {
      meta = { ...meta, nameEs: 'Guitarra Acústica', nameEn: 'Acoustic Guitar', material: 'wood', value: 420, maxHp: 22, mass: 3.2, halfExtents: new THREE.Vector3(0.22, 0.56, 0.14) };
      const bodyGroup = new THREE.Group();
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 18), assets.woodMat);
      lower.rotation.x = Math.PI / 2;
      lower.position.y = 0.24;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 18), assets.woodMat);
      upper.rotation.x = Math.PI / 2;
      upper.position.y = 0.48;
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshBasicMaterial({ color: '#140c06' }));
      hole.position.set(0, 0.42, 0.052);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.03), assets.darkMetalMat);
      neck.position.set(0, 0.84, 0.02);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.028), assets.redMat);
      head.position.set(0, 1.14, 0.02);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.24), assets.darkMetalMat);
      stand.position.y = 0.0125;
      bodyGroup.add(lower, upper, hole, neck, head, stand);
      bodyGroup.rotation.x = -0.14;
      g.add(bodyGroup);
      break;
    }

    case 'water_cooler': {
      meta = { ...meta, nameEs: 'Dispensador de Agua', nameEn: 'Water Cooler', material: 'glass', value: 290, maxHp: 34, mass: 18, halfExtents: new THREE.Vector3(0.2, 0.65, 0.2), extraDebris: 'water' };
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.94, 0.36), assets.plasticLightMat);
      body.position.y = 0.47;
      const front = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.04), assets.darkMetalMat);
      front.position.set(0, 0.72, 0.18);
      const tapHot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), assets.redMat);
      tapHot.position.set(-0.06, 0.74, 0.21);
      const tapCold = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), assets.glassBlueMat);
      tapCold.position.set(0.06, 0.74, 0.21);
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.38, 16), assets.glassBlueMat);
      jug.position.y = 1.16;
      const jugTop = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), assets.glassBlueMat);
      jugTop.position.y = 1.35;
      g.add(body, front, tapHot, tapCold, jug, jugTop);
      break;
    }

    case 'pressurized_canister': {
      meta = { ...meta, nameEs: 'Cilindro CO₂ Explosivo', nameEn: 'Pressurized CO₂ Canister', material: 'metal', value: 210, maxHp: 14, mass: 11, halfExtents: new THREE.Vector3(0.16, 0.42, 0.16), explosive: true };
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.66, 18), assets.redMat);
      cyl.position.y = 0.33;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), assets.redMat);
      dome.position.y = 0.66;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.149, 0.149, 0.08, 18), assets.limeMat);
      stripe.position.y = 0.48;
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 10), assets.chromeMat);
      valve.position.y = 0.82;
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 14), assets.darkMetalMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.y = 0.89;
      g.add(cyl, dome, stripe, valve, wheel);
      break;
    }

    case 'hanging_lamp': {
      meta = { ...meta, nameEs: 'Lámpara Industrial', nameEn: 'Hanging Lamp', material: 'glass', value: 195, maxHp: 14, mass: 3.5, liftable: false, hanging: true, halfExtents: new THREE.Vector3(0.28, 0.28, 0.28) };
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.26, 18, 1, true), assets.inkMat);
      shade.material.side = THREE.DoubleSide;
      shade.position.y = 0;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), new THREE.MeshBasicMaterial({ color: '#fff2bd' }));
      bulb.position.y = -0.09;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.9, 6), assets.darkMetalMat);
      cord.position.y = 1.05;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.015, 8, 20), assets.redMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.13;
      g.add(shade, bulb, cord, rim);
      break;
    }

    case 'framed_kpi_art': {
      meta = { ...meta, nameEs: 'Cuadro Corporativo', nameEn: 'Framed Wall Art', material: 'glass', value: 175, maxHp: 16, mass: 4, liftable: false, wallMounted: true, halfExtents: new THREE.Vector3(0.54, 0.72, 0.08) };
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.4, 0.07), assets.darkMetalMat);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.28), new THREE.MeshStandardMaterial({ map: assets.posterTex[variant % 2], roughness: 0.45 }));
      art.position.z = 0.038;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.28), assets.glassClearMat);
      glass.position.z = 0.044;
      g.add(frame, art, glass);
      crackMeshes.push(addCrackPlane(g, 0.88, 1.1, 0, 0, 0.052, 0, assets.crackTex));
      break;
    }

    case 'bar_stool': {
      meta = { ...meta, nameEs: 'Banco de Acero', nameEn: 'Steel Bar Stool', material: 'metal', value: 145, maxHp: 50, mass: 6.5, halfExtents: new THREE.Vector3(0.22, 0.36, 0.22) };
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), variant % 2 === 0 ? assets.redMat : assets.inkMat);
      seat.position.y = 0.68;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.7, 8), assets.chromeMat);
        leg.position.set(Math.cos(a) * 0.14, 0.34, Math.sin(a) * 0.14);
        leg.rotation.z = -Math.cos(a) * 0.08;
        leg.rotation.x = Math.sin(a) * 0.08;
        g.add(leg);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 18), assets.chromeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.24;
      g.add(seat, ring);
      break;
    }

    default: {
      const res = buildRealOfficeProp(type, g, meta, variant, seedText, (w, h, x, y, z, ry) => {
        crackMeshes.push(addCrackPlane(g, w, h, x, y, z, ry, assets.crackTex));
      });
      if (res.handled && res.onCrackScreen) {
        onRealCrackScreen = res.onCrackScreen;
      }
      break;
    }
  }

  mergeGroupMeshes(g);
  enableShadows(g, meta);
  const prop = {
    id: propIdSeq++,
    ...meta,
    hp: meta.maxHp,
    mesh: g,
    destroyed: false,
    hissing: false,
    hissTimer: 0,
    vel: new THREE.Vector3(),
    angVel: new THREE.Vector3(),
    grounded: !meta.hanging && !meta.wallMounted,
    supportedBy: null,
    spawnPos: new THREE.Vector3(),
    updateVisualDamage(ratio) {
      if (ratio < 0.72) {
        crackMeshes.forEach((m) => { m.visible = true; });
        if (onRealCrackScreen) {
          onRealCrackScreen();
        } else if (screenMat) {
          const crackedTex = assets.getCrackedScreen(screenVariant);
          screenMat.map = crackedTex;
          screenMat.emissiveMap = crackedTex;
          screenMat.emissiveIntensity = 0.22;
          screenMat.needsUpdate = true;
        }
      }
    },
    getStateLabel() {
      if (this.destroyed) return 'destroyed';
      if (this.hp < this.maxHp * 0.85) return 'damaged';
      return 'intact';
    },
  };

  g.userData.propId = prop.id;
  g.traverse((c) => { c.userData.propId = prop.id; });
  return prop;
}

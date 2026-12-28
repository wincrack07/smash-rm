import * as THREE from 'three';
import { ROOM_W, ROOM_D } from '../engine/sceneSetup.js';
import { createPaperTexture, createFloorDecalTexture } from '../engine/textures.js';

export class InstancedPool {
  constructor(scene, geometry, material, maxCount, opts = {}) {
    this.maxCount = maxCount;
    this.gravity = opts.gravity ?? -15.5;
    this.bounce = opts.bounce ?? 0.34;
    this.drag = opts.drag ?? 0.992;
    this.floorY = opts.floorY ?? 0.025;
    this.isPaper = Boolean(opts.isPaper);
    this.isSpark = Boolean(opts.isSpark);
    this.isDust = Boolean(opts.isDust);

    this.mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.count = 0;

    // Establish the instanced color shader before the first impact.
    this._tmpColor = new THREE.Color('#ffffff');
    this.mesh.setColorAt(0, this._tmpColor);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    this.cursor = 0;
    this.activeCount = 0;
    this.movingCount = 0;
    this.items = [];

    this.dummy = new THREE.Object3D();
    scene.add(this.mesh);
  }

  spawn(pos, vel, colorHex, opts = {}) {
    const full = this.activeCount === this.maxCount;
    const idx = full ? this.cursor : this.activeCount++;
    if (full) this.cursor = (this.cursor + 1) % this.maxCount;
    this.mesh.count = this.activeCount;
    const it = this.items[idx] ??= {
      pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      rot: new THREE.Euler(), angVel: new THREE.Vector3(), scale: new THREE.Vector3(),
    };
    if (!full || it.settled) this.movingCount++;
    it.settled = false;
    it.pos.copy(pos);
    it.vel.copy(vel);
    it.rot.set(
      opts.rx ?? Math.random() * Math.PI * 2,
      opts.ry ?? Math.random() * Math.PI * 2,
      opts.rz ?? Math.random() * Math.PI * 2
    );
    it.angVel.set(
      (Math.random() - 0.5) * (opts.spin ?? 14),
      (Math.random() - 0.5) * (opts.spin ?? 14),
      (Math.random() - 0.5) * (opts.spin ?? 14)
    );
    const sx = opts.sx ?? 1;
    const sy = opts.sy ?? 1;
    const sz = opts.sz ?? 1;
    it.scale.set(sx, sy, sz);
    it.life = 0;
    it.maxLife = opts.maxLife ?? (this.isSpark ? 0.36 + Math.random() * 0.25 : this.isDust ? 0.65 + Math.random() * 0.35 : 999);
    it.phase = Math.random() * Math.PI * 2;

    this._tmpColor.set(colorHex);
    this.mesh.setColorAt(idx, this._tmpColor);
    this.mesh.instanceColor.needsUpdate = true;
    // The next simulation tick writes the matrix once, before drawing.
  }

  updateMatrixAt(idx, it) {
    this.dummy.position.copy(it.pos);
    if (this.isSpark && it.vel.lengthSq() > 0.01) {
      this.dummy.lookAt(it.pos.x + it.vel.x, it.pos.y + it.vel.y, it.pos.z + it.vel.z);
      const speed = Math.min(2.6, Math.max(0.4, it.vel.length() * 0.16));
      const fade = Math.max(0, 1 - it.life / it.maxLife);
      this.dummy.scale.set(it.scale.x * fade, it.scale.y * fade, it.scale.z * speed);
    } else if (this.isDust) {
      const t = it.life / it.maxLife;
      const s = (0.65 + t * 2.1) * (1 - t * 0.35);
      this.dummy.rotation.copy(it.rot);
      this.dummy.scale.set(it.scale.x * s, it.scale.y * s, it.scale.z * s);
    } else {
      this.dummy.rotation.copy(it.rot);
      this.dummy.scale.copy(it.scale);
    }
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(idx, this.dummy.matrix);
  }

  update(dt, elapsed) {
    if (this.movingCount === 0) return;
    const hw = ROOM_W / 2 - 0.16;
    const hd = ROOM_D / 2 - 0.16;

    for (let i = 0; i < this.activeCount; i++) {
      const it = this.items[i];
      if (it.settled) continue;
      it.life += dt;

      if ((this.isSpark || this.isDust) && it.life >= it.maxLife) {
        // Pack transient instances densely. Process the replacement at i
        // immediately so it writes its own matrix and ages exactly once.
        const last = --this.activeCount;
        this.mesh.count = last;
        this.movingCount--;
        if (i !== last) {
          this.items[i] = this.items[last];
          this.items[last] = it;
          this.mesh.instanceColor.copyAt(i, this.mesh.instanceColor, last);
          this.mesh.instanceColor.needsUpdate = true;
          i--;
        }
        continue;
      }

      if (this.isPaper) {
        // Floating aerodynamic paper flutter
        it.vel.y = Math.max(-1.6, it.vel.y - 3.6 * dt);
        it.vel.x += Math.sin(elapsed * 5.2 + it.phase) * 2.1 * dt;
        it.vel.z += Math.cos(elapsed * 4.3 + it.phase) * 2.1 * dt;
        it.vel.multiplyScalar(0.965);
        it.rot.x += Math.sin(elapsed * 6 + it.phase) * 4.2 * dt;
        it.rot.z += Math.cos(elapsed * 5 + it.phase) * 4.2 * dt;
      } else if (this.isDust) {
        it.vel.multiplyScalar(0.92);
        it.vel.y += 1.2 * dt;
      } else {
        it.vel.y += this.gravity * dt;
        it.vel.multiplyScalar(this.drag);
        it.rot.x += it.angVel.x * dt;
        it.rot.y += it.angVel.y * dt;
        it.rot.z += it.angVel.z * dt;
      }

      it.pos.addScaledVector(it.vel, dt);

      if (!this.isDust) {
        if (it.pos.x < -hw) { it.pos.x = -hw; it.vel.x *= -0.45; }
        if (it.pos.x > hw) { it.pos.x = hw; it.vel.x *= -0.45; }
        if (it.pos.z < -hd) { it.pos.z = -hd; it.vel.z *= -0.45; }
        if (it.pos.z > hd) { it.pos.z = hd; it.vel.z *= -0.45; }

        if (it.pos.y <= this.floorY) {
          it.pos.y = this.floorY;
          if (this.isSpark || (Math.abs(it.vel.y) > 0.7 && !this.isPaper)) {
            it.vel.y *= -this.bounce;
            it.vel.x *= 0.72;
            it.vel.z *= 0.72;
            it.angVel.multiplyScalar(0.66);
          } else {
            it.vel.set(0, 0, 0);
            it.angVel.set(0, 0, 0);
            it.settled = true;
            this.movingCount--;
            if (this.isPaper) {
              it.rot.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.08;
              it.rot.z = (Math.random() - 0.5) * 0.08;
            } else {
              it.rot.x *= 0.25;
            }
          }
        }
      }

      this.updateMatrixAt(i, it);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.activeCount = 0;
    this.movingCount = 0;
    this.cursor = 0;
    this.mesh.count = 0;
  }

  getTotalSpawned() {
    return this.activeCount;
  }
}

export function createDebrisSystem(scene) {
  // Triangular shard geometry for glass
  const glassGeo = new THREE.ConeGeometry(0.065, 0.012, 3);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.08,
    metalness: 0.16,
    transparent: true,
    opacity: 0.84,
  });

  // Elongated wood splinter
  const woodGeo = new THREE.BoxGeometry(0.04, 0.022, 0.21);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 });

  // Ceramic chunk
  const ceramicGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.05 });

  // Tech debris (keys, PCBs, steel bolts)
  const techGeo = new THREE.BoxGeometry(0.048, 0.026, 0.048);
  const techMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.55 });

  // Paper sheets fluttering from printers
  const paperTex = createPaperTexture('URGENT');
  const paperGeo = new THREE.PlaneGeometry(0.19, 0.24);
  const paperMat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.92, side: THREE.DoubleSide });

  // Sparks (additive velocity-stretched cubes)
  const sparkGeo = new THREE.BoxGeometry(0.022, 0.022, 0.16);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Dust / CO2 foam puffs
  const dustGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const dustMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const pools = {
    glass: new InstancedPool(scene, glassGeo, glassMat, 340, { bounce: 0.42, floorY: 0.015 }),
    wood: new InstancedPool(scene, woodGeo, woodMat, 240, { bounce: 0.28, floorY: 0.02 }),
    ceramic: new InstancedPool(scene, ceramicGeo, ceramicMat, 240, { bounce: 0.32, floorY: 0.03 }),
    tech: new InstancedPool(scene, techGeo, techMat, 260, { bounce: 0.36, floorY: 0.022 }),
    paper: new InstancedPool(scene, paperGeo, paperMat, 110, { isPaper: true, floorY: 0.018 }),
    spark: new InstancedPool(scene, sparkGeo, sparkMat, 180, { isSpark: true, gravity: -9.5, bounce: 0.55 }),
    dust: new InstancedPool(scene, dustGeo, dustMat, 80, { isDust: true, gravity: 0 }),
  };

  // Floor decals pool (scorch marks, water puddles, glass spider-dust)
  const decalMats = {
    scorch: new THREE.MeshBasicMaterial({ map: createFloorDecalTexture('scorch'), transparent: true, opacity: 0.85, depthWrite: false }),
    water: new THREE.MeshBasicMaterial({ map: createFloorDecalTexture('water'), transparent: true, opacity: 0.72, depthWrite: false }),
    glass: new THREE.MeshBasicMaterial({ map: createFloorDecalTexture('glass'), transparent: true, opacity: 0.55, depthWrite: false }),
  };
  const poolList = Object.values(pools);
  const decalPlane = new THREE.PlaneGeometry(1.15, 1.15);
  const decal = new THREE.Object3D();
  const maxDecals = 16;
  const decals = {};
  for (const [type, mat] of Object.entries(decalMats)) {
    const mesh = new THREE.InstancedMesh(decalPlane, mat, maxDecals);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    decals[type] = { mesh, cursor: 0 };
  }

  function addFloorDecal(x, z, type = 'scorch', scale = 1.0) {
    const pool = decals[type] || decals.glass;
    decal.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    decal.scale.setScalar(scale);
    decal.position.set(x, 0.01 + pool.cursor * 0.0002, z);
    decal.updateMatrix();
    pool.mesh.setMatrixAt(pool.cursor, decal.matrix);
    pool.mesh.instanceMatrix.needsUpdate = true;
    pool.mesh.count = Math.min(maxDecals, pool.mesh.count + 1);
    pool.cursor = (pool.cursor + 1) % maxDecals;
  }

  function burst(origin, materialType, dir, opts = {}) {
    const power = opts.power ?? 1.0;
    const scaleMult = opts.qualityScale ?? 1.0;
    const countBase = Math.max(0, Math.round((opts.count ?? 22) * scaleMult));
    const pushDir = dir ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0);

    const tmpVel = new THREE.Vector3();
    const spawnPos = new THREE.Vector3();

    for (let i = 0; i < countBase; i++) {
      spawnPos.set(
        origin.x + (Math.random() - 0.5) * (opts.spread ?? 0.35),
        Math.max(0.08, origin.y + (Math.random() - 0.5) * (opts.spread ?? 0.35)),
        origin.z + (Math.random() - 0.5) * (opts.spread ?? 0.35)
      );
      tmpVel.set(
        (Math.random() - 0.5) * 6.4 + pushDir.x * 3.8 * power,
        1.8 + Math.random() * 5.2 * power,
        (Math.random() - 0.5) * 6.4 + pushDir.z * 3.8 * power
      );

      if (materialType === 'glass') {
        const col = i % 3 === 0 ? '#d8faf5' : i % 3 === 1 ? '#29a87a' : '#85efe6';
        pools.glass.spawn(spawnPos, tmpVel, col, {
          sx: 0.7 + Math.random() * 1.4,
          sy: 1,
          sz: 0.7 + Math.random() * 1.4,
          spin: 18,
        });
      } else if (materialType === 'wood') {
        const col = i % 2 === 0 ? '#a87444' : '#734a26';
        pools.wood.spawn(spawnPos, tmpVel, col, {
          sx: 0.7 + Math.random() * 1.1,
          sy: 0.7 + Math.random() * 0.9,
          sz: 0.8 + Math.random() * 1.5,
        });
      } else if (materialType === 'ceramic') {
        const col = i % 3 === 0 ? '#f6f3e8' : i % 3 === 1 ? '#178962' : '#f33919';
        pools.ceramic.spawn(spawnPos, tmpVel, col, {
          sx: 0.65 + Math.random() * 1.1,
          sy: 0.5 + Math.random() * 0.9,
          sz: 0.65 + Math.random() * 1.1,
        });
      } else {
        const col = opts.color && i % 3 ? opts.color : i % 4 === 0 ? '#d2ff47' : i % 4 === 1 ? '#f33919' : i % 4 === 2 ? '#2cf2ff' : '#253130';
        pools.tech.spawn(spawnPos, tmpVel, col, {
          sx: 0.7 + Math.random() * 1.1,
          sy: 0.6 + Math.random() * 0.8,
          sz: 0.7 + Math.random() * 1.1,
        });
      }
    }

    // Extra fluttering papers for printers
    if (opts.extraDebris === 'paper') {
      const pCount = Math.round(24 * scaleMult);
      for (let i = 0; i < pCount; i++) {
        spawnPos.set(origin.x + (Math.random() - 0.5) * 0.4, origin.y + 0.15, origin.z + (Math.random() - 0.5) * 0.4);
        tmpVel.set((Math.random() - 0.5) * 4.5, 3.2 + Math.random() * 3.8, (Math.random() - 0.5) * 4.5);
        pools.paper.spawn(spawnPos, tmpVel, '#fcfcf9', { spin: 5 });
      }
    } else if (opts.extraDebris === 'keys') {
      const kCount = Math.round(22 * scaleMult);
      for (let i = 0; i < kCount; i++) {
        spawnPos.set(origin.x + (Math.random() - 0.5) * 0.35, origin.y + 0.05, origin.z + (Math.random() - 0.5) * 0.15);
        tmpVel.set((Math.random() - 0.5) * 5.2, 3.0 + Math.random() * 3.8, (Math.random() - 0.5) * 5.2);
        pools.tech.spawn(spawnPos, tmpVel, i % 5 === 0 ? '#f33919' : i === 0 ? '#d2ff47' : '#f2efe4', { sx: 0.6, sy: 0.65, sz: 0.6 });
      }
    } else if (opts.extraDebris === 'glass') {
      const gCount = Math.round(18 * scaleMult);
      for (let i = 0; i < gCount; i++) {
        spawnPos.set(origin.x + (Math.random() - 0.5) * 0.35, origin.y + 0.12, origin.z + (Math.random() - 0.5) * 0.35);
        tmpVel.set((Math.random() - 0.5) * 5.8, 2.2 + Math.random() * 4.2, (Math.random() - 0.5) * 5.8);
        pools.glass.spawn(spawnPos, tmpVel, i % 2 === 0 ? '#1b9968' : '#c46a18', { sx: 0.9, sy: 1, sz: 0.9 });
      }
    } else if (opts.extraDebris === 'water') {
      addFloorDecal(origin.x, origin.z, 'water', 1.45);
      for (let i = 0; i < 16; i++) {
        tmpVel.set((Math.random() - 0.5) * 4.2, 2.4 + Math.random() * 2.5, (Math.random() - 0.5) * 4.2);
        pools.dust.spawn(origin, tmpVel, '#7ee2ff', { maxLife: 0.55 });
      }
    }

    // Sparks
    const sparkCount = Math.round((opts.sparks ?? (materialType === 'electronics' || materialType === 'metal' ? 24 : 10)) * scaleMult);
    for (let i = 0; i < sparkCount; i++) {
      tmpVel.set(
        (Math.random() - 0.5) * 9.5 + pushDir.x * 3.5,
        2.0 + Math.random() * 6.5,
        (Math.random() - 0.5) * 9.5 + pushDir.z * 3.5
      );
      const col = opts.sparkColor ?? (i % 2 === 0 ? '#d2ff47' : '#ff9f43');
      pools.spark.spawn(origin, tmpVel, col, { sx: 1, sy: 1, sz: 1.1 });
    }

    // Dust puffs
    const dustCount = Math.round((opts.dust ?? 6) * scaleMult);
    for (let i = 0; i < dustCount; i++) {
      tmpVel.set((Math.random() - 0.5) * 2.8, 0.5 + Math.random() * 1.6, (Math.random() - 0.5) * 2.8);
      pools.dust.spawn(origin, tmpVel, opts.dustColor ?? '#e6ede9', { sx: 1, sy: 1, sz: 1 });
    }

    if (materialType === 'glass') {
      addFloorDecal(origin.x, origin.z, 'glass', 0.9);
    }
  }

  function update(dt, elapsed) {
    for (const p of poolList) p.update(dt, elapsed);
  }

  function clear() {
    for (const p of poolList) p.clear();
    for (const pool of Object.values(decals)) {
      pool.cursor = 0;
      pool.mesh.count = 0;
    }
  }

  function getTotalCount() {
    return (
      pools.glass.getTotalSpawned() +
      pools.wood.getTotalSpawned() +
      pools.ceramic.getTotalSpawned() +
      pools.tech.getTotalSpawned() +
      pools.paper.getTotalSpawned()
    );
  }

  return { burst, addFloorDecal, update, clear, getTotalCount, pools };
}

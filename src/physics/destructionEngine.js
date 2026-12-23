import * as THREE from 'three';
import { ROOM_W, ROOM_D } from '../engine/sceneSetup.js';

export function createDestructionEngine(scene, debris, callbacks = {}) {
  const props = [];
  const projectiles = [];
  const propMap = new Map();
  const projectileGeo = new THREE.SphereGeometry(0.11, 16, 16);
  const projectileMat = new THREE.MeshStandardMaterial({
    color: '#092922',
    roughness: 0.22,
    metalness: 0.92,
  });
  const projectileBandMat = new THREE.MeshBasicMaterial({ color: '#d2ff47' });

  let heldProp = null;
  let totalValue = 0;
  let destroyedValue = 0;
  let destroyedCount = 0;
  let qualityScale = 1.0;

  function setQualityScale(s) {
    qualityScale = s;
  }

  function loadProps(newProps) {
    clearProps();
    totalValue = 0;
    destroyedValue = 0;
    destroyedCount = 0;
    for (const p of newProps) {
      props.push(p);
      propMap.set(p.id, p);
      scene.add(p.mesh);
      totalValue += p.value;
    }
  }

  function addProps(extraProps) {
    for (const p of extraProps) {
      props.push(p);
      propMap.set(p.id, p);
      scene.add(p.mesh);
      totalValue += p.value;
    }
  }

  function clearProps() {
    for (const p of props) scene.remove(p.mesh);
    for (const pr of projectiles) scene.remove(pr.mesh);
    props.length = 0;
    projectiles.length = 0;
    propMap.clear();
    heldProp = null;
  }

  function getPropById(id) {
    return propMap.get(id) || null;
  }

  function getPropCenter(p, out = new THREE.Vector3()) {
    out.copy(p.mesh.position);
    if (!p.hanging && !p.wallMounted) {
      out.y += p.halfExtents.y;
    }
    return out;
  }

  function releaseSupportedBy(supportId) {
    for (const p of props) {
      if (!p.destroyed && p.supportedBy === supportId) {
        p.supportedBy = null;
        p.grounded = false;
        p.vel.y = Math.max(p.vel.y, 0.35);
        p.angVel.set((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4.5);
      }
    }
  }

  function damageProp(prop, damage, impactPos, impulseDir, opts = {}) {
    if (!prop || prop.destroyed) return false;
    const isChain = Boolean(opts.isChain);
    const isCrit = Boolean(opts.isCrit);
    const dir = impulseDir ? impulseDir.clone().normalize() : new THREE.Vector3(0, 0.4, -1).normalize();

    prop.hp -= damage;
    const ratio = Math.max(0, prop.hp / prop.maxHp);
    prop.updateVisualDamage(ratio);

    const hitPoint = impactPos ? impactPos.clone() : getPropCenter(prop);

    // Light physical kick if not destroyed yet
    if (!prop.hanging && !prop.wallMounted && prop.mass < 30 && prop !== heldProp) {
      const kick = Math.min(7.5, (damage / Math.max(6, prop.mass)) * 2.4);
      prop.vel.addScaledVector(dir, kick);
      prop.vel.y = Math.max(prop.vel.y, 1.35 + Math.random() * 1.1);
      prop.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      prop.grounded = false;
      prop.supportedBy = null;
    } else if (prop.hanging) {
      prop.angVel.x += dir.z * 5.2;
      prop.angVel.z -= dir.x * 5.2;
    }

    // Small chip debris on non-lethal hit
    if (prop.hp > 0) {
      debris.burst(hitPoint, prop.material, dir, {
        count: 7,
        sparks: isCrit ? 12 : 6,
        dust: 2,
        power: 0.65,
        qualityScale,
      });
      if (prop.explosive && !prop.hissing) {
        prop.hissing = true;
        prop.hissTimer = 0.55;
        callbacks.onHiss?.(prop, hitPoint);
      }
      callbacks.onPropDamaged?.(prop, hitPoint, damage, isCrit);
      return false;
    }

    // Lethal destruction!
    if (prop.explosive && !opts.forceExplodeNow) {
      if (!prop.hissing) {
        prop.hp = 1;
        prop.hissing = true;
        prop.hissTimer = 0.45;
        callbacks.onHiss?.(prop, hitPoint);
        return false;
      }
    }

    prop.destroyed = true;
    if (heldProp === prop) heldProp = null;
    scene.remove(prop.mesh);
    destroyedValue += prop.value;
    destroyedCount++;

    // Release anything resting on top of this table/shelf!
    if (prop.supportTopY) {
      releaseSupportedBy(prop.id);
    }

    const burstCount = prop.value >= 500 ? 38 : prop.value >= 250 ? 28 : 20;
    debris.burst(hitPoint, prop.material, dir, {
      count: burstCount,
      sparks: isCrit ? 34 : 18,
      dust: 8,
      power: isCrit ? 1.55 : 1.15,
      spread: Math.max(0.28, prop.halfExtents.x * 0.75),
      extraDebris: prop.extraDebris,
      sparkColor: opts.sparkColor,
      qualityScale,
    });

    callbacks.onPropDestroyed?.(prop, hitPoint, isChain, isCrit);
    return true;
  }

  function triggerExplosion(origin) {
    const radius = 4.2;
    debris.addFloorDecal(origin.x, origin.z, 'scorch', 2.2);
    debris.burst(origin, 'metal', new THREE.Vector3(0, 1, 0), {
      count: 42,
      sparks: 56,
      dust: 20,
      power: 2.35,
      spread: 0.55,
      sparkColor: '#ff731d',
      dustColor: '#f6d2c1',
      qualityScale,
    });
    callbacks.onExplosion?.(origin);

    const center = new THREE.Vector3();
    for (const p of props) {
      if (p.destroyed) continue;
      getPropCenter(p, center);
      const dist = center.distanceTo(origin);
      if (dist <= radius && dist > 0.01) {
        const falloff = 1 - dist / radius;
        const dir = center.clone().sub(origin).normalize();
        dir.y += 0.45;
        dir.normalize();
        const dmg = 115 * falloff + 28;
        damageProp(p, dmg, center, dir, { isChain: true, isCrit: true, forceExplodeNow: p.explosive, sparkColor: '#d2ff47' });
      }
    }
  }

  function spawnProjectile(origin, velocity, radius = 0.11) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(projectileGeo, projectileMat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.015, 8, 18), projectileBandMat);
    g.add(ball, band);
    g.position.copy(origin);
    scene.add(g);
    projectiles.push({ mesh: g, vel: velocity.clone(), radius, life: 0, active: true });
  }

  function pickupOrThrow(aimRay, playerPos, camDir) {
    if (heldProp) {
      const p = heldProp;
      heldProp = null;
      p.grounded = false;
      p.supportedBy = null;
      p.vel.copy(camDir).multiplyScalar(15.5);
      p.vel.y += 2.6;
      p.angVel.set(7, 9, 5);
      p.thrown = true;
      callbacks.onThrow?.(p);
      return { action: 'throw_prop', prop: p };
    }

    // Try picking up a nearby liftable prop under aim ray
    const hit = raycastProps(aimRay, 4.2);
    if (hit && hit.prop.liftable && !hit.prop.destroyed) {
      heldProp = hit.prop;
      heldProp.supportedBy = null;
      heldProp.grounded = false;
      callbacks.onPickup?.(heldProp);
      return { action: 'pickup', prop: heldProp };
    }

    // Otherwise launch a steel wrecking ball!
    const origin = playerPos.clone().addScaledVector(camDir, 0.72);
    origin.y -= 0.08;
    const vel = camDir.clone().multiplyScalar(17.8);
    vel.y += 2.2;
    spawnProjectile(origin, vel);
    callbacks.onThrow?.(null);
    return { action: 'throw_ball' };
  }

  const _rcBox = new THREE.Box3();
  const _rcPoint = new THREE.Vector3();
  const _rcCenter = new THREE.Vector3();
  const _rcSize = new THREE.Vector3();

  function raycastProps(ray, maxDist = 4.6) {
    let best = null;
    for (const p of props) {
      if (p.destroyed || p === heldProp) continue;
      getPropCenter(p, _rcCenter);
      const pad = 0.12; // Generous assist margin for crisp gameplay feel
      _rcSize.set(
        (p.halfExtents.x + pad) * 2,
        (p.halfExtents.y + pad) * 2,
        (p.halfExtents.z + pad) * 2
      );
      _rcBox.setFromCenterAndSize(_rcCenter, _rcSize);
      if (ray.intersectBox(_rcBox, _rcPoint)) {
        const dist = ray.origin.distanceTo(_rcPoint);
        if (dist <= maxDist && (!best || dist < best.dist)) {
          best = { prop: p, point: _rcPoint.clone(), dist };
        }
      }
    }
    return best;
  }

  function meleeSweep(origin, dir, reach, arcDot, damage, opts = {}) {
    const hits = [];
    const center = new THREE.Vector3();
    const toProp = new THREE.Vector3();
    for (const p of props) {
      if (p.destroyed || p === heldProp) continue;
      getPropCenter(p, center);
      toProp.subVectors(center, origin);
      const dist = toProp.length();
      const maxR = reach + Math.max(p.halfExtents.x, p.halfExtents.z) * 0.75;
      if (dist > maxR) continue;
      toProp.normalize();
      const dot = toProp.dot(dir);
      if (dot >= arcDot || dist < 1.15) {
        const killed = damageProp(p, damage, center, dir, opts);
        hits.push({ prop: p, point: center.clone(), killed });
      }
    }
    return hits;
  }

  function update(dt, elapsed, holdAnchor) {
    const hw = ROOM_W / 2 - 0.3;
    const hd = ROOM_D / 2 - 0.3;
    const gravity = -16.5;

    // Update held prop smoothly attached to player's off-hand
    if (heldProp && !heldProp.destroyed && holdAnchor) {
      heldProp.mesh.position.lerp(holdAnchor, Math.min(1, dt * 16));
      heldProp.mesh.rotation.y += dt * 0.8;
    }

    // Update dynamic props
    for (const p of props) {
      if (p.destroyed || p === heldProp) continue;

      if (p.hissing) {
        p.hissTimer -= dt;
        p.mesh.rotation.y += dt * 26;
        p.mesh.position.x += Math.sin(elapsed * 85) * 0.015;
        if (Math.random() < 0.75) {
          debris.burst(getPropCenter(p), 'metal', new THREE.Vector3(0, 1, 0), {
            count: 0,
            sparks: 2,
            dust: 1,
            dustColor: '#ffffff',
            qualityScale: 0.8,
          });
        }
        if (p.hissTimer <= 0) {
          p.hissing = false;
          const pos = getPropCenter(p);
          p.destroyed = true;
          scene.remove(p.mesh);
          destroyedValue += p.value;
          destroyedCount++;
          triggerExplosion(pos);
          continue;
        }
      }

      if (p.hanging) {
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.z += p.angVel.z * dt;
        p.angVel.x += (-p.mesh.rotation.x * 16 - p.angVel.x * 2.2) * dt;
        p.angVel.z += (-p.mesh.rotation.z * 16 - p.angVel.z * 2.2) * dt;
        continue;
      }

      if (p.wallMounted) continue;

      if (!p.grounded) {
        p.vel.y += gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;

        // Walls bounce
        if (p.mesh.position.x < -hw) { p.mesh.position.x = -hw; p.vel.x *= -0.45; }
        if (p.mesh.position.x > hw) { p.mesh.position.x = hw; p.vel.x *= -0.45; }
        if (p.mesh.position.z < -hd) { p.mesh.position.z = -hd; p.vel.z *= -0.45; }
        if (p.mesh.position.z > hd) { p.mesh.position.z = hd; p.vel.z *= -0.45; }

        // Check prop-to-prop collision if thrown fast
        if (p.thrown && p.vel.length() > 3.5) {
          const pCenter = getPropCenter(p);
          for (const other of props) {
            if (other === p || other.destroyed || other === heldProp) continue;
            const oCenter = getPropCenter(other);
            const hitDist = Math.max(p.halfExtents.x, other.halfExtents.x) + 0.35;
            if (pCenter.distanceTo(oCenter) < hitDist) {
              const dir = p.vel.clone().normalize();
              damageProp(other, 42, oCenter, dir, { isChain: true });
              damageProp(p, 55, pCenter, dir.negate(), { isChain: false });
              p.thrown = false;
              break;
            }
          }
        }

        // Floor impact!
        if (!p.destroyed && p.mesh.position.y <= 0) {
          p.mesh.position.y = 0;
          const impactSpeed = Math.abs(p.vel.y);
          if (impactSpeed > 3.2) {
            const fallDmg = impactSpeed * (p.material === 'glass' || p.material === 'ceramic' ? 9.5 : 4.2);
            damageProp(p, fallDmg, getPropCenter(p), new THREE.Vector3(0, 1, 0), { isChain: true });
          }
          if (!p.destroyed) {
            if (impactSpeed > 2.2) {
              p.vel.y *= -0.25;
              p.vel.x *= 0.6;
              p.vel.z *= 0.6;
            } else {
              p.vel.set(0, 0, 0);
              p.angVel.set(0, 0, 0);
              p.grounded = true;
              p.thrown = false;
              p.mesh.rotation.x *= 0.1;
              p.mesh.rotation.z *= 0.1;
            }
          }
        }
      }
    }

    // Update steel ball projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.life += dt;
      pr.vel.y += gravity * dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);
      pr.mesh.rotation.x += dt * 10;
      pr.mesh.rotation.z += dt * 7;

      let hitSomething = false;
      for (const p of props) {
        if (p.destroyed || p === heldProp) continue;
        const c = getPropCenter(p);
        const r = Math.max(p.halfExtents.x, p.halfExtents.y, p.halfExtents.z) * 0.85 + pr.radius + 0.12;
        if (pr.mesh.position.distanceTo(c) <= r) {
          damageProp(p, 58, pr.mesh.position, pr.vel.clone().normalize(), { isCrit: true });
          pr.vel.multiplyScalar(-0.35);
          pr.vel.y = Math.max(pr.vel.y, 2.2);
          hitSomething = true;
          break;
        }
      }

      if (pr.mesh.position.y <= pr.radius) {
        pr.mesh.position.y = pr.radius;
        pr.vel.y *= -0.45;
        pr.vel.x *= 0.78;
        pr.vel.z *= 0.78;
      }
      if (Math.abs(pr.mesh.position.x) > hw) pr.vel.x *= -0.65;
      if (Math.abs(pr.mesh.position.z) > hd) pr.vel.z *= -0.65;

      if (pr.life > 4.5 || (hitSomething && pr.vel.length() < 2.2)) {
        scene.remove(pr.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  return {
    props,
    loadProps,
    addProps,
    clearProps,
    getPropById,
    getPropCenter,
    damageProp,
    triggerExplosion,
    raycastProps,
    meleeSweep,
    pickupOrThrow,
    update,
    setQualityScale,
    getHeldProp: () => heldProp,
    getStats: () => ({
      totalValue,
      destroyedValue,
      totalCount: props.length,
      destroyedCount,
      remainingCount: Math.max(0, props.length - destroyedCount),
      percent: totalValue > 0 ? Math.min(100, (destroyedValue / totalValue) * 100) : 0,
    }),
  };
}

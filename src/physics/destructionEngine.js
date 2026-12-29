import * as THREE from 'three';
import { attachPropMesh } from '../props/propFactory.js';
import { createPropInstances } from '../props/propInstances.js';
import { createSimulation } from './simulation.js';

// In solo mode the simulation drives the visuals directly. Online we interpolate
// the authoritative transforms and replay effects only for new impacts.
export function createDestructionEngine(scene, debris, callbacks) {
  let qualityScale = 1;
  const sim = createSimulation({
    add: (p) => scene.add(attachPropMesh(p)),
    remove: (p) => scene.remove(p.mesh),
    restore: (p) => {
      if (p.armored) p.armorBroken = false;
      if (p.mesh) {
        p.mesh.visible = true;
        scene.add(p.mesh);
      }
      p.updateVisualDamage?.(1);
    },
    hit: (p, pos, dir, chain, crit) => {
      if (!p.destroyed) p.updateVisualDamage(p.hp / p.maxHp);
      hitEffect(p, pos, dir, chain, crit, p.destroyed, true);
    },
    hiss: callbacks.onHiss,
    explosion: explosionEffect,
  });

  function hitEffect(p, pos, dir, chain, crit, broken, mine) {
    if (broken) {
      debris.burst(pos, p.material, dir, {
        count: p.value >= 500 ? 38 : p.value >= 250 ? 28 : 20,
        sparks: crit ? 34 : 18, dust: 8, power: crit ? 1.55 : 1.15,
        spread: Math.max(0.28, p.halfExtents.x * 0.75), extraDebris: p.extraDebris, qualityScale,
      });
    } else {
      debris.burst(pos, p.material, dir, {
        count: 7, sparks: crit ? 12 : 6, dust: 2, power: 0.65, qualityScale,
      });
    }
    if (!mine) callbacks.onRemoteHit(p, pos, broken, crit);
    else if (broken) callbacks.onPropDestroyed(p, pos, chain, crit);
    else callbacks.onPropDamaged(p, pos, crit);
  }

  function explosionEffect(pos) {
    debris.addFloorDecal(pos.x, pos.z, 'scorch', 2.2);
    debris.burst(pos, 'metal', new THREE.Vector3(0, 1, 0), {
      count: 42, sparks: 56, dust: 20, power: 2.35, spread: 0.55,
      sparkColor: '#ff731d', dustColor: '#f6d2c1', qualityScale,
    });
    callbacks.onExplosion(pos);
  }

  const ballGeo = new THREE.SphereGeometry(0.11, 16, 16);
  const bandGeo = new THREE.TorusGeometry(0.11, 0.015, 8, 18);
  const ballMat = new THREE.MeshStandardMaterial({ color: '#092922', roughness: 0.22, metalness: 0.92 });
  const bandMat = new THREE.MeshBasicMaterial({ color: '#d2ff47' });
  const balls = new Map();
  const target = new THREE.Vector3();

  function syncBalls(list, online) {
    for (const ball of balls.values()) ball.visible = false;
    for (const item of list) {
      const id = online ? item[0] : item.id;
      const pos = online ? target.fromArray(item, 1) : item.position;
      let ball = balls.get(id);
      if (!ball) {
        ball = new THREE.Mesh(ballGeo, ballMat);
        ball.add(new THREE.Mesh(bandGeo, bandMat));
        ball.position.copy(pos);
        ball.userData.target = new THREE.Vector3();
        balls.set(id, ball);
        scene.add(ball);
      }
      ball.visible = true;
      ball.userData.target.copy(pos);
      if (!online) ball.position.copy(pos);
    }
    for (const [id, ball] of balls) {
      if (!ball.visible) {
        scene.remove(ball);
        balls.delete(id);
      }
    }
  }

  function applyFrame(frame, self, instant = false) {
    for (const row of frame.props || []) {
      const [id, hp, x, y, z, rx, ry, rz, heldBy, hissing] = row;
      const p = sim.props[id - 1];
      if (!p) continue;
      if (p.destroyed) {
        if (hp > 0) {
          p.destroyed = false;
          p.hp = hp;
          p.heldBy = heldBy;
          p.hissing = hissing;
          if (p.armored) p.armorBroken = false;
          if (p.mesh) {
            p.mesh.visible = true;
            scene.add(p.mesh);
          }
          p.updateVisualDamage?.(p.maxHp ? hp / p.maxHp : 1);
          p.position.set(x, y, z);
          p.rotation.set(rx, ry, rz);
          p.target = instant ? null : row;
        }
        continue;
      }
      if (hp <= 0) {
        p.hp = 0;
        p.heldBy = null;
        p.destroyed = true;
        scene.remove(p.mesh);
        continue;
      }
      if (p.hp !== hp) p.updateVisualDamage(hp / p.maxHp);
      if (!instant && heldBy === self && p.heldBy !== self) callbacks.onPickup();
      if (!instant && !p.hissing && hissing) callbacks.onHiss(p, p.position);
      p.hp = hp;
      p.heldBy = heldBy;
      p.hissing = hissing;
      if (instant) {
        p.position.set(x, y, z);
        p.rotation.set(rx, ry, rz);
        p.target = null;
      } else {
        p.target = row;
      }
    }
    if (frame.balls) syncBalls(frame.balls, true);
    for (const event of frame.events || []) {
      const pos = new THREE.Vector3().fromArray(event.pos);
      if (event.explosion) explosionEffect(pos);
      else hitEffect(sim.props[event.id - 1], pos, new THREE.Vector3().fromArray(event.dir),
        event.chain, event.crit, event.broken, event.actor === self);
    }
  }

  function update(dt, elapsed, anchor, self) {
    if (!self) {
      sim.moveHeld('local', anchor, dt);
      sim.update(dt, elapsed);
      syncBalls(sim.projectiles, false);
    }
    const blend = 1 - Math.exp(-dt * 26);
    for (const p of sim.props) {
      if (p.destroyed) continue;
      if (self && p.target) {
        const row = p.target;
        p.position.lerp(target.fromArray(row, 2), blend);
        p.rotation.x += (row[5] - p.rotation.x) * blend;
        p.rotation.y += (row[6] - p.rotation.y) * blend;
        p.rotation.z += (row[7] - p.rotation.z) * blend;
        // Finish at the room's exact pose instead of uploading ever smaller
        // transform changes on every frame after an object stops moving.
        if (p.position.distanceToSquared(target) < 1e-7 &&
            Math.abs(row[5] - p.rotation.x) + Math.abs(row[6] - p.rotation.y) + Math.abs(row[7] - p.rotation.z) < 0.001) {
          p.position.copy(target);
          p.rotation.set(row[5], row[6], row[7]);
          p.target = null;
        }
      }
      if (p.hissing && Math.random() < 0.75) {
        debris.burst(sim.getPropCenter(p), 'metal', new THREE.Vector3(0, 1, 0), {
          count: 0, sparks: 2, dust: 1, dustColor: '#ffffff', qualityScale: 0.8,
        });
      }
    }
    for (const ball of balls.values()) {
      if (self) ball.position.lerp(ball.userData.target, blend);
      ball.rotation.x += dt * 10;
      ball.rotation.z += dt * 7;
    }
  }

  let disposeInstances;
  function loadProps(props) {
    disposeInstances?.();
    syncBalls([], false);
    // Mesh geometries are per prop, textures and base materials are shared.
    for (const p of sim.props) p.mesh.traverse((child) => child.geometry?.dispose());
    sim.loadProps(props);
    disposeInstances = createPropInstances(scene, sim.props);
  }

  function pickupOrThrow(ray, playerPos, dir) {
    const result = sim.pickupOrThrow(ray, playerPos, dir);
    if (result === 'pickup') callbacks.onPickup();
    else callbacks.onThrow();
  }

  function restoreProp(propId) {
    if (typeof sim.restoreProp === 'function') {
      return sim.restoreProp(propId);
    }
    const p = sim.props.find((item) => item.id === propId);
    if (!p || !p.destroyed) return false;
    p.destroyed = false;
    p.hp = p.maxHp;
    p.heldBy = null;
    p.hissing = false;
    if (p.armored) p.armorBroken = false;
    p.updateVisualDamage?.(1);
    if (p.mesh) {
      p.mesh.visible = true;
      scene.add(p.mesh);
    }
    return true;
  }

  return {
    props: sim.props, addProps: sim.addProps, getHeldProp: sim.getHeldProp,
    getStats: sim.getStats, raycastProps: sim.raycastProps,
    strike: (ray, origin, spec, charge, fury, strikeOpts) =>
      sim.strike(ray, origin, spec, charge, fury, 'local', strikeOpts),
    loadProps, pickupOrThrow, update, applyFrame, restoreProp,
    setQualityScale: (scale) => { qualityScale = scale; },
  };
}

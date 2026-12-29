import * as THREE from 'three';
import { equipOperator } from '../characters/operators.js';
import { COLORS, POSE_INTERVAL_MS } from './protocol.js';

// If both players rush, allow for the time until a fresh pose arrives.
// Otherwise a fast client can spend half the gap multiple times against
// the same stale position. Chasing, strafing and retreat stay responsive.
export function slidePastRivals(position, step, opponents, dt, latencyMs) {
  const delay = (POSE_INTERVAL_MS + Math.min(latencyMs, 200)) / 1000;
  const share = Math.min(0.5, dt / (dt + 2 * delay));
  for (const opponent of opponents) {
    if (!opponent.hp) continue;
    const dx = opponent.x - position.x, dz = opponent.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.001) continue;
    const approach = (step.x * dx + step.z * dz) / distance;
    const closing = dx * opponent.moveX + dz * opponent.moveZ < 0;
    const allowance = Math.max(0, distance - 1.05) * (closing ? share : 0.5);
    if (approach <= allowance) continue;
    // A tiny sideways component from rounded network poses would otherwise
    // grow every frame until holding forward alone makes us orbit the rival.
    const sideways = (step.x * dz - step.z * dx) / distance;
    if (Math.abs(sideways) < approach * 0.04) {
      step.x *= allowance / approach;
      step.z *= allowance / approach;
      continue;
    }
    const excess = (approach - allowance) / distance;
    step.x -= dx * excess;
    step.z -= dz * excess;
  }
}

function nameplate(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 116;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 42px "Instrument Sans", sans-serif';
  ctx.textBaseline = 'middle';
  const width = Math.min(504, ctx.measureText(name).width + 82);
  ctx.fillStyle = 'rgba(3, 28, 27, .93)';
  ctx.beginPath();
  ctx.roundRect(256 - width / 2, 4, width, 86, 22);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(285 - width / 2, 39, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(240, 90);
  ctx.lineTo(272, 90);
  ctx.lineTo(256, 108);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(name, 309 - width / 2, 40, width - 74);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  label.userData.health = (hp) => {
    ctx.fillStyle = '#354640';
    ctx.fillRect(276 - width / 2, 67, width - 40, 8);
    ctx.fillStyle = hp > 30 ? color : '#ff5639';
    ctx.fillRect(276 - width / 2, 67, (width - 40) * hp / 100, 8);
    map.needsUpdate = true;
  };
  label.position.y = 2.21;
  label.renderOrder = 6;
  return label;
}

export function createAvatars(scene, weapons) {
  const peers = new Map();

  function spawn(p) {
    const color = COLORS[p.slot];
    const rig = weapons.playerRig.clone();
    equipOperator(rig, p.operator);
    const part = (name) => rig.getObjectByName(name);
    const helmet = part('helmet').material.clone();
    helmet.color.set(color);
    part('helmet').material = helmet;
    const stripe = part('stripe').material.clone();
    stripe.color.set(color);
    stripe.emissive.set(color);
    part('stripe').material = part('helmStripe').material = stripe;
    rig.traverse((obj) => { obj.castShadow = obj.receiveShadow = false; });
    rig.position.set(p.x, 0, p.z);
    rig.rotation.y = p.yaw;
    const label = nameplate(p.name, color);
    label.userData.health(p.hp);
    const shield = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.024, 5, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }),
    );
    shield.rotation.x = Math.PI / 2;
    rig.add(label, shield);
    scene.add(rig);
    const peer = {
      rig, label, shield, helmet, stripe, arm: part('arm'), legs: [part('legL'), part('legR')],
      models: part('weapons').children, swingLeft: 0, stride: 0, moveX: 0, moveZ: 0, moveAge: 0, ...p,
    };
    peers.set(p.id, peer);
    return peer;
  }

  function remove(id) {
    const peer = peers.get(id);
    scene.remove(peer.rig);
    peer.label.material.map.dispose();
    peer.label.material.dispose();
    peer.shield.material.dispose();
    peer.shield.geometry.dispose();
    peer.helmet.dispose();
    peer.stripe.dispose();
    peers.delete(id);
  }

  function setRoster(players, self) {
    for (const id of peers.keys()) {
      if (!players.some((p) => p.id === id)) remove(id);
    }
    for (const p of players) {
      if (p.id === self) {
        weapons.setPlayerColor(COLORS[p.slot], p.operator);
        continue;
      }
      const peer = peers.get(p.id) || spawn(p);
      if (peer.hp !== p.hp) peer.label.userData.health(p.hp);
      if (!peer.hp && p.hp) {
        peer.rig.position.set(p.x, 0, p.z);
        peer.rig.rotation.y = p.yaw;
        peer.moveX = peer.moveZ = 0;
      }
      Object.assign(peer, p);
    }
  }

  function pose(id, values) {
    const peer = peers.get(id);
    if (!peer) return;
    peer.moveX = values[0] - peer.x;
    peer.moveZ = values[1] - peer.z;
    peer.moveAge = 0;
    [peer.x, peer.z, peer.yaw, peer.pitch, peer.weapon] = values;
  }

  function swing(id, values) {
    const peer = peers.get(id);
    if (peer) {
      pose(id, values);
      peer.shieldUntil = 0;
      peer.swingLeft = 0.32;
    }
  }

  function update(dt, now, camera, reducedMotion) {
    const blend = 1 - Math.exp(-dt * 18);
    for (const peer of peers.values()) {
      const { rig, legs, arm, label, stripe, shield } = peer;
      if (!peer.hp || peer.ejected) { rig.visible = false; continue; }
      // Stationary clients stop sending poses entirely.
      peer.moveAge += dt;
      if (peer.moveAge > 0.2) peer.moveX = peer.moveZ = 0;
      shield.visible = now < peer.shieldUntil;
      shield.position.y = reducedMotion ? 0.05 : 0.12 + 1.5 * (0.5 + 0.5 * Math.sin(now / 110));
      const dx = peer.x - rig.position.x, dz = peer.z - rig.position.z;
      rig.position.x += dx * blend;
      rig.position.z += dz * blend;
      const angle = peer.yaw - rig.rotation.y;
      rig.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * blend;
      const speed = Math.min(1, Math.hypot(dx, dz) * 2.8);
      peer.stride += dt * (7 + speed * 5);
      const step = Math.sin(peer.stride) * speed;
      legs[0].rotation.x = step * 0.45;
      legs[1].rotation.x = -step * 0.45;
      rig.position.y = reducedMotion ? 0 : Math.abs(step) * 0.045;
      peer.swingLeft = Math.max(0, peer.swingLeft - dt);
      const slash = Math.sin(Math.PI * peer.swingLeft / 0.32);
      if (peer.pretending && peer.swingLeft <= 0) {
        arm.rotation.set(-0.38 + Math.sin(now / 120) * 0.05, 0, -0.1);
      } else {
        arm.rotation.set(0.15 * step - 1.85 * slash + peer.pitch * 0.55, 0.9 * slash, -0.12);
      }
      stripe.emissiveIntensity = peer.furyUntil > now ? 2.2 : 0.35 + slash * 0.65;
      for (const model of peer.models) model.visible = !peer.weaponHidden && model.name === peer.weapon;
      // Disappear at point-blank range so a teammate cannot block the camera.
      const distance = Math.hypot(rig.position.x - camera.position.x, rig.position.z - camera.position.z, 1.6 - camera.position.y);
      rig.visible = distance > 0.52;
      // Keep labels readable at a distance without covering a nearby helmet.
      const viewport = window.innerHeight;
      const pixels = Math.min(44, Math.max(32, viewport * 0.055));
      const height = 2 * distance * Math.tan(camera.fov * Math.PI / 360) * pixels / viewport;
      label.scale.set(height * 512 / 116, height, 1);
    }
  }

  // When nobody is in view, guide a quick turn toward the closest rival.
  const local = new THREE.Vector3();
  function turnHint(camera) {
    let closest = Infinity, hint = null;
    const horizontal = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
    for (const peer of peers.values()) {
      if (!peer.hp || peer.ejected) continue;
      local.copy(peer.rig.position);
      local.y += 1.2;
      local.applyMatrix4(camera.matrixWorldInverse);
      if (local.z < 0 && Math.abs(local.x) <= -local.z * horizontal) return null;
      const distance = local.lengthSq();
      if (distance < closest) {
        closest = distance;
        hint = { right: local.x >= 0, color: COLORS[peer.slot], name: peer.name };
      }
    }
    return hint;
  }

  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const nearest = new THREE.Vector3();

  function target(ray, maxDistance = 16) {
    let player = null;
    for (const peer of peers.values()) {
      if (!peer.hp || peer.ejected || !peer.rig.visible) continue;
      const { x, z } = peer.rig.position;
      bounds.min.set(x - 0.36, 0.05, z - 0.36);
      bounds.max.set(x + 0.36, 1.94, z + 0.36);
      if (!ray.intersectBox(bounds, point)) continue;
      const distance = ray.origin.distanceTo(point);
      if (distance >= maxDistance) continue;
      maxDistance = distance;
      nearest.copy(point);
      player = peer;
    }
    return player ? { player, point: nearest } : null;
  }

  function clear() {
    for (const id of peers.keys()) remove(id);
    weapons.setPlayerColor(null);
  }

  return {
    setRoster, pose, swing, update, target, turnHint, clear,
    slide: (position, step, dt, latencyMs) => slidePastRivals(position, step, peers.values(), dt, latencyMs),
  };
}

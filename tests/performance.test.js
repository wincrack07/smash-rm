import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createAutoQuality } from '../src/engine/autoQuality.js';
import { createFastLighting } from '../src/engine/fastLighting.js';
import { InstancedPool } from '../src/physics/debrisSystem.js';
import { mergeGroupMeshes } from '../src/utils/meshOptimize.js';
import { createPropInstances } from '../src/props/propInstances.js';
import { slidePastRivals } from '../src/multiplayer/avatars.js';
import { POSE_INTERVAL_MS } from '../src/multiplayer/protocol.js';

test('automatic resolution ignores isolated stalls, drops under load and recovers gradually', () => {
  const quality = createAutoQuality();
  const feed = (count, dt) => {
    for (let i = 0; i < count; i++) quality.sample(dt);
  };
  for (let i = 0; i < 6; i++) {
    feed(1, 1);
    feed(30, 1 / 60);
  }
  assert.equal(quality.scale, 1);
  feed(12, 1 / 30);
  assert.ok(quality.scale < 1);
  feed(100, 0.1);
  assert.equal(quality.scale, 0.56);
  feed(120, 1 / 60);
  assert.equal(quality.scale, 0.56);
  feed(200, 1 / 60);
  assert.equal(quality.scale, 0.7);
  feed(2000, 1 / 60);
  assert.equal(quality.scale, 1);
  feed(15, 1 / 30);
  quality.reset();
  assert.equal(quality.scale, 1);
});

test('two opponents rushing head-on stay in front of each other at low frame rates', () => {
  const a = { x: 0, z: 4.55, hp: 100, moveX: 0, moveZ: -0.88 };
  const b = { x: 0, z: -4.55, hp: 100, moveX: 0, moveZ: 0.84 };
  for (let i = 0; i < 20; i++) {
    const keyboard = new THREE.Vector3(0, 0, -0.88);
    const joystick = new THREE.Vector3(0, 0, 0.84);
    slidePastRivals(a, keyboard, [b], 0.1, 80);
    slidePastRivals(b, joystick, [a], 0.1, 80);
    a.z += keyboard.z;
    b.z += joystick.z;
    assert.ok(a.z - b.z > 1.04);
  }
  assert.ok(a.z - b.z < 1.1);
  // A rounded peer pose slightly off axis must not turn forward into strafe.
  b.x = 0.001;
  for (let i = 0; i < 60; i++) {
    const forward = new THREE.Vector3(0, 0, -0.6);
    slidePastRivals(a, forward, [b], 0.1, 80);
    a.x += forward.x;
    a.z += forward.z;
  }
  assert.equal(a.x, 0);
  assert.ok(a.z - b.z > 1.04);
  b.x = 0;
  const strafe = new THREE.Vector3(0.4, 0, -0.4);
  slidePastRivals(a, strafe, [b], 0.1, 80);
  assert.equal(strafe.x, 0.4);
  assert.ok(Math.abs(strafe.z) < 0.001);
  const retreat = new THREE.Vector3(0, 0, 0.5);
  slidePastRivals(a, retreat, [b], 0.1, 80);
  assert.equal(retreat.z, 0.5);
  b.hp = 0;
  const advance = new THREE.Vector3(0, 0, -0.5);
  slidePastRivals(a, advance, [b], 0.1, 80);
  assert.equal(advance.z, -0.5);
});

test('sprinting into delayed poses keeps rivals visible without slowing a chase', () => {
  for (const frameMs of [8, 16, 33, 50, 100]) {
    for (const latency of [40, 100, 150, 200]) {
      const player = { x: 0, z: 4.55 };
      // The opponent mirrors the same dash. Its position is sampled over
      // the wire and delivered later, rather than read every render frame.
      const peer = { x: 0, z: -4.55, hp: 100, moveX: 0, moveZ: 0 };
      const pending = [];
      let sent = 0;
      for (let now = frameMs; now <= 1600; now += frameMs) {
        while (pending.length && pending[0].arrival <= now) {
          const { z } = pending.shift();
          peer.moveZ = z - peer.z;
          peer.z = z;
        }
        const step = new THREE.Vector3(0, 0, -11 * frameMs / 1000);
        slidePastRivals(player, step, [peer], frameMs / 1000, latency);
        player.z += step.z;
        assert.ok(2 * player.z > 0.52, 'rival entered the camera at ' + frameMs + 'ms, ping ' + latency);
        if (now - sent >= POSE_INTERVAL_MS) {
          pending.push({ arrival: now + latency, z: -player.z });
          sent = now;
        }
      }
      assert.ok(2 * player.z < 1.1, 'failed to reach rival');
    }
  }
  const chase = new THREE.Vector3(0, 0, -0.176);
  slidePastRivals({ x: 0, z: 3 }, chase, [{ x: 0, z: 0, hp: 100, moveX: 0, moveZ: -0.3 }], 0.016, 200);
  assert.equal(chase.z, -0.176);
});

test('batching indexed and non-indexed pieces keeps local bounds, colors and independent surfaces', () => {
  const root = new THREE.Group();
  root.position.x = 5;
  const box = new THREE.BoxGeometry();
  const red = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  const green = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
  const left = new THREE.Mesh(box, red);
  const right = new THREE.Mesh(box.toNonIndexed(), green);
  left.position.x = -1;
  right.position.x = 1;
  const screen = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  const pane = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ transparent: true }));
  const glow = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ emissive: 0x11ff22 }));
  root.add(left, right, screen, pane, glow);
  mergeGroupMeshes(root);
  assert.equal(root.children.length, 4);
  for (const child of [screen, pane, glow]) assert.equal(child.parent, root);
  const batch = root.children.find(m => m.material.vertexColors);
  batch.geometry.computeBoundingBox();
  const { min, max } = batch.geometry.boundingBox;
  assert.deepEqual([min.x, max.x], [-1.5, 1.5]);
  const colors = batch.geometry.getAttribute('color');
  assert.deepEqual([...colors.array.slice(0, 3)], [1, 0, 0]);
  assert.deepEqual([...colors.array.slice(-3)], [0, 1, 0]);
  assert.equal(box.index.count, 36);
});

test('fast lighting reuses shaders across impacts and returns editable materials after drawing', () => {
  const lighting = createFastLighting();
  const scene = new THREE.Scene();
  const source = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source);
  scene.add(mesh);
  let shader;
  lighting.render({ render() { shader = mesh.material; } }, scene);
  assert.ok(shader.isShaderMaterial);
  assert.equal(mesh.material, source);
  const flash = new THREE.PointLight(0xff0000, 3);
  lighting.flash(flash);
  source.map = new THREE.Texture();
  assert.throws(() => lighting.render({ render() {
    assert.equal(mesh.material, shader);
    assert.equal(shader.uniforms.surfaceMap.value, source.map);
    assert.ok(shader.uniforms.flashColor.value.r > 0);
    throw new Error('draw interrupted');
  } }, scene), /draw interrupted/);
  assert.equal(mesh.material, source);
});

test('expired sparks and dust leave the draw range without losing a live particle', () => {
  for (const kind of ['isSpark', 'isDust']) {
    const pool = new InstancedPool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3, { [kind]: true });
    const zero = new THREE.Vector3();
    pool.spawn(zero, zero, 0xff0000, { maxLife: 0.01 });
    pool.spawn(zero, zero, 0x00ff00, { maxLife: 0.03 });
    pool.spawn(zero, zero, 0x0000ff, { maxLife: 0.2 });
    pool.update(0.05, 0);
    assert.equal(pool.mesh.count, 1);
    const remaining = new THREE.Color();
    pool.mesh.getColorAt(0, remaining);
    assert.equal(remaining.getHex(), 0x0000ff);
    assert.equal(pool.items[0].life, 0.05);
    for (let i = 0; i < 10; i++) pool.update(0.02, 0);
    assert.equal(pool.mesh.count, 0);
    assert.equal(pool.movingCount, 0);
  }
});

test('settled debris stops uploading matrices and can be recycled or reset', () => {
  const pool = new InstancedPool(new THREE.Scene(), new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
  const zero = new THREE.Vector3();
  for (let i = 0; i < 4; i++) pool.spawn(zero, zero, 0xffffff);
  assert.equal(pool.movingCount, 2);
  pool.update(0.01, 0);
  assert.equal(pool.movingCount, 0);
  const version = pool.mesh.instanceMatrix.version;
  pool.update(0.01, 0);
  assert.equal(pool.mesh.instanceMatrix.version, version);
  pool.spawn(zero, new THREE.Vector3(0, 2, 0), 0xffffff);
  assert.equal(pool.movingCount, 1);
  pool.clear();
  assert.equal(pool.mesh.count, 0);
  assert.equal(pool.movingCount, 0);
});

test('batched props retain independent transforms, breakage, visibility and damage overlays', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 0.1, 50);
  const originalHook = scene.onBeforeRender;
  const renderer = { shadowMap: { enabled: false } };
  const mat = new THREE.MeshStandardMaterial();
  const props = Array.from({ length: 4 }, (_, i) => {
    const mesh = new THREE.Group();
    mesh.position.set(i - 1, 0, -6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(i === 3 ? 2 : 1), mat);
    body.position.y = 0.4;
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(), mat);
    crack.visible = false;
    mesh.add(body, crack);
    scene.add(mesh);
    return { type: 'example', mesh, body, crack };
  });
  const dispose = createPropInstances(scene, props);
  const batch = scene.children.find(m => m.isInstancedMesh);
  const draw = () => {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    scene.onBeforeRender(renderer, scene, camera);
  };
  draw();
  assert.equal(batch.count, 3);
  assert.ok(props[3].body.visible, 'different geometry must stay independent');
  assert.ok(!props[0].body.visible);
  const version = batch.instanceMatrix.version;
  draw();
  assert.equal(batch.instanceMatrix.version, version, 'no uploads for stationary props');
  props[0].destroyed = true;
  scene.remove(props[0].mesh);
  props[1].mesh.position.x = 0.5;
  props[1].mesh.rotation.y = Math.PI;
  props[1].crack.visible = true;
  props[2].mesh.position.z = 6;
  draw();
  assert.equal(batch.count, 1);
  assert.ok(props[1].crack.visible);
  const matrix = new THREE.Matrix4();
  batch.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[12], 0.5);
  assert.equal(matrix.elements[0], -1);
  camera.rotation.y = Math.PI;
  draw();
  assert.equal(batch.count, 1);
  batch.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[14], 6);
  dispose();
  assert.ok(!scene.children.includes(batch));
  assert.equal(scene.onBeforeRender, originalHook);
  assert.ok(props[1].body.visible);
});

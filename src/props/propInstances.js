import * as THREE from 'three';

// Only instances with identical vertex data can share a draw. In particular,
// two variants of one desk may have different baked vertex colors.
function sameData(a, b) {
  if (!a || !b) return a === b;
  if (a.array.length !== b.array.length) return false;
  for (let i = 0; i < a.array.length; i++) if (a.array[i] !== b.array[i]) return false;
  return true;
}

function sameGeometry(a, b) {
  return sameData(a.index, b.index) && ['position', 'normal', 'color', 'uv'].every(
    name => sameData(a.attributes[name], b.attributes[name])
  );
}

// Keep the original transform hierarchy and physics body for every object.
// The renderer can then submit e.g. 29 glass bottles as a few material batches.
export function createPropInstances(scene, props) {
  const buckets = new Map();
  for (const p of props) {
    p.mesh.children.forEach((part, i) => {
      // Textured screens and hidden crack overlays change independently.
      if (!part.isMesh || !part.visible || part.material.map || part.userData.noMerge) return;
      const key = p.type + '/' + i + '/' + part.material.id;
      let parts = buckets.get(key);
      if (!parts) buckets.set(key, parts = []);
      if (!parts.length || sameGeometry(parts[0].part.geometry, part.geometry)) {
        parts.push({ part, p });
      }
    });
  }

  const batches = [];
  for (const parts of buckets.values()) {
    if (parts.length < 3) continue;
    const source = parts[0].part;
    const mesh = new THREE.InstancedMesh(source.geometry, source.material, parts.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    // Cull each member, rather than one room-sized bounding sphere.
    mesh.frustumCulled = false;
    mesh.count = 0;
    for (const entry of parts) {
      entry.part.visible = false;
      entry.previous = new THREE.Matrix4();
      entry.slot = -1;
    }
    scene.add(mesh);
    batches.push({ mesh, parts });
  }

  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const previousHook = scene.onBeforeRender;
  function update(renderer, scene, camera, target) {
    previousHook.call(scene, renderer, scene, camera, target);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, parts } of batches) {
      let count = 0, dirty = false;
      for (const entry of parts) {
        const { part, p, previous } = entry;
        // In High, keep off-camera casters in the light's shadow pass.
        const caster = renderer.shadowMap.enabled && mesh.castShadow;
        if (p.destroyed || !p.mesh.visible || (!caster && !frustum.intersectsObject(part))) {
          entry.slot = -1;
          continue;
        }
        if (entry.slot !== count || !previous.equals(part.matrixWorld)) {
          entry.slot = count;
          previous.copy(part.matrixWorld);
          mesh.setMatrixAt(count, previous);
          dirty = true;
        }
        count++;
      }
      mesh.count = count;
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Three updates world matrices immediately before this hook, including
  // those of the hidden source parts. This also covers the map and photo view.
  scene.onBeforeRender = update;
  return function dispose() {
    scene.onBeforeRender = previousHook;
    for (const { mesh, parts } of batches) {
      for (const { part } of parts) part.visible = true;
      scene.remove(mesh);
      mesh.dispose();
    }
  };
}

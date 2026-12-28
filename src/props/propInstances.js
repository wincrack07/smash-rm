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
  return sameData(a.index, b.index) && ['position', 'normal', 'color', 'surface', 'uv'].every(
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
    function makeBatch(shadowOnly) {
      const mesh = new THREE.InstancedMesh(source.geometry, source.material, parts.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = shadowOnly;
      mesh.userData.shadowOnly = shadowOnly;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    }
    // A camera turn should neither upload offscreen furniture again nor
    // invalidate the light's depth map. Keep separate compact index ranges.
    const mesh = makeBatch(false);
    const shadow = source.castShadow && !source.material.transparent ? makeBatch(true) : null;
    for (const entry of parts) {
      entry.part.visible = false;
      entry.previous = new THREE.Matrix4();
      entry.slot = entry.shadowSlot = -1;
    }
    batches.push({ mesh, shadow, parts });
  }

  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const previousHook = scene.onBeforeRender;
  function update(renderer, scene, camera, target) {
    previousHook.call(scene, renderer, scene, camera, target);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, shadow, parts } of batches) {
      const cast = shadow && renderer.shadowMap.enabled;
      let count = 0, casters = 0, dirty = false, shadowDirty = false;
      for (const entry of parts) {
        const { part, p, previous } = entry;
        if (p.destroyed || !p.mesh.visible) {
          entry.slot = entry.shadowSlot = -1;
          continue;
        }
        const moved = !previous.equals(part.matrixWorld);
        if (moved) previous.copy(part.matrixWorld);
        if (cast) {
          if (entry.shadowSlot !== casters || moved) {
            shadow.setMatrixAt(casters, previous);
            shadowDirty = true;
          }
          entry.shadowSlot = casters++;
        } else entry.shadowSlot = -1;
        if (!frustum.intersectsObject(part)) {
          entry.slot = -1;
          continue;
        }
        if (entry.slot !== count || moved) {
          mesh.setMatrixAt(count, previous);
          dirty = true;
        }
        entry.slot = count++;
      }
      mesh.count = count;
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
      if (shadow) {
        shadow.count = casters;
        if (shadowDirty) shadow.instanceMatrix.needsUpdate = true;
      }
    }
  }

  // The renderer updates world matrices immediately before this hook, including
  // those of the hidden source parts. This also covers the map and photo view.
  scene.onBeforeRender = update;
  return function dispose() {
    scene.onBeforeRender = previousHook;
    for (const { mesh, shadow, parts } of batches) {
      for (const { part } of parts) part.visible = true;
      scene.remove(mesh);
      mesh.dispose();
      if (shadow) {
        scene.remove(shadow);
        shadow.dispose();
      }
    }
  };
}

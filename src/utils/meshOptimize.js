import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function normalizeGeometry(sourceGeo, relMatrix) {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  geo.applyMatrix4(relMatrix);

  const pos = geo.getAttribute('position');
  if (!pos) {
    geo.dispose();
    return null;
  }

  // Keep only position, normal, uv so mergeGeometries never fails on mismatched attributes
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      geo.deleteAttribute(name);
    }
  }

  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return geo;
}

/**
 * Merges static sibling/descendant meshes sharing the same material instance into
 * single draw calls while preserving relative transforms and shadow flags.
 */
export function mergeGroupMeshes(root, { recursive = true, skip = null, castShadow = false, receiveShadow = false } = {}) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();

  const collect = (node) => {
    for (const child of node.children) {
      if (child.isMesh) {
        if (!child.visible || child.userData?.noMerge || Array.isArray(child.material) || !child.material) continue;
        if (skip && skip(child)) continue;
        let list = buckets.get(child.material);
        if (!list) {
          list = [];
          buckets.set(child.material, list);
        }
        list.push(child);
      } else if (recursive && child.isGroup && !child.userData?.noMerge) {
        collect(child);
      }
    }
  };
  collect(root);

  const relMatrix = new THREE.Matrix4();
  for (const [mat, meshes] of buckets.entries()) {
    if (meshes.length < 2) continue;

    const geos = [];
    let anyCast = castShadow;
    let anyReceive = receiveShadow;
    const mergedSources = [];

    for (const m of meshes) {
      relMatrix.multiplyMatrices(invRoot, m.matrixWorld);
      const norm = normalizeGeometry(m.geometry, relMatrix);
      if (!norm) continue;
      geos.push(norm);
      mergedSources.push(m);
      if (m.castShadow) anyCast = true;
      if (m.receiveShadow) anyReceive = true;
    }

    if (geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    for (const m of mergedSources) {
      m.parent?.remove(m);
    }

    const combined = new THREE.Mesh(merged, mat);
    combined.castShadow = anyCast;
    combined.receiveShadow = anyReceive;
    root.add(combined);
  }

  if (recursive) {
    const prune = (node) => {
      for (let i = node.children.length - 1; i >= 0; i--) {
        const c = node.children[i];
        if (c.isGroup && !c.userData?.keepEmpty && !c.userData?.noMerge) {
          prune(c);
          if (c.children.length === 0) node.remove(c);
        }
      }
    };
    prune(root);
  }
}

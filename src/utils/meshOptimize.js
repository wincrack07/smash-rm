import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Solid parts with different finishes can share one draw. Preserve each
// piece's color, roughness and metalness on its own vertices.
const solid = new THREE.MeshStandardMaterial({ vertexColors: true });

function batchMaterial(mat) {
  if (!mat.isMeshStandardMaterial || mat.map || mat.emissiveMap || mat.emissive.getHex() ||
      mat.transparent || mat.vertexColors || mat.side !== THREE.FrontSide || mat.wireframe ||
      mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.alphaMap || mat.aoMap) return mat;
  return solid;
}

function normalizeGeometry(sourceGeo, relMatrix, material) {
  const geo = sourceGeo.clone();
  geo.applyMatrix4(relMatrix);

  const pos = geo.getAttribute('position');
  if (!pos) {
    geo.dispose();
    return null;
  }

  // Retain indexed geometry to avoid shading the same vertex for each triangle.
  if (!geo.index) geo.setIndex(Array.from({ length: pos.count }, (_, i) => i));
  for (const name of Object.keys(geo.attributes)) {
    if (!['position', 'normal', 'uv', 'color', 'surface'].includes(name)) {
      geo.deleteAttribute(name);
    }
  }
  if (material) {
    const colors = new Float32Array(pos.count * 3);
    const surface = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      material.color.toArray(colors, i * 3);
      surface[i * 2] = material.roughness;
      surface[i * 2 + 1] = material.metalness;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('surface', new THREE.BufferAttribute(surface, 2));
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
 * Merges static sibling/descendant meshes with compatible materials into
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
        const material = batchMaterial(child.material);
        let list = buckets.get(material);
        if (!list) {
          list = [];
          buckets.set(material, list);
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
      const norm = normalizeGeometry(m.geometry, relMatrix, m.material !== mat && m.material);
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

// Model builders describe local meshes and transforms. Only Babylon owns GPU
// buffers and textures. Keep those resources shared until their source retires.
import { Buffer, VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { ThinTexture } from '@babylonjs/core/Materials/Textures/thinTexture.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import '@babylonjs/core/Engines/Extensions/engine.dynamicBuffer.js';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture.js';
import { PlaneGeometry, RepeatWrapping } from 'three';

export function createBuffers(engine) {
  const sprite = new PlaneGeometry(1, 1);
  const models = new WeakMap(),
    textures = new WeakMap();
  const releases = new Set();
  const wrap = mode =>
    mode === RepeatWrapping ? Constants.TEXTURE_WRAP_ADDRESSMODE : Constants.TEXTURE_CLAMP_ADDRESSMODE;

  function track(owner, release) {
    function dispose() {
      owner.removeEventListener('dispose', dispose);
      releases.delete(dispose);
      release();
    }
    releases.add(dispose);
    owner.addEventListener('dispose', dispose);
  }

  function texture(source) {
    const image = source.image;
    let record = textures.get(source);
    if (!record) {
      const data = engine.createDynamicTexture(
        image.width,
        image.height,
        true,
        Constants.TEXTURE_TRILINEAR_SAMPLINGMODE
      );
      const map = new ThinTexture(data);
      map.wrapU = wrap(source.wrapS);
      map.wrapV = wrap(source.wrapT);
      map.anisotropicFilteringLevel = Math.min(source.anisotropy, engine.getCaps().maxAnisotropy || 1);
      record = { data, map, version: -1 };
      textures.set(source, record);
      track(source, () => {
        map.dispose();
        textures.delete(source);
      });
    }
    if (record.version !== source.version) {
      engine.updateDynamicTexture(record.data, image, source.flipY);
      record.version = source.version;
    }
    return record.map;
  }

  function upload(owner, geometry, mesh) {
    const attributes = {},
      dynamic = [],
      layouts = new Map();
    const index = geometry.index && engine.createIndexBuffer(geometry.index.array);
    const count = geometry.attributes.position.count;
    function stream(kind, data, size, source) {
      const buffer = new VertexBuffer(engine, data, kind, { size, updatable: !!source });
      attributes[kind] = buffer;
      if (source) dynamic.push({ buffer, source, version: source.version });
    }
    const { position, normal, uv, color, surface } = geometry.attributes;
    stream('position', position.array, 3, mesh.isPoints && position);
    if (!mesh.userData.shadowOnly) {
      if (normal) stream('normal', normal.array, 3);
      if (uv) stream('uv', uv.array, 2);
      if (color) stream('tint', color.array, 3);
      if (surface) stream('surface', surface.array, 2);
    }
    if (mesh.isInstancedMesh) {
      const matrices = mesh.instanceMatrix;
      const buffer = new Buffer(engine, matrices.array, true, 16, false, true);
      for (let i = 0; i < 4; i++) {
        const name = 'matrix' + i;
        attributes[name] = buffer.createVertexBuffer(name, 4 * i, 4, 16, true);
      }
      dynamic.push({ buffer, source: matrices, version: matrices.version });
      const colors = mesh.instanceColor;
      const instanceTint = new VertexBuffer(
        engine,
        colors?.array ?? new Float32Array(3 * matrices.count).fill(1),
        'instanceTint',
        { size: 3, updatable: !!colors, instanced: true }
      );
      attributes.instanceTint = instanceTint;
      if (colors) dynamic.push({ buffer: instanceTint, source: colors, version: colors.version });
    }
    track(owner, () => {
      for (const vao of layouts.values()) engine.releaseVertexArrayObject(vao);
      for (const attribute of Object.values(attributes)) attribute.dispose();
      for (const item of dynamic) if (item.buffer instanceof Buffer) item.buffer.dispose();
      if (index) engine._releaseBuffer(index);
      models.delete(owner);
    });
    const result = { attributes, index, count: geometry.index?.count ?? count, dynamic, layouts };
    models.set(owner, result);
    return result;
  }

  function draw(mesh, effect) {
    const geometry = mesh.isSprite ? sprite : mesh.geometry;
    const owner = mesh.isInstancedMesh ? mesh : geometry;
    const buffers = models.get(owner) || upload(owner, geometry, mesh);
    for (const item of buffers.dynamic) {
      if (item.version === item.source.version) continue;
      item.buffer.update(item.source.array);
      item.version = item.source.version;
    }
    let vao = buffers.layouts.get(effect);
    if (!vao) {
      vao = engine.recordVertexArrayObject(buffers.attributes, buffers.index, effect);
      buffers.layouts.set(effect, vao);
    }
    engine.bindVertexArrayObject(vao, buffers.index);
    const instances = mesh.isInstancedMesh ? mesh.count : undefined;
    if (buffers.index) {
      engine.drawElementsType(Constants.MATERIAL_TriangleFillMode, 0, buffers.count, instances);
    } else {
      engine.drawArraysType(
        mesh.isPoints ? Constants.MATERIAL_PointListDrawMode : Constants.MATERIAL_TriangleFillMode,
        0,
        buffers.count,
        instances
      );
    }
  }

  return {
    draw,
    texture,
    dispose() {
      for (const release of releases) release();
    },
  };
}

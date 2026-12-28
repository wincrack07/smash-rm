import { ThinEngine } from '@babylonjs/core/Engines/thinEngine.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.states.js';
import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.texture.js';
import '@babylonjs/core/Engines/Extensions/engine.alpha.js';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget.js';
import {
  AdditiveBlending,
  BackSide,
  CanvasTexture,
  DoubleSide,
  Frustum,
  Matrix4,
  OrthographicCamera,
  Vector3,
} from 'three';
import { createBuffers } from './babylonBuffers.js';
import { createPrograms } from './surfaceShaders.js';

// The room builders and server can keep sharing their existing coordinate
// system. Babylon submits the depth, opaque, transparent and viewmodel passes.
export function createBabylonRenderer(canvas, quality) {
  const engine = new ThinEngine(canvas, true, {
    alpha: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
    premultipliedAlpha: false,
  });
  const programs = createPrograms(engine);
  const effects = Object.values(programs);
  const buffers = createBuffers(engine);
  const viewport = { x: 0, y: 0, width: 1, height: 1 };
  const pixel = document.createElement('canvas');
  pixel.width = pixel.height = 1;
  pixel.getContext('2d').fillStyle = 'white';
  pixel.getContext('2d').fillRect(0, 0, 1, 1);
  const white = new CanvasTexture(pixel);
  const viewProjection = new Matrix4(),
    lightProjection = new Matrix4();
  const billboard = new Matrix4(),
    scale = new Vector3(),
    center = new Vector3();
  const frustum = new Frustum();
  const eye = new Vector3(),
    sun = new Vector3();
  const light = new OrthographicCamera(-9.8, 9.8, 9.8, -9.8, 0.3, 34);
  const groups = { opaque: [], glass: [], weapon: [], shadow: [] };
  const distances = new WeakMap(),
    lastCaster = new WeakMap();
  const transparentOrder = (a, b) => a.renderOrder - b.renderOrder || distances.get(b) - distances.get(a);
  // Draw props before the room shell, so the depth test skips covered walls.
  const opaqueOrder = (a, b) =>
    a.renderOrder - b.renderOrder || distances.get(a) - distances.get(b) || a.material.id - b.material.id;
  const shadowMap = { enabled: true };
  let target,
    dirty = true,
    casterCount = 0,
    lastShadow = -Infinity;
  let night = false,
    office = false,
    lost = false;
  let interpolate = false;
  const flashPos = new Vector3(),
    flashRGB = new Vector3();
  const matrixData = new Float32Array(16);
  const matrix = (effect, name, value) => effect.setMatrices(name, value.toArray(matrixData));

  function setLight(isNight, isOffice) {
    night = isNight;
    office = isOffice;
    if (office) sun.set(9.2, night ? 9.5 : 7.2, -4.2);
    else sun.set(5.5, 11, 4.2);
    sun.normalize();
    light.position.copy(sun).multiplyScalar(16);
    light.lookAt(0, 0, 0);
    light.updateMatrixWorld();
    lightProjection.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    dirty = true;
  }

  function setQuality(mode, scale = 1) {
    quality = mode;
    interpolate = mode === 'low' || (mode === 'auto' && scale < 1);
    shadowMap.enabled = mode !== 'low';
    const size = mode === 'high' ? 2048 : mode === 'low' ? 1 : 1024;
    if (target && target.width === size) return;
    target?.dispose();
    target = engine.createRenderTargetTexture(size, {
      generateDepthBuffer: false,
      generateMipMaps: false,
      noColorAttachment: true,
    });
    target.createDepthStencilTexture(Constants.LEQUAL, true, false, 1, Constants.TEXTUREFORMAT_DEPTH24);
    dirty = true;
  }

  function collect(node, inHand = false) {
    if (!node.visible) return;
    if (node.isCamera) inHand = true;
    if (
      (node.isMesh || node.isPoints || node.isSprite) &&
      node.material.visible &&
      node.material.opacity > 0 &&
      (!node.isInstancedMesh || node.count > 0)
    ) {
      if (shadowMap.enabled && node.castShadow && !inHand && !node.material.transparent) groups.shadow.push(node);
      if (node.userData.shadowOnly) return;
      if (inHand) groups.weapon.push(node);
      else if (
        !node.frustumCulled ||
        (node.isSprite ? frustum.intersectsSprite(node) : frustum.intersectsObject(node))
      ) {
        const bounds = node.geometry?.boundingSphere;
        if (bounds && !node.isSprite && !node.isInstancedMesh)
          center.copy(bounds.center).applyMatrix4(node.matrixWorld);
        else center.setFromMatrixPosition(node.matrixWorld);
        const distance = center.distanceToSquared(eye);
        if (node.material.transparent || node.isSprite || node.isPoints) {
          distances.set(node, distance);
          groups.glass.push(node);
        } else {
          distances.set(node, node.isInstancedMesh ? 0 : bounds?.radius > 6 ? 1000 : Math.floor(distance / 6));
          groups.opaque.push(node);
        }
      }
    }
    for (const child of node.children) collect(child, inHand);
  }

  // Camera motion and impact lights do not invalidate the sun's depth map.
  // Small idle breathing motions can share the same shadow for several frames.
  function shadowsChanged() {
    if (dirty || casterCount !== groups.shadow.length) return true;
    for (const mesh of groups.shadow) {
      const record = lastCaster.get(mesh);
      if (!record || record.version !== mesh.instanceMatrix?.version || record.count !== mesh.count) return true;
      const a = record.matrix.elements,
        b = mesh.matrixWorld.elements;
      for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 0.026) return true;
    }
    return false;
  }

  function resetDepth() {
    engine.setDepthBuffer(true);
    engine.setDepthWrite(true);
    engine.setAlphaMode(Constants.ALPHA_DISABLE);
    engine.setState(true);
  }

  function shadows(now) {
    if (!shadowMap.enabled || (!dirty && now - lastShadow < (quality === 'high' ? 16 : 50)) || !shadowsChanged())
      return;
    engine.bindFramebuffer(target);
    resetDepth();
    engine.clear(null, false, true);
    let current;
    for (const mesh of groups.shadow) {
      const shader = mesh.isInstancedMesh ? programs.depthInstanced : programs.depth;
      if (current !== shader) {
        current = shader;
        engine.enableEffect(shader);
        matrix(shader, 'viewProjection', lightProjection);
      }
      matrix(shader, 'world', mesh.matrixWorld);
      buffers.draw(mesh, shader);
      let record = lastCaster.get(mesh);
      if (!record) lastCaster.set(mesh, (record = { matrix: new Matrix4() }));
      record.matrix.copy(mesh.matrixWorld);
      record.version = mesh.instanceMatrix?.version;
      record.count = mesh.count;
    }
    engine.restoreDefaultFramebuffer();
    dirty = false;
    casterCount = groups.shadow.length;
    lastShadow = now;
  }

  function surfaceProgram(mesh, inHand) {
    if (mesh.isPoints) return programs.dust;
    const mat = mesh.material;
    const fast =
      interpolate && !inHand && !mesh.userData.fullLighting && !mat.normalMap &&
      (!mat.transparent || mat.isMeshBasicMaterial || mesh.isSprite);
    if (mesh.isInstancedMesh) return fast ? programs.fastInstanced : programs.instanced;
    return fast ? programs.fast : programs.surface;
  }

  function draw(list, camera, inHand = false) {
    let current;
    for (const mesh of list) {
      const mat = mesh.material;
      const shader = surfaceProgram(mesh, inHand);
      if (shader !== current) {
        current = shader;
        engine.enableEffect(shader);
        matrix(shader, 'viewProjection', viewProjection);
        if (!mesh.isPoints) {
          matrix(shader, 'lightProjection', lightProjection);
          shader.setVector3('eye', eye);
          shader.setVector3('sun', sun);
          shader.setVector3('flashPos', flashPos);
          shader.setVector3('flashRGB', flashRGB);
          shader.setFloat4(
            'room',
            +night,
            +office,
            inHand || !shadowMap.enabled ? 0 : 1 / target.width,
            +(quality === 'high')
          );
          shader._bindTexture('shadowMap', target.depthStencilTexture);
        }
      }
      const map = mat.map || white;
      const base = mat.color;
      shader.setFloat4('base', base.r, base.g, base.b, mat.opacity);
      shader.setTexture('surfaceMap', buffers.texture(map));
      if (mesh.isPoints) shader.setFloat('size', mat.size * canvas.height * 0.5);
      else {
        if (mesh.isSprite) {
          center.setFromMatrixPosition(mesh.matrixWorld);
          scale.setFromMatrixScale(mesh.matrixWorld);
          billboard.compose(center, camera.quaternion, scale);
          matrix(shader, 'world', billboard);
        } else matrix(shader, 'world', mesh.matrixWorld);
        shader.setFloat2('repeatUV', map.repeat.x, map.repeat.y);
        const type = mat.isMeshBasicMaterial || mesh.isSprite ? 1 : mat.normalMap ? 2 : 0;
        if (mat.normalMap) shader.setTexture('floorMap', buffers.texture(mat.normalMap));
        const rough = mesh.geometry?.attributes.surface ? -1 : (mat.roughness ?? 0.22);
        shader.setFloat4('finish', rough, mat.metalness ?? 0, mat.map ? 1 : 0, type);
        const m = mat.emissive,
          intensity = mat.emissiveIntensity ?? 0;
        if (m) shader.setFloat3('glow', m.r * intensity, m.g * intensity, m.b * intensity);
        else shader.setFloat3('glow', 0, 0, 0);
      }
      engine.setState(mat.side !== DoubleSide, 0, false, mat.side === BackSide);
      engine.setDepthBuffer(mat.depthTest);
      engine.setAlphaMode(
        !mat.transparent
          ? Constants.ALPHA_DISABLE
          : mat.blending === AdditiveBlending
            ? Constants.ALPHA_ADD
            : Constants.ALPHA_COMBINE,
        true
      );
      engine.setDepthWrite(mat.depthWrite && mat.depthTest);
      buffers.draw(mesh, shader);
    }
  }

  function render(scene, camera, warm = false) {
    if (lost || !effects.every(effect => effect.isReady())) return;
    scene.updateMatrixWorld();
    scene.onBeforeRender({ shadowMap }, scene, camera, null);
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const list of Object.values(groups)) list.length = 0;
    collect(scene);
    groups.opaque.sort(opaqueOrder);
    groups.glass.sort(transparentOrder);
    engine.beginFrame();
    shadows(performance.now());
    engine.setViewport(viewport, warm ? 1 : canvas.width, warm ? 1 : canvas.height);
    resetDepth();
    engine.clear(scene.background, true, true);
    draw(groups.opaque, camera);
    draw(groups.glass, camera);
    if (groups.weapon.length) {
      // The first-person weapon cannot clip through a close wall or rival.
      resetDepth();
      engine.clear(null, false, true);
      draw(groups.weapon, camera, true);
    }
    engine.endFrame();
  }

  engine.onContextLostObservable.add(() => {
    lost = true;
    // Detach the old GPU handles and listeners while keeping CPU geometry.
    buffers.dispose();
  });
  engine.onContextRestoredObservable.add(() => {
    lost = false;
    dirty = true;
  });
  setLight(false, false);
  setQuality(quality);
  return {
    render,
    setQuality,
    setLight,
    resize: (width, height) => engine.setSize(width, height),
    flash(position, color, intensity) {
      flashPos.copy(position);
      flashRGB.set(color.r, color.g, color.b).multiplyScalar(intensity * 0.3);
    },
  };
}

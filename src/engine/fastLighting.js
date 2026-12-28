import * as THREE from 'three';

// The mobile/automatic path shades the low-poly geometry once per vertex.
// Surfaces without textures share one program, including during explosions.
const vertexShader = /* glsl */ `
  #include <colorspace_pars_fragment>
  uniform vec3 baseColor, glow, keyDir, flashPosition, flashColor;
  uniform float gloss, night, office;
  varying vec3 litColor;
  #ifdef TEXTURED
    uniform mat3 uvMatrix;
    varying vec2 texCoord;
  #endif

  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 localNormal = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      localNormal = mat3(instanceMatrix) * normal;
    #endif
    vec4 world = modelMatrix * local;
    vec3 n = normalize((normalMatrix * localNormal) * mat3(viewMatrix));
    vec3 eye = normalize(cameraPosition - world.xyz);
    float upward = n.y * 0.5 + 0.5;
    vec3 sky = mix(vec3(0.36, 0.39, 0.42), vec3(0.78, 0.85, 0.92), upward);
    float key = max(dot(n, keyDir), 0.0);
    vec3 light = sky + key * vec3(0.54, 0.51, 0.46);
    light += vec3(0.10, 0.15, 0.16) * max(dot(n, vec3(-0.68, 0.32, -0.64)), 0.0);
    if (night > 0.5) {
      vec2 toLamp = vec2(abs(world.x) - 3.0, world.z + 0.5);
      float lamp = (0.35 + upward) / (1.0 + dot(toLamp, toLamp) * 0.13);
      light = sky * vec3(0.23, 0.36, 0.55) + vec3(0.10, 0.21, 0.28) * key
            + vec3(0.54, 0.38, 0.24) * lamp;
      light += (1.0 - office) * vec3(0.0, 0.32, 0.37) * max(-n.z, 0.0);
    }
    vec3 toHit = flashPosition - world.xyz;
    light += flashColor / (1.0 + 1.55 * dot(toHit, toHit));
    vec3 tint = baseColor;
    #ifdef USE_COLOR
      tint *= color;
    #endif
    #ifdef USE_INSTANCING_COLOR
      tint *= instanceColor;
    #endif
    float rim = 1.0 - abs(dot(eye, n));
    float specular = max(0.0, dot(reflect(-keyDir, n), eye));
    specular *= specular;
    specular *= specular;
    litColor = tint * light + glow + gloss * (0.23 * specular * specular + 0.06 * rim * rim);
    #ifdef TEXTURED
      texCoord = (uvMatrix * vec3(uv, 1.0)).xy;
    #else
      // Solid pieces go directly to the canvas. Convert the lighting to
      // display color here so their fragment shader is just a color write.
      litColor = sRGBTransferOETF(vec4(litColor, 1.0)).rgb;
    #endif
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float opacity;
  varying vec3 litColor;
  #ifdef TEXTURED
    uniform sampler2D surfaceMap;
    varying vec2 texCoord;
  #endif
  void main() {
    gl_FragColor = vec4(litColor, opacity);
    #ifdef TEXTURED
      gl_FragColor *= texture2D(surfaceMap, texCoord);
      #include <colorspace_fragment>
    #endif
  }
`;

export function createFastLighting() {
  const cache = new WeakMap();
  const shared = {
    keyDir: { value: new THREE.Vector3() },
    night: { value: 0 },
    office: { value: 0 },
    flashPosition: { value: new THREE.Vector3() },
    flashColor: { value: new THREE.Color(0) },
  };

  function setup(sun, night, office) {
    shared.keyDir.value.copy(sun.position).normalize();
    shared.night.value = Number(night);
    shared.office.value = Number(office);
  }

  function flash(light) {
    shared.flashPosition.value.copy(light.position);
    shared.flashColor.value.copy(light.color).multiplyScalar(light.intensity * 0.24);
  }

  function simpleMaterial(source) {
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader,
      defines: source.map ? { TEXTURED: 1 } : {},
      vertexColors: source.vertexColors,
      uniforms: {
        ...shared,
        baseColor: { value: source.color },
        glow: { value: new THREE.Color(0) },
        gloss: { value: (1 - (source.roughness ?? 1)) * (0.1 + 0.9 * (source.metalness ?? 0)) },
        opacity: { value: source.opacity },
        surfaceMap: { value: null },
        uvMatrix: { value: null },
      },
      transparent: source.transparent, side: source.side, depthWrite: source.depthWrite,
      depthTest: source.depthTest, blending: source.blending, forceSinglePass: true,
    });
    // The renderer owns no second scene. Material lifetime follows the source.
    source.addEventListener('dispose', () => { material.dispose(); cache.delete(source); });
    cache.set(source, material);
    return material;
  }

  const meshes = [], sources = [];
  function swap(mesh) {
    if (!mesh.isMesh) return;
    const source = mesh.material;
    if (!source.isMeshStandardMaterial && !source.isMeshLambertMaterial) return;
    const material = cache.get(source) || simpleMaterial(source);
    const u = material.uniforms;
    if (source.map && u.surfaceMap.value !== source.map) {
      source.map.updateMatrix();
      u.uvMatrix.value = source.map.matrix;
      u.surfaceMap.value = source.map;
    }
    u.glow.value.copy(source.emissive).multiplyScalar(source.emissiveIntensity);
    u.opacity.value = source.opacity;
    meshes.push(mesh);
    sources.push(source);
    mesh.material = material;
  }

  // Only swap for the draw itself. Cracks, night mode, avatars and the High
  // preset can keep editing or cloning their original Three.js materials.
  function render(renderer, scene, camera) {
    try {
      scene.traverseVisible(swap);
      renderer.render(scene, camera);
    } finally {
      for (let i = 0; i < meshes.length; i++) meshes[i].material = sources[i];
      meshes.length = sources.length = 0;
    }
  }
  return { setup, flash, render };
}

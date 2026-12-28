// Rigid and instanced geometry share the same shaders. A swing changes light
// uniforms only, even when several pieces break on the same simulation tick.
const transform = /* glsl */ `
  attribute vec3 position;
  uniform mat4 world;
  uniform mat4 viewProjection;
  #ifdef INSTANCES
    attribute vec4 matrix0;
    attribute vec4 matrix1;
    attribute vec4 matrix2;
    attribute vec4 matrix3;
    attribute vec3 instanceTint;
  #endif
  mat4 modelMatrix() {
    #ifdef INSTANCES
      return world * mat4(matrix0, matrix1, matrix2, matrix3);
    #else
      return world;
    #endif
  }
`;

// The same incident light is evaluated per pixel on glossy surfaces and in
// High. When Auto is under pressure the geometry can interpolate lighting on
// the opaque furniture, while keeping texture detail and shadows per pixel.
const illumination = /* glsl */ `
  precision highp float;
  uniform vec3 eye;
  uniform vec3 sun;
  uniform vec3 glow;
  uniform vec3 flashPos;
  uniform vec3 flashRGB;
  uniform vec4 room;
  void incident(vec3 p, vec3 n, out vec3 ambient, out vec3 key) {
    float night = room.x;
    float office = room.y;
    float sky = 0.5 + 0.5*n.y;
    ambient = mix(vec3(0.26,0.235,0.205), vec3(0.37,0.47,0.64), sky);
    key = vec3(1.44,1.16,0.86);
    float distanceToWall = min(7.0-abs(p.x),6.0-abs(p.z));
    float occlusion = 0.72 + 0.28 * smoothstep(0.0,0.78, distanceToWall + p.y*0.44);
    if (night > 0.5) {
      ambient = mix(vec3(0.058,0.068,0.107), vec3(0.087,0.167,0.285), sky);
      vec2 offset = vec2(abs(p.x)-3.25, p.z+0.65);
      ambient += vec3(0.94,0.54,0.24)*(0.24+sky)/(1.0+dot(offset,offset)*0.19);
      key = vec3(0.15,0.51,0.97);
      ambient += (1.0-office) * vec3(0.0,0.34,0.40) * max(0.0,-n.z);
    } else if (office > 0.5) {
      // Sunlight spilling through the east windows is cooler in the shade.
      float east = smoothstep(-4.7, 5.4, p.x + p.y * 0.55);
      key *= 0.32 + 0.86 * east;
      ambient *= 0.79 + 0.4*east;
    } else {
      // Soft pools below the three skylights, without overlapping transparent cones.
      vec2 panel = vec2(mod(p.x+1.7,3.4)-1.7, (p.z+0.5)*0.46);
      float spill = 1.0-smoothstep(0.3,3.0,dot(panel,panel));
      ambient += vec3(0.23,0.29,0.32) * spill * sky;
    }

    vec3 delta = flashPos-p;
    vec3 flash = flashRGB / (1.0 + 1.3*dot(delta,delta));
    ambient = ambient*occlusion + flash;
  }
`;

const surfaceVertex =
  transform +
  /* glsl */ `
  attribute vec3 normal;
  attribute vec2 uv;
  attribute vec3 tint;
  attribute vec2 surface;
  uniform vec4 base;
  uniform vec4 finish;
  uniform mat4 lightProjection;
  uniform vec2 repeatUV;
  varying vec2 texCoord;
  varying vec2 material;
  varying vec3 lightCoord;
  varying vec3 albedo;
  varying vec3 worldPosition;
  varying vec3 worldNormal;
  #ifdef INTERPOLATE
    varying vec3 shadowColor;
    varying vec3 lightColor;
  #endif

  void main() {
    mat4 model = modelMatrix();
    vec4 p = model * vec4(position, 1.0);
    worldPosition = p.xyz;
    // Inverse transpose for a rigid transform with non-uniform scale.
    mat3 basis = mat3(model);
    vec3 lens = vec3(dot(basis[0],basis[0]), dot(basis[1],basis[1]), dot(basis[2],basis[2]));
    worldNormal = normalize(basis * (normal / max(lens, vec3(0.000001))));
    bool batched = finish.x < 0.0;
    albedo = batched ? base.rgb * tint : base.rgb;
    material = batched ? surface : finish.xy;
    lightCoord = (lightProjection * vec4(p.xyz + worldNormal * 0.012, 1.0)).xyz * 0.5 + 0.5;
    #ifdef INSTANCES
      albedo *= instanceTint;
    #endif
    #ifdef INTERPOLATE
      if (finish.w == 1.0) {
        shadowColor = sqrt(albedo);
        lightColor = vec3(0.0);
      } else {
        vec3 ambient, key;
        vec3 n = worldNormal;
        vec3 v = normalize(eye - p.xyz);
        if (dot(n, v) < 0.0) n = -n;
        incident(p.xyz, n, ambient, key);
        vec3 paint = albedo * (1.0 - 0.68 * material.y);
        vec3 spec = mix(vec3(0.036), albedo, material.y);
        float gloss = 1.0 - material.x;
        float sky = smoothstep(-0.42,0.69,reflect(-v,n).y);
        vec3 reflection = spec * (0.06 + (0.24 + sky) * gloss * gloss);
        shadowColor = sqrt(paint * ambient + reflection + glow);
        vec3 direct = paint * key * max(dot(n,sun),0.0);
        lightColor = sqrt(paint * ambient + reflection + glow + direct) - shadowColor;
      }
    #endif
    texCoord = uv * repeatUV;
    gl_Position = viewProjection * p;
  }
`;

const surfaceFragment =
  illumination +
  /* glsl */ `
  uniform sampler2D surfaceMap;
  uniform sampler2D floorMap;
  uniform highp sampler2DShadow shadowMap;
  uniform vec4 base;
  uniform vec4 finish;
  varying vec2 texCoord;
  varying vec2 material;
  varying vec3 lightCoord;
  varying vec3 albedo;
  varying vec3 worldPosition;
  varying vec3 worldNormal;

  // Hardware depth comparisons provide a small filtered penumbra. At high
  // quality the four offset taps also soften diagonal edges on the floor.
  float visibility(float facing) {
    if (room.z == 0.0 || facing <= 0.0) return 1.0;
    vec3 coord = lightCoord;
    coord.z -= 0.0004 + 0.0005 * (1.0 - facing);
    if (room.w == 0.0) return texture(shadowMap, coord);
    vec2 d = vec2(0.41, 1.28) * room.z;
    return 0.25 * (texture(shadowMap, coord + vec3(d.x, d.y, 0.0))
                 + texture(shadowMap, coord + vec3(d.y, -d.x, 0.0))
                 + texture(shadowMap, coord + vec3(-d.x, -d.y, 0.0))
                 + texture(shadowMap, coord + vec3(-d.y, d.x, 0.0)));
  }

  // Broad window and softbox reflections on polished surfaces. Using the
  // reflected view direction keeps highlights moving as the player turns.
  vec3 reflections(vec3 r, float rough, float night) {
    vec3 ceiling = mix(vec3(0.48,0.61,0.75), vec3(0.08,0.17,0.34), night);
    vec3 env = mix(vec3(0.055,0.065,0.084), ceiling, smoothstep(-0.35,0.68,r.y));
    float soft = 0.06 + 0.46 * rough;
    float pane = smoothstep(0.38-soft,0.38+soft, r.x - 0.28*r.z)
               * (1.0-smoothstep(0.23,0.26+soft,abs(r.y-0.14)));
    float strip = 1.0-smoothstep(0.045,0.05+soft,abs(r.z-0.16));
    strip *= smoothstep(0.66-soft,0.96,r.y);
    return env + pane * mix(vec3(1.75,2.05,2.36),vec3(0.10,0.78,1.45),night)
               + strip * mix(vec3(1.88,1.83,1.72),vec3(1.36,0.79,0.45),night);
  }

  vec3 toDisplay(vec3 c) {
    // Roll off highlights before display transfer so white surfaces keep
    // detail, with no render-target allocation for a separate tone pass.
    vec3 shoulder = max(c - 0.54, vec3(0.0));
    c = min(c,vec3(0.54)) + shoulder / (1.0 + 2.17 * shoulder);
    vec3 root = sqrt(max(c,vec3(0.0)));
    return max(vec3(0.0), 0.662*root + 0.684*sqrt(root) - 0.323*sqrt(sqrt(root)) - 0.023*c);
  }

  void main() {
    vec4 texel = vec4(1.0);
    if (finish.z > 0.5) texel = texture2D(surfaceMap, texCoord);
    float alpha = texel.a * base.a;
    if (finish.w == 1.0) {
      gl_FragColor = vec4(sqrt(albedo) * texel.rgb, alpha);
      return;
    }

    vec3 p = worldPosition;
    vec3 n = normalize(worldNormal);
    if (!gl_FrontFacing) n = -n;
    float rough = material.x;
    float metal = material.y;
    if (finish.w == 2.0) {
      vec3 floorData = texture2D(floorMap, texCoord).rgb;
      n = normalize(vec3((floorData.r-0.502)*0.64,1.0,(floorData.g-0.502)*0.64));
      rough = clamp(0.4*rough + 0.6*floorData.b,0.12,1.0);
    }
    vec3 v = normalize(eye - p);
    vec3 r = reflect(-v,n);
    float night = room.x;
    float facing = max(dot(n,sun),0.0);
    float vis = visibility(facing);
    vec3 paint = albedo * (texel.rgb * texel.rgb);
    vec3 ambient, key;
    incident(p, n, ambient, key);
    vec3 diffuse = ambient + key*(vis * facing);
    float edge = 1.0 - max(0.0,dot(n,v));
    float fresnel = edge*edge*edge*edge;
    float smoothness = 1.0 - rough;
    float focus = smoothness*smoothness;
    vec3 reflectance = mix(vec3(0.036),paint,metal);
    vec3 spec = mix(reflectance,vec3(1.0),0.72*fresnel);
    vec3 env = reflections(r,rough,night);
    float highlight = pow(max(0.0,dot(sun,r)), 5.0 + 125.0*focus);
    vec3 reflected = env * (0.11+0.89*focus) + key * (highlight*vis) * (0.24+1.88*focus);
    vec3 c = paint * diffuse * (1.0-0.72*metal) + reflected * spec;
    if (finish.w == 2.0) {
      // Glossy floor tiles pick up the light from the skyline and ceiling.
      float gloss = smoothstep(0.29,0.96,1.0-abs(r.y));
      float windowLight = smoothstep(-0.5,0.85,r.x-r.z*0.36);
      c += (0.014+0.22*gloss) * (0.3+0.7*windowLight) * env * (0.48+0.52*vis) * (1.3-0.7*rough);
    }
    if (base.a < 0.95) {
      c += env * (0.06+0.17*fresnel);
      alpha += (1.0-alpha) * fresnel * 0.5;
    }
    c += glow * texel.rgb * texel.rgb;
    float haze = smoothstep(5.5,19.0,length(eye-p)) * 0.11;
    c = mix(c, mix(vec3(0.51,0.74,0.92),vec3(0.08,0.20,0.32),night),haze);
    gl_FragColor = vec4(toDisplay(c),alpha);
  }
`;

const interpolatedFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D surfaceMap;
  uniform highp sampler2DShadow shadowMap;
  uniform vec4 base;
  uniform vec4 finish;
  uniform vec4 room;
  varying vec2 texCoord;
  varying vec3 lightCoord;
  varying vec3 shadowColor;
  varying vec3 lightColor;
  void main() {
    vec4 texel = finish.z > 0.5 ? texture2D(surfaceMap, texCoord) : vec4(1.0);
    float vis = 1.0;
    if (room.z > 0.0 && finish.w != 1.0) {
      vis = texture(shadowMap, lightCoord - vec3(0.0,0.0,0.00065));
    }
    gl_FragColor = vec4((shadowColor + vis*lightColor) * texel.rgb, texel.a * base.a);
  }
`;

const depthVertex =
  transform +
  /* glsl */ `
  void main() { gl_Position = viewProjection * modelMatrix() * vec4(position,1.0); }
`;
const depthFragment = 'void main() { gl_FragColor = vec4(1.0); }';

const dustVertex = /* glsl */ `
  attribute vec3 position;
  uniform mat4 viewProjection;
  uniform float size;
  void main() {
    gl_Position = viewProjection * vec4(position,1.0);
    gl_PointSize = clamp(size / gl_Position.w,1.0,28.0);
  }
`;
const dustFragment = /* glsl */ `
  uniform vec4 base;
  uniform sampler2D surfaceMap;
  void main() { gl_FragColor = vec4(sqrt(base.rgb),base.a) * texture2D(surfaceMap,gl_PointCoord); }
`;

export function createPrograms(engine) {
  const matrices = ['matrix0', 'matrix1', 'matrix2', 'matrix3'];
  const attributes = ['position', 'normal', 'uv', 'tint', 'surface'];
  const uniforms = [
    'world',
    'viewProjection',
    'base',
    'repeatUV',
    'lightProjection',
    'eye',
    'sun',
    'glow',
    'flashPos',
    'flashRGB',
    'finish',
    'room',
  ];
  const make = (vertexSource, fragmentSource, attributes, uniformsNames, samplers, instanced = false) =>
    engine.createEffect(
      { vertexSource, fragmentSource },
      {
        attributes,
        uniformsNames,
        samplers,
        defines: instanced ? '#define INSTANCES' : '',
        disableParallelShaderCompilation: true,
      }
    );
  const interpolated = '#define INTERPOLATE\n' + illumination + surfaceVertex;
  const instanceAttributes = [...attributes, ...matrices, 'instanceTint'];
  return {
    fast: make(interpolated, interpolatedFragment, attributes, uniforms, ['surfaceMap', 'shadowMap']),
    fastInstanced: make(
      interpolated,
      interpolatedFragment,
      instanceAttributes,
      uniforms,
      ['surfaceMap', 'shadowMap'],
      true
    ),
    surface: make(surfaceVertex, surfaceFragment, attributes, uniforms, ['surfaceMap', 'shadowMap', 'floorMap']),
    instanced: make(
      surfaceVertex,
      surfaceFragment,
      instanceAttributes,
      uniforms,
      ['surfaceMap', 'shadowMap', 'floorMap'],
      true
    ),
    depth: make(depthVertex, depthFragment, ['position'], ['world', 'viewProjection'], []),
    depthInstanced: make(
      depthVertex,
      depthFragment,
      ['position', ...matrices],
      ['world', 'viewProjection'],
      [],
      true
    ),
    dust: make(dustVertex, dustFragment, ['position'], ['viewProjection', 'base', 'size'], ['surfaceMap']),
  };
}

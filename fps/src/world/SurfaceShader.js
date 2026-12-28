/**
 * KINETIC - shared surface shading for the world materials (ARCHITECTURE.md section 6.1).
 *
 * `patchSurface(mat, name, info)` extends a stock MeshStandardMaterial (onBeforeCompile) with:
 *   - procedural noise: two octaves of large-scale colour / roughness variation that break up the texture tiling, and
 *     fine grain close to the camera;
 *   - a detail normal map that fades in within a few metres;
 *   - cavity ambient occlusion from the R channel of the roughness map (baked from the height field in Textures.js);
 *   - rain-wet floors with puddles (per map: theme.wet);
 *   - planar reflections on the map's reflection plane (PlanarReflection.js) with a roughness blur;
 *   - animated water;
 *   - subsurface scattering for grass, snow, ice, marble...: wrapped diffuse plus light transmitted through the object,
 *     its thickness read from the sun's shadow map.
 * All materials share one set of uniform objects (`surfaceUniforms`), so a value changed here reaches every material and
 * switching a feature never rebuilds a program.
 *
 * `installSoftShadows()` replaces three's PCF-soft sun shadow lookup with a contact-hardening one (PCSS).
 */
import * as THREE from 'three';
import { Field, getNoise } from '../core/procgen.js';

// ------------------------------------------------------------------ tuning

/**
 * Procedural variation per surface type: macro = large-scale brightness variation, micro = fine grain near the camera,
 * rough = roughness variation, normal = detail normal strength, wet = how much puddles form on it (0 = it soaks in).
 */
const SURFACE_LOOK = {
  concrete: { macro: 0.42, micro: 0.30, rough: 0.30, normal: 0.34, wet: 1 },
  stone: { macro: 0.34, micro: 0.26, rough: 0.26, normal: 0.30, wet: 1 },
  metal: { macro: 0.24, micro: 0.14, rough: 0.34, normal: 0.12, wet: 0.9 },
  wood: { macro: 0.26, micro: 0.22, rough: 0.24, normal: 0.22, wet: 0.5 },
  sand: { macro: 0.24, micro: 0.36, rough: 0.12, normal: 0.42, wet: 0 },
  dirt: { macro: 0.40, micro: 0.36, rough: 0.16, normal: 0.46, wet: 0.6 },
  grass: { macro: 0.50, micro: 0.34, rough: 0.12, normal: 0.40, wet: 0 },
  glass: { macro: 0.10, micro: 0, rough: 0.10, normal: 0, wet: 0 },
};
/** Per-material exceptions (merged over the surface type). */
const LOOK_OVERRIDE = {
  asphalt: { macro: 0.5, wet: 1.15 },
  marble: { macro: 0.16, micro: 0.06, rough: 0.2, normal: 0.05 },
  tiles_white: { macro: 0.16, micro: 0.06, rough: 0.22, normal: 0.05 },
  ceramic_white: { macro: 0.16, micro: 0.06, normal: 0.05 },
  ceramic_teal: { macro: 0.2, micro: 0.08, normal: 0.05 },
  gold: { macro: 0.14, micro: 0.08, rough: 0.26 },
  snow: { macro: 0.16, micro: 0.14, normal: 0.34 },
  dev_grid: { macro: 0.1, micro: 0, normal: 0, wet: 0 },
  cloud: { macro: 0, micro: 0, rough: 0, normal: 0 },
};
/**
 * Subsurface scattering: color = tint of the scattered light, density = extinction per metre of material (low = light
 * comes through thick objects), wrap = how far light creeps past the terminator, back = strength of the transmitted light.
 */
const SSS = {
  grass: { color: '#b9e04a', density: 1.5, wrap: 0.45, back: 1.5 },
  snow: { color: '#b9dcff', density: 2.6, wrap: 0.5, back: 0.8 },
  ice: { color: '#8fe0ff', density: 1.1, wrap: 0.5, back: 1.3 },
  marble: { color: '#ffd9b8', density: 3.6, wrap: 0.35, back: 0.9 },
  tiles_white: { color: '#ffe9d2', density: 7, wrap: 0.25, back: 0.4 },
  sand: { color: '#ffcf8a', density: 6, wrap: 0.3, back: 0.4 },
  cloud: { color: '#ffffff', density: 0.05, wrap: 0.6, back: 0.6 },
};
/** Metres a detail / noise texture repeat covers. */
const NOISE_SIZE = 256;

// ------------------------------------------------------------------ shared textures

let _noiseTex = null, _detailTex = null, _black = null;

function dataTexture(px, name) {
  const t = new THREE.DataTexture(px, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.name = name;
  t.needsUpdate = true;
  return t;
}

/** Tileable RGBA noise: R / G = two broad fbm fields, B = fine grain, A = ridged veins (all normalised to 0..1). */
export function getNoiseTexture() {
  if (_noiseTex) return _noiseTex;
  const S = NOISE_SIZE;
  const mk = fn => new Field(S).apply(fn).normalize();
  const a = getNoise(71), b = getNoise(113), c = getNoise(29);
  const fields = [mk((u, v) => a.fbm(u, v, 4, 5)), mk((u, v) => b.fbm(u, v, 5, 5)), mk((u, v) => c.fbm(u, v, 20, 3)), mk((u, v) => b.ridged(u, v, 4, 4))];
  const px = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 4; k++) px[i * 4 + k] = fields[k].data[i] * 255;
  _noiseTex = dataTexture(px, 'Kinetic.noise');
  // detail normals (tangent-space xy as 0..1): RG = surface grain, BA = smooth water waves
  const wave = mk((u, v) => a.fbm(u, v, 6, 3, 0.45));
  const det = new Uint8Array(S * S * 4);
  const slope = (f, x, y, k, i, o) => {
    const d = f.data, m = S - 1;
    const dx = (d[y * S + ((x + 1) & m)] - d[y * S + ((x - 1) & m)]) * k, dy = (d[((y + 1) & m) * S + x] - d[((y - 1) & m) * S + x]) * k;
    det[i * 4 + o] = Math.min(255, Math.max(0, (0.5 - dx) * 255));
    det[i * 4 + o + 1] = Math.min(255, Math.max(0, (0.5 - dy) * 255));
  };
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { slope(fields[2], x, y, 1.6, i, 0); slope(wave, x, y, 5, i, 2); }
  _detailTex = dataTexture(det, 'Kinetic.detailNormal');
  return _noiseTex;
}

/** 1x1 black texture: stands in for effect textures that are switched off. */
export function getBlackTexture() {
  if (!_black) { _black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); _black.needsUpdate = true; }
  return _black;
}

/** Uniform objects shared by every patched material. Written by World / PlanarReflection, read by all programs. */
export const surfaceUniforms = {
  uNoise: { value: null },
  uDetailN: { value: null },
  /** x detail on (0 / 1), y map wetness 0..1, z time in seconds, w depth range of the sun's shadow camera in metres */
  uSurface: { value: new THREE.Vector4(1, 0, 0, 100) },
  uReflTex: { value: null },
  uReflMat: { value: new THREE.Matrix4() },
  /** x strength (0 = off), y plane height, z blur (mip levels at roughness 1), w brightness */
  uRefl: { value: new THREE.Vector4(0, 0, 6, 1) },
};

// ------------------------------------------------------------------ GLSL

const FRAG_PARS = /* glsl */`
uniform sampler2D uNoise, uDetailN, uReflTex;
uniform vec4 uSurface, uRefl, uLook;
uniform vec2 uLook2; // metres per texture repeat, puddle factor
uniform mat4 uReflMat;
varying vec3 vWPos;
#ifdef KIN_SSS
uniform vec4 uSss;   // tint, density per metre
uniform vec2 uSss2;  // wrap, transmitted strength
float kinTransmit() {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  vec3 c = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
  float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2832;
  vec2 r = vec2( cos( a ), sin( a ) ) * 2.5 / directionalLightShadows[ 0 ].shadowMapSize;
  vec4 d = vec4( unpackRGBAToDepth( textureLod( directionalShadowMap[ 0 ], c.xy + r, 0.0 ) ), unpackRGBAToDepth( textureLod( directionalShadowMap[ 0 ], c.xy - r, 0.0 ) ),
    unpackRGBAToDepth( textureLod( directionalShadowMap[ 0 ], c.xy + vec2( - r.y, r.x ) * 0.5, 0.0 ) ), unpackRGBAToDepth( textureLod( directionalShadowMap[ 0 ], c.xy + vec2( r.y, - r.x ) * 0.5, 0.0 ) ) );
  d = exp( - max( vec4( c.z ) - d, 0.0 ) * uSurface.w * uSss.w );
  return dot( d, vec4( 0.25 ) );
  #else
  return exp( - 0.6 * uSss.w );
  #endif
}
#endif
`;

// Replaces normal_fragment_maps: colour, roughness and normal are all final before the lighting starts.
const SURFACE_FRAG = /* glsl */`
vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
mapN.xy *= normalScale;
float kPuddle = 0.0;
float kUp = inverseTransformDirection( nonPerturbedNormal, viewMatrix ).y;
#ifdef KIN_WATER
{
  // two layers of waves drifting across each other, calmer far away (they would only shimmer there)
  float far = 1.0 / ( 1.0 + length( vViewPosition ) * 0.035 );
  vec2 w1 = texture2D( uDetailN, vWPos.xz * 0.11 + uSurface.z * vec2( 0.017, 0.011 ) ).ba - 0.5;
  vec2 w2 = texture2D( uDetailN, vWPos.zx * 0.23 - uSurface.z * vec2( 0.021, 0.014 ) ).ba - 0.5;
  mapN.xy = mapN.xy * 0.12 + ( w1 + w2 * 0.6 ) * 0.42 * far;
}
#else
if ( uSurface.x > 0.5 ) {
  vec2 kUv = vMapUv * uLook2.x;
  float kNear = 1.0 - smoothstep( 3.0, 15.0, length( vViewPosition ) );
  float n1 = texture2D( uNoise, kUv * 0.043 ).r - 0.5;
  float n2 = texture2D( uNoise, kUv * 0.171 + 0.37 ).g - 0.5;
  vec2 kFine = kUv * 0.93;
  float grain = ( texture2D( uNoise, kFine ).b - 0.5 ) * kNear;
  float macro = n1 * 0.62 + n2 * 0.5;
  diffuseColor.rgb *= max( 0.2, 1.0 + macro * uLook.x + grain * uLook.y );
  diffuseColor.rgb *= vec3( 1.0 + n2 * uLook.x * 0.16, 1.0, 1.0 - n2 * uLook.x * 0.2 );   // stains run a little warm
  roughnessFactor = clamp( roughnessFactor + ( n2 * 0.8 - n1 * 0.4 ) * uLook.z + grain * uLook.z * 0.5, 0.2, 1.0 );
  mapN.xy += ( texture2D( uDetailN, kFine ).rg - 0.5 ) * 2.0 * uLook.w * kNear;
  float wet = uSurface.y * uLook2.y * smoothstep( 0.9, 0.99, kUp );
  if ( wet > 0.001 ) {
    float h = texture2D( uNoise, vWPos.xz * 0.037 ).r * 0.7 + texture2D( uNoise, vWPos.zx * 0.13 ).g * 0.3 + ( 1.0 - texelRoughness.r ) * 0.12;
    float level = 1.0 - wet * 0.62;
    float damp = smoothstep( level - 0.22, level, h );
    kPuddle = smoothstep( level, level + 0.05, h );
    diffuseColor.rgb *= 1.0 - 0.3 * damp - 0.25 * kPuddle;
    roughnessFactor = mix( mix( roughnessFactor, 0.4, damp * 0.6 ), 0.07, kPuddle );
    metalnessFactor *= 1.0 - kPuddle;
    vec2 rip = texture2D( uDetailN, vWPos.xz * 0.4 + uSurface.z * 0.02 ).ba - 0.5;
    mapN.xy = mix( mapN.xy, rip * 0.035, kPuddle );
  }
}
#endif
normal = normalize( tbn * mapN );
`;

const REFLECT_FRAG = /* glsl */`
#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
#ifdef KIN_WATER
material.specularColor = vec3( 0.075 );   // a little more mirror than real water: it has to read at arena speed
#endif
float kRefl = uRefl.x * smoothstep( 0.95, 0.99, kUp ) * ( 1.0 - smoothstep( 0.05, 0.16, abs( vWPos.y - uRefl.y ) ) );
if ( kRefl > 0.001 ) {
  vec4 q = uReflMat * vec4( vWPos, 1.0 );
  vec2 ruv = q.xy / q.w + ( normal - nonPerturbedNormal ).xy * vec2( 0.16, 0.24 ) / ( 1.0 + 0.04 * length( vViewPosition ) );
  vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.03 ), ruv ) * smoothstep( vec2( 0.0 ), vec2( 0.03 ), 1.0 - ruv );
  float lod = clamp( material.roughness * 1.3 - 0.08, 0.0, 1.0 ) * uRefl.z;
  radiance = mix( radiance, textureLod( uReflTex, ruv, lod ).rgb * uRefl.w, kRefl * mix( 0.3, 1.0, e.x * e.y ) );
}
#endif
`;

const OCCLUDE_FRAG = /* glsl */`
#include <aomap_fragment>
{
  float cav = mix( texelRoughness.r, 1.0, kPuddle );
  reflectedLight.indirectDiffuse *= cav;
  reflectedLight.indirectSpecular *= cav;
  reflectedLight.directDiffuse *= 0.6 + 0.4 * cav;
  reflectedLight.directSpecular *= cav;
}
`;

const SSS_CALL = /* glsl */`
  #ifdef KIN_SSS
  {
    float nl = dot( geometryNormal, directLight.direction );
    float creep = max( 0.0, ( nl + uSss2.x ) / ( 1.0 + uSss2.x ) ) - max( 0.0, nl );
    float through = pow( clamp( dot( geometryViewDir, - normalize( directLight.direction + geometryNormal * 0.35 ) ), 0.0, 1.0 ), 3.0 ) + 0.3 * clamp( 0.5 - nl, 0.0, 1.0 );
    reflectedLight.directDiffuse += BRDF_Lambert( material.diffuseColor ) * uSss.rgb
      * ( creep * directLight.color + through * uSss2.y * kinTransmit() * directionalLights[ i ].color );
  }
  #endif
`;

let _lightsBegin = null;
/** three's lights_fragment_begin with the scattering term after the directional light's RE_Direct. */
function lightsBegin() {
  if (_lightsBegin) return _lightsBegin;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const at = src.indexOf('RE_Direct( directLight', src.indexOf('NUM_DIR_LIGHTS > 0'));
  const end = src.indexOf(';', at) + 1;
  if (at < 0 || !end) throw new Error('[SurfaceShader] lights_fragment_begin has changed: no directional RE_Direct');
  return (_lightsBegin = src.slice(0, end) + SSS_CALL + src.slice(end));
}

/**
 * Extend a world material with the shared surface shading.
 * @param {THREE.MeshStandardMaterial} mat needs map, normalMap and roughnessMap (R = cavity occlusion)
 * @param {string} name material name (SSS and look overrides are keyed on it)
 * @param {{surface: string, scale: number}} info surface type and metres per texture repeat
 */
export function patchSurface(mat, name, info) {
  if (!mat.map || !mat.normalMap || !mat.roughnessMap) return;
  const look = { ...(SURFACE_LOOK[info.surface] || SURFACE_LOOK.stone), ...LOOK_OVERRIDE[name] };
  const sss = SSS[name] || null, water = name === 'water';
  surfaceUniforms.uNoise.value = getNoiseTexture();
  surfaceUniforms.uDetailN.value = _detailTex;
  if (!surfaceUniforms.uReflTex.value) surfaceUniforms.uReflTex.value = getBlackTexture();
  const own = {
    uLook: { value: new THREE.Vector4(look.macro, look.micro, look.rough, look.normal) },
    uLook2: { value: new THREE.Vector2(info.scale, look.wet) },
  };
  if (sss) {
    const c = new THREE.Color(sss.color);
    own.uSss = { value: new THREE.Vector4(c.r, c.g, c.b, sss.density) };
    own.uSss2 = { value: new THREE.Vector2(sss.wrap, sss.back) };
  }
  const head = (sss ? '#define KIN_SSS\n' : '') + (water ? '#define KIN_WATER\n' : '');
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surfaceUniforms, own);
    shader.vertexShader = 'varying vec3 vWPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 kWp = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
      kWp = instanceMatrix * kWp;
      #endif
      vWPos = ( modelMatrix * kWp ).xyz;`);
    shader.fragmentShader = head + shader.fragmentShader
      .replace('void main() {', FRAG_PARS + 'void main() {')
      .replace('#include <normal_fragment_maps>', SURFACE_FRAG)
      .replace('#include <lights_fragment_begin>', lightsBegin())
      .replace('#include <lights_fragment_maps>', REFLECT_FRAG)
      .replace('#include <aomap_fragment>', OCCLUDE_FRAG);
  };
  mat.customProgramCacheKey = () => 'kinetic-surface' + (sss ? '-sss' : '') + (water ? '-water' : '');
}

// ------------------------------------------------------------------ soft shadows

/**
 * Contact-hardening sun shadows: look for what blocks the light around the point (8 taps), derive the penumbra width
 * from how far away it is, then filter over that width (16 taps on a rotated spiral). The receiver's own slope is
 * followed so wide kernels do not self-shadow, and each 2x2 pixel quad shares its result to calm the spiral's noise.
 * `shadowRadius` switches it on per light without another program: <= 1 is three's own filter, larger values pack the
 * light's size (see packSoftShadow).
 */
const PCSS = /* glsl */`
#if defined( SHADOWMAP_TYPE_PCF_SOFT )
if ( shadowRadius > 1.5 ) {
  vec2 lightSize = vec2( floor( shadowRadius ) / 1.0e4, fract( shadowRadius ) );
  vec2 texel = 1.0 / shadowMapSize;
  float det = kDx.x * kDy.y - kDx.y * kDy.x;
  vec2 grad = abs( det ) > 1.0e-14 ? vec2( kDy.y * kDx.z - kDx.y * kDy.z, kDx.x * kDy.z - kDy.x * kDx.z ) / det : vec2( 0.0 );
  grad = clamp( grad, vec2( - 12.0 ), vec2( 12.0 ) );
  float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.283185;
  vec2 dir = vec2( cos( a ), sin( a ) );
  const mat2 GOLD = mat2( - 0.737369, 0.675490, - 0.675490, - 0.737369 );
  vec2 search = clamp( lightSize * 0.10, texel * 2.0, texel * 9.0 );
  float sum = 0.0, cnt = 0.0;
  for ( int i = 0; i < 8; i ++ ) {
    vec2 o = dir * sqrt( ( float( i ) + 0.5 ) / 8.0 ) * search;
    float z = unpackRGBAToDepth( textureLod( shadowMap, shadowCoord.xy + o, 0.0 ) );
    float rz = shadowCoord.z + dot( o, grad );
    if ( z < rz ) { sum += rz - z; cnt += 1.0; }
    dir = GOLD * dir;
  }
  if ( cnt > 0.0 ) {
    vec2 width = clamp( lightSize * sum / cnt, texel * 1.25, search * 1.4 );
    float lit = 0.0;
    for ( int i = 0; i < 16; i ++ ) {
      vec2 o = dir * sqrt( ( float( i ) + 0.5 ) / 16.0 ) * width;
      lit += step( shadowCoord.z + dot( o, grad ), unpackRGBAToDepth( textureLod( shadowMap, shadowCoord.xy + o, 0.0 ) ) );
      dir = GOLD * dir;
    }
    shadow = lit / 16.0;
  }
} else {
#endif
`;

/**
 * Encode the sun's size for the shadow shader: `lightSize` = penumbra half-width in shadow-map UV per unit of shadow
 * depth, for each axis of the (non-square) shadow camera.
 * @param {number} x
 * @param {number} y must be below 1
 * @returns {number} value for light.shadow.radius
 */
export function packSoftShadow(x, y) {
  return Math.max(2, Math.floor(x * 1e4)) + Math.min(0.99, Math.max(0, y));
}

let _installed = false;
/** Patch three's shadow chunk (once, before the first program is built). */
export function installSoftShadows() {
  if (_installed) return;
  _installed = true;
  let src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const put = (find, text) => {
    if (!src.includes(find)) throw new Error('[SurfaceShader] shadowmap_pars_fragment has changed: ' + find);
    src = src.replace(find, text);
  };
  put('bool inFrustum =', 'vec3 kDx = dFdx( shadowCoord.xyz ), kDy = dFdy( shadowCoord.xyz );\nbool inFrustum =');
  put('#if defined( SHADOWMAP_TYPE_PCF )', PCSS + '#if defined( SHADOWMAP_TYPE_PCF )');
  put('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );\n\t\t#endif', `shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
    #endif
    #if defined( SHADOWMAP_TYPE_PCF_SOFT )
    }
    #endif`);
  put('return mix( 1.0, shadow, shadowIntensity );', `#if defined( SHADOWMAP_TYPE_PCF_SOFT )
    if ( shadowRadius > 1.5 ) {
      vec2 kq = 0.5 - mod( floor( gl_FragCoord.xy ), 2.0 );
      shadow += kq.x * dFdx( shadow );
      shadow = clamp( shadow + kq.y * dFdy( shadow ), 0.0, 1.0 );
    }
    #endif
    return mix( 1.0, shadow, shadowIntensity );`);
  THREE.ShaderChunk.shadowmap_pars_fragment = src;
}
installSoftShadows();

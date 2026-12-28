// Screen-space effects of the frame, computed from its depth buffer: ambient occlusion, volumetric light and camera
// motion blur. One half-resolution pass does the first two together (RGB = light scattered in the air, A = occlusion), one
// more smooths its 4x4 dither with a depth-aware blur, and KineticOutputPass (RenderPipeline.js) puts them on the frame
// with a depth-aware upsample, so the frame target itself is never written again.
//
// Depth layout: SceneLayersPass gives the viewmodel the first VIEW_DEPTH of the depth range and the world the rest, so
// one depth buffer holds both layers and `depth < VIEW_DEPTH` tells them apart.

import { DataTexture, HalfFloatType, Matrix4, NearestFilter, RawShaderMaterial, GLSL3, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Part of the depth range that belongs to the viewmodel layer. */
export const VIEW_DEPTH = 0.1;

/** Ambient occlusion: radius in metres, strength, darkest value, and the distance (metres) over which it fades out. */
const AO = { radius: 1.4, strength: 2.0, floor: 0.38, fadeNear: 40, fadeFar: 90 };
/** Longest motion blur streak, as a fraction of the screen height. */
const MAX_STREAK = 0.035;
/** Exposure time of motion blur at setting 1, in seconds. */
const SHUTTER = 1 / 60;
/** A camera jump longer than this (metres, one frame) is a teleport / respawn, not motion. */
const CUT_DISTANCE = 3;
/** Map point lights that get a halo. */
const HALOS = 4;

const VERT = /* glsl */`
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }`;

/** Shared with the output shader: window depth -> distance along the view axis. */
export const DEPTH_GLSL = /* glsl */`
#define VIEW_DEPTH ${VIEW_DEPTH.toFixed(3)}
float viewDist( float d, vec2 nearFar ) {
  float z = ( d - VIEW_DEPTH ) / ( 1.0 - VIEW_DEPTH ) * 2.0 - 1.0;
  return 2.0 * nearFar.x * nearFar.y / ( nearFar.y + nearFar.x - z * ( nearFar.y - nearFar.x ) );
}`;

const FX_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tDepth, tShadow, tNoise;
uniform vec2 uNearFar;
uniform vec4 uProj;          // P00, P11, jitter-free centre offset (unused: 0)
uniform mat4 uCamWorld, uShadowMat;
uniform vec4 uAo;            // radius, strength, fade near, fade far
uniform vec4 uAir;           // density, base height, falloff per metre, noise amount
uniform vec4 uAir2;          // max distance, phase g, time, shadow on
uniform vec3 uSunDir, uSunColor;
uniform vec4 uHaloPos[ ${HALOS} ];   // xyz, range (0 = unused)
uniform vec3 uHaloColor[ ${HALOS} ];
${DEPTH_GLSL}
float unpackDepth( vec4 v ) { return dot( v, vec4( 255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0 ) ); }
vec3 viewPos( ivec2 p, vec2 res ) {
  p = clamp( p, ivec2( 0 ), ivec2( res ) - 1 );
  float d = texelFetch( tDepth, p, 0 ).r;
  float z = d < VIEW_DEPTH ? 1.0e4 : viewDist( d, uNearFar );
  vec2 ndc = ( vec2( p ) + 0.5 ) / res * 2.0 - 1.0;
  return vec3( ndc / uProj.xy * z, - z );
}
void main() {
  vec2 res = vec2( textureSize( tDepth, 0 ) );
  ivec2 hp = ivec2( gl_FragCoord.xy ), px = min( hp * 2, ivec2( res ) - 1 );
  float d = texelFetch( tDepth, px, 0 ).r;
  if ( d < VIEW_DEPTH ) { outColor = vec4( 0.0, 0.0, 0.0, 1.0 ); return; }
  // 4x4 ordered dither: the blur pass averages exactly one tile
  ivec2 t = hp & 3;
  int bx = t.x ^ t.y;
  float dither = ( float( ( ( bx & 1 ) << 3 ) | ( ( t.y & 1 ) << 2 ) | ( bx & 2 ) | ( ( t.y & 2 ) >> 1 ) ) + 0.5 ) / 16.0;
  vec3 P = viewPos( px, res );
  float dist = - P.z;

  float ao = 1.0;
  #if AO_TAPS > 0
  float fade = 1.0 - smoothstep( uAo.z, uAo.w, dist );
  if ( fade > 0.0 && uAo.y > 0.0 ) {
    // face normal from the nearer neighbour on each axis
    vec3 l = P - viewPos( px - ivec2( 2, 0 ), res ), r = viewPos( px + ivec2( 2, 0 ), res ) - P;
    vec3 b = P - viewPos( px - ivec2( 0, 2 ), res ), u = viewPos( px + ivec2( 0, 2 ), res ) - P;
    vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( b.z ) < abs( u.z ) ? b : u ) );
    float rad = clamp( uAo.x * uProj.y * 0.5 * res.y / dist, 6.0, res.y * 0.16 );
    float a = dither * 6.2831853, occ = 0.0;
    for ( int i = 0; i < AO_TAPS; i ++ ) {
      float k = ( float( i ) + fract( dither * 7.0 + 0.5 ) ) / float( AO_TAPS );
      vec3 v = viewPos( px + ivec2( vec2( cos( a ), sin( a ) ) * rad * ( 0.08 + 0.92 * k ) ), res ) - P;
      float vv = dot( v, v );
      occ += max( 0.0, dot( v, N ) - 0.012 - 0.0025 * dist ) / ( vv + 0.03 ) * max( 0.0, 1.0 - vv / ( uAo.x * uAo.x ) ) ;
      a += 2.3999632;
    }
    ao = mix( float( ${AO.floor} ), 1.0, exp( - occ * uAo.y * uAo.x / float( AO_TAPS ) ) );
    ao = mix( 1.0, ao, fade );
  }
  #endif

  vec3 air = vec3( 0.0 );
  #if AIR_STEPS > 0
  if ( uAir.x > 0.0 ) {
    vec3 ro = uCamWorld[ 3 ].xyz, rd = mat3( uCamWorld ) * P;
    float len = length( rd );
    rd /= len;
    float tEnd = min( len, uAir2.x );
    float cosA = dot( rd, uSunDir ), g = uAir2.y;
    float phase = ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * cosA, 1.5 );
    // steps grow with distance: detail where the eye is, reach where it is not
    float sum = 0.0, t0 = 0.0;
    for ( int i = 0; i < AIR_STEPS; i ++ ) {
      float k = float( i + 1 ) / float( AIR_STEPS );
      float t1 = tEnd * k * ( 0.35 + 0.65 * k );
      vec3 p = ro + rd * mix( t0, t1, dither );
      float vis = 1.0;
      if ( uAir2.w > 0.5 ) {
        vec3 s = ( uShadowMat * vec4( p, 1.0 ) ).xyz;
        if ( all( lessThan( abs( s.xy - 0.5 ), vec2( 0.5 ) ) ) && s.z < 1.0 ) vis = step( s.z - 0.0006, unpackDepth( textureLod( tShadow, s.xy, 0.0 ) ) );
      }
      float n = textureLod( tNoise, p.xz * 0.027 + vec2( p.y * 0.035 + uAir2.z * 0.006, uAir2.z * 0.004 ), 0.0 ).r;
      sum += vis * mix( 1.0, n * 2.0, uAir.w ) * exp( - max( 0.0, p.y - uAir.y ) * uAir.z ) * exp( - t1 * 0.012 ) * ( t1 - t0 );
      t0 = t1;
    }
    // the sky already has its own glow around the sun: only a hint of the air in front of it
    air = uSunColor * ( sum * phase * uAir.x * ( d >= 1.0 ? 0.25 : 1.0 ) );
    // lamps: light scattered along the ray, integrated in closed form
    for ( int i = 0; i < ${HALOS}; i ++ ) {
      float range = uHaloPos[ i ].w;
      if ( range <= 0.0 ) continue;
      vec3 L = uHaloPos[ i ].xyz - ro;
      float tc = dot( L, rd ), h = sqrt( max( dot( L, L ) - tc * tc, 0.0 ) + 0.8 );
      float w = clamp( 1.0 - h / range, 0.0, 1.0 );
      if ( w <= 0.0 ) continue;
      float I = ( atan( ( len - tc ) / h ) + atan( tc / h ) ) / h;
      air += uHaloColor[ i ] * ( I * w * w * smoothstep( - 0.8, 0.2, len - tc ) );
    }
  }
  #endif
  outColor = vec4( min( air, vec3( 4.0 ) ), ao );
}`;

const BLUR_FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
out vec4 outColor;
uniform sampler2D tFx, tDepth;
uniform vec2 uNearFar;
${DEPTH_GLSL}
void main() {
  ivec2 hp = ivec2( gl_FragCoord.xy ), hm = textureSize( tFx, 0 ) - 1, fm = textureSize( tDepth, 0 ) - 1;
  float d0 = texelFetch( tDepth, min( hp * 2, fm ), 0 ).r;
  if ( d0 < VIEW_DEPTH ) { outColor = vec4( 0.0, 0.0, 0.0, 1.0 ); return; }
  float z0 = viewDist( d0, uNearFar );
  vec4 sum = vec4( 0.0 );
  float w = 0.0;
  for ( int y = - 2; y < 2; y ++ ) for ( int x = - 2; x < 2; x ++ ) {
    ivec2 q = clamp( hp + ivec2( x, y ), ivec2( 0 ), hm );
    float d = texelFetch( tDepth, min( q * 2, fm ), 0 ).r;
    float k = d < VIEW_DEPTH ? 0.0 : max( 0.001, 1.0 - 14.0 * abs( viewDist( d, uNearFar ) - z0 ) / z0 );
    sum += texelFetch( tFx, q, 0 ) * k;
    w += k;
  }
  outColor = sum / max( w, 0.0001 );
}`;

const _v = new Vector3();
const _m = new Matrix4();

/**
 * Half-resolution ambient occlusion + volumetric light, and the camera's motion for the output pass. Needs a depth
 * texture on the frame target (Game._setupComposer). Never swaps buffers.
 */
export class SceneFXPass extends Pass {
  /** @param {import('three').PerspectiveCamera} camera world camera */
  constructor(camera) {
    super();
    this.needsSwap = false;
    this.camera = camera;
    this._white = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this._white.needsUpdate = true;
    const opts = { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false };
    this.rawTarget = new WebGLRenderTarget(4, 4, opts);
    this.target = new WebGLRenderTarget(4, 4, opts);
    this.rawTarget.texture.name = 'Kinetic.fxRaw';
    this.target.texture.name = 'Kinetic.fx';
    this.nearFar = { value: new Vector2(0.05, 700) };
    this.uniforms = {
      tDepth: { value: null }, tShadow: { value: this._white }, tNoise: { value: this._white },
      uNearFar: this.nearFar, uProj: { value: new Vector4(1, 1, 0, 0) }, uCamWorld: { value: new Matrix4() }, uShadowMat: { value: new Matrix4() },
      uAo: { value: new Vector4(AO.radius, AO.strength, AO.fadeNear, AO.fadeFar) },
      uAir: { value: new Vector4(0, 0, 0.05, 0.6) }, uAir2: { value: new Vector4(80, 0.55, 0, 0) },
      uSunDir: { value: new Vector3(0, 1, 0) }, uSunColor: { value: new Vector3() },
      uHaloPos: { value: Array.from({ length: HALOS }, () => new Vector4()) }, uHaloColor: { value: Array.from({ length: HALOS }, () => new Vector3()) },
    };
    this.material = new RawShaderMaterial({ name: 'KineticSceneFX', glslVersion: GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FX_FRAG,
      defines: { AO_TAPS: 0, AIR_STEPS: 0 }, depthTest: false, depthWrite: false });
    this.blurMaterial = new RawShaderMaterial({ name: 'KineticSceneFXBlur', glslVersion: GLSL3, uniforms: { tFx: { value: this.rawTarget.texture }, tDepth: this.uniforms.tDepth, uNearFar: this.nearFar },
      vertexShader: VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false });
    this.fsQuad = new FullScreenQuad(this.material);
    /** Motion blur inputs for the output pass. */
    this.motion = { strength: 0, reproject: new Matrix4(), maxStreak: MAX_STREAK };
    this._sun = null;
    this._prevVP = new Matrix4();
    this._prevPos = new Vector3(NaN, 0, 0);
    this._prevT = 0;
  }

  /**
   * Apply a quality preset.
   * @param {{ao?: number, volumetric?: number}} q AO taps and air steps (0 = off)
   */
  configure(q) {
    const d = this.material.defines, ao = q.ao || 0, air = q.volumetric || 0;
    if (d.AO_TAPS !== ao || d.AIR_STEPS !== air) {
      d.AO_TAPS = ao; d.AIR_STEPS = air;
      this.material.needsUpdate = true;
    }
  }

  /**
   * Take a map's sun, lamps and air (World.lighting).
   * @param {object} L world.lighting
   * @param {import('three').DirectionalLight|null} sun
   * @param {import('three').PointLight[]} lamps
   * @param {import('three').Texture} noise tiling noise
   */
  setLighting(L, sun, lamps, noise) {
    const u = this.uniforms, a = L.air;
    this._sun = sun;
    u.tNoise.value = noise;
    u.uAir.value.set(a.density, a.height, a.falloff, a.noise);
    u.uAir2.value.x = a.distance; u.uAir2.value.y = a.focus;
    u.uSunDir.value.copy(L.sunDirection);
    const c = a.color || L.sunColor;
    u.uSunColor.value.set(c.r, c.g, c.b).multiplyScalar(L.sunIntensity);
    u.uAo.value.y = AO.strength * L.ao;
    for (let i = 0; i < HALOS; i++) {
      const p = lamps[i];
      if (!p || !(a.halo > 0)) { u.uHaloPos.value[i].w = 0; continue; }
      u.uHaloPos.value[i].set(p.position.x, p.position.y, p.position.z, Math.min(9, (p.distance || 20) * 0.4));
      u.uHaloColor.value[i].set(p.color.r, p.color.g, p.color.b).multiplyScalar(p.intensity * a.halo * 0.001);
    }
  }

  /**
   * Update the camera's motion since the last drawn frame (call once per frame, before the passes run).
   * @param {number} strength motion blur setting, 0..1
   */
  updateMotion(strength) {
    const cam = this.camera, now = performance.now(), dt = (now - this._prevT) / 1000;
    const m = this.motion;
    _v.setFromMatrixPosition(cam.matrixWorld);
    const cut = !(_v.distanceTo(this._prevPos) < CUT_DISTANCE) || dt > 0.2;
    // the blur covers a fixed exposure time, so it looks the same at 60 and at 240 fps
    m.strength = cut || dt <= 0 ? 0 : strength * Math.min(2, SHUTTER / dt);
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    m.reproject.copy(_m).invert().premultiply(this._prevVP);
    this._prevVP.copy(_m);
    this._prevPos.copy(_v);
    this._prevT = now;
  }

  setSize(width, height) {
    const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2));
    this.rawTarget.setSize(w, h);
    this.target.setSize(w, h);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms, cam = this.camera, e = cam.projectionMatrix.elements;
    u.tDepth.value = readBuffer.depthTexture;
    this.nearFar.value.set(cam.near, cam.far);
    u.uProj.value.set(e[0], e[5], 0, 0);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uAir2.value.z = (performance.now() / 1000) % 3600;
    const sh = this._sun && this._sun.castShadow ? this._sun.shadow : null;
    u.uAir2.value.w = sh && sh.map ? 1 : 0;
    u.tShadow.value = sh && sh.map ? sh.map.texture : this._white;
    if (sh) u.uShadowMat.value.copy(sh.matrix);
    this.fsQuad.material = this.material;
    renderer.setRenderTarget(this.rawTarget);
    this.fsQuad.render(renderer);
    this.fsQuad.material = this.blurMaterial;
    renderer.setRenderTarget(this.target);
    this.fsQuad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.blurMaterial.dispose();
    this.rawTarget.dispose();
    this.target.dispose();
    this.fsQuad.dispose();
    this._white.dispose();
  }
}

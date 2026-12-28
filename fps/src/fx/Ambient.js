/**
 * KINETIC - ambient particles: what floats in a map's air (dust, embers, snow, spray...), theme.ambient.
 *
 * A fixed cloud of points in a box around the camera, moved and wrapped entirely in the vertex shader: no per-frame CPU
 * work, one draw call. Each point looks itself up in the sun's shadow map, so dust shows up in the light shafts and
 * nearly vanishes in the shade.
 */
import * as THREE from 'three';

const MAX_POINTS = 420;
/** Edge lengths (metres) of the box the points wrap around in. */
const BOX = new THREE.Vector3(26, 14, 26);

const VS = /* glsl */`
attribute vec4 aRnd;
uniform vec3 uBox, uVel, uCol, uCol2;
uniform vec4 uParams;   // size (m), sway (m), visibility in the shade, twinkle
uniform vec4 uParams2;  // time, pixels per metre at distance 1, additive, opacity
uniform sampler2D uShadow;
uniform mat4 uShadowMat;
uniform float uShadowOn;
varying vec4 vCol;
#include <packing>
void main() {
  float t = uParams2.x;
  vec3 p = position * uBox + uVel * t * ( 0.55 + 0.9 * aRnd.x );
  p += uParams.y * vec3( sin( t * ( 0.5 + aRnd.y ) + aRnd.z * 6.28 ), 0.6 * sin( t * ( 0.35 + aRnd.z ) + aRnd.x * 6.28 ), cos( t * ( 0.45 + aRnd.w ) + aRnd.y * 6.28 ) );
  p = mod( p - cameraPosition, uBox ) - 0.5 * uBox + cameraPosition;
  vec3 rel = abs( p - cameraPosition ) / uBox;
  float edge = 1.0 - smoothstep( 0.34, 0.5, max( rel.x, max( rel.y, rel.z ) ) );
  vec4 mv = viewMatrix * vec4( p, 1.0 );
  float dist = max( - mv.z, 0.01 );
  float lit = 1.0;
  if ( uShadowOn > 0.5 ) {
    vec3 s = ( uShadowMat * vec4( p, 1.0 ) ).xyz;
    if ( all( lessThan( abs( s.xy - 0.5 ), vec2( 0.5 ) ) ) ) lit = step( s.z - 0.0005, unpackRGBAToDepth( textureLod( uShadow, s.xy, 0.0 ) ) );
  }
  float px = uParams.x * ( 0.5 + aRnd.w ) * uParams2.y / dist;
  float size = max( px, 1.6 );
  float tw = 1.0 - uParams.w * ( 0.5 + 0.5 * sin( t * ( 3.0 + 9.0 * aRnd.z ) + aRnd.x * 40.0 ) );
  // points smaller than a pixel keep their size and fade instead
  float a = uParams2.w * edge * smoothstep( 0.35, 1.4, dist ) * mix( uParams.z, 1.0, lit ) * tw * min( 1.0, px / size * px / size + 0.15 );
  vCol = vec4( mix( uCol, uCol2, aRnd.y ), a );
  gl_PointSize = min( size, 40.0 );
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */`
uniform vec4 uParams2;
varying vec4 vCol;
void main() {
  float r = length( gl_PointCoord - 0.5 ) * 2.0;
  float a = vCol.a * ( 1.0 - smoothstep( 0.25, 1.0, r ) );
  if ( a < 0.003 ) discard;
  gl_FragColor = vec4( vCol.rgb * a, a * ( 1.0 - uParams2.z ) );
}`;

export class AmbientParticles {
  constructor() {
    const pos = new Float32Array(MAX_POINTS * 3), rnd = new Float32Array(MAX_POINTS * 4);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random();
    for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    geo.setDrawRange(0, 0);
    this._white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this._white.needsUpdate = true;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: {
        uBox: { value: BOX }, uVel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3() }, uCol2: { value: new THREE.Vector3() },
        uParams: { value: new THREE.Vector4() }, uParams2: { value: new THREE.Vector4() },
        uShadow: { value: this._white }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 },
      },
    });
    this.mesh = new THREE.Points(geo, this.material);
    this.mesh.name = 'ambient-particles';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 2;
    this._time = Math.random() * 100;
    this._count = 0;
  }

  /**
   * Take a map's ambient particles.
   * @param {object|null} a theme.ambient: {count, color, color2, size (m), velocity [x,y,z] (m/s), sway (m),
   *   shade (0..1 visibility out of the sun), twinkle (0..1), glow (brightness; > 0 = additive light), opacity}
   * @param {{r:number,g:number,b:number}} light tint of non-glowing particles (sun + sky)
   */
  configure(a, light) {
    this._count = a ? Math.min(MAX_POINTS, a.count ?? 150) : 0;
    if (!a) return;
    const u = this.material.uniforms, c = new THREE.Color(a.color ?? '#ffffff'), c2 = new THREE.Color(a.color2 ?? a.color ?? '#ffffff');
    const g = a.glow ?? 0;
    for (const [v, k] of [[u.uCol.value, c], [u.uCol2.value, c2]]) v.set(k.r, k.g, k.b).multiply(g > 0 ? _one.set(g, g, g) : _one.set(light.r, light.g, light.b));
    u.uVel.value.set(...(a.velocity ?? [0, 0, 0]));
    u.uParams.value.set(a.size ?? 0.02, a.sway ?? 0.3, a.shade ?? 1, a.twinkle ?? 0);
    u.uParams2.value.z = g > 0 ? 1 : 0;
    u.uParams2.value.w = a.opacity ?? 1;
  }

  /**
   * @param {number} dt
   * @param {number} pxPerMeter pixels one metre covers at distance 1
   * @param {number} scale particle budget of the quality preset
   * @param {THREE.DirectionalLight|null} sun
   */
  update(dt, pxPerMeter, scale, sun) {
    const n = Math.round(this._count * scale);
    if (this.mesh.geometry.drawRange.count !== n) this.mesh.geometry.setDrawRange(0, n);
    if (!n) return;
    const u = this.material.uniforms, map = sun && sun.castShadow && sun.shadow.map;
    this._time = (this._time + dt) % 3600;
    u.uParams2.value.x = this._time;
    u.uParams2.value.y = pxPerMeter;
    u.uShadowOn.value = map ? 1 : 0;
    u.uShadow.value = map ? map.texture : this._white;
    if (map) u.uShadowMat.value.copy(sun.shadow.matrix);
  }
}
const _one = new THREE.Vector3();

/**
 * KINETIC - planar reflection of the map's main floor / water level (ARCHITECTURE.md section 6.1).
 *
 * One mirrored low-resolution render of the world per frame, into a mipmapped HDR target that the world materials
 * sample on the plane (SurfaceShader.js): puddles and water sharp, rougher floors from the blurred mips.
 * The plane comes from the map (theme.reflection), the resolution from the quality preset (0 = off).
 */
import * as THREE from 'three';
import { surfaceUniforms, getBlackTexture } from './SurfaceShader.js';

const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _q = new THREE.Vector4();
const _size = new THREE.Vector2();
const _frustum = new THREE.Frustum();
const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _up = new THREE.Vector3();
/** Metres the camera must be above the plane. */
const MIN_HEIGHT = 0.1;
/** The mirrored render's clip plane sits this far below the surface so shorelines have no gap. */
const CLIP_BIAS = 0.02;

export class PlanarReflection {
  constructor() {
    this.camera = new THREE.PerspectiveCamera();
    this.target = null;
    /** Resolution relative to the frame (quality preset); 0 = off. */
    this.scale = 0;
    this.plane = null;
    /** Frames rendered (tests / profiling). */
    this.frames = 0;
  }

  /**
   * Take a map's plane (null = the map has none).
   * @param {{y: number, strength?: number, blur?: number, brightness?: number, areas?: number[][]}|null} def
   *   areas: [minX, minZ, maxX, maxZ] rectangles that hold the reflecting surfaces; the pass is skipped while none is in view
   */
  setPlane(def) {
    this.plane = def && Number.isFinite(def.y) ? {
      y: def.y, strength: def.strength ?? 1, blur: def.blur ?? 5, brightness: def.brightness ?? 1,
      boxes: Array.isArray(def.areas) ? def.areas.map(a => new THREE.Box3(new THREE.Vector3(a[0], def.y - 0.1, a[1]), new THREE.Vector3(a[2], def.y + 0.1, a[3]))) : null,
    } : null;
    if (!this.plane) this._off();
  }

  /** @param {number} scale resolution relative to the frame, 0 = off (frees the target) */
  setScale(scale) {
    this.scale = scale || 0;
    if (!this.scale) { this._off(); this.dispose(); }
  }

  _off() { surfaceUniforms.uRefl.value.x = 0; }

  _visible(camera) {
    const boxes = this.plane.boxes;
    if (!boxes) return true;
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const b of boxes) if (_frustum.intersectsBox(b)) return true;
    return false;
  }

  /** Render the mirrored view (call before the main render; the shadow map of the last frame is reused). */
  render(renderer, scene, camera) {
    const p = this.plane;
    if (!p || !this.scale || camera.position.y < p.y + MIN_HEIGHT || !this._visible(camera)) { this._off(); return; }
    renderer.getDrawingBufferSize(_size).multiplyScalar(this.scale).round();
    const w = Math.max(64, _size.x), h = Math.max(64, _size.y);
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      this.target.texture.name = 'Kinetic.reflection';
    } else if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    // mirror the camera in the plane (a proper rotation: right-handed, the picture comes out flipped, like three's Reflector)
    const v = this.camera;
    _pos.setFromMatrixPosition(camera.matrixWorld);
    _look.set(0, 0, -1).transformDirection(camera.matrixWorld).add(_pos);
    _up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    v.position.set(_pos.x, 2 * p.y - _pos.y, _pos.z);
    v.up.set(_up.x, -_up.y, _up.z);
    v.lookAt(_look.x, 2 * p.y - _look.y, _look.z);
    v.near = camera.near; v.far = camera.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(camera.projectionMatrix);

    const u = surfaceUniforms;
    u.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);

    // oblique near plane: nothing below the surface shows up in the mirror
    _plane.normal.set(0, 1, 0); _plane.constant = -(p.y - CLIP_BIAS);
    _plane.applyMatrix4(v.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = v.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1; e[14] = _clip.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    u.uRefl.value.x = 0;                        // the mirrored view itself has no reflections...
    u.uReflTex.value = getBlackTexture();       // ...and must not read the texture it renders into
    const auto = renderer.shadowMap.autoUpdate, old = renderer.getRenderTarget(), oldClear = renderer.autoClear;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(scene, v);
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.autoUpdate = auto;
      renderer.autoClear = oldClear;
    }
    u.uReflTex.value = this.target.texture;
    u.uRefl.value.set(p.strength, p.y, p.blur, p.brightness);
    this.frames++;
  }

  dispose() {
    if (surfaceUniforms.uReflTex.value) surfaceUniforms.uReflTex.value = getBlackTexture();
    if (this.target) { this.target.dispose(); this.target = null; }
  }
}

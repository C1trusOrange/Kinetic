/**
 * KINETIC - BotModel: a fighter's body in motion (ARCHITECTURE.md section 6.7). BotBody.js is what it looks like.
 *
 * 13 skinned-by-hierarchy meshes (pelvis, torso, head, 2x upper arm / forearm / thigh / shin / foot) share one texture
 * atlas; geometry is built once and shared by every instance, the albedo is cached per colour and number.
 *
 * Animation (fully procedural, driven only by the `state` object passed to update())
 *   - phase-based gait with analytic two-bone IK legs (feet stay planted, lift, roll heel-to-toe),
 *     hip bob / sway / twist, lean into motion, strafe + backpedal, crouch squat, airborne tuck, landing dip,
 *   - torso twist + pitch toward the aim, head tracking, weapon held two-handed (IK arms) along the aim
 *     direction with ready / shoulder-aim / sprint-carry poses, recoil kicks, reload gesture, hit flinch,
 *     hit flash, collapse pose when dead. All states blend with exponential smoothing (no pops).
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from '../core/utils.js';
import { BODY, getGeometries, getMaterialSet, debugAtlas } from './BotBody.js';

export { debugAtlas };

const {
  HIP_Y, HIP_X, HIP_DY, THIGH, SHIN, ANKLE, WAIST_DY, SHOULDER_X, SHOULDER_Y, ARM_U, ARM_L, NECK_Y,
} = BODY;
const PIVOT_Y = 0.24;             // aim pivot (chest) in torso space
const CROUCH_HIPS = 0.37;
const SLIDE_HIPS = 0.34;
/** The support hand never reaches further than this share of the arm's length: it slides back along the weapon instead. */
const REACH = 0.93;

// ====================================================================== animation helpers

const _u = new THREE.Vector3();
const _hook = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
const _pp = new THREE.Vector3();
const _ee = new THREE.Vector3();
const _ww = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _bx = new THREE.Vector3();
const _zh = new THREE.Vector3();
const _bm = new THREE.Matrix4();

/** Quaternion whose local +Y is `yAxis` and whose +Z is as close as possible to `zHint`. */
function boneQuat(q, yAxis, zHint) {
  _bz.copy(zHint).addScaledVector(yAxis, -zHint.dot(yAxis));
  if (_bz.lengthSq() < 1e-8) {
    _bz.set(0, 0, 1).addScaledVector(yAxis, -yAxis.z);
    if (_bz.lengthSq() < 1e-8) _bz.set(1, 0, 0);
  }
  _bz.normalize();
  _bx.crossVectors(yAxis, _bz);
  _bm.makeBasis(_bx, yAxis, _bz);
  return q.setFromRotationMatrix(_bm);
}

/**
 * Analytic two-bone IK in the parent's space. Bones hang along local -Y; the joint (elbow / knee) bends
 * toward `pole`. Local +Z of the resulting bones points toward the pole side times zSign.
 * Writes q1 (upper, in parent space) and q2 (lower, in parent space).
 */
function solveLimb(S, T, L1, L2, pole, zSign, q1, q2) {
  _u.subVectors(T, S);
  let d = _u.length();
  const dmax = L1 + L2 - 0.003, dmin = Math.abs(L1 - L2) + 0.03;
  if (d < 1e-5) { _u.set(0, -1, 0); d = dmin; } else _u.multiplyScalar(1 / d);
  d = clamp(d, dmin, dmax);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  _pp.copy(pole).addScaledVector(_u, -pole.dot(_u));
  if (_pp.lengthSq() < 1e-8) _pp.set(0, 0, 1).addScaledVector(_u, -_u.z);
  _pp.normalize();
  _ee.copy(S).addScaledVector(_u, a).addScaledVector(_pp, h);
  _ww.copy(S).addScaledVector(_u, d);
  _zh.copy(_pp).multiplyScalar(zSign);
  _by.subVectors(S, _ee).multiplyScalar(1 / L1);
  boneQuat(q1, _by, _zh);
  _by.subVectors(_ee, _ww).multiplyScalar(1 / L2);
  boneQuat(q2, _by, _zh);
}

const sm = (a, b, k, dt, first) => (first ? b : a + (b - a) * (1 - Math.exp(-k * dt)));

// scratch
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _qd = new THREE.Quaternion();
const _qe = new THREE.Quaternion();
const _qh = new THREE.Quaternion();
const _qhi = new THREE.Quaternion();
const _qtr = new THREE.Quaternion();
const _qtri = new THREE.Quaternion();
const _qaim = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const _qx = new THREE.Quaternion();
const _eu2 = new THREE.Euler(0, 0, 0, 'YXZ');
const _vS = new THREE.Vector3();
const _vT = new THREE.Vector3();
const _vP = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vG = new THREE.Vector3();
const _vL = new THREE.Vector3();
const _hipsPos = new THREE.Vector3();
const _foot = [new THREE.Vector3(), new THREE.Vector3()];

// grip position from the chest pivot (aim frame): shouldered, low ready, sprint carry, reload
const OFF_AIM = new THREE.Vector3(0.09, 0.13, -0.27);
const OFF_READY = new THREE.Vector3(0.09, -0.08, -0.25);
/** Room behind the grip for a stock when shouldered / at low ready; a longer one is held further out / beside the ribs. */
const STOCK_AIM = 0.2, STOCK_READY = 0.1, STOCK_SIDE = 0.12;
const OFF_CARRY = new THREE.Vector3(0.2, -0.24, -0.17);
const OFF_RELOAD = new THREE.Vector3(0.09, -0.12, -0.23);
const POLE_R_AIM = new THREE.Vector3(0.45, -1, 0.25);
const POLE_R_CARRY = new THREE.Vector3(0.25, -0.5, 1);
const POLE_L_AIM = new THREE.Vector3(-0.35, -1, 0.15);
const POLE_L_FREE = new THREE.Vector3(-0.3, -0.3, 1);
const _stockBox = new THREE.Box3();
const _undersides = new Map();     // weapon id -> height of its underside where the support hand holds it
const _ray = new THREE.Raycaster();

/** Height (weapon space) of the lowest surface `lz` metres in front of the grip: what the support hand lies under. */
function undersideOf(weaponModel, root, lz) {
  let y = _undersides.get(weaponModel.id);
  if (y !== undefined) return y;
  _ray.set(_vA.set(0, -0.4, -lz).applyMatrix4(root.matrixWorld), _vB.set(0, 1, 0).transformDirection(root.matrixWorld));
  const hit = _ray.intersectObject(root, true)[0];
  y = hit ? clamp(root.worldToLocal(_vA.copy(hit.point)).y, -0.11, 0.05) : -0.023;
  if (weaponModel.id) _undersides.set(weaponModel.id, y);
  return y;
}

const DEFAULT_STATE = { forwardSpeed: 0, strafeSpeed: 0, speed: 0, onGround: true, crouch: 0, aimPitch: 0, aimYawOffset: 0, firing: false, reloading: false, alive: true };
const FLASH_TIME = 0.16;
let _instances = 1;

// centred copies of the bone geometries for death gibs (so they tumble about their own centre)
const _gibGeos = new Map();
function gibGeometry(src) {
  let e = _gibGeos.get(src);
  if (!e) {
    if (!src.boundingBox) src.computeBoundingBox();
    const center = src.boundingBox.getCenter(new THREE.Vector3());
    const geo = src.clone().translate(-center.x, -center.y, -center.z);
    geo.computeBoundingSphere();
    e = { geo, center };
    _gibGeos.set(src, e);
  }
  return e;
}

// ====================================================================== BotModel

/**
 * Procedural fighter model. Add `root` to the scene, position it at the bot's feet, rotate root.rotation.y to the body
 * yaw and call update(dt, state) every frame.
 */
export class BotModel {
  /**
   * @param {{color?: number|string|THREE.Color, team?: number, number?: number, phase?: number}} [opts] accent colour
   *   (visor, plates, lights), team id, optional unit number (defaults to a number derived from the colour) and optional
   *   gait / idle phase offset 0..1 (defaults to a per-instance value so a group of bots never moves in lockstep)
   */
  constructor({ color = 0xff4a3d, team = 0, number = null, phase = null } = {}) {
    this.color = new THREE.Color(color);
    this.team = team;
    const set = getMaterialSet(this.color, number);
    const geo = getGeometries();
    this._set = set;
    this._matLevel = 0;

    /** Group at the feet centre, facing -Z. */
    this.root = new THREE.Group();
    this.root.name = 'BotModel';

    const mk = (g, name) => {
      const m = new THREE.Mesh(g, set.mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    const hips = this.hips = mk(geo.pelvis, 'pelvis');
    const torso = this.torso = mk(geo.torso, 'torso');
    const head = this.head = mk(geo.head, 'head');
    this.armU = [mk(geo.upperArmL, 'upperArmL'), mk(geo.upperArmR, 'upperArmR')];
    this.armL = [mk(geo.foreArmL, 'foreArmL'), mk(geo.foreArmR, 'foreArmR')];
    this.legU = [mk(geo.thighL, 'thighL'), mk(geo.thighR, 'thighR')];
    this.legL = [mk(geo.shinL, 'shinL'), mk(geo.shinR, 'shinR')];
    this.feet = [mk(geo.foot, 'footL'), mk(geo.foot, 'footR')];
    this._meshes = [hips, torso, head, ...this.armU, ...this.armL, ...this.legU, ...this.legL, ...this.feet];

    this.root.add(hips);
    hips.position.set(0, HIP_Y, 0);
    hips.add(torso);
    torso.position.set(0, WAIST_DY, 0);
    torso.add(head);
    head.position.set(0, NECK_Y, 0);
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1;
      torso.add(this.armU[i]);
      this.armU[i].position.set(sx * SHOULDER_X, SHOULDER_Y, 0);
      this.armU[i].add(this.armL[i]);
      this.armL[i].position.set(0, -ARM_U, 0);
      hips.add(this.legU[i]);
      this.legU[i].position.set(sx * HIP_X, HIP_DY, 0);
      this.legU[i].add(this.legL[i]);
      this.legL[i].position.set(0, -THIGH, 0);
      this.legL[i].add(this.feet[i]);
      this.feet[i].position.set(0, -SHIN, 0);
    }

    /** Object3D at eye height (root space). */
    this.eye = new THREE.Object3D();
    this.eye.name = 'eye';
    this.eye.position.set(0, 1.66, -0.06);
    this.root.add(this.eye);

    /** Weapon attachment (grip point in the right hand, -Z along the aim). Driven every update(). */
    this.weaponSocket = new THREE.Object3D();
    this.weaponSocket.name = 'weaponSocket';
    torso.add(this.weaponSocket);
    this.weaponSocket.position.set(0.1, PIVOT_Y + 0.05, -0.23);

    /** The held weapon model ({root, muzzle, ...}) or null. */
    this.weapon = null;
    /** True while a BotShadowCaster draws this model's shadow (the meshes themselves then cast none). */
    this._shadowBatched = false;
    /** The held weapon's shadow-casting mesh (its biggest opaque mesh) or null. */
    this._shadowWeapon = null;
    this._leftOff = new THREE.Vector3(0, -0.035, -0.22);
    this._hookDir = new THREE.Vector3(0, 1, 0);
    this._wLen = 0.6;
    this._stock = 0;               // how far the weapon reaches back behind the grip (m)

    // animation state
    this._ready = false;
    const ph = phase != null ? phase : ((_instances++ * 0.61803398875) % 1);
    this._time = ph * 9.7;
    this._phase = ph;
    this._k = {
      fwd: 0, str: 0, spd: 0, air: 0, crouch: 0, aim: 0, reload: 0, carry: 0, gait: 0, dead: 0, run: 0,
      slide: 0, wall: 0, dash: 0, slam: 0, hook: 0,
    };
    this._aimHold = 0;
    this._wasFiring = false;
    this._kickCd = 0;
    this._rec = 0;
    this._reloadT = 0;
    this._wasGround = true;
    this._airT = 0;
    this._land = 0;
    this._flash = 0;
    this._flinch = 0;
    this._flinchSide = 1;

    this.update(0, DEFAULT_STATE);
  }

  /** Force the next update() to snap every blend to its target (e.g. after a teleport / respawn). */
  reset() {
    this._ready = false;
    this._flash = 0;
    this._flinch = 0;
    this._rec = 0;
    this._aimHold = 0;
    this._reloadT = 0;
    this._land = 0;
    this._applyMaterial(0);
  }

  /**
   * Put a weapon model (createWeaponModel(id, {view:false})) into the right hand; replaces the previous one.
   * @param {{root: THREE.Object3D, muzzle?: THREE.Object3D}|null} weaponModel
   */
  setWeapon(weaponModel) {
    if (this.weapon && this.weapon.root && this.weapon.root.parent === this.weaponSocket) this.weaponSocket.remove(this.weapon.root);
    this.weapon = weaponModel || null;
    this._shadowWeapon = null;
    if (!weaponModel || !weaponModel.root) { this.weapon = null; this._wLen = 0.5; this._stock = 0; this._leftOff.set(0, -0.035, -0.2); return; }
    const r = weaponModel.root;
    r.position.set(0, 0, 0);
    r.rotation.set(0, 0, 0);
    this.weaponSocket.add(r);
    // only the biggest opaque mesh casts a shadow: the rest would each cost another draw call in the shadow pass
    // (inside a match the BotShadowCaster draws it instanced instead; see shadowBatched)
    const big = weaponShadowMesh(r);
    r.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = true;
    });
    this._shadowWeapon = big;
    if (big) big.castShadow = !this._shadowBatched;
    let len = 0.6;
    if (weaponModel.muzzle) {
      r.updateWorldMatrix(true, true);
      weaponModel.muzzle.getWorldPosition(_vA);
      r.worldToLocal(_vA);
      len = clamp(-_vA.z, 0.12, 1.6);
    }
    this._wLen = len;
    r.updateWorldMatrix(true, true);
    _stockBox.setFromObject(r).applyMatrix4(_bm.copy(this.weaponSocket.matrixWorld).invert());
    this._stock = weaponModel.id === 'bow' || weaponModel.id === 'sword' ? 0 : clamp(_stockBox.max.z, 0, 0.5);
    const lz = clamp(len * 0.42, 0.04, 0.26);
    this._leftOff.set(len < 0.34 ? -0.012 : 0, len < 0.34 ? -0.05 : undersideOf(weaponModel, r, lz) - 0.012, -lz);
    if (weaponModel.id === 'bow') this._leftOff.set(-0.016, 0.035, 0.14);   // the free hand on the string at the nock
    else if (weaponModel.id === 'sword') this._leftOff.set(0.0, -0.08, 0.1);   // both hands on the hilt
  }

  /** World position of the left fist (where a grapple rope starts). @param {THREE.Vector3} out */
  getLeftHandWorldPosition(out) {
    const a = this.armL[0];
    a.updateWorldMatrix(true, false);
    return a.localToWorld(out.set(0, -ARM_L, 0));
  }

  /**
   * World position of the held weapon's muzzle (fallback: in front of the chest).
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3}
   */
  getMuzzleWorldPosition(out) {
    if (this.weapon && this.weapon.muzzle) {
      this.weapon.muzzle.updateWorldMatrix(true, false);
      return this.weapon.muzzle.getWorldPosition(out);
    }
    this.weaponSocket.updateWorldMatrix(true, false);
    return this.weaponSocket.localToWorld(out.set(0, 0, -0.4));
  }

  /** Brief bright emissive flash + a small flinch (call when damaged). */
  flashHit() {
    this._flash = FLASH_TIME;
    this._flinch = 1;
    this._flinchSide = -this._flinchSide;
    this._applyMaterial(2);
  }

  /** @param {boolean} visible */
  setVisible(visible) { this.root.visible = !!visible; }

  _applyMaterial(level) {
    if (level === this._matLevel) return;
    this._matLevel = level;
    const m = level === 2 ? this._set.flash1 : level === 1 ? this._set.flash2 : this._set.mat;
    for (const mesh of this._meshes) mesh.material = m;
  }

  /**
   * World-transformed meshes for the body pieces (death gibs; not parented). Material is the shared bot material;
   * geometry is a shared, centre-pivoted copy of the bone geometry (cached, never disposed), so gibs tumble about their
   * own centre. Head, torso, pelvis, 4 arm pieces, 4 leg pieces and the biggest weapon part.
   * @returns {THREE.Mesh[]}
   */
  breakApart() {
    this.root.updateWorldMatrix(true, true);
    const out = [];
    const clone = src => {
      const e = gibGeometry(src.geometry);
      const c = new THREE.Mesh(e.geo, this._set.mat);
      src.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.position.copy(e.center).applyMatrix4(src.matrixWorld);
      c.castShadow = false;   // ~12 short-lived pieces per death: not worth a shadow draw call each
      c.receiveShadow = true;
      c.name = 'gib_' + src.name;
      out.push(c);
    };
    for (const m of [this.head, this.torso, this.hips, ...this.armU, ...this.armL, ...this.legU, ...this.legL]) clone(m);
    if (this.weapon && this.weapon.root) {
      let best = null, bestN = -1;
      this.weapon.root.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        const n = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
        if (n > bestN) { bestN = n; best = o; }
      });
      if (best) {
        const c = new THREE.Mesh(best.geometry, best.material);
        best.updateWorldMatrix(true, false);
        best.matrixWorld.decompose(c.position, c.quaternion, c.scale);
        c.castShadow = false;
        c.name = 'gib_weapon';
        out.push(c);
      }
    }
    return out;
  }

  /** Detach children; shared geometry / materials / textures are never disposed. */
  dispose() {
    if (this.weapon && this.weapon.root && this.weapon.root.parent === this.weaponSocket) this.weaponSocket.remove(this.weapon.root);
    this.weapon = null;
    if (this.root.parent) this.root.parent.remove(this.root);
    this.root.clear();
  }

  /**
   * Advance the procedural animation.
   * @param {number} dt seconds
   * @param {{forwardSpeed:number, strafeSpeed:number, speed:number, onGround:boolean, crouch:number, aimPitch:number,
   *   aimYawOffset:number, firing:boolean, reloading:boolean, alive:boolean, aiming?:boolean,
   *   sliding?:boolean, wall?:number, dashing?:boolean, slamming?:boolean, hook?:THREE.Vector3|null}} state
   *   forward/strafe speeds are relative to root's facing; aimYawOffset = aim yaw minus body yaw (CCW positive);
   *   `aiming` is optional (default: raise the weapon to the shoulder while `firing` and for ~1.4 s afterwards).
   *   Special moves: `wall` = side of the wall being run on (+1 right, -1 left), `hook` = world point the grapple pulls to.
   */
  update(dt, state) {
    const s = state || DEFAULT_STATE;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    const first = !this._ready;
    this._ready = true;
    const K = this._k;
    this._time += dt;
    const time = this._time;

    // ------------------------------------------------------------ inputs
    let fwd = +s.forwardSpeed || 0;
    const str = +s.strafeSpeed || 0;
    const spd = s.speed !== undefined ? (+s.speed || 0) : Math.hypot(fwd, str);
    if (Math.hypot(fwd, str) < 0.05 && spd > 0.2) fwd = spd;
    const alive = s.alive !== false;
    const onGround = s.onGround !== false;
    const yawOff = clamp(+s.aimYawOffset || 0, -2.2, 2.2);
    const pitchIn = clamp(+s.aimPitch || 0, -1.3, 1.3);
    const firing = !!s.firing;

    K.fwd = sm(K.fwd, fwd, 10, dt, first);
    K.str = sm(K.str, str, 10, dt, first);
    K.spd = Math.hypot(K.fwd, K.str);
    K.crouch = sm(K.crouch, alive ? clamp(+s.crouch || 0, 0, 1) : 0, 13, dt, first);
    K.dead = sm(K.dead, alive ? 0 : 1, 7, dt, first);

    // airborne (ignore tiny hops / stair steps)
    if (onGround && !this._wasGround && !first) this._land = Math.min(0.16, 0.04 + this._airT * 0.09);
    this._airT = onGround ? 0 : this._airT + dt;
    this._wasGround = onGround;
    this._land *= Math.exp(-8 * dt);
    const airWant = !onGround && this._airT > 0.1 ? 1 : 0;
    K.air = sm(K.air, airWant, airWant ? 16 : 11, dt, first);

    // moves (smoothed 0..1; wall is signed: +1 wall on the right)
    const S = K.slide = sm(K.slide, alive && s.sliding ? 1 : 0, 16, dt, first);
    const wall = K.wall = sm(K.wall, alive ? s.wall || 0 : 0, 12, dt, first);
    const W = Math.abs(wall);
    const D = K.dash = sm(K.dash, alive && s.dashing ? 1 : 0, 26, dt, first);
    const M = K.slam = sm(K.slam, alive && s.slamming ? 1 : 0, 26, dt, first);
    const H = K.hook = sm(K.hook, alive && s.hook ? 1 : 0, 14, dt, first);
    if (s.hook) {
      // direction to the hook in root space
      _hook.copy(s.hook).sub(this.root.position);
      _hook.y -= 1.35;
      _hook.applyAxisAngle(_Y, -this.root.rotation.y).normalize();
      this._hookDir.copy(_hook);
    }

    // weapon readiness: aim (shoulder) when firing, else ready / sprint carry
    let wantAim;
    if (s.aiming !== undefined) wantAim = s.aiming ? 1 : 0;
    else {
      if (firing) this._aimHold = 1.4; else this._aimHold = Math.max(0, this._aimHold - dt);
      wantAim = this._aimHold > 0 ? 1 : 0;
    }
    if (!alive || s.reloading) wantAim = 0;
    K.aim = sm(K.aim, wantAim, wantAim > K.aim ? 22 : 7, dt, first);
    K.reload = sm(K.reload, s.reloading && alive ? 1 : 0, 10, dt, first);
    if (s.reloading) this._reloadT += dt; else this._reloadT = 0;
    K.carry = sm(K.carry, smoothstep(4.5, 6.5, K.fwd), 8, dt, first);

    // recoil kicks (rising edge + repeat while held)
    if (firing && !this._wasFiring) { this._kick(); } else if (firing) {
      this._kickCd -= dt;
      if (this._kickCd <= 0) this._kick();
    }
    this._wasFiring = firing;
    this._rec *= Math.exp(-15 * dt);
    this._flinch *= Math.exp(-9 * dt);
    if (this._flash > 0) this._flash = Math.max(0, this._flash - dt);
    this._applyMaterial(this._flash > 0.09 ? 2 : this._flash > 0 ? 1 : 0);

    const A = K.aim, crouch = K.crouch, dead = K.dead, air = K.air, rel = K.reload;
    const run = K.run = smoothstep(2.5, 6.5, K.spd);
    const gait = K.gait = sm(K.gait, smoothstep(0.15, 1.3, K.spd), 9, dt, first);
    const cad = Math.min(1.0 + 0.18 * K.spd, 2.3) * (1 - 0.2 * crouch);
    if (K.spd > 0.12) this._phase = (this._phase + dt * cad) % 1;
    const phase = this._phase;
    const sinP = Math.sin(phase * Math.PI * 2), cosP = Math.cos(phase * Math.PI * 2);

    // direction of travel in root space
    const sp2 = Math.hypot(K.fwd, K.str);
    let dx = 0, dz = -1;
    if (sp2 > 0.05) { dx = K.str / sp2; dz = -K.fwd / sp2; }
    const stance = lerp(0.6, 0.3, run);
    const ex = clamp(0.5 * stance * K.spd / cad, 0, 0.5) * (1 - 0.4 * crouch);
    const lift = (0.05 + 0.02 * Math.min(K.spd, 8)) * (1 - 0.5 * crouch);
    const leanF = clamp(K.fwd / 9, -0.6, 1);

    // ------------------------------------------------------------ hips
    const crouchE = Math.max(crouch * (1 - S), dead * 0.9);
    const bobAmp = (0.010 + 0.030 * run) * gait;
    const bob = -bobAmp * Math.cos(4 * Math.PI * (phase - stance * 0.5));
    const breath = Math.sin(time * 1.9);
    let hipY = lerp(HIP_Y, CROUCH_HIPS, crouchE) - 0.12 * run * gait - this._land + bob + 0.004 * breath * (1 - gait);
    hipY -= 0.06 * air;
    hipY = lerp(hipY, SLIDE_HIPS, S);
    const hipX = 0.022 * sinP * gait + 0.006 * Math.sin(time * 0.6) * (1 - gait);
    const hipZ = 0.20 * crouchE + 0.02 * A - 0.02 * leanF;
    _hipsPos.set(hipX, hipY, hipZ);
    const pelvisYaw = clamp(0.2 * yawOff, -0.4, 0.4) - 0.14 * A + 0.10 * sinP * gait * (1 - 0.5 * A);
    const hipsRoll = -0.025 * sinP * gait - 0.05 * clamp(K.str / 6, -1, 1);
    const hipsPitch = 0.5 * 0.16 * leanF;
    this.hips.position.copy(_hipsPos);
    // lean: back in a slide, into a dash, towards the hook, away from the wall
    const hd = this._hookDir;
    const leanX = -0.5 * S * dx + 0.55 * D * dx + 0.4 * H * hd.x - 0.3 * wall;
    const leanZ = -0.5 * S * dz + 0.55 * D * dz + 0.4 * H * hd.z;
    _qh.setFromEuler(_eu2.set(hipsPitch * -1 + leanZ, pelvisYaw, hipsRoll - leanX));
    this.hips.quaternion.copy(_qh);
    _qhi.copy(_qh).conjugate();

    // ------------------------------------------------------------ legs (IK to gait foot targets)
    const standX = 0.13 + 0.03 * A + 0.05 * crouchE;
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1;
      const ph = (phase + i * 0.5) % 1;
      let p, h, pitch;
      if (ph < stance) {
        const u = ph / stance;
        p = 1 - 2 * u; h = 0;
        pitch = lerp(0.28, -0.45, u * u);
      } else {
        const u = (ph - stance) / (1 - stance);
        const e = u * u * (3 - 2 * u);
        p = -1 + 2 * e; h = Math.sin(Math.PI * u);
        pitch = lerp(-0.45, 0.30, smoothstep(0, 0.75, u));
      }
      const gx = sx * standX + dx * 0.6 * ex * p;
      const gz = dz * ex * p;
      const gy = ANKLE + lift * h;
      const stx = sx * standX;
      const stz = (i === 0 ? -0.13 : 0.09) * A - 0.08 * crouchE;
      let fx = lerp(stx, gx, gait), fz = lerp(stz, gz + stz * 0.3, gait), fy = lerp(ANKLE, gy, gait);
      const fp0 = pitch * gait * (0.6 + 0.4 * run);
      let fp = fp0;
      // roll over the heel / ball of the foot without sinking into the ground
      fy += 0.16 * Math.sin(Math.max(0, -fp0)) + 0.07 * Math.sin(Math.max(0, fp0));
      if (air > 0.001) {
        const wob = Math.sin(this._airT * 5 + i * Math.PI);
        const ax = sx * 0.12, ay = ANKLE + (i === 0 ? 0.31 : 0.21) + 0.03 * wob, az = (i === 0 ? -0.20 : 0.10) + 0.05 * wob;
        fx = lerp(fx, ax, air); fy = lerp(fy, ay, air); fz = lerp(fz, az, air);
        fp = lerp(fp, -0.35, air);
      }
      if (W > 0.001) { fx += 0.36 * wall; fy += 0.14 * W; }
      if (S > 0.001) {
        const reach = i === 0 ? 0.66 : 0.3;
        fx = lerp(fx, sx * 0.11 + dx * reach, S); fy = lerp(fy, ANKLE + (i === 0 ? 0.05 : 0.01), S); fz = lerp(fz, dz * reach, S);
        fp = lerp(fp, i === 0 ? 0.55 : 0.1, S);
      }
      const trail = Math.max(D, H);
      if (trail > 0.001) {
        const tx = D >= H ? dx : hd.x, tz = D >= H ? dz : hd.z, back = i === 0 ? 0.5 : 0.36;
        fx = lerp(fx, sx * 0.1 - tx * back, trail); fy = lerp(fy, ANKLE + (i === 0 ? 0.3 : 0.16), trail); fz = lerp(fz, -tz * back, trail);
        fp = lerp(fp, -0.8, trail);
      }
      if (M > 0.001) {
        fx = lerp(fx, sx * 0.1, M); fy = lerp(fy, ANKLE + (i === 0 ? 0.24 : -0.02), M); fz = lerp(fz, i === 0 ? -0.2 : 0.02, M);
        fp = lerp(fp, -0.3, M);
      }
      // to hips space
      _vT.set(fx, fy, fz).sub(_hipsPos).applyQuaternion(_qhi);
      _vS.set(sx * HIP_X, HIP_DY, 0);
      _vP.set(sx * 0.06, 0, -1);
      solveLimb(_vS, _vT, THIGH, SHIN, _vP, -1, _qa, _qb);
      this.legU[i].quaternion.copy(_qa);
      this.legL[i].quaternion.copy(_qc.copy(_qa).conjugate().multiply(_qb));
      // foot: flat in root space with heel-toe roll
      _qd.setFromEuler(_eu2.set(fp, -sx * 0.12, 0));
      _qe.copy(_qhi).multiply(_qd);
      this.feet[i].quaternion.copy(_qc.copy(_qb).conjugate().multiply(_qe));
      _foot[i].set(fx, fy, fz);
    }

    // ------------------------------------------------------------ torso
    const flinch = this._flinch;
    const rec = this._rec;
    let tPitch = -0.16 * leanF * 0.5 - 0.45 * crouchE + 0.012 * breath * (1 - gait) + 0.045 * rec + 0.3 * pitchIn * (0.4 + 0.6 * A)
      + 0.10 * flinch - 0.85 * dead - 0.05 * rel;
    tPitch = clamp(tPitch, -1.4, 0.7);
    const tYaw = clamp(0.5 * yawOff, -0.9, 0.9) - 0.24 * A - 0.12 * sinP * gait * (1 - 0.7 * A);
    const tRoll = -0.05 * clamp(K.str / 6, -1, 1) + 0.04 * sinP * gait + 0.06 * flinch * this._flinchSide + 0.02 * Math.sin(time * 0.7) * (1 - gait);
    _qa.setFromEuler(_eu2.set(tPitch, tYaw, tRoll));
    this.torso.quaternion.copy(_qa);
    _qtr.copy(_qh).multiply(_qa);        // torso rotation in root space
    _qtri.copy(_qtr).conjugate();
    // chest breathing
    this.torso.position.y = WAIST_DY + 0.004 * breath * (1 - gait);

    // ------------------------------------------------------------ aim frame + weapon
    const carry = K.carry * (1 - A);
    const ready = (1 - A) * (1 - K.carry);
    const wRel = rel;
    // aim direction in root space
    _qaim.setFromEuler(_eu2.set(pitchIn, yawOff, 0));
    // offset in aim frame, blended between poses
    _vA.set(0, 0, 0)
      .addScaledVector(OFF_AIM, A)
      .addScaledVector(OFF_READY, ready)
      .addScaledVector(OFF_CARRY, carry);
    _vA.lerp(OFF_RELOAD, wRel);
    const low = (ready * (1 - wRel) + wRel) * smoothstep(STOCK_READY, STOCK_READY + 0.1, this._stock);
    _vA.x += STOCK_SIDE * low;
    _vA.z -= Math.min(0.12, Math.max(0, this._stock - STOCK_AIM)) * A;
    // breathing / gait sway on the weapon
    _vA.x += 0.004 * Math.sin(time * 1.7) * (1 - gait);
    _vA.y += 0.005 * Math.sin(time * 1.3 + 1) * (1 - gait) + 0.018 * Math.sin(4 * Math.PI * phase) * gait * (1 - A * 0.7);
    // recoil (aim frame: back and up)
    _vA.z += 0.055 * rec;
    _vA.y += 0.008 * rec;
    _vG.copy(_vA).applyQuaternion(_qaim).applyQuaternion(_qtri);
    _vG.y += PIVOT_Y;
    // weapon orientation: aim frame + pose offsets
    const reloadTau = (this._reloadT % 1.15) / 1.15;
    const reloadDip = wRel * (0.25 + 0.06 * Math.sin(reloadTau * Math.PI * 2));
    const pitchOff = -0.10 * ready - 0.35 * carry - reloadDip + 0.055 * rec;
    const rollOff = 0.32 * wRel + 0.03 * Math.sin(time * 1.4) * (1 - gait);
    _qw.setFromEuler(_eu2.set(pitchOff, 0, rollOff));
    _qx.copy(_qaim).multiply(_qw);
    _qx.premultiply(_qtri);
    if (dead > 0.001) {
      // drop the weapon toward the right hand hanging low
      _vL.set(SHOULDER_X + 0.05, SHOULDER_Y - 0.54, 0.05);
      _vG.lerp(_vL, dead);
      _qw.setFromEuler(_eu2.set(-1.2, 0, 0.2));
      _qx.slerp(_qw, dead);
    }
    this.weaponSocket.position.copy(_vG);
    this.weaponSocket.quaternion.copy(_qx);

    // ------------------------------------------------------------ arms (IK to the weapon)
    // right hand on the grip
    _vT.copy(_vG);
    _vS.set(SHOULDER_X, SHOULDER_Y, 0);
    _vP.copy(POLE_R_AIM).lerp(POLE_R_CARRY, carry);
    solveLimb(_vS, _vT, ARM_U, ARM_L, _vP, 1, _qa, _qb);
    this.armU[1].quaternion.copy(_qa);
    this.armL[1].quaternion.copy(_qc.copy(_qa).conjugate().multiply(_qb));

    // left hand: support point / reload hand / free swing
    _vB.copy(this._leftOff);
    if (wRel > 0.001) {
      // mag hand path in weapon space over the reload timeline
      const tau = reloadTau;
      let hx = 0, hy = -0.11, hz = -0.08;
      if (tau < 0.2) { const k = smoothstep(0, 0.2, tau); hx = lerp(this._leftOff.x, 0, k); hy = lerp(this._leftOff.y, -0.11, k); hz = lerp(this._leftOff.z, -0.08, k); }
      else if (tau < 0.42) { const k = smoothstep(0.2, 0.42, tau); hx = lerp(0, 0.03, k); hy = lerp(-0.11, -0.27, k); hz = lerp(-0.08, -0.05, k); }
      else if (tau < 0.6) { const k = smoothstep(0.42, 0.6, tau); hx = lerp(0.03, -0.05, k); hy = lerp(-0.27, -0.30, k); hz = lerp(-0.05, 0.0, k); }
      else if (tau < 0.8) { const k = smoothstep(0.6, 0.8, tau); hx = lerp(-0.05, 0, k); hy = lerp(-0.30, -0.10, k); hz = lerp(0.0, -0.08, k); }
      else { const k = smoothstep(0.8, 1, tau); hx = lerp(0, this._leftOff.x, k); hy = lerp(-0.10, this._leftOff.y, k); hz = lerp(-0.08, this._leftOff.z, k); }
      _vB.lerp(_vC.set(hx, hy, hz), wRel);
    }
    _vT.copy(_vB).applyQuaternion(_qx).add(_vG);
    const freeW = carry * (1 - wRel);
    if (freeW > 0.001) {
      // a runner's arm: elbow bent about 90 degrees, the fist swinging between the hip and the chest
      const swing = -cosP * gait * (0.6 + 0.4 * run);
      _vL.set(-SHOULDER_X - 0.02 + 0.05 * Math.max(0, swing), 0.03 + 0.09 * swing, -0.11 - 0.17 * swing);
      _vT.lerp(_vL, freeW);
    }
    if (dead > 0.001) { _vL.set(-SHOULDER_X - 0.05, SHOULDER_Y - 0.54, 0.06); _vT.lerp(_vL, dead); }
    _vS.set(-SHOULDER_X, SHOULDER_Y, 0);
    // on the grapple the left arm points along the rope
    if (H > 0.001) _vT.lerp(_vL.copy(this._hookDir).applyQuaternion(_qtri).multiplyScalar(0.9 * (ARM_U + ARM_L)).add(_vS), H);
    for (let k = 0; k < 3 && H < 0.5; k++) {        // the slide is not along the arm, so it takes a few steps to come within reach
      const far = _vT.distanceTo(_vS) - REACH * (ARM_U + ARM_L), hands = _vT.distanceTo(_vG);
      if (far <= 0 || hands < 1e-3) break;
      _vT.lerp(_vG, Math.min(1, 1.3 * far / hands));
    }
    _vP.copy(POLE_L_AIM).lerp(POLE_L_FREE, freeW);
    solveLimb(_vS, _vT, ARM_U, ARM_L, _vP, 1, _qa, _qb);
    this.armU[0].quaternion.copy(_qa);
    this.armL[0].quaternion.copy(_qc.copy(_qa).conjugate().multiply(_qb));

    // ------------------------------------------------------------ head: follows the aim, stabilised against body motion
    const headPitch = clamp(pitchIn * 0.9, -0.75, 0.75) - 0.22 * rel * (1 - 0.5 * A) - 0.04 * rec + 0.10 * flinch - 0.5 * dead;
    _qa.setFromEuler(_eu2.set(headPitch + 0.02 * Math.sin(time * 1.1), yawOff + 0.05 * Math.sin(time * 0.7) * (1 - A) * (1 - gait), 0.03 * Math.sin(time * 0.9) * (1 - gait)));
    this.head.quaternion.copy(_qtri).multiply(_qa);

    // ------------------------------------------------------------ eye + misc
    this.eye.position.set(0, lerp(1.66, 1.03, crouchE) - this._land * 0.4, lerp(-0.06, -0.16, crouchE));
  }

  _kick() {
    this._rec = Math.min(1.25, this._rec + 0.8);
    this._kickCd = 0.095;
  }

  /**
   * Meshes for Game.warmup to draw once while loading (never kept in a scene): one per hit-flash material of this
   * model's colour set (they are only swapped in when the bot is hit) and, with `gibs`, a set of death gibs (builds
   * the shared centred gib geometries now instead of at the first kill).
   * @param {boolean} [gibs=false]
   * @returns {THREE.Mesh[]}
   */
  prewarmMeshes(gibs = false) {
    const g = this.torso.geometry;
    const out = [new THREE.Mesh(g, this._set.flash1), new THREE.Mesh(g, this._set.flash2)];
    if (gibs) out.push(...this.breakApart());
    return out;
  }
}

// ====================================================================== batched shadows

const SHADOW_SLOT_CAP = 32;
const _updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
let _shadowMat = null;

/** The mesh of a held weapon model that casts its shadow: its biggest opaque mesh (null when it has none). */
function weaponShadowMesh(root) {
  let big = null, bigN = -1;
  root.traverse(o => {
    if (!o.isMesh || (o.material && o.material.transparent)) return;
    const n = o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count : 0;
    if (n > bigN) { bigN = n; big = o; }
  });
  return big;
}

/**
 * Bot shadows for a whole match in about a dozen draw calls. Every body-part geometry (and every held-weapon
 * geometry) gets one shadow-only InstancedMesh whose instances copy the world matrices of that part on every bot, so
 * the shadow map draws 12 + (weapon kinds in use) meshes instead of 13 parts + a gun per bot, with exactly the same
 * silhouettes and animation. Models added here stop casting shadows themselves; a standalone BotModel (the asset
 * viewer) keeps casting its own.
 *
 * Add `root` to the scene AFTER the bot models: its matrix update copies the parts' world matrices, which the scene
 * graph update has refreshed by then (a model added later lags one frame, nothing worse).
 */
export class BotShadowCaster {
  /** @param {{renderer?: THREE.WebGLRenderer}} [opts] renderer: the copy is skipped while its shadow map is off */
  constructor({ renderer = null } = {}) {
    this.renderer = renderer;
    this.root = new THREE.Group();
    this.root.name = 'bot-shadows';
    this.root.matrixAutoUpdate = false;
    this._entries = [];            // { model, slots: slot per body mesh }
    this._slots = [];              // { mesh: InstancedMesh, n, cap }
    this._slotByGeo = new Map();   // source geometry -> slot
    const self = this;
    this.root.updateMatrixWorld = function (force) {
      self._sync();
      _updateMatrixWorld.call(this, force);
    };
  }

  /** Draw this model's shadow from the batch (its own meshes stop casting). @param {BotModel} model */
  add(model) {
    if (!model || model._shadowBatched) return;
    model._shadowBatched = true;
    for (const m of model._meshes) m.castShadow = false;
    if (model._shadowWeapon) model._shadowWeapon.castShadow = false;
    this._entries.push({ model, slots: model._meshes.map(m => this._slot(m.geometry)) });
  }

  /** Stop batching a model (its meshes cast their own shadows again). @param {BotModel} model */
  remove(model) {
    const i = this._entries.findIndex(e => e.model === model);
    if (i < 0) return;
    this._entries.splice(i, 1);
    model._shadowBatched = false;
    for (const m of model._meshes) m.castShadow = true;
    if (model._shadowWeapon) model._shadowWeapon.castShadow = true;
  }

  /** Forget every model (match end); the instanced meshes stay for the next match. */
  clear() {
    for (const e of this._entries.slice()) this.remove(e.model);
    for (const s of this._slots) { s.n = 0; s.mesh.count = 0; s.mesh.visible = false; }
  }

  /**
   * Make sure a (weapon) geometry has its instanced shadow mesh before play, so none is created mid-match.
   * @param {THREE.Object3D} weaponRoot a createWeaponModel(...).root
   */
  prepareWeapon(weaponRoot) {
    const m = weaponRoot && weaponShadowMesh(weaponRoot);
    if (m) this._slot(m.geometry);
  }

  _slot(geometry) {
    let s = this._slotByGeo.get(geometry);
    if (!s) {
      s = { mesh: null, n: 0, cap: 0, geometry: null };
      // position (+ index) only, sharing the source buffers: every slot uses the same depth program
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', geometry.getAttribute('position'));
      if (geometry.index) g.setIndex(geometry.index);
      s.geometry = g;
      this._grow(s, SHADOW_SLOT_CAP);
      this._slotByGeo.set(geometry, s);
      this._slots.push(s);
    }
    return s;
  }

  _grow(s, cap) {
    if (!_shadowMat) {
      // never drawn in the colour pass (see isLOD below); no colour / depth writes in case a future three.js does
      _shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      _shadowMat.name = 'bot_shadow_proxy';
    }
    const mesh = new THREE.InstancedMesh(s.geometry, _shadowMat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = 'bot-shadow';
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // three.js r169: WebGLRenderer.projectObject() checks isLOD before isMesh and never draws an LOD object itself,
    // while WebGLShadowMap.renderObject() only checks isMesh - so this mesh is drawn into the shadow map only.
    mesh.isLOD = true;
    mesh.autoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    if (s.mesh) {
      mesh.instanceMatrix.array.set(s.mesh.instanceMatrix.array.subarray(0, Math.min(s.cap, cap) * 16));
      this.root.remove(s.mesh);
      s.mesh.dispose();
    }
    this.root.add(mesh);
    s.mesh = mesh;
    s.cap = cap;
  }

  _push(s, matrix) {
    if (s.n >= s.cap) this._grow(s, s.cap * 2);
    matrix.toArray(s.mesh.instanceMatrix.array, s.n * 16);
    s.n++;
  }

  /** Copy this frame's part matrices into the instances (runs inside the scene's matrix update). */
  _sync() {
    const slots = this._slots;
    for (let i = 0; i < slots.length; i++) slots[i].n = 0;
    const on = !this.renderer || this.renderer.shadowMap.enabled;
    if (on) {
      const entries = this._entries;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const model = e.model;
        if (!model.root.visible || !model.root.parent) continue;
        const meshes = model._meshes;
        for (let k = 0; k < meshes.length; k++) this._push(e.slots[k], meshes[k].matrixWorld);
        const w = model._shadowWeapon;
        if (w && model.weapon && model.weapon.root.visible && w.visible && w.parent) this._push(this._slot(w.geometry), w.matrixWorld);
      }
    }
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const mesh = s.mesh;
      mesh.count = s.n;
      mesh.visible = s.n > 0;
      // whole-buffer upload (cap x 64 bytes, ~2 KB): an update range would allocate a range object per slot per frame
      if (s.n > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

// ====================================================================== enemy outlines

const OUTLINE_SLOT_CAP = 32;
/** Outline width as a fraction of the screen height (NDC units: 0.0046 = ~2.5 px at 1080p). */
const OUTLINE_WIDTH = 0.0046;
/** Full width up to this view distance (m); beyond it the line thins as 1/distance down to OUTLINE_MIN_SCALE. */
const OUTLINE_FULL_DIST = 14;
const OUTLINE_MIN_SCALE = 0.45;
const _hullGeos = new WeakMap();

/**
 * Inverted-hull copy of a body-part geometry: welded vertices with smooth normals, so the hull pushed out along
 * them has no cracks at the low-poly model's hard edges (cached per source geometry, never disposed).
 */
function hullGeometry(src) {
  let g = _hullGeos.get(src);
  if (g) return g;
  const p = new THREE.BufferGeometry();
  p.setAttribute('position', src.getAttribute('position').clone());
  if (src.index) p.setIndex(src.index.clone());
  g = mergeVertices(p, 1e-4);
  g.computeVertexNormals();
  p.dispose();
  _hullGeos.set(src, g);
  return g;
}

function makeOutlineMaterial() {
  return new THREE.ShaderMaterial({
    name: 'bot_outline',
    side: THREE.BackSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColor: { value: new THREE.Color(0xff2e3a) },
      uWidth: { value: OUTLINE_WIDTH },
      uFullDist: { value: OUTLINE_FULL_DIST },
      uMinScale: { value: OUTLINE_MIN_SCALE },
    }]),
    // The back faces of the model, pushed out along their normals by a fixed SCREEN width: they show only as a rim
    // around the silhouette (the model's own front faces hide the rest) and never through walls (normal depth test).
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uWidth;
      uniform float uFullDist;
      uniform float uMinScale;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mvPosition = modelViewMatrix * p;
        vec4 clip = projectionMatrix * mvPosition;
        vec2 dir = (normalMatrix * n).xy;   // view-space normal = its on-screen direction
        float len = length(dir);
        if (len > 1e-5) {
          float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
          float w = uWidth * clamp(uFullDist / max(clip.w, 1e-3), uMinScale, 1.0);
          clip.xy += vec2(dir.x / aspect, dir.y) / len * w * clip.w;
        }
        gl_Position = clip;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Enemy outlines for a whole match in about a dozen draw calls, built like BotShadowCaster: every body-part geometry
 * gets one InstancedMesh of its inverted hull whose instances copy that part's world matrix on every outlined bot.
 * `include(model)` decides per frame which models get a line (enemies of the player); hidden models never do.
 *
 * Add `root` to the scene AFTER the bot models: its matrix update copies the parts' world matrices.
 */
export class BotOutlines {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'bot-outlines';
    this.root.matrixAutoUpdate = false;
    this.material = makeOutlineMaterial();
    this.enabled = true;
    this._entries = [];            // { model, include, slots: slot per body mesh }
    this._slots = [];              // { mesh: InstancedMesh, n, cap, geometry }
    this._slotByGeo = new Map();   // source geometry -> slot
    const self = this;
    this.root.updateMatrixWorld = function (force) {
      self._sync();
      _updateMatrixWorld.call(this, force);
    };
  }

  /**
   * Outline this model on the frames include(model) returns true.
   * @param {BotModel} model
   * @param {(model: BotModel) => boolean} [include]
   */
  add(model, include = () => true) {
    if (!model || this._entries.some(e => e.model === model)) return;
    this._entries.push({ model, include, slots: model._meshes.map(m => this._slot(m.geometry)) });
  }

  /** @param {BotModel} model */
  remove(model) {
    const i = this._entries.findIndex(e => e.model === model);
    if (i >= 0) this._entries.splice(i, 1);
  }

  /** Forget every model (match end); the instanced meshes stay for the next match. */
  clear() {
    this._entries.length = 0;
    for (const s of this._slots) { s.n = 0; s.mesh.count = 0; s.mesh.visible = false; }
  }

  /** @param {string|number|THREE.Color} color */
  setColor(color) {
    this.material.uniforms.uColor.value.set(color);
  }

  /** @param {boolean} on */
  setEnabled(on) {
    this.enabled = !!on;
  }

  _slot(geometry) {
    let s = this._slotByGeo.get(geometry);
    if (!s) {
      s = { mesh: null, n: 0, cap: 0, geometry: hullGeometry(geometry) };
      this._grow(s, OUTLINE_SLOT_CAP);
      this._slotByGeo.set(geometry, s);
      this._slots.push(s);
    }
    return s;
  }

  _grow(s, cap) {
    const mesh = new THREE.InstancedMesh(s.geometry, this.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = 'bot-outline';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;   // the instances move every frame; a cached bounding sphere would cull them
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    if (s.mesh) {
      mesh.instanceMatrix.array.set(s.mesh.instanceMatrix.array.subarray(0, Math.min(s.cap, cap) * 16));
      this.root.remove(s.mesh);
      s.mesh.dispose();
    }
    this.root.add(mesh);
    s.mesh = mesh;
    s.cap = cap;
  }

  /** Copy this frame's part matrices of every outlined model into the instances (runs inside the scene's matrix update). */
  _sync() {
    const slots = this._slots;
    for (let i = 0; i < slots.length; i++) slots[i].n = 0;
    if (this.enabled) {
      const entries = this._entries;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const model = e.model;
        if (!model.root.visible || !model.root.parent || !e.include(model)) continue;
        const meshes = model._meshes;
        for (let k = 0; k < meshes.length; k++) {
          const s = e.slots[k];
          if (s.n >= s.cap) this._grow(s, s.cap * 2);
          meshes[k].matrixWorld.toArray(s.mesh.instanceMatrix.array, s.n * 16);
          s.n++;
        }
      }
    }
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.mesh.count = s.n;
      s.mesh.visible = s.n > 0;
      // whole-buffer upload (cap x 64 bytes, ~2 KB), as in BotShadowCaster
      if (s.n > 0) s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Build the shared texture atlas + geometry ahead of time (optional; avoids a hitch on the first spawn). */
export function warmup(color = 0xffffff) {
  getGeometries();
  getMaterialSet(new THREE.Color(color));
  return debugAtlas().buildMs;
}

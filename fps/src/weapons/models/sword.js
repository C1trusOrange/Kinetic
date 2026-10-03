/**
 * Ion Blade - energy sword (lightsaber class) after the Halo energy sword: a machined emitter hilt with a rubber grip,
 * a ribbed guard / emitter collar and a pommel cap; the blade itself is a glowing core inside a coloured sheath in the
 * wielder's colour (attachBlade / setBladeColor, added per instance because every wielder has their own colour).
 *
 * Root = the right-hand grip. The blade points up and forward along BLADE_DIR (and a little to the left in the
 * first-person view), the hilt runs through the hand along the same axis.
 */
import * as THREE from 'three';
import { addArm } from './Arms.js';

/** Blade axis in root space (unit): up, forward (-Z), slightly left. */
const D = new THREE.Vector3(-0.12, 0.62, -0.78).normalize();
export const BLADE_DIR = D.toArray();
const at = k => [D.x * k, D.y * k, D.z * k];
const BLADE_FROM = 0.12, BLADE_LEN = 0.92;

export const SWORD = {
  id: 'sword',
  hip: [0.27, -0.27, -0.54],
  adsDistance: 0.4,
  sight: at(0.5),
  muzzle: at(BLADE_FROM + BLADE_LEN),
  bladeFrom: at(BLADE_FROM),
  bladeLen: BLADE_LEN,
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildSword(b, view) {
  b.use('body');
  // hilt: grip through the hand, emitter collar, guard prongs, pommel
  b.limb('steelBlack', at(-0.12), at(0.11), 0.017, 0.016, { seg: 10 });
  for (let i = 0; i < 4; i++) b.limb('grip', at(-0.07 + i * 0.035), at(-0.05 + i * 0.035), 0.0185, 0.0185, { seg: 10 });
  b.limb('steel', at(0.09), at(0.125), 0.022, 0.02, { seg: 10 });                       // emitter collar
  b.limb('glowWhite', at(0.118), at(0.124), 0.0205, 0.0205, { seg: 10 });                // emitter ring
  b.limb('steelDark', at(-0.14), at(-0.11), 0.02, 0.018, { seg: 8 });                   // pommel
  b.limb('glowCyan', at(-0.146), at(-0.14), 0.012, 0.012, { seg: 8 });
  // guard: two short prongs either side of the emitter (the energy-sword silhouette)
  const side = new THREE.Vector3(1, 0, 0).cross(D).normalize();   // across the blade, in the blade's plane
  const sx = new THREE.Vector3(1, 0, 0);
  for (const s of [-1, 1]) {
    const a = new THREE.Vector3(...at(0.1)).addScaledVector(sx, 0.022 * s);
    const c = new THREE.Vector3(...at(0.2)).addScaledVector(sx, 0.05 * s).addScaledVector(side, -0.006);
    b.beam('steelDark', a.toArray(), c.toArray(), { w: 0.012, h: 0.008, up: side.toArray() });
    b.beam('glowCyan', a.clone().addScaledVector(side, 0.005).toArray(), c.clone().addScaledVector(side, 0.005).toArray(), { w: 0.004, h: 0.002, up: side.toArray(), bevel: 0 });
  }
  b.marker('muzzle', SWORD.muzzle).marker('sight', SWORD.sight);
  if (view) addSwordArms(b);
}

function addSwordArms(b) {
  // right hand round the grip (pole along -D, down the hilt), left hand free (kept low, out of view)
  const T = [-D.x, -D.y, -D.z];
  const U = new THREE.Vector3(1, 0, 0).addScaledVector(D, -D.x).normalize().toArray();
  const V = new THREE.Vector3().crossVectors(new THREE.Vector3(...U), new THREE.Vector3(...T)).toArray();
  addArm(b, {
    side: 'right', origin: at(0.0), u: U, v: V, t: T, hu: 0.018, hv: 0.018, rr: 0.012, dir: -1, s0: -0.012, palmLen: 0.07,
    spacing: 0.019, thumb: [[0.012, 0.024, -0.03], [-0.01, 0.026, -0.05], [-0.022, 0.016, -0.06]], thumbUp: [0, 1, 0],
    elbow: [0.16, -0.36, 0.42], armUp: [0.3, 1, 0],
  });
}

// ------------------------------------------------------------------------------------------------ the blade

const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);
let bladeGeo = null;

/**
 * Add the glowing blade to a sword model instance (its own materials, so every wielder has their own colour) and the
 * `setBladeColor(color)` method. Core: white-hot, sheath + halo: the colour, additive.
 * @param {{root: THREE.Object3D, setBladeColor?: Function}} model a createWeaponModel('sword') result
 * @param {number|string|THREE.Color} [color]
 */
export function attachBlade(model, color = 0x9fe8ff) {
  if (!bladeGeo) {
    bladeGeo = {
      core: new THREE.CapsuleGeometry(0.009, BLADE_LEN, 3, 8),
      sheath: new THREE.CapsuleGeometry(0.022, BLADE_LEN, 4, 10),
      halo: new THREE.CapsuleGeometry(0.042, BLADE_LEN + 0.02, 4, 10),
    };
  }
  const additive = o => new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, ...o,
  });
  const mats = {
    core: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.6), toneMapped: false }),
    sheath: additive({ opacity: 0.75 }),
    halo: additive({ opacity: 0.22 }),
  };
  const blade = new THREE.Group();
  blade.name = 'blade';
  _q.setFromUnitVectors(_y, D);
  blade.quaternion.copy(_q);
  blade.position.set(...at(BLADE_FROM + BLADE_LEN / 2));
  const thin = model.view ? 0.72 : 1;   // the first-person blade sits close to the eye: a slimmer glow
  for (const k of ['halo', 'sheath', 'core']) {
    const m = new THREE.Mesh(bladeGeo[k], mats[k]);
    if (k !== 'core') m.scale.set(thin, 1, thin);
    m.renderOrder = k === 'core' ? 6 : 5;
    m.frustumCulled = false;
    m.castShadow = false;
    blade.add(m);
  }
  model.root.add(blade);
  model.blade = blade;
  model.setBladeColor = c => {
    const col = new THREE.Color(c);
    mats.sheath.color.copy(col).multiplyScalar(1.6);
    mats.halo.color.copy(col).multiplyScalar(1.1);
  };
  model.setBladeColor(color);
  return model;
}

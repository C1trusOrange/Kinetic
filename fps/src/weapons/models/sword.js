/**
 * Ion Blade - a forged sabre that burns along its edge: a dark steel blade with a fuller, ground to a single edge that
 * glows in the wielder's colour (attachBlade / setBladeColor, added per instance because every wielder has their own
 * colour), a pierced brass shell guard, a wire-bound leather grip and a brass pommel nut.
 *
 * Root = the right-hand grip. The blade points up and forward along BLADE_DIR (and a little to the left in the
 * first-person view), the hilt runs through the hand along the same axis.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addArm } from './Arms.js';
import { getMaterials } from './WeaponMaterials.js';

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

/** In-plane axes of the blade: E points from the spine to the cutting edge, F is the flat's normal. */
const E = new THREE.Vector3(0, -0.78, -0.62).addScaledVector(D, -(D.y * -0.78 + D.z * -0.62)).normalize();
const F = new THREE.Vector3().crossVectors(D, E).normalize();
const pt = (k, e = 0, f = 0) => [D.x * k + E.x * e + F.x * f, D.y * k + E.y * e + F.y * f, D.z * k + E.z * e + F.z * f];

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildSword(b, view) {
  const hi = b.hi;
  b.use('body');
  // grip: leather over a swell, bound with brass wire
  b.limb('leatherDark', at(-0.105), at(-0.02), 0.0165, 0.0185, { seg: 12, capFrom: false, capTo: false });
  b.limb('leatherDark', at(-0.02), at(0.075), 0.0185, 0.016, { seg: 12, capFrom: false, capTo: false });
  if (hi) for (let i = 0; i < 9; i++) { const k = -0.095 + i * 0.02; b.limb('brass', at(k), at(k + 0.0022), 0.0189, 0.0189, { seg: 12, capFrom: false, capTo: false }); }
  // pommel and its nut
  b.limb('brass', at(-0.128), at(-0.103), 0.0215, 0.0185, { seg: 14 });
  b.limb('steel', at(-0.138), at(-0.128), 0.009, 0.0125, { seg: 6 });
  // shell guard: a shallow brass cup, and a knuckle bow sweeping back to the pommel on the edge side
  b.limb('brass', at(0.074), at(0.084), 0.026, 0.046, { seg: 18, capTo: false });
  b.limb('brass', at(0.084), at(0.09), 0.046, 0.0475, { seg: 18 });
  b.pipe('brass', [pt(0.082, 0.04), pt(0.05, 0.062), pt(-0.02, 0.066), pt(-0.085, 0.05), pt(-0.12, 0.016)], 0.0042, { steps: 16, seg: 7 });
  // ricasso
  b.beam('steel', at(0.088), at(0.128), { w: 0.013, h: 0.034, up: E.toArray(), bevel: 0.003 });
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

let bladeGeo = null;

/**
 * Blade built from stations along D: a wedge from the thick spine to the edge, clipped to a point, with a slight curve.
 * `steel` = the forged body, `edge` = the hot strip along the cutting edge, `halo` = a soft sheet around that strip.
 */
function bladeGeometry() {
  const N = 14;
  const K0 = BLADE_FROM - 0.005, K1 = BLADE_FROM + BLADE_LEN;
  const st = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const curve = -0.05 * t * t;                                    // sabre curve, toward the spine
    const w = 0.021 * (1 - 0.25 * t) * (t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1);
    st.push({ k: K0 + (K1 - K0) * t, spine: curve - w, edge: curve + w, hot: curve + w * 0.42, th: 0.0046 * (1 - 0.45 * t) });
  }
  const strip = (sec) => {                                          // sec(station) -> closed ring of [e, f] points
    const pos = [];
    for (let i = 0; i < N; i++) {
      const A = sec(st[i]), B = sec(st[i + 1]);
      for (let j = 0; j < A.length; j++) {
        const j2 = (j + 1) % A.length;
        const a = pt(st[i].k, ...A[j]), b = pt(st[i].k, ...A[j2]), c = pt(st[i + 1].k, ...B[j2]), d = pt(st[i + 1].k, ...B[j]);
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const n = pos.length / 3;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => pos[Math.floor(i / 2) * 3 + (i % 2)] * 8), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  };
  const steel = strip(s => [[s.spine, -s.th * 0.7], [s.hot, -s.th], [s.hot, s.th], [s.spine, s.th * 0.7]]);
  const edge = strip(s => [[s.hot, -s.th * 0.96], [s.edge, 0], [s.hot, s.th * 0.96]]);
  const sheet = (r0, r1) => strip(s => [[s.hot - r0, 0], [(s.hot + s.edge) / 2, -r1], [s.edge + r0, 0], [(s.hot + s.edge) / 2, r1]]);
  return { steel, edge, sheath: sheet(0.004, 0.0075), halo: mergeGeometries([sheet(0.017, 0.012), sheet(0.03, 0.02)], false) };
}

/**
 * Add the blade to a sword model instance (its edge has its own materials, so every wielder has their own colour) and the
 * `setBladeColor(color)` method. Body: dark steel; edge: white-hot tint of the colour; sheath + halo: the colour, additive.
 * @param {{root: THREE.Object3D, setBladeColor?: Function}} model a createWeaponModel('sword') result
 * @param {number|string|THREE.Color} [color]
 */
export function attachBlade(model, color = 0x9fe8ff) {
  if (!bladeGeo) bladeGeo = bladeGeometry();
  const additive = o => new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide, ...o,
  });
  const mats = {
    edge: new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }),
    sheath: additive({ opacity: 0.55 }),
    halo: additive({ opacity: 0.09 }),
  };
  const blade = new THREE.Group();
  blade.name = 'blade';
  for (const k of ['steel', 'halo', 'sheath', 'edge']) {
    const m = new THREE.Mesh(bladeGeo[k], k === 'steel' ? getMaterials().steelBlack : mats[k]);
    m.renderOrder = k === 'edge' ? 6 : k === 'steel' ? 0 : 5;
    m.frustumCulled = false;
    m.castShadow = false;
    blade.add(m);
  }
  model.root.add(blade);
  model.blade = blade;
  const white = new THREE.Color(1, 1, 1);
  model.setBladeColor = c => {
    const col = new THREE.Color(c);
    mats.edge.color.copy(col).lerp(white, 0.55).multiplyScalar(2.2);
    mats.sheath.color.copy(col).multiplyScalar(1.5);
    mats.halo.color.copy(col).multiplyScalar(1.1);
  };
  model.setBladeColor(color);
  return model;
}

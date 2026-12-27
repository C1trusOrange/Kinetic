/**
 * Breacher 12 - pump shotgun with a brass receiver, an outside hammer, a turned beech pump, a straight walnut stock and
 * four spare shells in a leather cuff where the player can see them.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.095;
const MAG_Y = 0.062;
const RAKE = 0.30;
const G = gripFrame(RAKE, [-0.03, 0.0]);
const SIGHT_Y = 0.131;

export const SHOTGUN = {
  id: 'shotgun',
  hip: [0.14, -0.19, -0.4],
  adsDistance: 0.17,
  sight: [0, SIGHT_Y, 0.05],
  muzzle: [0, BORE, -0.64],
  ejectPort: [0.024, 0.098, -0.02],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildShotgun(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- brass receiver: humped at the breech, swept to the tang
  const rec = [[-0.115, 0.104], [-0.115, 0.066], [-0.05, 0.046], [0.1, 0.044], [0.168, 0.05], [0.172, 0.112], [0.12, 0.118], [-0.03, 0.12]];
  b.ext('brass', roundPoly(rec, [0.006, 0.006, 0.03, 0.02, 0.008, 0.012, 0.03, 0.05], 4), { width: 0.042, bevel: 0.007, soft: 2, inset: true });
  b.ext('steelDark', roundPoly([[-0.03, 0.104], [-0.03, 0.062], [0.1, 0.058], [0.13, 0.08], [0.1, 0.106]], 0.016, 4), { width: 0.0435, bevel: 0.0012, inset: true });   // lock plates
  b.decal(labelMaterial('sg-name', 'Breacher 12', { w: 256, h: 64, size: 44, color: '#e9cf92', weight: '600 italic', spacing: 1 }), [0.08, 0.02], [-0.02195, 0.083, -0.042]);
  if (hi) {
    screws(b, [[-0.0212, 0.104, -0.14], [-0.0212, 0.06, -0.145], [-0.0218, 0.083, 0.016]], -1, 0.0036, 'steel');
    b.box('steelBlack', [0.003, 0.016, 0.056], [0.0215, 0.1, -0.02], { bevel: 0.001 });
    // outside hammer
    b.ext('steelBlack', roundPoly([[-0.06, 0.106], [-0.08, 0.1], [-0.088, 0.112], [-0.104, 0.117], [-0.101, 0.1225], [-0.082, 0.1215], [-0.07, 0.116]], 0.004, 2), { width: 0.0085, cx: 0, bevel: 0.0018 });
  }

  // ---------------------------------------------------------- barrel with a flared mouth, magazine tube, brass hanger
  b.cyl('steelBlack', { r: 0.0142, len: 0.45, pos: [0, BORE, -0.38], seg: 16 });
  b.lathe('steelBlack', [[0.0142, 0], [0.0148, 0.012], [0.0205, 0.036], [0.0215, 0.04], [0.0185, 0.0405], [0.012, 0.02]], { seg: 18, axis: 'z', pos: [0, BORE, -0.6] });
  b.torus('brass', 0.0205, 0.0022, [0, BORE, -0.638], { ts: 5, rs: 20 });
  b.cyl('void', { r: 0.0125, len: 0.001, pos: [0, BORE, -0.6215], seg: 12 });
  b.box('steelBlack', [0.0075, 0.007, 0.42], [0, BORE + 0.0165, -0.38], { bevel: 0.0012 });
  b.cyl('steel', { r: 0.0118, len: 0.36, pos: [0, MAG_Y, -0.34], seg: 14 });
  b.lathe('brass', [[0.0135, 0], [0.0155, 0.004], [0.0155, 0.02], [0.009, 0.026], [0, 0.027]], { seg: 14, axis: 'z', pos: [0, MAG_Y, -0.508] });
  b.box('brass', [0.012, 0.03, 0.016], [0, (BORE + MAG_Y) / 2, -0.47], { bevel: 0.004 });
  // bead on a ramp, ghost ring behind
  b.ext('steelBlack', [[0.575, 0.112], [0.61, 0.112], [0.604, 0.126], [0.598, 0.126]], { width: 0.005, bevel: 0.0008 });
  b.sphere('glowAmber', 0.0034, [0, SIGHT_Y - 0.0025, -0.6], { ws: 8, hs: 6 });
  b.torus('brass', 0.0085, 0.0017, [0, SIGHT_Y, 0.05], { ts: 5, rs: 18 });
  b.cyl('brass', { r: 0.003, len: 0.008, axis: 'y', pos: [0, 0.1185, 0.05], seg: 8 });

  // ---------------------------------------------------------- walnut stock (leather wrist wrap, shell cuff, brass butt)
  const stock = [[-0.095, 0.107], [-0.2, 0.1], [-0.355, 0.098], [-0.362, 0.0], [-0.28, 0.022], [-0.17, 0.058], [-0.095, 0.063]];
  b.ext('wood', roundPoly(stock, [0.003, 0.05, 0.01, 0.012, 0.05, 0.05, 0.003], 3), { width: 0.04, bevel: 0.0085, soft: 2, inset: true });
  b.ext('brass', roundPoly([[-0.353, 0.1], [-0.364, 0.101], [-0.371, -0.002], [-0.36, -0.002]], 0.003, 2), { width: 0.043, bevel: 0.0025, inset: true });
  b.ext('leather', roundPoly([[-0.182, 0.103], [-0.296, 0.1], [-0.296, 0.014], [-0.182, 0.052]], 0.006, 1), { width: 0.0435, bevel: 0.0035, inset: true });
  for (let i = 0; i < 4; i++) {
    const z = 0.2 + i * 0.0265;
    b.cyl('paintRed', { r: 0.0098, len: 0.044, axis: 'y', pos: [-0.0275, 0.078, z], seg: 12 });
    b.cyl('brass', { r: 0.0104, len: 0.011, axis: 'y', pos: [-0.0275, 0.052, z], seg: 12 });
    if (hi) b.box('leatherDark', [0.0125, 0.012, 0.0268], [-0.0285, 0.078, z], { bevel: 0.003 });
  }

  // ---------------------------------------------------------- grip, trigger
  pistolGrip(b, G, { t0: -0.055, t1: 0.076, halfDepth: 0.0215, width: 0.035, mat: 'wood', cap: 'brass' });
  triggerGuard(b, 0.008, 0.062, 0.048, 0.014, 'brass');
  trigger(b, 0.047, -0.034, 'steel');

  // ---------------------------------------------------------- turned beech pump
  b.part('pump', [0, MAG_Y, -0.27], null);
  b.lathe('ply', [[0.012, 0.0], [0.0262, 0.004], [0.0262, 0.022], [0.0225, 0.028], [0.0262, 0.034], [0.0262, 0.056], [0.0225, 0.062], [0.0262, 0.068], [0.0262, 0.09],
    [0.0225, 0.096], [0.0262, 0.102], [0.0262, 0.144], [0.012, 0.15]], { seg: 12, axis: 'z', pos: [0, MAG_Y, -0.195] });
  b.cyl('brass', { r: 0.021, len: 0.007, pos: [0, MAG_Y, -0.1935], seg: 16 });
  b.cyl('brass', { r: 0.021, len: 0.007, pos: [0, MAG_Y, -0.3475], seg: 16 });
  for (const sx of [-1, 1]) b.box('steelDark', [0.004, 0.008, 0.09], [sx * 0.0165, MAG_Y + 0.006, -0.15], { bevel: 0.001 });
  b.use('body');

  b.marker('muzzle', SHOTGUN.muzzle).marker('sight', SHOTGUN.sight).marker('ejectPort', SHOTGUN.ejectPort);
  if (view) addShotgunArms(b);
}

function addShotgunArms(b) {
  addArm(b, {
    side: 'right', origin: [0, -0.03, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.02, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.34, -0.32, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.0295, -0.0315], bend: [0.008, 0, 0] } },
  });
  addArm(b, {
    side: 'left', origin: [0, MAG_Y, -0.268], u: [1, 0, 0], v: [0, 1, 0], t: [0, 0, 1], hu: 0.027, hv: 0.026, rr: 0.011, dir: 1,
    startUV: [0.01, -0.04], palmLen: 0.07,
    thumb: [[-0.028, -0.014, -0.02], [-0.034, 0.006, -0.058], [-0.034, 0.02, -0.096]], thumbUp: [-1, 0.3, 0],
    elbow: [-0.52, -0.24, 0.42], armUp: [-0.5, 1, 0],
  });
}

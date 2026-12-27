/**
 * "Viper .50" - hand cannon. A heavy octagonal barrel over an exposed recoil spring, a round bolt that shoots out of the
 * back of the receiver on every shot (part `slide`), knurled cocking ears, and a carved walnut grip with a flared heel.
 */
import { roundPoly, ngon } from './ModelKit.js';
import { addArm } from './Arms.js';
import { labelMaterial } from './WeaponMaterials.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, screws } from './parts.js';

const RAKE = 0.2477; // grip rake (14.2 deg)
const S = Math.sin(RAKE), C = Math.cos(RAKE);
const GRIP_T = [0, -C, S];   // down the grip (towards the heel)
const GRIP_V = [0, S, C];    // out of the back strap
const AX = [0, -0.04, 0.0015]; // grip axis point at palm height
const G = gripFrame(RAKE, [AX[1], AX[2]]);

const BORE = 0.05;
const SIGHT_Y = 0.0775;        // the sight line: dot centres
const REAR_Z = 0.03;
const FRONT_Z = -0.196;

export const PISTOL = {
  id: 'pistol',
  hip: [0.095, -0.1, -0.29],
  // Aim point = the bead on the front blade; the eye sits ~0.2 m behind the rear notch at ADS.
  adsDistance: 0.433,
  sight: [0, SIGHT_Y, FRONT_Z + 0.004],
  muzzle: [0, BORE, -0.215],
  ejectPort: [0.016, 0.062, -0.012],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildPistol(b, view) {
  const hi = b.hi;
  b.use('body');

  // ------------------------------------------------ frame: one nickel casting from the spring cradle to the backstrap
  const frame = [[0.158, 0.026], [0.158, 0.012], [0.075, 0.002], [0.02, -0.004], [-0.012, -0.012], [-0.05, 0.02], [-0.052, 0.036], [0.02, 0.036]];
  b.ext('steel', roundPoly(frame, [0.006, 0.007, 0.02, 0.01, 0.006, 0.012, 0.005, 0], 2), { width: 0.026, bevel: 0.004, soft: 2, inset: true });
  // receiver ring that the barrel screws into, open at the back for the bolt
  b.cyl('steel', { r: 0.0215, len: 0.05, pos: [0, BORE, -0.045], seg: 18, exact: true });
  b.cyl('brass', { r: 0.0222, len: 0.006, pos: [0, BORE, -0.069], seg: 18 });
  pistolGrip(b, G, { t0: -0.052, t1: 0.066, halfDepth: 0.0215, width: 0.032, mat: 'wood', cap: 'steelBlack' });
  if (hi) {
    b.decal(labelMaterial('pistol-name', 'Viper .50', { w: 256, h: 64, size: 44, color: '#2a2622', weight: '700 italic', spacing: 1 }), [0.046, 0.0115], [-0.0133, 0.0155, -0.05]);
    screws(b, [[-0.013, 0.02, -0.12], [-0.013, 0.014, 0.018]], -1, 0.0028);
  }

  // ------------------------------------------------ octagonal barrel, sight rib, crowned muzzle
  b.ext('steelBlack', ngon(8, 0.0172).map(p => [p[0], p[1] + BORE]), { axis: 'z', z0: -0.21, z1: -0.066, bevel: 0.001 });
  b.lathe('brass', [[0.0085, 0.006], [0.0165, 0.004], [0.0192, 0], [0.0192, -0.012], [0.0165, -0.015]], { seg: 18, axis: 'z', pos: [0, BORE, -0.206] });
  b.cyl('void', { r: 0.0088, len: 0.001, pos: [0, BORE, -0.2125], seg: 14 });
  b.box('steelBlack', [0.0055, 0.006, 0.135], [0, BORE + 0.018, -0.136], { bevel: 0.0008 });
  // exposed recoil spring on its guide rod, in the cradle under the barrel
  b.cyl('steel', { r: 0.0032, len: 0.09, pos: [0, 0.0265, -0.118], seg: 8 });
  b.spring('brass', { y: 0.0265, z0: -0.158, z1: -0.074, r: 0.0065, wire: 0.0015, turns: 8 });
  b.cyl('steel', { r: 0.0088, len: 0.008, pos: [0, 0.0265, -0.161], seg: 12 });
  // front blade with a brass bead
  b.ext('steelBlack', [[0.187, 0.068], [0.205, 0.068], [0.2, SIGHT_Y + 0.0024], [0.194, SIGHT_Y + 0.0024]], { width: 0.0024, bevel: 0.0004 });
  b.sphere('glowAmber', 0.0013, [0, SIGHT_Y, FRONT_Z + 0.003], { ws: 8, hs: 6 });
  // rear notch on the receiver ring
  b.cube('steelBlack', [0.018, 0.005, 0.006], [0, 0.0715, -0.028]);
  for (const x of [-0.0048, 0.0048]) b.cube('steelBlack', [0.0048, 0.0076, 0.005], [x, SIGHT_Y - 0.0018, -0.028]);
  if (hi) for (const x of [-0.0044, 0.0044]) b.sphere('glowAmber', 0.0009, [x, SIGHT_Y, -0.0254], { ws: 6, hs: 4 });

  // ------------------------------------------------ bolt (kicks back out of the receiver)
  b.part('slide', [0, BORE, 0.0], null);
  b.cyl('steelDark', { r: 0.0168, len: 0.09, pos: [0, BORE, 0.012], seg: 16, exact: true });
  b.lathe('steel', [[0.0168, 0.0], [0.019, -0.002], [0.019, -0.012], [0.013, -0.018], [0.0126, -0.0165], [0, -0.0165]], { seg: 16, exact: true, axis: 'z', pos: [0, BORE, 0.05] });
  if (hi) for (let i = 0; i < 4; i++) b.cyl('steelBlack', { r: 0.0172, len: 0.0022, pos: [0, BORE, 0.012 + i * 0.008], seg: 16 });
  b.cyl('brass', { r: 0.005, len: 0.003, pos: [0, BORE, 0.067], seg: 10, exact: true });                 // firing pin
  // knurled cocking ears
  for (const sx of [-1, 1]) {
    b.cyl('brass', { r: 0.0108, len: 0.008, axis: 'x', pos: [sx * 0.022, BORE + 0.002, 0.05], seg: 14, exact: true });
    b.cyl('steel', { r: 0.006, len: 0.0095, axis: 'x', pos: [sx * 0.022, BORE + 0.002, 0.05], seg: 10 });
  }
  b.use('body');

  // ------------------------------------------------ trigger, magazine
  triggerGuard(b, 0.022, 0.072, 0.0, -0.032, 'steel', 0.003);
  trigger(b, 0.0, -0.05);
  const mc = G.at(0.004);
  b.part('mag', mc, null);
  b.box('steelDark', [0.021, 0.118, 0.03], mc, { bevel: 0.004, rot: [-RAKE, 0, 0] });
  b.box('brass', [0.027, 0.008, 0.044], G.at(0.0755), { bevel: 0.003, rot: [-RAKE, 0, 0] });
  if (hi) for (let i = 0; i < 4; i++) b.cyl('brass', { r: 0.0042, len: 0.0225, axis: 'x', pos: G.at(-0.03 + i * 0.018, 0, 0.004), seg: 8 });
  b.use('body');

  b.marker('muzzle', PISTOL.muzzle).marker('sight', PISTOL.sight).marker('ejectPort', PISTOL.ejectPort);
  if (view) addPistolArms(b);
}

function addPistolArms(b) {
  const common = { v: GRIP_V, t: GRIP_T, hu: 0.018, hv: 0.0232, rr: 0.006, dir: -1, s0: -0.016, spacing: 0.0185 };
  addArm(b, {
    ...common, side: 'right', origin: AX, u: [1, 0, 0], palmLen: 0.078,
    thumb: [[0.012, 0.026, -0.040], [-0.022, 0.002, -0.064], [-0.0235, -0.038, -0.066]], thumbUp: [0, 1, 0.1],
    elbow: [0.14, -0.30, 0.50],
    fingerOverride: { 0: { target: [0.006, -0.012, -0.0465], bend: [0.011, 0, -0.002] } },
    armUp: [0.3, 1, 0],
  });
  addArm(b, {
    ...common, side: 'left', origin: [0, AX[1] - 0.0, AX[2]], u: [-1, 0, 0], tShift: 0.026, off: 0.0262, palmLen: 0.07, palmOff: 0.0188,
    thumb: [[0.014, 0.022, -0.022], [0.022, -0.006, -0.040], [0.0245, -0.048, -0.042]], thumbUp: [0, 1, 0.1],
    elbow: [-0.13, -0.28, 0.48],
    armUp: [-0.3, 1, 0],
  });
}

/**
 * P-9 "Hornet" - pocket automatic with a burst cam. A mustard enamel slide shaped like a bar of soap, a fat nickel
 * muzzle nut, a cream frame, bakelite grips and a finger-hook magazine.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { labelMaterial } from './WeaponMaterials.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, screws } from './parts.js';

const RAKE = 0.2477; // grip rake, same as the Viper so the hands sit the same way
const S = Math.sin(RAKE), C = Math.cos(RAKE);
const GRIP_T = [0, -C, S];
const GRIP_V = [0, S, C];
const AX = [0, -0.04, 0.0015];
const G = gripFrame(RAKE, [AX[1], AX[2]]);

const BORE = 0.048;
const SIGHT_Y = 0.0735;
const FRONT_Z = -0.1;

export const GLOCK = {
  id: 'glock',
  hip: [0.095, -0.1, -0.3],
  adsDistance: 0.35,
  sight: [0, SIGHT_Y, FRONT_Z + 0.003],
  muzzle: [0, BORE, -0.142],
  ejectPort: [0.013, 0.058, -0.012],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildGlock(b, view) {
  const hi = b.hi;
  b.use('body');

  // ------------------------------------------------ frame (cream enamel) and bakelite grips
  const frame = [[0.112, 0.03], [0.106, 0.012], [0.07, 0.004], [0.02, -0.002], [-0.014, -0.012], [-0.048, 0.018], [-0.056, 0.032]];
  b.ext('paintWhite', roundPoly(frame, [0.006, 0.012, 0.01, 0.01, 0.006, 0.012, 0.004], 3), { width: 0.026, bevel: 0.005, soft: 2, inset: true });
  pistolGrip(b, G, { t0: -0.05, t1: 0.062, halfDepth: 0.021, width: 0.03, mat: 'bakelite', cap: 'steel', medal: 'steel' });
  if (hi) screws(b, [[-0.0132, 0.018, -0.088]], -1, 0.003, 'steel');

  // ------------------------------------------------ slide (one rounded pressing) with finger scallops
  b.part('slide', [0, 0.05, -0.02], null);
  const slide = [[-0.062, 0.03], [-0.062, 0.069], [0.116, 0.069], [0.126, 0.03]];
  b.ext('paintYellow', roundPoly(slide, [0.006, 0.017, 0.019, 0.006], 4), { width: 0.029, bevel: 0.0075, soft: 2, inset: true });
  b.box('steelBlack', [0.0296, 0.003, 0.17], [0, 0.0325, -0.031], { bevel: 0.0008 });               // shadow line over the frame
  for (let i = 0; i < 4; i++) b.cyl('steelBlack', { r: 0.0034, len: 0.0294, axis: 'x', pos: [0, 0.05, 0.044 - i * 0.0095], seg: 10, exact: true });
  if (hi) {
    b.box('steelDark', [0.0135, 0.013, 0.034], [0.0085, 0.0605, -0.014], { bevel: 0.003 });          // open breech
    b.decal(labelMaterial('glock-name', 'Hornet', { w: 192, h: 64, size: 50, color: '#3a2413', weight: '700 italic', spacing: 1 }), [0.036, 0.012], [-0.0147, 0.05, -0.07]);
  }
  // burst cam on the rear plate: a little brass pointer on a nickel dial
  b.cyl('steel', { r: 0.0098, len: 0.004, pos: [0, 0.05, 0.0628], seg: 18, exact: true });
  b.cube('paintRed', [0.0022, 0.0085, 0.0016], [0.0012, 0.053, 0.0654], { rot: [0, 0, -0.4] });
  // sights: channel rear, bead front
  for (const x of [-0.0046, 0.0046]) b.cube('steelBlack', [0.0046, 0.0068, 0.006], [x, SIGHT_Y - 0.0014, 0.042]);
  b.cube('steelBlack', [0.0024, 0.0085, 0.006], [0, SIGHT_Y - 0.0025, FRONT_Z]);
  b.sphere('glowAmber', 0.0012, [0, SIGHT_Y, FRONT_Z + 0.003], { ws: 8, hs: 6 });
  b.use('body');

  // ------------------------------------------------ fixed barrel and muzzle nut
  b.lathe('steel', [[0.006, 0.022], [0.0115, 0.021], [0.0135, 0.017], [0.0135, 0.007], [0.0112, 0.004], [0.0112, 0]], { seg: 16, exact: true, axis: 'z', pos: [0, BORE, -0.12] });
  b.cyl('void', { r: 0.0062, len: 0.001, pos: [0, BORE, -0.1418], seg: 12 });

  // ------------------------------------------------ trigger, extended magazine with a finger hook
  triggerGuard(b, 0.02, 0.07, 0.002, -0.03, 'steel', 0.0028);
  trigger(b, 0.002, -0.048, 'paintRed', 0.026);
  const mc = G.at(0.008);
  b.part('mag', mc, null);
  b.box('steel', [0.02, 0.128, 0.029], mc, { bevel: 0.005, rot: [-RAKE, 0, 0] });
  b.pipe('steel', [G.at(0.074, 0, 0.016), G.at(0.079, 0, -0.004), G.at(0.078, 0, -0.026), G.at(0.066, 0, -0.033)], 0.0042, { steps: 9 });
  b.use('body');

  b.marker('muzzle', GLOCK.muzzle).marker('sight', GLOCK.sight).marker('ejectPort', GLOCK.ejectPort);
  if (view) addGlockArms(b);
}

function addGlockArms(b) {
  const common = { v: GRIP_V, t: GRIP_T, hu: 0.016, hv: 0.0232, rr: 0.006, dir: -1, s0: -0.016, spacing: 0.0185 };
  addArm(b, {
    ...common, side: 'right', origin: AX, u: [1, 0, 0], palmLen: 0.078,
    thumb: [[0.012, 0.026, -0.040], [-0.02, 0.002, -0.062], [-0.0215, -0.038, -0.064]], thumbUp: [0, 1, 0.1],
    elbow: [0.14, -0.30, 0.50],
    fingerOverride: { 0: { target: [0.006, -0.011, -0.0455], bend: [0.011, 0, -0.002] } },
    armUp: [0.3, 1, 0],
  });
  addArm(b, {
    ...common, side: 'left', origin: [0, AX[1], AX[2]], u: [-1, 0, 0], tShift: 0.026, off: 0.0262, palmLen: 0.07, palmOff: 0.0188,
    thumb: [[0.014, 0.022, -0.022], [0.02, -0.006, -0.040], [0.0225, -0.048, -0.042]], thumbUp: [0, 1, 0.1],
    elbow: [-0.13, -0.28, 0.48],
    armUp: [-0.3, 1, 0],
  });
}

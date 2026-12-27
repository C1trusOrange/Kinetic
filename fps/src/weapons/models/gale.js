/**
 * Gale - a wind instrument for hurting people: a spun brass horn, a sky-blue drum shell with nickel tension lugs and
 * a leather bellows at the back that is squeezed on every blast.
 * Animated parts (view model): `slide` (bellows end), `ring0..ring2` (lamps round the horn, lit progressively by
 * WeaponSystem), `rotor` (whirling vane in the throat), `dial` (pressure needle), `trigger`, `mag`.
 */
import { addArm } from './Arms.js';
import { roundPoly } from './ModelKit.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const AX = 0.09;               // bore axis height
const BODY_R = 0.058;
const RAKE = 0.3;
const G = gripFrame(RAKE, [-0.02, 0.0]);
const FUN_Z = -0.235;          // horn throat z (the horn grows toward -Z)
const BAR_Z = -0.285;          // forward handle bar
const BAR_Y = 0.0;

export const GALE = {
  id: 'gale',
  hip: [0.16, -0.215, -0.46],
  // Aim point = the bead on the front post, on the sight line y = 0.2 (level with the rear fork)
  adsDistance: 0.365,
  sight: [0, 0.2, -0.225],
  muzzle: [0, AX, -0.5],
  ejectPort: null,
};

/** Horn profile: [radius, distance from the throat]. A long throat and a late, wide flare. */
const HORN = [[0.032, 0], [0.036, 0.08], [0.045, 0.145], [0.058, 0.19], [0.077, 0.226], [0.1, 0.252]];
function hornR(a) {
  for (let i = 1; i < HORN.length; i++) {
    if (a <= HORN[i][1]) {
      const [r0, a0] = HORN[i - 1], [r1, a1] = HORN[i];
      return r0 + (r1 - r0) * (a - a0) / (a1 - a0);
    }
  }
  return HORN[HORN.length - 1][0];
}

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildGale(b, view) {
  const hi = b.hi;
  const SEG = hi ? 16 : 8;
  b.use('body');

  // ---------------------------------------------------------- drum shell: enamel, nickel hoops, tension lugs
  b.cyl('paintSky', { r: BODY_R, len: 0.2, pos: [0, AX, -0.1], seg: SEG, cap: false });
  for (const z of [0.0, -0.2]) {
    b.lathe('steel', [[BODY_R - 0.001, -0.009], [BODY_R + 0.006, 0], [BODY_R - 0.001, 0.009]], { seg: SEG, axis: 'z', pos: [0, AX, z] });
  }
  for (let i = 0; i < (hi ? 5 : 3); i++) {
    const a = i / (hi ? 5 : 3) * Math.PI * 2 + 0.52, c = Math.cos(a) * (BODY_R + 0.0045), s = Math.sin(a) * (BODY_R + 0.0045);
    b.limb('steel', [c, AX + s, -0.004], [c, AX + s, -0.196], 0.0022, 0.0022, { seg: 5 });
    if (hi) b.cube('steel', [0.011, 0.011, 0.034], [c, AX + s, -0.1], { rot: [0, 0, a] });
  }
  b.decal(labelMaterial('gale-name', 'Gale', { w: 192, h: 112, size: 96, color: '#f6ecd2', weight: '800 italic', spacing: 1, opacity: 0.98 }), [0.066, 0.0385], [-BODY_R - 0.0008, AX, -0.1], { face: 'left' });
  b.lathe('brass', [[BODY_R, 0], [0.047, 0.013], [0.032, 0.03]], { seg: SEG, axis: 'z', pos: [0, AX, -0.208] });

  // ---------------------------------------------------------- horn: outside, rolled lip, inside
  b.lathe('brass', HORN, { seg: SEG, axis: 'z', pos: [0, AX, FUN_Z] });
  b.torus('brass', 0.1, 0.0034, [0, AX, FUN_Z - 0.252], { ts: 3, rs: SEG });
  b.lathe('copper', HORN.map(([r, a]) => [r - 0.0022, a - 0.001]), { inner: true, seg: SEG, axis: 'z', pos: [0, AX, FUN_Z] });
  b.cyl('void', { r: 0.03, len: 0.001, pos: [0, AX, FUN_Z - 0.006], seg: 12 });
  // three lamp hoops on the outside of the horn (parts ring0..ring2: lit progressively while firing)
  [0.045, 0.1, 0.152].forEach((a, i) => {
    b.part('ring' + i, [0, AX, FUN_Z - a], null);
    if (hi || i === 1) b.torus('glowAmber', hornR(a) + 0.0014, 0.0017, [0, AX, FUN_Z - a], { ts: 3, rs: 12 });
  });
  b.use('body');
  // whirling vane in the throat (part rotor, spins around the bore)
  if (hi) {
    b.part('rotor', [0, AX, FUN_Z - 0.03], null);
    for (let k = 0; k < 4; k++) b.box('steel', [0.029, 0.011, 0.0014], [Math.cos(k * Math.PI / 2) * 0.0155, AX + Math.sin(k * Math.PI / 2) * 0.0155, FUN_Z - 0.03], { bevel: 0, rot: [0.6, 0, k * Math.PI / 2, 'ZXY'] });
    b.sphere('steel', 0.006, [0, AX, FUN_Z - 0.034], { ws: 6, hs: 3 });
    b.use('body');
  }

  // ---------------------------------------------------------- leather bellows (slide) with a wooden end board
  const pleats = [];
  const N = hi ? 4 : 2;
  for (let i = 0; i < N; i++) pleats.push([0.054, -0.004 - i * 0.1 / N], [0.041, -0.004 - (i + 0.5) * 0.1 / N]);
  pleats.push([0.054, -0.106]);
  b.part('slide', [0, AX, 0.06], null);
  b.lathe('leather', pleats, { seg: hi ? 12 : 7, axis: 'z', pos: [0, AX, 0.004] });
  b.cyl('wood', { r: 0.057, len: 0.012, pos: [0, AX, 0.116], seg: hi ? 22 : 8, exact: true });
  b.cyl('brass', { r: 0.02, len: 0.004, pos: [0, AX, 0.1235], seg: 14, exact: true });
  b.sphere('brass', 0.0085, [0, AX, 0.129], { ws: 7, hs: 4 });
  b.use('body');
  // shoulder hoop running round the bellows
  for (const sx of [-1, 1]) b.pipe('steel', [[sx * 0.05, 0.05, -0.002], [sx * 0.063, 0.045, 0.06], [sx * 0.058, 0.05, 0.14], [sx * 0.03, 0.06, 0.182], [0, 0.064, 0.19]], 0.0048, { steps: 12, seg: 5 });
  b.box('leatherDark', [0.05, 0.062, 0.02], [0, 0.064, 0.196], { bevel: 0.008 });

  // ---------------------------------------------------------- pressure dial (top)
  b.cyl('brass', { r: 0.024, len: 0.014, axis: 'y', pos: [0, AX + BODY_R + 0.006, -0.035], seg: hi ? 20 : 10 });
  b.cyl('porcelain', { r: 0.0205, len: 0.002, axis: 'y', pos: [0, AX + BODY_R + 0.0135, -0.035], seg: hi ? 20 : 10 });
  for (let i = 0; hi && i < 5; i++) {
    const a = -1.2 + i * 0.6;
    b.cube(i < 2 ? 'paintRed' : 'steelBlack', [0.0018, 0.0008, 0.005], [Math.sin(a) * 0.0165, AX + BODY_R + 0.0148, -0.035 - Math.cos(a) * 0.0165], { rot: [0, -a, 0] });
  }
  b.part('dial', [0, AX + BODY_R + 0.0155, -0.035], null);
  b.box('paintRed', [0.0022, 0.0012, 0.018], [0, AX + BODY_R + 0.0155, -0.043], { bevel: 0 });
  b.use('body');

  // ---------------------------------------------------------- sights: a brass fork behind, a post with a bead in front
  b.cyl('brass', { r: 0.003, len: 0.032, axis: 'y', pos: [0, 0.166, -0.075], seg: 8 });
  b.pipe('brass', [[-0.0115, 0.202, -0.075], [-0.0105, 0.19, -0.075], [0, 0.182, -0.075], [0.0105, 0.19, -0.075], [0.0115, 0.202, -0.075]], 0.0018, { steps: 10, seg: 4 });
  b.cyl('brass', { r: 0.0042, r2: 0.0016, len: 0.066, axis: 'y', pos: [0, 0.166, -0.225], seg: 10 });
  b.cyl('brass', { r: 0.012, len: 0.06, axis: 'y', pos: [0, 0.122, -0.225], seg: 12 });
  b.sphere('glowAmber', 0.0026, [0, 0.2, -0.225], { ws: 8, hs: 6 });

  // ---------------------------------------------------------- grip housing, grip, trigger
  b.ext('steel', roundPoly([[-0.05, 0.052], [0.085, 0.052], [0.07, 0.03], [-0.045, 0.026]], [0, 0, 0.012, 0.012], 2), { width: 0.038, bevel: 0.005, inset: true });
  pistolGrip(b, G, { t0: -0.055, t1: 0.074, halfDepth: 0.0215, width: 0.035, mat: 'wood', cap: 'brass' });
  triggerGuard(b, 0.014, 0.066, 0.034, 0.004, 'steel');
  trigger(b, 0.034, -0.038);
  if (hi) screws(b, [[-0.019, 0.04, -0.055]], -1, 0.0036);

  // ---------------------------------------------------------- forward handle bar (left hand wraps across X)
  b.pipe('steel', [[0, 0.055, -0.225], [0, 0.03, -0.25], [0, 0.008, -0.275], [0, BAR_Y, BAR_Z]], 0.0068, { steps: 8, seg: 8 });
  b.lathe('wood', [[0.0125, -0.066], [0.0175, -0.05], [0.0155, 0], [0.0175, 0.05], [0.0125, 0.066]], { seg: 9, axis: 'x', pos: [0, BAR_Y, BAR_Z] });
  for (const sx of [-1, 1]) b.sphere('brass', 0.0125, [sx * 0.068, BAR_Y, BAR_Z], { ws: 7, hs: 4 });

  // ---------------------------------------------------------- compressed-air flask (drops out on reload)
  b.part('mag', [0, 0.02, -0.11], null);
  b.lathe('steel', [[0, -0.108], [0.0205, -0.098], [0.025, -0.078], [0.025, -0.012], [0.01, 0.012], [0.01, 0.028]], { seg: hi ? 18 : 8, axis: 'y', pos: [0, 0.012, -0.11] });
  b.cyl('paintSky', { r: 0.0256, len: 0.026, axis: 'y', pos: [0, -0.034, -0.11], seg: hi ? 11 : 8, cap: false });
  b.use('body');

  b.marker('muzzle', GALE.muzzle).marker('sight', GALE.sight);
  if (view) addGaleArms(b);
}

function addGaleArms(b) {
  addArm(b, {
    side: 'right', origin: [0, -0.024, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.02, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.32, -0.34, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.022, -0.0335], bend: [0.008, 0, 0] } },
  });
  // left hand: overhand grip on the horizontal bar (pole runs along -X, cross-section in the (Y, Z) plane)
  addArm(b, {
    side: 'left', origin: [-0.02, BAR_Y, BAR_Z], u: [0, 1, 0], v: [0, 0, 1], t: [-1, 0, 0], hu: 0.0165, hv: 0.0165, rr: 0.0165, dir: -1, s0: 0.0, palmLen: 0.07,
    thumb: [[0.0, 0.026, 0.0], [0.0, 0.03, -0.03], [0.0, 0.018, -0.05]], thumbUp: [0, 1, 0],
    elbow: [-0.5, -0.24, 0.42], armUp: [-0.4, 1, 0],
  });
}

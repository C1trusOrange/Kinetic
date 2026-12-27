/**
 * VX-3 Slipstream - blower gun. A cream teardrop housing like a hand-held blower, a ducted fan at the back that spins up
 * with every shot (part `wheel`), louvred intakes, a nickel nozzle, a bent-wire stock and a straight stick magazine.
 * Six amber lamps on the left flank (view model: parts gauge0..gauge5, unique `glowGauge` material) show the momentum
 * that feeds the weapon's damage bonus.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, lensSight, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.074;
const RAKE = 0.35;
const G = gripFrame(RAKE, [-0.036, 0.0]);
const SIGHT_Y = 0.143;
const FORE_Z = -0.215;     // fore-grip centre
const SEGMENTS = 6;
const HULL = 0.041;        // housing radius at its widest

export const SMG = {
  id: 'smg',
  hip: [0.15, -0.18, -0.38],
  adsDistance: 0.17,
  sight: [0, SIGHT_Y, -0.05],
  muzzle: [0, BORE, -0.40],
  ejectPort: [0.036, 0.09, -0.03],
  /** ducted fan: spun about Z by every shot (WeaponSystem) */
  wheel: { axis: 'z', kick: 18, drag: 1.4, idle: 2.5 },
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildSmg(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- teardrop housing (profile runs rear -> front)
  b.lathe('paintWhite', [[0.034, -0.118], [0.0395, -0.108], [HULL, -0.08], [HULL, 0.02], [0.0385, 0.09], [0.031, 0.158], [0.0195, 0.24]], { seg: 20, axis: 'z', pos: [0, BORE, 0] });
  b.lathe('paintCyan', [[HULL + 0.0004, -0.034], [HULL + 0.0018, -0.032], [HULL + 0.0018, -0.012], [HULL + 0.0004, -0.01]], { seg: 20, axis: 'z', pos: [0, BORE, -0.03] });
  b.decal(labelMaterial('smg-name', 'Slipstream', { w: 256, h: 64, size: 46, color: '#11716f', weight: '700 italic', spacing: 1 }), [0.075, 0.0188], [-HULL - 0.0009, BORE - 0.006, 0.043]);
  if (hi) for (let i = 0; i < 4; i++) {                                                          // intake louvres, right flank
    b.box('steelBlack', [0.004, 0.034, 0.0055], [HULL - 0.0012, BORE, 0.07 - i * 0.012], { bevel: 0.0014, rot: [0.5, 0, 0] });
  }
  // ---------------------------------------------------------- nozzle
  b.lathe('steel', [[0.0195, 0], [0.0225, 0.003], [0.0225, 0.013], [0.0165, 0.02], [0.0145, 0.06], [0.0145, 0.115], [0.0205, 0.158], [0.0185, 0.161], [0.0125, 0.13]], { seg: 12, axis: 'z', pos: [0, BORE, -0.238] });
  b.cyl('void', { r: 0.013, len: 0.001, pos: [0, BORE, -0.3725], seg: 12 });
  if (hi) for (let i = 0; i < 3; i++) b.cyl('steelDark', { r: 0.0162, len: 0.004, pos: [0, BORE, -0.305 - i * 0.013], seg: 9, cap: false });

  // ---------------------------------------------------------- ducted fan at the back
  b.torus('steel', 0.0355, 0.0042, [0, BORE, 0.119], { ts: 5, rs: 20 });
  b.cyl('void', { r: 0.033, len: 0.002, pos: [0, BORE, 0.104], seg: 18 });
  b.part('wheel', [0, BORE, 0.113], null);
  for (let i = 0; i < (hi ? 7 : 4); i++) {
    const a = i / (hi ? 7 : 4) * Math.PI * 2;
    b.box('paintCyan', [0.012, 0.026, 0.0016], [Math.sin(a) * 0.019, BORE + Math.cos(a) * 0.019, 0.113], { bevel: 0, rot: [0, 0.5, -a, 'ZYX'] });
  }
  b.lathe('steel', [[0.0085, 0], [0.0085, -0.004], [0.005, -0.009], [0, -0.0105]], { seg: 12, axis: 'z', pos: [0, BORE, 0.111] });
  b.use('body');
  if (hi) for (let i = 0; i < 2; i++) b.torus('steel', 0.0145 + i * 0.011, 0.001, [0, BORE, 0.1225], { ts: 3, rs: 14 });   // guard
  for (const a of [0.52, 2.62, 4.71]) b.limb('steel', [0, BORE, 0.1225], [Math.cos(a) * 0.035, BORE + Math.sin(a) * 0.035, 0.1225], 0.0013, 0.0013, { seg: 4 });

  // ---------------------------------------------------------- top strip and the charging knob on the left flank (part 'slide': kicks back on every shot)
  b.box('steelBlack', [0.018, 0.008, 0.17], [0, BORE + HULL + 0.001, -0.02], { bevel: 0.002 });
  b.part('slide', [0, 0.12, 0.03], null);
  b.cyl('steel', { r: 0.0042, len: 0.024, axis: 'x', pos: [-0.046, BORE + 0.014, 0.012], seg: 8 });
  b.sphere('bakelite', 0.0095, [-0.061, BORE + 0.014, 0.012], { ws: 10, hs: 6 });
  b.use('body');

  // ---------------------------------------------------------- turned bakelite fore-grip (left hand)
  b.box('steel', [0.03, 0.03, 0.044], [0, 0.043, FORE_Z], { bevel: 0.006 });
  b.lathe('bakelite', [[0.013, 0.036], [0.0205, 0.028], [0.0175, 0.0], [0.0185, -0.03], [0.022, -0.074], [0.017, -0.088], [0, -0.09]], { seg: 10, axis: 'y', pos: [0, -0.004, FORE_Z] });

  // ---------------------------------------------------------- grip saddle, grip, trigger
  b.ext('paintWhite', roundPoly([[-0.065, 0.045], [0.155, 0.045], [0.14, 0.026], [-0.05, 0.022]], [0.004, 0.004, 0.012, 0.014], 3), { width: 0.036, bevel: 0.006, soft: 2, inset: true });
  pistolGrip(b, G, { t0: -0.055, t1: 0.076, halfDepth: 0.0215, width: 0.033, mat: 'bakelite', cap: 'steel', medal: 'steel' });
  triggerGuard(b, 0.006, 0.058, 0.026, -0.004, 'steel');
  trigger(b, 0.027, -0.0315, 'paintCyan');

  // ---------------------------------------------------------- bent-wire stock
  for (const sx of [-1, 1]) {
    b.pipe('steel', [[sx * 0.03, 0.054, 0.09], [sx * 0.026, 0.05, 0.17], [sx * 0.022, 0.052, 0.285], [sx * 0.021, 0.03, 0.302], [sx * 0.018, -0.02, 0.304]], 0.0042, { steps: 12, seg: 5 });
  }
  b.cyl('leatherDark', { r: 0.0105, len: 0.05, axis: 'x', pos: [0, 0.052, 0.293], seg: 12 });
  b.cyl('leatherDark', { r: 0.0095, len: 0.046, axis: 'x', pos: [0, -0.02, 0.303], seg: 12 });

  // ---------------------------------------------------------- stick magazine, raked forward
  b.part('mag', [0, -0.03, -0.09], null);
  b.box('steel', [0.022, 0.15, 0.03], [0, -0.035, -0.099], { bevel: 0.005, rot: [0.12, 0, 0] });
  b.box('paintCyan', [0.026, 0.014, 0.036], [0, -0.106, -0.1075], { bevel: 0.005, rot: [0.12, 0, 0] });
  if (hi) for (let i = 0; i < 3; i++) b.cyl('brass', { r: 0.0042, len: 0.0232, axis: 'x', pos: [0, -0.012 - i * 0.02, -0.0962 - i * 0.0024], seg: 8 });
  b.use('body');

  // ---------------------------------------------------------- lens sight
  lensSight(b, { y: SIGHT_Y, z: SMG.sight[2], r: 0.0165, base: BORE + HULL + 0.004, mat: 'steel' });

  // ---------------------------------------------------------- momentum lamps along the left flank
  for (let i = 0; i < SEGMENTS; i++) {
    const z = -0.075 - i * 0.0165, a = -(BORE + 0.0);
    const t = (0.075 + i * 0.0165), rr = t < 0.09 ? 0.0387 : 0.0385 - (t - 0.09) * 0.108;   // hull radius at this station
    const x = -rr * 0.985, y = -a + rr * 0.2;
    b.use('body');
    b.part('gauge' + i, [x, y, z], null);
    b.sphere(view ? 'glowGauge' : 'glowAmber', 0.0046, [x - 0.0008, y, z], { ws: 6, hs: 4 });
  }
  b.use('body');

  b.marker('muzzle', SMG.muzzle).marker('sight', SMG.sight).marker('ejectPort', SMG.ejectPort);
  if (view) addSmgArms(b);
}

function addSmgArms(b) {
  // right hand: pistol grip, index finger on the trigger
  addArm(b, {
    side: 'right', origin: [0, -0.028, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.0195, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.34, -0.32, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.0125, -0.0275], bend: [0.008, 0, 0] } },
  });
  // left hand: wrapped around the vertical fore-grip (pole runs down along Y, palm on the rear face)
  addArm(b, {
    side: 'left', origin: [0, -0.025, FORE_Z], u: [-1, 0, 0], v: [0, 0, 1], t: [0, -1, 0], hu: 0.0185, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.016,
    spacing: 0.0185, tShift: 0.006, off: 0.0262, palmLen: 0.07, palmOff: 0.0188,
    thumb: [[0.014, 0.022, -0.022], [0.022, 0.004, -0.04], [0.0245, -0.03, -0.042]], thumbUp: [0, 1, 0.1],
    elbow: [-0.5, -0.3, 0.42], armUp: [-0.4, 1, 0],
  });
}

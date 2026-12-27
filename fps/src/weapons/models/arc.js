/**
 * Tempest - electrostatic machine. Two glass influence discs with copper sectors whirl round the bore (part `coil`), a
 * porcelain insulator column carries a polished discharge sphere, a copper-wound transformer sits at the back and a
 * Leyden jar hangs underneath. Animated parts (view model): `coil` (spun about the bore and pulsed by WeaponSystem),
 * `gauge0..gauge7` (heat lamps), `trigger`, `mag`.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, ringSight } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const AX = 0.112;            // bore axis height
const RAKE = 0.3;
const G = gripFrame(RAKE, [-0.02, 0.0]);
const COIL_Z = -0.2;         // pivot of the disc group
const FORE_Z = -0.27;        // vertical fore-grip
const SIGHT_Y = 0.212;

export const ARC = {
  id: 'arc',
  hip: [0.185, -0.225, -0.5],
  adsDistance: 0.22,
  sight: [0, SIGHT_Y, -0.07],
  muzzle: [0, AX, -0.69],
  ejectPort: null,
  /** number of heat lamps (parts gauge0..gauge7, front to rear; the last two are red) */
  gaugeCells: 8,
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildArc(b, view) {
  const hi = b.hi, SEG = hi ? 14 : 8;
  b.use('body');

  // ---------------------------------------------------------- bakelite body with brass hoops
  b.lathe('bakelite', [[0.03, -0.17], [0.049, -0.15], [0.049, 0.095], [0.03, 0.12]], { seg: SEG, axis: 'z', pos: [0, AX, 0] });
  for (const z of [0.1, -0.08]) b.cyl('brass', { r: 0.0508, len: 0.009, pos: [0, AX, z], seg: SEG });
  b.box('brass', [0.0025, 0.03, 0.075], [-0.0488, AX, -0.03], { bevel: 0.001 });
  b.decal(labelMaterial('arc-name', 'TEMPEST', { w: 256, h: 84, size: 56, color: '#2b1408', weight: '700', spacing: 5, opacity: 0.95 }), [0.066, 0.0217], [-0.0503, AX, -0.03], { face: 'left' });
  // copper transformer windings at the back
  if (hi) {
    b.cyl('steelBlack', { r: 0.034, len: 0.11, pos: [0, AX, 0.232], seg: 12, cap: false });
    for (let i = 0; i < 5; i++) b.cyl('copper', { r: 0.0425, len: 0.0125, pos: [0, AX, 0.194 + i * 0.0185], seg: 12 });
  } else b.cyl('copper', { r: 0.042, len: 0.1, pos: [0, AX, 0.23], seg: 8 });
  b.cyl('porcelain', { r: 0.047, len: 0.01, pos: [0, AX, 0.175], seg: SEG });
  b.lathe('porcelain', [[0.047, 0.012], [0.047, 0], [0.024, -0.015], [0, -0.016]], { seg: SEG, axis: 'z', pos: [0, AX, 0.289] });
  b.sphere('brass', 0.0115, [0, AX, 0.31], { ws: 7, hs: 4 });

  // ---------------------------------------------------------- heat lamps along the top (gauge0..gauge7, front to rear)
  b.box('steelBlack', [0.02, 0.008, 0.166], [0, AX + 0.0505, 0.079], { bevel: 0.002 });
  for (let i = 0; i < ARC.gaugeCells; i++) {
    if (!hi && i % 2) continue;                       // world models: half the lamps (parts are not animated there)
    const z = 0.008 + i * 0.02;
    b.use('body');
    b.part('gauge' + i, [0, AX + 0.0585, z], null);
    b.sphere(i > 5 ? 'glowRed' : 'glowAmber', 0.0056, [0, AX + 0.0585, z], { ws: 6, hs: 3 });
  }
  b.use('body');

  // ---------------------------------------------------------- axle, insulator column, discharge sphere
  b.cyl('steel', { r: 0.0085, len: 0.2, pos: [0, AX, -0.23], seg: 12 });
  b.lathe('porcelain', [[0.012, 0], [0.029, 0.02], [0.014, 0.046], [0.0265, 0.068], [0.013, 0.094], [0.024, 0.116], [0.012, 0.142], [0.021, 0.164], [0.01, 0.184]],
    { seg: hi ? 11 : 6, axis: 'z', pos: [0, AX, -0.31] });
  b.cyl('brass', { r: 0.0085, len: 0.075, pos: [0, AX, -0.525], seg: 12 });
  b.cyl('brass', { r: 0.017, len: 0.007, pos: [0, AX, -0.498], seg: 14 });
  b.sphere('steel', 0.041, [0, AX, -0.602], { ws: 12, hs: 8 });
  b.cyl('brass', { r: 0.0055, r2: 0.0035, len: 0.05, pos: [0, AX, -0.66], seg: 8 });
  b.sphere('glowViolet', 0.0065, [0, AX, -0.688], { ws: 6, hs: 4 });

  // ---------------------------------------------------------- influence discs (spin about the bore, contacts pulse)
  b.part('coil', [0, AX, COIL_Z], null);
  const N = hi ? 6 : 4;
  for (const [dz, off] of [[-0.012, 0], [0.012, 0.5]]) {
    const z = COIL_Z + dz;
    b.cyl('lens', { r: 0.078, len: 0.003, pos: [0, AX, z], seg: hi ? 16 : 8, cap: true });
    b.torus('brass', 0.078, 0.0024, [0, AX, z], { ts: 3, rs: 16 });
    for (let i = 0; i < (hi || off ? N : 0); i++) {
      const a = (i + off) / N * Math.PI * 2;
      b.box('copper', [0.013, 0.031, 0.0045], [Math.cos(a) * 0.051, AX + Math.sin(a) * 0.051, z], { bevel: 0, rot: [0, 0, a - Math.PI / 2] });
      if (i % 2 === 0 && hi) b.cube('glowViolet', [0.005, 0.005, 0.0055], [Math.cos(a) * 0.0725, AX + Math.sin(a) * 0.0725, z], { rot: [0, 0, a] });
    }
  }
  b.cyl('brass', { r: 0.019, len: 0.04, pos: [0, AX, COIL_Z], seg: 14 });
  b.use('body');

  // ---------------------------------------------------------- under-frame: brass rail with pick-up brushes
  b.pipe('brass', [[0, 0.056, -0.06], [0, 0.03, -0.12], [0, 0.022, -0.2], [0, 0.03, -0.29], [0, 0.07, -0.325], [0, AX - 0.012, -0.33]], 0.0075, { steps: 11, seg: 6 });

  // ---------------------------------------------------------- grip housing, grip, trigger
  b.ext('steelBlack', roundPoly([[-0.07, 0.07], [0.085, 0.07], [0.07, 0.034], [-0.05, 0.03]], [0, 0, 0.016, 0.016], 2), { width: 0.038, bevel: 0.005, inset: true });
  pistolGrip(b, G, { t0: -0.058, t1: 0.074, halfDepth: 0.0215, width: 0.035, mat: 'wood', cap: 'brass' });
  triggerGuard(b, 0.014, 0.066, 0.036, 0.006, 'brass');
  trigger(b, 0.036, -0.038, 'steel');

  // ---------------------------------------------------------- porcelain and wood fore-grip
  b.cyl('brass', { r: 0.012, len: 0.02, axis: 'y', pos: [0, 0.03, FORE_Z], seg: 12 });
  b.lathe('wood', [[0.0145, 0.03], [0.0205, -0.012], [0.0205, -0.04], [0.018, -0.064], [0.0205, -0.08], [0, -0.095]], { seg: 16, axis: 'y', pos: [0, -0.006, FORE_Z] });

  // ---------------------------------------------------------- Leyden jar
  b.part('mag', [0, 0.02, -0.105], null);
  b.cyl('copper', { r: 0.0225, len: 0.058, axis: 'y', pos: [0, -0.024, -0.105], seg: 10 });
  b.cyl('lens', { r: 0.0225, len: 0.036, axis: 'y', pos: [0, 0.022, -0.105], seg: 10, cap: false });
  b.cyl('brass', { r: 0.0035, len: 0.07, axis: 'y', pos: [0, 0.02, -0.105], seg: 8 });
  b.cyl('wood', { r: 0.0235, len: 0.012, axis: 'y', pos: [0, 0.044, -0.105], seg: 10 });
  b.use('body');

  // ---------------------------------------------------------- ring sight, tall enough to clear the discs
  ringSight(b, { y: SIGHT_Y, z: ARC.sight[2], r: 0.0195, base: AX + 0.049 });

  b.marker('muzzle', ARC.muzzle).marker('sight', ARC.sight);
  if (view) addArcArms(b);
}

function addArcArms(b) {
  addArm(b, {
    side: 'right', origin: [0, -0.024, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.02, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.32, -0.34, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.022, -0.0335], bend: [0.008, 0, 0] } },
  });
  // left hand wraps the vertical fore-grip (mirrored copy of the right-hand wrap)
  addArm(b, {
    side: 'left', origin: [0, -0.0205, FORE_Z], u: [-1, 0, 0], v: [0, 0, 1], t: [0, -1, 0], hu: 0.0205, hv: 0.0205, rr: 0.01, dir: -1, s0: -0.012, palmLen: 0.076,
    thumb: [[0.012, 0.022, -0.05], [-0.016, 0.006, -0.062], [-0.024, -0.02, -0.064]], thumbUp: [0, 1, 0],
    elbow: [-0.5, -0.24, 0.4], armUp: [-0.4, 1, 0],
  });
}

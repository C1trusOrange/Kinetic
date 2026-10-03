/**
 * Kestrel - near-future recurve bow. Black machined riser with an amber light line, laminated wood limbs with
 * recurved tips, an arrow shelf, a ring sight pin and a nocked arrow (carbon shaft, broadhead, orange vanes).
 *
 * Root = the grip (bots hold it in the right hand; the first-person view holds it in the LEFT hand and draws the string
 * with the right, like a right-handed archer); the arrow flies along -Z at ARROW_Y, just left of the riser. The view
 * model leaves the string out: WeaponSystem draws it between the `tipTop` / `tipBot` markers and the nock, which follows
 * the draw together with the right hand and the arrow. `cant` rolls the bow at the hip (none at full ADS).
 */
import { chamferPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { labelMaterial } from './WeaponMaterials.js';

const ARROW_Y = 0.035;
const ARROW_X = -0.016;
const NOCK_Z = 0.13;          // string / nock at rest (brace height)
const ARROW_LEN = 0.73;
const TIP_TOP = [0, 0.6, -0.05];
const TIP_BOT = [0, -0.58, -0.05];

export const BOW = {
  id: 'bow',
  hip: [-0.14, -0.16, -0.66],
  adsDistance: 0.6,
  sight: [-0.034, 0.09, -0.08],
  muzzle: [ARROW_X, ARROW_Y, NOCK_Z - ARROW_LEN],
  cant: -0.32,
  /** how far the nock travels back at full draw (m, root space +Z) */
  draw: 0.2,
  nock: [ARROW_X, ARROW_Y, NOCK_Z],
};

/**
 * One arrow along +Z from its tip at `tip` (shared by the nocked arrow and the flying / stuck projectile).
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {number[]} tip [x, y, z]
 */
export function buildArrow(b, tip) {
  const [x, y, z] = tip;
  b.cyl('steelBlack', { r: 0.011, r2: 0.0006, len: 0.05, pos: [x, y, z + 0.025], seg: 6 });       // broadhead
  b.box('steelDark', [0.0016, 0.02, 0.035], [x, y, z + 0.03], { bevel: 0 });                      // blade fins
  b.box('steelDark', [0.02, 0.0016, 0.035], [x, y, z + 0.03], { bevel: 0 });
  b.cyl('glowAmber', { r: 0.0055, len: 0.012, pos: [x, y, z + 0.058], seg: 6 });
  b.cyl('poly', { r: 0.0042, len: ARROW_LEN - 0.08, pos: [x, y, z + 0.064 + (ARROW_LEN - 0.08) / 2], seg: 6 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.box('paintOrange', [0.0012, 0.014, 0.085], [x + Math.cos(a) * 0.009, y + Math.sin(a) * 0.009, z + ARROW_LEN - 0.07], { bevel: 0, rot: [0, 0, a + Math.PI / 2] });
  }
  b.cyl('steelDark', { r: 0.0052, len: 0.018, pos: [x, y, z + ARROW_LEN - 0.009], seg: 6 });       // nock
}

/** Flying / stuck arrow projectile: origin at the TIP, shaft toward +Z. */
export function buildArrowProjectile(b) {
  buildArrow(b, [0, 0, 0]);
}

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildBow(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- riser (side profile [forward, up], extruded along X)
  const riser = [[-0.022, -0.17], [0.028, -0.17], [0.05, -0.085], [0.034, -0.045], [0.034, 0.028], [0.054, 0.085], [0.03, 0.17],
    [-0.022, 0.17], [-0.032, 0.085], [-0.024, 0.052], [-0.024, -0.052], [-0.032, -0.085]];
  b.ext('steelBlack', chamferPoly(riser, 0.006), { width: 0.026, bevel: 0.0024 });
  b.cube('glowAmber', [0.004, 0.11, 0.0012], [0, 0.0, -0.0352]);
  b.box('grip', [0.03, 0.09, 0.05], [0, -0.004, 0.004], { bevel: 0.006 });                             // grip wrap
  b.box('steelDark', [0.018, 0.006, 0.034], [ARROW_X + 0.004, ARROW_Y - 0.007, -0.01], { bevel: 0.0016 }); // arrow shelf
  b.decal(labelMaterial('bow-name', 'KESTREL', { w: 256, h: 40, size: 28, color: '#e7d6b0', weight: '800', spacing: 3 }), [0.06, 0.0094], [-0.0132, 0.12, 0.0], { rot: Math.PI / 2 });
  // stabiliser rod forward and a ring sight pin on a bracket (the sight marker is the pin)
  b.cyl('steelDark', { r: 0.006, len: 0.16, pos: [0, -0.06, -0.12], seg: 8 });
  b.cyl('rubber', { r: 0.012, len: 0.03, pos: [0, -0.06, -0.21], seg: 8 });
  b.box('steelDark', [0.006, 0.006, 0.05], [-0.022, 0.09, -0.055], { bevel: 0.0012 });
  b.box('steelDark', [0.016, 0.004, 0.006], [-0.028, 0.09, -0.08], { bevel: 0 });
  b.torus('steelBlack', 0.009, 0.0015, BOW.sight, { ts: 4, rs: 12 });
  b.cube('glowAmber', [0.0018, 0.0018, 0.0008], BOW.sight);

  // ---------------------------------------------------------- limbs (laminated wood, recurved tips)
  const limb = (sy) => {
    const pts = [[0, 0.16, -0.004], [0, 0.29, 0.018], [0, 0.42, 0.024], [0, 0.52, 0.006], [0, 0.6 * (sy > 0 ? 1 : 0.967), -0.05]]
      .map(p => [p[0], p[1] * sy, p[2]]);
    const widths = [0.034, 0.03, 0.025, 0.019];
    for (let i = 0; i < pts.length - 1; i++) {
      b.beam('wood', pts[i], pts[i + 1], { w: widths[i], h: 0.013 - i * 0.0016, up: [0, 0, 1], ext0: 0.004, ext1: 0.004 });
    }
    // limb bolt cap + tip guard
    b.box('steelDark', [0.036, 0.022, 0.026], [0, 0.165 * sy, -0.004], { bevel: 0.003 });
    const tip = pts[pts.length - 1];
    b.box('paintOrange', [0.022, 0.018, 0.016], tip, { bevel: 0.003 });
    if (hi) b.cube('glowAmber', [0.002, 0.04, 0.002], [0.0, 0.36 * sy, 0.0285]);
  };
  limb(1);
  limb(-1);

  // ---------------------------------------------------------- string (world / bot models only; the view model draws it live)
  if (!view) {
    b.limb('rubber', TIP_TOP, BOW.nock, 0.0016, 0.0016, { seg: 4 });
    b.limb('rubber', BOW.nock, TIP_BOT, 0.0016, 0.0016, { seg: 4 });
  }

  // ---------------------------------------------------------- the nocked arrow (moves back with the draw)
  b.part('arrow', BOW.nock, null);
  buildArrow(b, [ARROW_X, ARROW_Y, NOCK_Z - ARROW_LEN]);

  b.marker('muzzle', BOW.muzzle).marker('sight', BOW.sight).marker('tipTop', TIP_TOP).marker('tipBot', TIP_BOT).marker('nock', BOW.nock);
  if (view) addBowArms(b);
}

function addBowArms(b) {
  // the bow hand is the LEFT hand on the riser grip (pole along -Y); the RIGHT hand hooks the string at the nock and is
  // drawn back by WeaponSystem (the view model sits left of centre, like a right-handed archer)
  addArm(b, {
    side: 'left', origin: [0, -0.004, 0.004], u: [-1, 0, 0], v: [0, 0, 1], t: [0, -1, 0], hu: 0.016, hv: 0.026, rr: 0.008, dir: 1,
    startUV: [0.0, -0.03], palmLen: 0.07, spacing: 0.019,
    thumb: [[-0.016, -0.026, -0.034], [0.008, -0.034, -0.05], [0.022, -0.036, -0.048]], thumbUp: [0, 0, -1],
    elbow: [-0.2, -0.4, 0.46], armUp: [-0.3, 1, 0],
  });
  addArm(b, {
    side: 'right', origin: [BOW.nock[0], BOW.nock[1], BOW.nock[2] + 0.006], u: [1, 0, 0], v: [0, 0, 1], t: [0, -1, 0], hu: 0.006, hv: 0.008, rr: 0.004, dir: 1,
    startUV: [0.006, 0.0], palmLen: 0.06, spacing: 0.0175, tShift: 0.006,
    thumb: [[0.012, 0.03, 0.03], [0.014, 0.044, 0.05], [0.01, 0.05, 0.068]], thumbUp: [1, 0, 0],
    elbow: [0.46, -0.3, 0.5], armUp: [0.4, 1, 0],
  });
}

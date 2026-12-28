/**
 * Kestrel - recurve bow. A carved walnut riser with a brass sight window, pale-faced wooden limbs lashed on with red cord,
 * a leather grip and feather-fletched arrows with a barber-pole shaft.
 *
 * Root = the grip (bots hold it in the right hand; the first-person view holds it in the LEFT hand and draws the string
 * with the right, like a right-handed archer); the arrow flies along -Z at ARROW_Y, just left of the riser. In first
 * person the bow lies on its side (`cant`) below the crosshair and stays there through the draw and at ADS: nothing on it
 * is a sight, the shaft points at the crosshair and only the string, the limb tips, the arrow and the right hand move. The
 * view model leaves the string out: WeaponSystem draws it between the `tipTop` / `tipBot` markers and the nock, and bends
 * the `limbTop` / `limbBot` parts by `flex`.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';

const ARROW_Y = 0.035;
const ARROW_X = -0.016;
const NOCK_Z = 0.13;          // string / nock at rest (brace height)
const ARROW_LEN = 0.73;
const TIP_TOP = [0, 0.6, -0.05];
const TIP_BOT = [0, -0.58, -0.05];
const LIMB_ROOT = 0.155;      // where the limbs leave the riser: they bend about this point
const ADS_DISTANCE = 0.68;

export const BOW = {
  id: 'bow',
  hip: [-0.02, -0.175, -0.74],
  adsDistance: ADS_DISTANCE,
  sight: [0.005, 0.18, 0.03],  // no real sight: this only sets how far below the crosshair the bow is held at ADS
  muzzle: [ARROW_X, ARROW_Y, NOCK_Z - ARROW_LEN],
  /** roll of the bow in the view (radians): on its side, top limb to the right, the arrow resting on top */
  cant: -1.45,
  /** how far the nock travels back at full draw (m, root space +Z) */
  draw: 0.2,
  /** how far each limb bends back at full draw (radians) */
  flex: 0.17,
  nock: [ARROW_X, ARROW_Y, NOCK_Z],
};

/**
 * One arrow along +Z from its tip at `tip` (shared by the nocked arrow and the flying / stuck projectile).
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {number[]} tip [x, y, z]
 */
export function buildArrow(b, tip) {
  const [x, y, z] = tip;
  b.cyl('steel', { r: 0.0072, r2: 0.0006, len: 0.05, pos: [x, y, z + 0.025], seg: 8 });           // bodkin point
  b.cyl('brass', { r: 0.0058, len: 0.016, pos: [x, y, z + 0.056], seg: 8 });
  b.cyl('ply', { r: 0.0042, len: ARROW_LEN - 0.08, pos: [x, y, z + 0.064 + (ARROW_LEN - 0.08) / 2], seg: 7 });
  for (const d of [0.115, 0.135, 0.155]) b.cyl('paintRed', { r: 0.0046, len: 0.01, pos: [x, y, z + ARROW_LEN - 0.03 - d], seg: 7 });
  // three cut feathers: two cream, one red cock feather
  const vane = [[-(ARROW_LEN - 0.125), 0.003], [-(ARROW_LEN - 0.095), 0.0145], [-(ARROW_LEN - 0.03), 0.0185], [-(ARROW_LEN - 0.022), 0.003]];
  for (let i = 0; i < 3; i++) {
    b.ext(i ? 'porcelain' : 'paintRed', vane, { width: 0.0012, bevel: 0, pos: [x, y, z], rot: [0, 0, (i / 3) * Math.PI * 2 + Math.PI / 2] });
  }
  b.cyl('bakelite', { r: 0.0052, len: 0.018, pos: [x, y, z + ARROW_LEN - 0.009], seg: 7 });        // nock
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
  const riser = [[-0.012, -0.19], [0.016, -0.19], [0.05, -0.115], [0.058, -0.075], [0.026, -0.05], [0.026, 0.04], [0.05, 0.075], [0.048, 0.12], [0.016, 0.19],
    [-0.012, 0.19], [-0.016, 0.1], [-0.026, 0.045], [-0.03, 0.0], [-0.026, -0.05], [-0.016, -0.1]];
  b.ext('wood', roundPoly(riser, 0.02, 4), { width: 0.03, bevel: 0.0085, soft: 2, inset: true });
  b.box('leather', [0.0325, 0.088, 0.054], [0, -0.006, 0.001], { bevel: 0.011 });                      // grip wrap
  if (hi) for (const y of [-0.05, 0.038]) b.box('leatherDark', [0.034, 0.005, 0.056], [0, y, 0.001], { bevel: 0.002 });
  b.box('leatherDark', [0.018, 0.005, 0.034], [ARROW_X + 0.004, ARROW_Y - 0.007, -0.01], { bevel: 0.0016 }); // arrow shelf
  // brass weight forward
  b.cyl('brass', { r: 0.0042, len: 0.1, pos: [0, -0.085, -0.1], seg: 10 });
  b.sphere('brass', 0.0135, [0, -0.085, -0.155], { ws: 12, hs: 8 });

  // ---------------------------------------------------------- limbs (walnut with a pale facing, lashed roots, horn tips)
  const limb = (sy) => {
    if (view) b.part(sy > 0 ? 'limbTop' : 'limbBot', [0, LIMB_ROOT * sy, 0], null);
    const pts = [[0, LIMB_ROOT, 0.0], [0, 0.23, 0.012], [0, 0.31, 0.0235], [0, 0.39, 0.0275], [0, 0.465, 0.019], [0, 0.53, -0.004], [0, 0.6 * (sy > 0 ? 1 : 0.967), -0.05]]
      .map(p => [p[0], p[1] * sy, p[2]]);
    for (let i = 0; i < pts.length - 1; i++) {
      const w = 0.036 - i * 0.0032, h = 0.0105 - i * 0.0009, o = { up: [0, 0, 1], ext0: 0.002, ext1: 0.002 };
      b.beam('wood', pts[i], pts[i + 1], { ...o, w, h, bevel: 0 });
      b.beam('paintWhite', pts[i], pts[i + 1], { ...o, w: w * 0.62, h: h + 0.0028, bevel: 0 });         // pale facing, belly and back
    }
    for (let i = 0; i < (hi ? 5 : 1); i++) b.box('paintRed', [0.0385, hi ? 0.0045 : 0.022, 0.03], [0, (0.158 + i * 0.0055) * sy, 0.001], { bevel: 0.0016 });   // lashing
    b.limb('bakelite', pts[pts.length - 2], pts[pts.length - 1], 0.008, 0.0065, { seg: 8, ext1: 0.01 });
  };
  limb(1);
  limb(-1);
  b.use('body');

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
    elbow: [0.32, -0.3, 0.46], armUp: [-1, 0.2, 0],
  });
  addArm(b, {
    side: 'right', origin: [BOW.nock[0], BOW.nock[1], BOW.nock[2] + 0.006], u: [1, 0, 0], v: [0, 0, 1], t: [0, -1, 0], hu: 0.006, hv: 0.008, rr: 0.004, dir: 1,
    startUV: [0.006, 0.0], palmLen: 0.06, spacing: 0.0175, tShift: -0.03,
    thumb: [[0.012, 0.03, 0.0], [0.016, 0.034, 0.018], [0.014, 0.03, 0.036]], thumbUp: [1, 0, 0],
    elbow: [0.25, 0.4, 0.46], armUp: [-1, 0.2, 0],
  });
}

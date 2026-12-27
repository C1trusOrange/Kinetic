/**
 * Longbow - bolt rifle built like a racing bicycle: a brazed tube frame in deep blue enamel with brass lugs, a leather
 * saddle for the cheek, a tape-wrapped barrel, a brass draw-tube telescope and a porcelain bolt knob.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.10;
const RAKE = 0.34;
const G = gripFrame(RAKE, [-0.02, 0.0]);
const SCOPE_Y = 0.176;

export const SNIPER = {
  id: 'sniper',
  hip: [0.17, -0.245, -0.52],
  adsDistance: 0.11,
  sight: [0, SCOPE_Y, 0.155],
  muzzle: [0, BORE, -0.87],
  ejectPort: [0.026, 0.108, 0.0],
};

/** Brazed lug: a brass sleeve round the end of a frame tube. */
function lug(b, from, to, r, at = 0, len = 0.03) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const L = Math.hypot(...d);
  const p = k => [from[0] + d[0] / L * k, from[1] + d[1] / L * k, from[2] + d[2] / L * k];
  b.limb('brass', p(at), p(at + len), r + 0.0028, r + 0.0016, { seg: 8, capFrom: false, capTo: false });
}

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildSniper(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- receiver tube, the barrel and its tape-wrapped hold
  b.cyl('steel', { r: 0.0205, len: 0.31, pos: [0, BORE, -0.055], seg: 18 });
  b.box('void', [0.0125, 0.017, 0.075], [0.0135, BORE + 0.004, -0.005], { bevel: 0.001 });
  b.cyl('brass', { r: 0.0225, len: 0.008, pos: [0, BORE, -0.205], seg: 18 });
  b.cyl('brass', { r: 0.0225, len: 0.008, pos: [0, BORE, 0.1], seg: 18 });
  b.cyl('steelBlack', { r: 0.0145, r2: 0.0112, len: 0.62, pos: [0, BORE, -0.52], seg: 14 });
  // muzzle: a perforated brass egg
  b.lathe('brass', [[0.0112, 0], [0.0195, 0.015], [0.0225, 0.034], [0.0195, 0.054], [0.009, 0.064]], { seg: 16, axis: 'z', pos: [0, BORE, -0.806] });
  b.cyl('void', { r: 0.0092, len: 0.001, pos: [0, BORE, -0.8705], seg: 12 });
  if (hi) {
    for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + k * 0.52;
      b.cyl('void', { r: 0.0042, len: 0.0012, axis: 'x', pos: [Math.cos(a) * 0.0212, BORE + Math.sin(a) * 0.0212, -0.83 - k * 0.0145], rot: [0, 0, a], seg: 5, cap: true });
    }
  }

  // ---------------------------------------------------------- tube frame (blue enamel, brass lugs)
  const HEAD = [0, 0.062, -0.42], SEAT = [0, 0.106, 0.11], TOP = [0, 0.128, 0.375], BOT = [0, 0.024, 0.385], CRANK = [0, 0.05, 0.035];
  const R = 0.0098;
  const tube = (p, q, r = R) => { b.limb('paintBlue', p, q, r, r, { seg: 8, capFrom: false, capTo: false }); lug(b, p, q, r); lug(b, q, p, r); };
  tube(CRANK, HEAD, 0.0105);
  tube(SEAT, TOP);
  tube(CRANK, BOT);
  tube(TOP, BOT);
  tube([0, 0.05, 0.05], SEAT, 0.0088);
  if (hi) tube([0, 0.112, 0.2], [0, 0.038, 0.24], 0.0062);
  b.cyl('brass', { r: 0.0165, len: 0.036, axis: 'x', pos: CRANK, seg: 16 });
  b.limb('paintBlue', HEAD, [0, BORE - 0.004, -0.435], 0.0085, 0.0085, { seg: 12 });
  b.cyl('brass', { r: 0.0178, len: 0.016, pos: [0, BORE, -0.436], seg: 16 });
  // the support hand's hold: cork-coloured leather tape over barrel and down-tube
  b.ext('leather', roundPoly([[-0.026, 0.06], [0.026, 0.06], [0.023, 0.117], [-0.023, 0.117]], 0.02, 3), { axis: 'z', z0: -0.355, z1: -0.185, bevel: 0.006, inset: true });
  if (hi) for (let i = 0; i < 4; i++) b.ext('leatherDark', roundPoly([[-0.0264, 0.0596], [0.0264, 0.0596], [0.0234, 0.1174], [-0.0234, 0.1174]], 0.02, 2), { axis: 'z', z0: -0.335 + i * 0.036, z1: -0.3335 + i * 0.036, bevel: 0 });
  // saddle and butt
  b.ext('leather', roundPoly([[-0.17, 0.122], [-0.2, 0.148], [-0.33, 0.15], [-0.37, 0.142], [-0.35, 0.128]], [0.004, 0.02, 0.02, 0.01, 0.004], 4), { width: 0.038, bevel: 0.009, soft: 2, inset: true });
  b.ext('leatherDark', roundPoly([[-0.378, 0.142], [-0.4, 0.142], [-0.408, 0.012], [-0.384, 0.012]], 0.008, 2), { width: 0.04, bevel: 0.007, inset: true });
  if (hi) {
    for (const z of [0.2, 0.33]) b.sphere('brass', 0.0035, [-0.0185, 0.137, z], { ws: 8, hs: 5 });
    b.box('brass', [0.0014, 0.018, 0.046], [-0.0208, BORE, -0.13], { bevel: 0.0005 });
    b.decal(labelMaterial('sn-name', 'Longbow', { w: 192, h: 72, size: 52, color: '#2b1c08', weight: '700 italic', spacing: 1 }), [0.042, 0.0158], [-0.0217, BORE, -0.13]);
  }

  // ---------------------------------------------------------- brass telescope: three draw tubes, leather jacket
  for (const z of [-0.11, 0.05]) {
    b.cyl('steelBlack', { r: 0.0075, len: 0.05, axis: 'y', pos: [0, 0.14, z], seg: 10 });
    b.cyl('steelBlack', { r: 0.0222, len: 0.014, pos: [0, SCOPE_Y, z], seg: 18 });
  }
  b.cyl('leatherDark', { r: 0.0198, len: 0.17, pos: [0, SCOPE_Y, -0.03], seg: 18 });
  b.lathe('brass', [[0.0198, 0], [0.023, 0.002], [0.023, 0.012], [0.0215, 0.016], [0.0215, 0.05], [0.0265, 0.056], [0.0265, 0.072], [0.023, 0.074]], { seg: 20, axis: 'z', pos: [0, SCOPE_Y, -0.113] });
  b.cyl('lensDark', { r: 0.0235, len: 0.002, pos: [0, SCOPE_Y, -0.184], seg: 18 });
  b.cyl('brass', { r: 0.0172, len: 0.05, pos: [0, SCOPE_Y, 0.075], seg: 18 });
  b.cyl('brass', { r: 0.0148, len: 0.05, pos: [0, SCOPE_Y, 0.115], seg: 18 });
  b.cyl('steelBlack', { r: 0.019, len: 0.004, pos: [0, SCOPE_Y, 0.099], seg: 18 });
  b.lathe('steelBlack', [[0.0148, 0.026], [0.019, 0.02], [0.021, 0.002], [0.0185, 0]], { seg: 14, exact: true, axis: 'z', pos: [0, SCOPE_Y, 0.156] });
  b.cyl('lensDark', { r: 0.0182, len: 0.0016, pos: [0, SCOPE_Y, 0.1545], seg: 14, exact: true });
  b.cyl('brass', { r: 0.0085, len: 0.014, axis: 'y', pos: [0, SCOPE_Y + 0.024, -0.03], seg: 14 });
  b.cyl('brass', { r: 0.0085, len: 0.014, axis: 'x', pos: [-0.024, SCOPE_Y, -0.03], seg: 14 });

  // ---------------------------------------------------------- grip, trigger
  pistolGrip(b, G, { t0: -0.066, t1: 0.077, halfDepth: 0.0215, width: 0.034, mat: 'leather', cap: 'brass', medal: null });
  triggerGuard(b, 0.012, 0.064, 0.05, 0.022, 'brass');
  trigger(b, 0.055, -0.038, 'steel');

  // ---------------------------------------------------------- magazine: a small cream tin
  b.part('mag', [0, 0.04, -0.09], null);
  b.ext('paintWhite', roundPoly([[0.06, 0.082], [0.12, 0.082], [0.124, 0.0], [0.062, -0.006]], [0, 0, 0.012, 0.012], 2), { width: 0.03, bevel: 0.006, inset: true });
  b.box('brass', [0.033, 0.006, 0.066], [0, 0.046, -0.0905], { bevel: 0.0018 });
  b.use('body');

  // ---------------------------------------------------------- bolt (pivot on the bore axis at the back of the receiver)
  b.part('bolt', [0, BORE, 0.02], null);
  b.cyl('steelDark', { r: 0.0135, len: 0.09, pos: [0, BORE, 0.08], seg: 14 });
  b.lathe('steelDark', [[0.0135, 0.012], [0.017, 0.01], [0.017, 0.002], [0.011, -0.004], [0, -0.005]], { seg: 14, axis: 'z', pos: [0, BORE, 0.136] });
  // handle on the LEFT side (the side the player sees): rotating the bolt part about Z by a negative angle lifts it
  b.pipe('steel', [[-0.01, BORE - 0.002, 0.03], [-0.034, BORE - 0.006, 0.032], [-0.054, BORE - 0.018, 0.042]], 0.0055, { steps: 8, seg: 8 });
  b.sphere('porcelain', 0.0135, [-0.063, BORE - 0.024, 0.047], { ws: 9, hs: 6 });
  b.use('body');

  b.marker('muzzle', SNIPER.muzzle).marker('sight', SNIPER.sight).marker('ejectPort', SNIPER.ejectPort);
  if (view) addSniperArms(b);
}

function addSniperArms(b) {
  addArm(b, {
    side: 'right', origin: [0, -0.024, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.02, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.32, -0.34, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.04, -0.0375], bend: [0.008, 0, 0] } },
  });
  addArm(b, {
    side: 'left', origin: [0, 0.0835, -0.27], u: [1, 0, 0], v: [0, 1, 0], t: [0, 0, 1], hu: 0.028, hv: 0.032, rr: 0.011, dir: 1,
    startUV: [0.01, -0.045], palmLen: 0.07,
    thumb: [[-0.03, -0.018, -0.02], [-0.036, 0.008, -0.058], [-0.036, 0.024, -0.096]], thumbUp: [-1, 0.3, 0],
    elbow: [-0.52, -0.24, 0.42], armUp: [-0.5, 1, 0],
  });
}

/**
 * P-9 "Hornet" - light striker-fired sidearm (Glock class) with a burst selector. Squared polymer frame with an
 * accessory rail, a boxy black slide with hornet-yellow accents, a burst switch on the slide's rear plate, slim
 * three-dot sights and an extended magazine.
 */
import { chamferPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { labelMaterial } from './WeaponMaterials.js';
import { screws } from './parts.js';

const RAKE = 0.2477; // grip rake, same as the Viper so the hands sit the same way
const S = Math.sin(RAKE), C = Math.cos(RAKE);
const GRIP_T = [0, -C, S];
const GRIP_V = [0, S, C];
const AX = [0, -0.04, 0.0015];
const along = (t, x = 0, v = 0) => [x + GRIP_V[0] * v + GRIP_T[0] * t + AX[0], GRIP_V[1] * v + GRIP_T[1] * t + AX[1], GRIP_V[2] * v + GRIP_T[2] * t + AX[2]];

const SLIDE_TOP = 0.068;
const SIGHT_Y = 0.0715;
const REAR_Z = 0.05;
const FRONT_Z = -0.112;

export const GLOCK = {
  id: 'glock',
  hip: [0.095, -0.1, -0.3],
  adsDistance: 0.349,
  sight: [0, SIGHT_Y, FRONT_Z + 0.0027],
  muzzle: [0, 0.048, -0.133],
  ejectPort: [0.013, 0.061, -0.006],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildGlock(b, view) {
  const hi = b.hi;

  // ------------------------------------------------ polymer frame with an accessory rail and a squared guard
  b.use('body');
  const frame = [[0.122, 0.031], [0.122, 0.012], [0.098, 0.005], [0.07, 0.002], [0.064, -0.03], [0.026, -0.033],
    [0.0083, -0.1], [-0.0397, -0.1], [-0.0097, 0.024], [-0.046, 0.029], [-0.06, 0.031]];
  const hole = [[0.058, -0.001], [0.054, -0.025], [0.027, -0.026], [0.033, -0.001]];
  b.ext('poly', chamferPoly(frame, [0.005, 0.004, 0.005, 0.004, 0.006, 0, 0.004, 0.004, 0.003, 0.004, 0.004], [5]), { width: 0.026, bevel: 0.002, holes: [hole] });
  // grip texture panels + hornet-yellow accents
  const panel = [[0.0333, 0.012], [0.0072, -0.094], [-0.0367, -0.094], [-0.0107, 0.012]];
  const panelP = chamferPoly(panel, [0.004, 0.005, 0.005, 0.004]);
  b.ext('grip', panelP, { width: 0.003, cx: -0.0145, bevel: 0.0007 });
  b.ext('grip', panelP, { width: 0.003, cx: 0.0145, bevel: 0.0007 });
  b.box('paintYellow', [0.0016, 0.004, 0.04], [-0.0134, 0.019, -0.09], { bevel: 0.0005 });
  b.box('paintYellow', [0.0016, 0.004, 0.04], [0.0134, 0.019, -0.09], { bevel: 0.0005 });
  // beavertail
  b.box('poly', [0.02, 0.006, 0.016], [0, 0.028, 0.062], { bevel: 0.0018 });
  if (hi) {
    // rail slots + takedown lever + serial plate
    for (let i = 0; i < 3; i++) b.cube('void', [0.0265, 0.0016, 0.0032], [0, 0.007, -0.088 - i * 0.011]);
    b.box('steelBlack', [0.003, 0.004, 0.012], [-0.0132, 0.026, -0.03], { bevel: 0.001 });
    screws(b, [[-0.013, 0.016, -0.11], [-0.0166, -0.02, 0.02]], -1, 0.0016);
    b.decal(labelMaterial('glock-serial', 'P-9  //  SN 20918', { w: 256, h: 40, size: 20, color: '#c9d2da', weight: '600', spacing: 1 }), [0.03, 0.005], [-0.0131 - 0.0002, 0.0175, -0.012]);
  }

  // ------------------------------------------------ slide (boxy, black) with the barrel tip in front
  b.part('slide', [0, 0.05, -0.04], null);
  const slide = chamferPoly([[-0.064, 0.030], [-0.062, 0.062], [-0.055, SLIDE_TOP], [0.118, SLIDE_TOP], [0.128, 0.058], [0.128, 0.030]], [0.003, 0.003, 0.003, 0.004, 0.003, 0.003]);
  b.ext('steelBlack', slide, { width: 0.026, bevel: 0.0024 });
  b.cyl('steelDark', { r: 0.0068, len: 0.006, pos: [0, 0.048, -0.130], seg: 10 });
  b.cyl('void', { r: 0.0044, len: 0.0008, pos: [0, 0.048, -0.1334], seg: 8 });
  // side stripe + name decal
  b.cube('paintYellow', [0.0012, 0.0024, 0.05], [-0.0131, 0.058, -0.075]);
  b.cube('paintYellow', [0.0012, 0.0024, 0.05], [0.0131, 0.058, -0.075]);
  b.decal(labelMaterial('glock-name', 'P-9  HORNET', { w: 256, h: 48, size: 34, color: '#e8d48a', weight: '800', spacing: 3 }), [0.05, 0.0095], [-0.0133, 0.045, -0.02]);
  // burst selector on the rear plate (yellow) + glowing "3"
  b.box('paintYellow', [0.008, 0.007, 0.004], [-0.007, 0.05, 0.0655], { bevel: 0.0012 });
  if (hi) b.cube('glowAmber', [0.003, 0.003, 0.0006], [0.005, 0.05, 0.0645]);
  // slim sights: low rear base with two thin posts (4 mm notch), front blade; small dots on the sight line
  b.cube('steelBlack', [0.014, 0.0015, 0.007], [0, SLIDE_TOP + 0.00075, REAR_Z]);
  for (const x of [-0.0034, 0.0034]) {
    b.cube('steelBlack', [0.0028, 0.005, 0.006], [x, SIGHT_Y + 0.0005, REAR_Z]);
    b.cube('glowWhite', [0.0013, 0.0013, 0.0004], [x, SIGHT_Y, REAR_Z + 0.0032]);
  }
  b.cube('steelBlack', [0.0022, 0.0068, 0.005], [0, SIGHT_Y - 0.0004, FRONT_Z]);
  b.cube('glowAmber', [0.0015, 0.0015, 0.0004], [0, SIGHT_Y, FRONT_Z + 0.0027]);
  if (hi) {
    // rear + front serrations, ejection port
    for (let i = 0; i < 6; i++) b.cube('void', [0.0266, 0.026, 0.0018], [0, 0.049, 0.052 - i * 0.0056]);
    for (let i = 0; i < 4; i++) b.cube('void', [0.0266, 0.022, 0.0018], [0, 0.047, -0.088 - i * 0.0056]);
    b.cube('void', [0.009, 0.0006, 0.04], [0.0045, SLIDE_TOP - 0.0003, -0.032]);
    b.cube('void', [0.0006, 0.012, 0.04], [0.0131, 0.06, -0.032]);
  }

  // ------------------------------------------------------------- trigger (with the safety blade)
  b.part('trigger', [0, 0.0, -0.05], null);
  b.box('poly', [0.0055, 0.026, 0.007], [0, -0.0095, -0.0495], { bevel: 0.0013, rot: [0.18, 0, 0] });
  b.cube('paintYellow', [0.0016, 0.012, 0.0014], [0, -0.012, -0.0538], { rot: [0.18, 0, 0] });

  // ------------------------------------------------------------- extended magazine
  const mc = along(0.012);
  b.part('mag', mc, null);
  b.box('poly', [0.023, 0.142, 0.031], mc, { bevel: 0.002, rot: [-RAKE, 0, 0] });
  b.box('paintYellow', [0.03, 0.009, 0.04], along(0.083), { bevel: 0.002, rot: [-RAKE, 0, 0] });
  if (hi) for (let i = 0; i < 3; i++) b.cube('void', [0.0006, 0.004, 0.004], along(0.02 + i * 0.016, -0.0116), { rot: [-RAKE, 0, 0] });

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

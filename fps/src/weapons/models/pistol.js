/**
 * "Viper .50" - near-future hand cannon (Desert Eagle class). Steel frame with a squared trigger guard, a long slide
 * riding behind a fixed triangular-topped barrel with flutes and compensator ports, exposed hammer, brass accents and
 * slim three-dot iron sights (thin rear posts with a 4 mm notch, a 2.2 mm front blade).
 */
import { chamferPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { labelMaterial } from './WeaponMaterials.js';
import { screws } from './parts.js';

const RAKE = 0.2477; // grip rake (14.2 deg)
const S = Math.sin(RAKE), C = Math.cos(RAKE);
const GRIP_T = [0, -C, S];   // down the grip (towards the heel)
const GRIP_V = [0, S, C];    // out of the back strap
const AX = [0, -0.04, 0.0015]; // grip axis point at palm height
const along = (t, x = 0, v = 0) => [x + GRIP_V[0] * v + GRIP_T[0] * t + AX[0], GRIP_V[1] * v + GRIP_T[1] * t + AX[1], GRIP_V[2] * v + GRIP_T[2] * t + AX[2]];

const SLIDE_TOP = 0.074;
const BARREL_TOP = SLIDE_TOP - 0.0004;
const SIGHT_Y = 0.0775;        // the sight line: dot centres, rear notch floor 2 mm below, blade / post tops 3 mm above
const REAR_Z = 0.056;
const FRONT_Z = -0.178;

export const PISTOL = {
  id: 'pistol',
  hip: [0.095, -0.1, -0.29],
  // Aim point = the front dot on the blade's rear face; the eye sits ~0.18 m behind the rear notch at ADS.
  adsDistance: 0.415,
  sight: [0, SIGHT_Y, FRONT_Z + 0.0027],
  muzzle: [0, 0.05, -0.194],
  ejectPort: [0.016, 0.066, -0.004],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildPistol(b, view) {
  const hi = b.hi;

  // ------------------------------------------------ frame (steel) with a squared trigger guard
  b.use('body');
  const frame = [[0.165, 0.032], [0.165, 0.012], [0.112, 0.004], [0.074, 0.003], [0.074, -0.034], [0.024, -0.034],
    [0.0083, -0.098], [-0.0397, -0.098], [-0.0097, 0.024], [-0.048, 0.030], [-0.066, 0.032]];
  const hole = [[0.067, -0.002], [0.067, -0.027], [0.026, -0.027], [0.033, -0.002]];
  b.ext('steelBlack', chamferPoly(frame, [0.006, 0.004, 0.006, 0.003, 0.005, 0, 0.004, 0.004, 0.003, 0.004, 0.004], [5]), { width: 0.03, bevel: 0.0022, holes: [hole] });
  // guard hook (the support hand's finger rest)
  b.box('steelBlack', [0.012, 0.006, 0.008], [0, -0.03, -0.081], { bevel: 0.0016, rot: [0.5, 0, 0] });
  // grip panels (rubber knurl) both sides
  const panel = [[0.0333, 0.012], [0.0072, -0.093], [-0.0367, -0.093], [-0.0107, 0.012]];
  const panelP = chamferPoly(panel, [0.004, 0.005, 0.005, 0.004]);
  b.ext('grip', panelP, { width: 0.0036, cx: -0.0168, bevel: 0.0008 });
  b.ext('grip', panelP, { width: 0.0036, cx: 0.0168, bevel: 0.0008 });
  // brass accent bands on the dust cover
  b.box('brass', [0.0018, 0.004, 0.06], [-0.0156, 0.0185, -0.108], { bevel: 0.0006 });
  b.box('brass', [0.0018, 0.004, 0.06], [0.0156, 0.0185, -0.108], { bevel: 0.0006 });
  // exposed hammer + beavertail
  b.box('steelDark', [0.009, 0.017, 0.01], [0, 0.04, 0.079], { bevel: 0.0018, rot: [-0.4, 0, 0] });
  b.box('steelBlack', [0.022, 0.006, 0.02], [0, 0.029, 0.066], { bevel: 0.0018 });
  if (hi) {
    // rail slots under the dust cover + light module
    b.box('steelBlack', [0.024, 0.012, 0.032], [0, -0.004, -0.14], { bevel: 0.0022 });
    b.cube('glowAmber', [0.009, 0.005, 0.0008], [0, -0.0035, -0.1565]);
    for (let i = 0; i < 3; i++) b.cube('void', [0.0305, 0.0016, 0.0032], [0, 0.009, -0.09 - i * 0.012]);
    screws(b, [[-0.015, 0.022, -0.02], [-0.015, 0.016, -0.13], [-0.0186, -0.02, 0.02]], -1, 0.0018);
    // slide stop lever + frame serial plate
    b.box('steelBlack', [0.003, 0.006, 0.03], [-0.0162, 0.027, -0.035], { bevel: 0.001 });
    b.decal(labelMaterial('pistol-serial', 'V-50  //  SN 05014', { w: 256, h: 40, size: 20, color: '#c9d2da', weight: '600', spacing: 1 }), [0.036, 0.0056], [-0.0152 - 0.0002, 0.0175, -0.014]);
  }

  // ------------------------------------------------ fixed barrel: triangular top, flutes, compensator, front blade
  // its rear runs 4.6 cm into the slide (more than the 4.2 cm slide travel) and its ridge stays just under the slide top
  const barrel = chamferPoly([[-0.013, 0.031], [0.013, 0.031], [0.013, 0.060], [0.0045, BARREL_TOP], [-0.0045, BARREL_TOP], [-0.013, 0.060]],
    [0.002, 0.002, 0.002, 0.0015, 0.0015, 0.002]);
  b.ext('steelDark', barrel, { axis: 'z', z0: -0.192, z1: -0.07, bevel: 0.0014 });
  b.cyl('void', { r: 0.0058, len: 0.0008, pos: [0, 0.05, -0.1924], seg: 10 });
  b.cyl('steelBlack', { r: 0.0078, len: 0.004, pos: [0, 0.05, -0.1905], seg: 10 });
  // front blade + dot (the sight marker sits on the dot)
  b.cube('steelBlack', [0.0022, 0.007, 0.005], [0, SIGHT_Y - 0.0005, FRONT_Z]);
  b.cube('glowGreen', [0.0015, 0.0015, 0.0004], [0, SIGHT_Y, FRONT_Z + 0.0027]);
  if (hi) {
    // side flutes + compensator ports on top
    for (const x of [-0.0131, 0.0131]) {
      b.cube('void', [0.0006, 0.004, 0.06], [x, 0.04, -0.15]);
      b.cube('void', [0.0006, 0.004, 0.06], [x, 0.05, -0.15]);
    }
    for (let i = 0; i < 3; i++) b.cube('void', [0.006, 0.0008, 0.005], [0, BARREL_TOP + 0.0002, -0.188 + i * 0.008]);
    b.decal(labelMaterial('pistol-cal', '.50 AE', { w: 128, h: 32, size: 22, color: '#d5dde4', weight: '800', spacing: 2 }), [0.022, 0.0055], [-0.0131 - 0.0003, 0.045, -0.125]);
  }

  // ------------------------------------------------ slide (rides behind the barrel; carries the rear sight)
  b.part('slide', [0, 0.05, -0.04], null);
  const slide = chamferPoly([[-0.072, 0.030], [-0.068, 0.066], [-0.058, SLIDE_TOP], [0.108, SLIDE_TOP], [0.116, 0.066], [0.116, 0.030]], [0.003, 0.003, 0.004, 0.004, 0.003, 0.003]);
  b.ext('steel', slide, { width: 0.032, bevel: 0.0026 });
  // sides: glow line + name decal
  b.cube('glowAmber', [0.0012, 0.0016, 0.07], [-0.0162, 0.061, -0.035]);
  b.cube('glowAmber', [0.0012, 0.0016, 0.07], [0.0162, 0.061, -0.035]);
  b.decal(labelMaterial('pistol-name', 'VIPER  .50', { w: 256, h: 48, size: 34, color: '#d5dde4', weight: '800', spacing: 3 }), [0.054, 0.0098], [-0.0164, 0.047, -0.025]);
  // slim rear sight: low base, two thin posts with a 4 mm notch, small dots on their rear faces
  b.cube('steelBlack', [0.016, 0.0015, 0.008], [0, SLIDE_TOP + 0.00075, REAR_Z]);
  for (const x of [-0.0034, 0.0034]) {
    b.cube('steelBlack', [0.0028, 0.005, 0.006], [x, SIGHT_Y + 0.0005, REAR_Z]);
    b.cube('glowGreen', [0.0014, 0.0014, 0.0004], [x, SIGHT_Y, REAR_Z + 0.0032]);
  }
  if (hi) {
    // rear serrations, ejection port + extractor
    for (let i = 0; i < 6; i++) {
      const z = 0.058 - i * 0.0062;
      b.cube('void', [0.0326, 0.03, 0.002], [0, 0.05, z - 0.006]);
    }
    b.cube('void', [0.011, 0.0006, 0.046], [0.0055, SLIDE_TOP - 0.0003, -0.03]);
    b.cube('void', [0.0006, 0.015, 0.046], [0.0161, 0.064, -0.03]);
    b.box('steelBlack', [0.002, 0.004, 0.014], [0.0163, 0.056, 0.004], { bevel: 0.0006 });
  }

  // ------------------------------------------------------------- trigger
  b.part('trigger', [0, 0.0, -0.052], null);
  b.box('brass', [0.0055, 0.028, 0.0075], [0, -0.0105, -0.0515], { bevel: 0.0014, rot: [0.15, 0, 0] });

  // ------------------------------------------------------------- magazine
  const mc = along(0.004);
  b.part('mag', mc, null);
  b.box('steelDark', [0.026, 0.126, 0.034], mc, { bevel: 0.002, rot: [-RAKE, 0, 0] });
  b.box('brass', [0.035, 0.0075, 0.046], along(0.0685), { bevel: 0.0022, rot: [-RAKE, 0, 0] });
  if (hi) b.cube('glowAmber', [0.0016, 0.006, 0.02], along(0.03, -0.0134), { rot: [-RAKE, 0, 0] });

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

/**
 * Thresher - compact automatic drum shotgun (AA-12 class). Squat steel receiver with crimson accent panels, a fat
 * 8-round drum under the action with glowing round counters, a short ported barrel under a vented heat shield, a
 * red-dot sight, a polymer handguard for the support hand and a short rubber-padded stock.
 */
import { chamferPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, holoSight, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.09;
const HG_Y = 0.06;            // handguard axis
const RAKE = 0.3;
const G = gripFrame(RAKE, [-0.03, 0.0]);
const DRUM_Z = -0.105;
const DRUM_Y = -0.008;
const DRUM_R = 0.062;

export const DRUM = {
  id: 'drum',
  hip: [0.14, -0.19, -0.4],
  adsDistance: 0.19,
  sight: [0, 0.146, -0.02],
  muzzle: [0, BORE, -0.5],
  ejectPort: [0.027, 0.095, -0.03],
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildDrum(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- receiver
  const rec = [[-0.08, 0.118], [-0.08, 0.05], [-0.05, 0.044], [0.17, 0.044], [0.2, 0.054], [0.2, 0.118], [-0.04, 0.118]];
  b.ext('steelBlack', chamferPoly(rec, [0.005, 0.004, 0.004, 0.004, 0.005, 0.006, 0.006]), { width: 0.054, bevel: 0.0026 });
  // crimson side panels + top rail
  b.box('paintRed', [0.0016, 0.04, 0.16], [-0.0278, 0.086, -0.02], { bevel: 0.0006 });
  b.box('paintRed', [0.0016, 0.04, 0.16], [0.0278, 0.086, -0.02], { bevel: 0.0006 });
  b.box('steelDark', [0.026, 0.006, 0.24], [0, 0.121, -0.02], { bevel: 0.0016 });
  b.decal(labelMaterial('drum-name', 'THRESHER', { w: 256, h: 40, size: 28, color: '#f0e2e2', weight: '800', spacing: 3 }), [0.07, 0.012], [-0.0289, 0.07, -0.05]);
  screws(b, [[-0.027, 0.108, -0.09], [-0.027, 0.108, 0.06], [-0.027, 0.054, -0.09], [-0.027, 0.054, 0.06]], -1);
  // charging handle (left) + selector
  b.box('steelDark', [0.012, 0.01, 0.022], [-0.033, 0.1, 0.02], { bevel: 0.0018 });
  if (hi) {
    for (let i = 0; i < 10; i++) b.cube('void', [0.02, 0.0012, 0.004], [0, 0.1243, -0.12 + i * 0.022]);
    b.cube('void', [0.0012, 0.018, 0.05], [0.0274, 0.096, -0.03]);   // ejection port
    b.decal(labelMaterial('drum-cal', '12 GA  //  AUTO', { w: 128, h: 32, size: 20, color: '#dfe3e8', weight: '700', spacing: 2 }), [0.036, 0.0085], [-0.0289, 0.05, -0.06]);
  }

  // ---------------------------------------------------------- barrel, heat shield, brake
  b.cyl('steel', { r: 0.0145, len: 0.3, pos: [0, BORE, -0.33], seg: 10 });
  b.box('polyGrey', [0.038, 0.008, 0.21], [0, BORE + 0.019, -0.31], { bevel: 0.002 });
  if (hi) for (let i = 0; i < 7; i++) b.cube('void', [0.024, 0.0012, 0.01], [0, BORE + 0.0232, -0.23 - i * 0.026]);
  b.cyl('steelBlack', { r: 0.021, len: 0.056, pos: [0, BORE, -0.472], seg: 10 });
  b.cyl('void', { r: 0.011, len: 0.001, pos: [0, BORE, -0.5005], seg: 10 });
  if (hi) for (const x of [-0.0212, 0.0212]) for (let i = 0; i < 3; i++) b.cube('void', [0.001, 0.008, 0.008], [x, BORE, -0.458 - i * 0.013]);
  b.cyl('paintRed', { r: 0.0222, len: 0.006, pos: [0, BORE, -0.443], seg: 10 });

  // ---------------------------------------------------------- handguard (support hand) under the barrel
  b.box('poly', [0.05, 0.034, 0.15], [0, HG_Y, -0.27], { bevel: 0.006 });
  b.box('steelDark', [0.054, 0.006, 0.012], [0, HG_Y + 0.019, -0.195], { bevel: 0.0014 });
  if (hi) for (let i = 0; i < 6; i++) b.cube('void', [0.0506, 0.0012, 0.006], [0, HG_Y - 0.0173, -0.33 + i * 0.022]);

  // ---------------------------------------------------------- sight
  holoSight(b, { baseY: 0.125, z: -0.02, accent: 'glowRed', w: 0.036, h: 0.032, depth: 0.044 });

  // ---------------------------------------------------------- pistol grip + trigger
  pistolGrip(b, G, { t0: -0.065, t1: 0.078, halfDepth: 0.0215, width: 0.034, mat: 'poly', panel: 'grip' });
  triggerGuard(b, 0.006, 0.06, 0.046, 0.014, 0.0065, 0.008, 'steelDark');
  b.part('trigger', [0, 0.044, -0.034], null);
  b.box('paintRed', [0.0055, 0.03, 0.0075], [0, 0.028, -0.034], { bevel: 0.0014, rot: [0.22, 0, 0] });

  // ---------------------------------------------------------- short stock
  b.use('body');
  const stock = [[-0.08, 0.11], [-0.22, 0.104], [-0.255, 0.1], [-0.262, 0.036], [-0.22, 0.04], [-0.12, 0.064], [-0.08, 0.066]];
  b.ext('poly', chamferPoly(stock, [0.004, 0.005, 0.005, 0.005, 0.006, 0.006, 0.004]), { width: 0.036, bevel: 0.0026 });
  b.box('rubber', [0.04, 0.072, 0.014], [0, 0.07, 0.266], { bevel: 0.0026 });
  if (hi) b.cube('void', [0.0362, 0.022, 0.06], [0, 0.084, 0.17]);

  // ---------------------------------------------------------- drum magazine (the reload part)
  b.part('mag', [0, DRUM_Y, DRUM_Z], null);
  b.cyl('poly', { r: DRUM_R, len: 0.05, axis: 'x', pos: [0, DRUM_Y, DRUM_Z], seg: 14 });
  b.cyl('steelBlack', { r: DRUM_R * 0.55, len: 0.054, axis: 'x', pos: [0, DRUM_Y, DRUM_Z], seg: 10 });
  b.cyl('paintRed', { r: DRUM_R + 0.002, len: 0.008, axis: 'x', pos: [0.022, DRUM_Y, DRUM_Z], seg: 14 });
  b.cyl('paintRed', { r: DRUM_R + 0.002, len: 0.008, axis: 'x', pos: [-0.022, DRUM_Y, DRUM_Z], seg: 14 });
  b.box('steelDark', [0.036, 0.03, 0.05], [0, 0.04, DRUM_Z], { bevel: 0.003 });          // feed tower into the receiver
  // glowing round counter around both faces
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
    const y = DRUM_Y + Math.sin(a) * DRUM_R * 0.78, z = DRUM_Z + Math.cos(a) * DRUM_R * 0.78;
    b.cube('glowRed', [0.0012, 0.006, 0.006], [-0.0262, y, z]);
    b.cube('glowRed', [0.0012, 0.006, 0.006], [0.0262, y, z]);
  }

  b.marker('muzzle', DRUM.muzzle).marker('sight', DRUM.sight).marker('ejectPort', DRUM.ejectPort);
  if (view) addDrumArms(b);
}

function addDrumArms(b) {
  addArm(b, {
    side: 'right', origin: [0, -0.03, 0.0], u: [1, 0, 0], v: G.V, t: G.T, hu: 0.02, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.34, -0.32, 0.5], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.0295, -0.0315], bend: [0.008, 0, 0] } },
  });
  addArm(b, {
    side: 'left', origin: [0, HG_Y, -0.272], u: [1, 0, 0], v: [0, 1, 0], t: [0, 0, 1], hu: 0.025, hv: 0.017, rr: 0.008, dir: 1,
    startUV: [0.01, -0.03], palmLen: 0.066,
    thumb: [[-0.026, -0.01, -0.02], [-0.032, 0.008, -0.056], [-0.032, 0.02, -0.092]], thumbUp: [-1, 0.3, 0],
    elbow: [-0.5, -0.26, 0.42], armUp: [-0.5, 1, 0],
  });
}

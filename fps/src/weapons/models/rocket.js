/**
 * Hammer - shoulder-fired rocket launcher that looks like plumbing with intent: a signal-red pressure tube in cast
 * nickel clamps, a brass pressure gauge, a flared copper venturi and a file-handle fore-grip; plus the in-flight rocket.
 */
import * as THREE from 'three';
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, ringSight, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const AXIS_Y = 0.118;
const TUBE_R = 0.053;
const RAKE = 0.3;
const G = gripFrame(RAKE, [-0.02, 0.0]);
const FORE_Z = -0.30;   // fore-grip position
const SIGHT_Y = 0.212;

export const ROCKET = {
  id: 'rocket',
  hip: [0.19, -0.245, -0.5],
  adsDistance: 0.3,
  sight: [0, SIGHT_Y, -0.12],
  muzzle: [0, AXIS_Y, -0.56],
  ejectPort: null,
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildRocketLauncher(b, view) {
  const hi = b.hi, SEG = 18;
  b.use('body');

  // ---------------------------------------------------------- pressure tube, cream band, script
  b.cyl('paintRed', { r: TUBE_R, len: 0.76, pos: [0, AXIS_Y, -0.13], seg: SEG });
  b.cyl('paintWhite', { r: TUBE_R + 0.0006, len: 0.07, pos: [0, AXIS_Y, -0.375], seg: SEG });
  b.decal(labelMaterial('rk-name', 'Hammer', { w: 320, h: 112, size: 96, color: '#f3e6c8', weight: '800 italic', spacing: 2, opacity: 0.98 }), [0.14, 0.049], [-TUBE_R - 0.0008, AXIS_Y + 0.004, -0.02], { face: 'left' });
  // rolled front lip, cast clamps with bolts
  b.torus('steel', TUBE_R + 0.002, 0.0062, [0, AXIS_Y, -0.51], { ts: 5, rs: SEG });
  for (const z of [0.17, -0.115, -0.3]) {
    b.lathe('steel', [[TUBE_R, 0], [TUBE_R + 0.0055, 0.003], [TUBE_R + 0.0055, 0.021], [TUBE_R, 0.024]], { seg: SEG, axis: 'z', pos: [0, AXIS_Y, z + 0.012] });
    b.box('steel', [0.022, 0.02, 0.02], [-0.0, AXIS_Y + TUBE_R + 0.008, z], { bevel: 0.004 });
    if (hi) b.cyl('brass', { r: 0.006, len: 0.03, axis: 'x', pos: [0, AXIS_Y + TUBE_R + 0.01, z], seg: 6 });
  }
  // copper venturi
  b.lathe('copper', [[TUBE_R, 0], [0.047, -0.03], [0.046, -0.05], [0.055, -0.085], [0.072, -0.115], [0.07, -0.1165], [0.05, -0.085]], { seg: SEG, axis: 'z', pos: [0, AXIS_Y, 0.25] });
  b.cyl('void', { r: 0.048, len: 0.002, pos: [0, AXIS_Y, 0.33], seg: 16 });

  // ---------------------------------------------------------- pressure gauge facing the player, with its copper pipe
  b.cyl('brass', { r: 0.024, len: 0.022, pos: [-0.052, AXIS_Y + 0.045, 0.045], seg: 16, exact: true, rot: [0, -0.35, 0] });
  b.cyl('porcelain', { r: 0.0205, len: 0.0225, pos: [-0.0523, AXIS_Y + 0.045, 0.0458], seg: 16, exact: true, rot: [0, -0.35, 0] });
  if (hi) {
    const n = [Math.sin(-0.35), 0, Math.cos(-0.35)], P = [-0.052 + n[0] * 0.0125, AXIS_Y + 0.045, 0.045 + n[2] * 0.0125];
    for (let i = 0; i < 5; i++) {
      const a = -2.1 + i * 1.05;
      b.cube(i > 3 ? 'paintRed' : 'steelBlack', [0.0014, 0.0045, 0.0008], [P[0] + Math.sin(a) * 0.016 * n[2], P[1] + Math.cos(a) * 0.016, P[2] - Math.sin(a) * 0.016 * n[0]], { rot: [0, -0.35, -a, 'YXZ'] });
    }
    b.cube('paintRed', [0.0016, 0.016, 0.0012], [P[0] + 0.004, P[1] + 0.005, P[2] + 0.0006], { rot: [0, -0.35, -0.8, 'YXZ'] });
    b.pipe('copper', [[-0.05, AXIS_Y + 0.03, 0.03], [-0.062, AXIS_Y, 0.01], [-0.06, AXIS_Y - 0.02, -0.04], [-0.0565, AXIS_Y - 0.012, -0.11]], 0.0034, { steps: 12 });
  }

  // ---------------------------------------------------------- cast grip housing, grip, trigger
  b.ext('steel', roundPoly([[-0.075, 0.072], [0.09, 0.072], [0.075, 0.034], [-0.05, 0.03]], [0.004, 0.004, 0.016, 0.016], 3), { width: 0.04, bevel: 0.006, soft: 2, inset: true });
  pistolGrip(b, G, { t0: -0.058, t1: 0.074, halfDepth: 0.0215, width: 0.035, mat: 'wood', cap: 'brass' });
  triggerGuard(b, 0.014, 0.066, 0.036, 0.006, 'steel');
  trigger(b, 0.036, -0.038);
  if (hi) screws(b, [[-0.02, 0.052, -0.06], [-0.02, 0.052, 0.045]], -1, 0.0042);

  // ---------------------------------------------------------- file-handle fore-grip
  b.box('steel', [0.03, 0.026, 0.034], [0, 0.056, FORE_Z], { bevel: 0.006 });
  b.lathe('steel', [[0.0155, 0.048], [0.017, 0.044], [0.017, 0.032], [0.0155, 0.03]], { seg: 16, axis: 'y', pos: [0, 0.0, FORE_Z] });
  b.lathe('wood', [[0.0145, 0.03], [0.0175, 0.018], [0.0205, -0.014], [0.0205, -0.04], [0.0175, -0.064], [0.0195, -0.08], [0.0165, -0.092], [0, -0.095]], { seg: 16, axis: 'y', pos: [0, 0.0, FORE_Z] });

  // ---------------------------------------------------------- leather shoulder saddle
  b.ext('leather', roundPoly([[-0.09, 0.074], [-0.215, 0.074], [-0.215, 0.046], [-0.15, 0.056], [-0.09, 0.048]], [0.004, 0.004, 0.01, 0.05, 0.01], 3), { width: 0.062, bevel: 0.01, soft: 2, inset: true });

  // ---------------------------------------------------------- ring sight and a rear peg
  ringSight(b, { y: SIGHT_Y, z: ROCKET.sight[2], r: 0.021, base: AXIS_Y + TUBE_R + 0.012 });

  // ---------------------------------------------------------- loaded round (animatable: hidden after firing)
  b.part('mag', [0, AXIS_Y, -0.5], null); // the loaded round (also exposed as parts.rocket)
  b.lathe('paintWhite', [[0.046, 0], [0.047, 0.02], [0.0445, 0.06], [0.038, 0.095]], { seg: SEG, axis: 'z', pos: [0, AXIS_Y, -0.5] });
  b.lathe('paintRed', [[0.038, 0.095], [0.0275, 0.128], [0.0135, 0.15]], { seg: SEG, axis: 'z', pos: [0, AXIS_Y, -0.5] });
  b.lathe('brass', [[0.0135, 0.148], [0.0135, 0.158], [0.007, 0.164], [0.0045, 0.182], [0, 0.183]], { seg: 14, axis: 'z', pos: [0, AXIS_Y, -0.5] });
  b.use('body');

  b.marker('muzzle', ROCKET.muzzle).marker('sight', ROCKET.sight);
  if (view) addLauncherArms(b);
}

function addLauncherArms(b) {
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

/**
 * Rocket projectile: cream body, red nose with a brass fuze, four swept red fins, a copper nozzle and the exhaust flame.
 * @param {import('./ModelKit.js').ModelBuilder} b
 */
export function buildRocketProjectile(b) {
  b.use('body');
  const R = 0.042;
  b.cyl('paintWhite', { r: R, len: 0.24, pos: [0, 0, 0.12], seg: 14 });
  b.lathe('paintRed', [[R, 0], [0.039, 0.05], [0.028, 0.095], [0.014, 0.125]], { seg: 14, axis: 'z', pos: [0, 0, 0] });
  b.lathe('brass', [[0.014, 0.123], [0.014, 0.134], [0.006, 0.142], [0.004, 0.164], [0, 0.165]], { seg: 10, axis: 'z', pos: [0, 0, 0] });
  b.cyl('steel', { r: R + 0.0015, len: 0.01, pos: [0, 0, 0.004], seg: 14 });
  b.cyl('paintRed', { r: R + 0.0008, len: 0.02, pos: [0, 0, 0.1], seg: 14 });
  b.cyl('copper', { r: 0.047, r2: 0.032, len: 0.06, pos: [0, 0, 0.27], seg: 14 });
  b.cyl('glowOrange', { r: 0.034, len: 0.004, pos: [0, 0, 0.3], seg: 10 });
  const fin = [[-0.16, R - 0.004], [-0.235, R - 0.004], [-0.31, R + 0.03], [-0.315, R + 0.058], [-0.27, R + 0.056]]; // (forward, out)
  for (let k = 0; k < 4; k++) b.ext('paintRed', fin, { width: 0.005, bevel: 0.0008, rot: [0, 0, k * Math.PI / 2] });
  b.marker('flame', [0, 0, 0.3]);
}

/**
 * Additive exhaust flame geometry: cones pointing +Z with their base at z = 0, vertex-coloured from a hot core to a
 * black (= invisible under additive blending) tip.
 * @returns {THREE.BufferGeometry[]}
 */
export function flameGeometry(len = 0.3, r = 0.036) {
  const parts = [];
  const mk = (rr, ll, c0, c1) => {
    const g = new THREE.ConeGeometry(rr, ll, 8, 2, true);
    g.rotateX(Math.PI / 2);        // apex -> +Z
    g.translate(0, 0, ll / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getZ(i) / ll));
      const k = Math.pow(1 - t, 1.3);
      col[i * 3] = c0[0] * k + c1[0] * (1 - k);
      col[i * 3 + 1] = c0[1] * k + c1[1] * (1 - k);
      col[i * 3 + 2] = c0[2] * k + c1[2] * (1 - k);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.toNonIndexed();
  };
  parts.push(mk(r, len, [1.0, 0.5, 0.1], [0, 0, 0]));
  parts.push(mk(r * 0.55, len * 0.62, [1.0, 0.92, 0.7], [0, 0, 0]));
  return parts;
}

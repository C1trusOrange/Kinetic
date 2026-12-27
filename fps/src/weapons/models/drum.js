/**
 * Thresher - automatic shotgun from a farm-machinery catalogue: orange enamel body, a louvred barrel jacket, a row of cooling
 * fins, and an open spoked drum full of visible shells that indexes one notch per shot (part `index`, inside `mag`).
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, ringSight, spokedWheel, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.09;
const HG_Y = 0.06;            // handguard axis
const RAKE = 0.3;
const G = gripFrame(RAKE, [-0.03, 0.0]);
const DRUM_Z = -0.105;
const DRUM_Y = -0.012;
const DRUM_R = 0.062;
const SHELLS = 8;

export const DRUM = {
  id: 'drum',
  hip: [0.14, -0.19, -0.4],
  adsDistance: 0.27,
  sight: [0, 0.158, -0.1],
  muzzle: [0, BORE, -0.5],
  ejectPort: [0.027, 0.095, -0.03],
  /** the drum steps this many radians about X per shot (WeaponSystem) */
  index: Math.PI * 2 / SHELLS,
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildDrum(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- body: a rounded bonnet over the works
  const rec = [[-0.09, 0.054], [-0.09, 0.1], [-0.05, 0.124], [0.13, 0.128], [0.2, 0.116], [0.2, 0.056], [0.17, 0.044], [-0.05, 0.044]];
  b.ext('paintOrange', roundPoly(rec, [0.012, 0.014, 0.03, 0.04, 0.012, 0.01, 0.01, 0.02], 4), { width: 0.052, bevel: 0.009, soft: 2, inset: true });
  b.box('paintWhite', [0.0532, 0.012, 0.25], [0, 0.0655, -0.06], { bevel: 0.003 });
  b.decal(labelMaterial('drum-name', 'Thresher', { w: 256, h: 80, size: 66, color: '#f3e6c8', weight: '800 italic', spacing: 1 }), [0.088, 0.0275], [-0.0265, 0.095, -0.075]);
  if (hi) {
    screws(b, [[-0.026, 0.112, 0.05], [-0.026, 0.08, 0.07], [-0.026, 0.108, -0.18]], -1, 0.004, 'steel');
    b.box('steelBlack', [0.003, 0.018, 0.055], [0.0255, 0.1, -0.03], { bevel: 0.001 });              // ejection port
    for (let i = 0; i < 6; i++) b.cube('steel', [0.03, 0.011, 0.003], [0, 0.1295, 0.045 - i * 0.011]);   // cooling fins
  }

  // ---------------------------------------------------------- louvred barrel jacket and mouth
  b.cyl('steelBlack', { r: 0.0135, len: 0.29, pos: [0, BORE, -0.34], seg: 14 });
  b.lathe('steel', [[0.02, 0], [0.0275, 0.004], [0.0275, 0.2], [0.023, 0.21], [0.0135, 0.212]], { seg: 18, axis: 'z', pos: [0, BORE + 0.004, -0.2] });
  if (hi) for (let i = 0; i < 5; i++) for (const a of [0.75, 2.39]) {
    b.box('void', [0.0125, 0.0022, 0.013], [Math.cos(a) * 0.0272, BORE + 0.004 + Math.sin(a) * 0.0272, -0.232 - i * 0.036], { bevel: 0, rot: [0, 0, a - Math.PI / 2] });
  }
  b.lathe('steelBlack', [[0.0135, 0], [0.019, 0.004], [0.019, 0.03], [0.024, 0.06], [0.0215, 0.061], [0.0135, 0.04]], { seg: 16, axis: 'z', pos: [0, BORE, -0.44] });
  b.cyl('void', { r: 0.0138, len: 0.001, pos: [0, BORE, -0.4815], seg: 12 });

  // ---------------------------------------------------------- wooden handguard (support hand) under the jacket
  const hg = roundPoly([[-0.025, HG_Y - 0.018], [0.025, HG_Y - 0.018], [0.0265, HG_Y + 0.016], [-0.0265, HG_Y + 0.016]], [0.012, 0.012, 0.004, 0.004], 2);
  b.ext('wood', hg, { axis: 'z', z0: -0.352, z1: -0.196, bevel: 0.006, soft: 2, inset: true });
  b.box('steel', [0.03, 0.03, 0.008], [0, HG_Y + 0.004, -0.356], { bevel: 0.002 });

  // ---------------------------------------------------------- grip, trigger, stock
  pistolGrip(b, G, { t0: -0.055, t1: 0.076, halfDepth: 0.0215, width: 0.035, mat: 'wood', cap: 'steel', medal: 'steel' });
  triggerGuard(b, 0.008, 0.052, 0.048, 0.014, 'steel');
  trigger(b, 0.047, -0.03, 'steel');
  const stock = [[-0.07, 0.112], [-0.16, 0.106], [-0.255, 0.112], [-0.262, 0.018], [-0.19, 0.04], [-0.12, 0.066], [-0.07, 0.068]];
  b.ext('wood', roundPoly(stock, [0.003, 0.04, 0.01, 0.012, 0.04, 0.03, 0.003], 3), { width: 0.038, bevel: 0.008, soft: 2, inset: true });
  b.ext('rubber', roundPoly([[-0.25, 0.114], [-0.272, 0.114], [-0.279, 0.016], [-0.257, 0.016]], 0.006, 1), { width: 0.042, bevel: 0.006, inset: true });
  // charging crank handle on the left
  b.part('bolt', [0, 0.1, 0.0], null);
  b.cyl('steel', { r: 0.0042, len: 0.016, axis: 'x', pos: [-0.032, 0.112, -0.012], seg: 8 });
  b.sphere('rubber', 0.0095, [-0.044, 0.112, -0.012], { ws: 12, hs: 8 });
  b.use('body');

  // ---------------------------------------------------------- open drum: two spoked side plates and a ring of shells
  b.part('mag', [0, DRUM_Y, DRUM_Z], null);
  b.box('steel', [0.034, 0.036, 0.05], [0, 0.036, DRUM_Z], { bevel: 0.006 });          // feed tower into the body
  b.part('index', [0, DRUM_Y, DRUM_Z], 'mag');
  for (const sx of [-1, 1]) spokedWheel(b, { pos: [sx * 0.027, DRUM_Y, DRUM_Z], r: DRUM_R, spokes: 5, rim: 'paintWhite', tube: 0.0042, hub: 'steel' });
  b.cyl('steel', { r: 0.01, len: 0.06, axis: 'x', pos: [0, DRUM_Y, DRUM_Z], seg: 12 });
  for (let i = 0; i < SHELLS; i++) {
    const a = (i + 0.5) / SHELLS * Math.PI * 2, y = DRUM_Y + Math.sin(a) * 0.0455, z = DRUM_Z + Math.cos(a) * 0.0455;
    b.cyl('paintRed', { r: 0.0112, len: 0.036, axis: 'x', pos: [0.0035, y, z], seg: hi ? 7 : 5, cap: false });
    b.cyl('brass', { r: 0.0118, len: 0.009, axis: 'x', pos: [-0.019, y, z], seg: hi ? 7 : 5 });
  }
  b.use('body');

  ringSight(b, { y: DRUM.sight[1], z: DRUM.sight[2], r: 0.02, base: 0.122, mat: 'steel' });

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

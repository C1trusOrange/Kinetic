/**
 * AR-7 "Pulse" - flywheel rifle. A bottle-green enamel body, a brass flywheel on each flank that every shot kicks round
 * (part `wheel`), a recoil spring coiled round the bare barrel, plywood furniture and an anti-aircraft ring sight.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, ringSight, spokedWheel, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.098;
const RAKE = 0.384;
const G = gripFrame(RAKE, [-0.04, 0.0]);
const WHEEL = [0, 0.092, 0.075];

export const RIFLE = {
  id: 'rifle',
  hip: [0.14, -0.19, -0.4],
  adsDistance: 0.3,
  sight: [0, 0.158, -0.15],
  muzzle: [0, BORE, -0.615],
  ejectPort: [0.026, 0.112, -0.035],
  /** flywheels: spun about X by every shot (WeaponSystem) */
  wheel: { axis: 'x', kick: 26, drag: 2.2, idle: 0 },
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildRifle(b, view) {
  const hi = b.hi;
  b.use('body');

  // ---------------------------------------------------------- body: a rounded casting, tall over the flywheel
  const body = [[-0.122, 0.07], [-0.122, 0.125], [-0.02, 0.134], [0.19, 0.125], [0.2, 0.07], [0.105, 0.036], [0.04, 0.03], [-0.07, 0.034]];
  b.ext('paintGreen', roundPoly(body, [0.02, 0.026, 0.05, 0.016, 0.02, 0.02, 0.02, 0.03], 4), { width: 0.05, bevel: 0.009, soft: 2, inset: true });
  // nickel band and maker's plate
  b.box('steel', [0.052, 0.012, 0.2], [0, 0.0555, -0.06], { bevel: 0.004 });
  b.box('brass', [0.0022, 0.03, 0.07], [-0.0252, 0.1, -0.075], { bevel: 0.0008 });
  b.decal(labelMaterial('rifle-name', 'AR-7\nPULSE', { w: 192, h: 84, size: 36, color: '#2b1c08', weight: '700', spacing: 3 }), [0.062, 0.027], [-0.0266, 0.1, -0.075]);
  if (hi) {
    screws(b, [[-0.0252, 0.112, -0.105], [-0.0252, 0.088, -0.045], [-0.025, 0.112, 0.0], [-0.025, 0.076, -0.005]], -1);
    b.box('steelBlack', [0.004, 0.018, 0.05], [0.0246, 0.108, -0.035], { bevel: 0.0014 });         // ejection port
  }

  // ---------------------------------------------------------- flywheels (one axle through the body)
  b.part('wheel', WHEEL, null);
  for (const sx of [-1, 1]) spokedWheel(b, { pos: [sx * 0.0325, WHEEL[1], WHEEL[2]], r: 0.036, spokes: 5, tube: 0.0046 });
  b.cyl('steel', { r: 0.005, len: 0.082, axis: 'x', pos: WHEEL, seg: 10 });
  b.use('body');

  // ---------------------------------------------------------- plywood fore-end, spring-wrapped barrel, copper bell
  const fore = roundPoly([[-0.03, BORE - 0.031], [0.03, BORE - 0.031], [0.028, BORE + 0.026], [-0.028, BORE + 0.026]], [0.014, 0.014, 0.012, 0.012], 2);
  b.ext('ply', fore, { axis: 'z', z0: -0.37, z1: -0.196, bevel: 0.005, soft: 2, inset: true });
  if (hi) for (let i = 0; i < 3; i++) b.box('void', [0.0604, 0.006, 0.03], [0, BORE + 0.01, -0.235 - i * 0.045], { bevel: 0.002 });
  b.cyl('steel', { r: 0.0215, len: 0.01, pos: [0, BORE, -0.374], seg: 16 });
  b.cyl('steelBlack', { r: 0.0098, len: 0.22, pos: [0, BORE, -0.48], seg: 12 });
  b.spring('steel', { y: BORE, z0: -0.49, z1: -0.379, r: 0.0158, wire: 0.0024, turns: 5 });
  b.cyl('brass', { r: 0.0195, len: 0.009, pos: [0, BORE, -0.494], seg: 16 });
  b.lathe('copper', [[0.0098, 0], [0.0125, 0.004], [0.0125, 0.05], [0.0155, 0.078], [0.0225, 0.0985], [0.012, 0.085]], { seg: 16, axis: 'z', pos: [0, BORE, -0.518] });
  b.cyl('void', { r: 0.0125, len: 0.001, pos: [0, BORE, -0.6035], seg: 12 });

  // ---------------------------------------------------------- grip, trigger
  pistolGrip(b, G, { t0: -0.062, t1: 0.076, halfDepth: 0.0215, width: 0.034, mat: 'ply', cap: 'steelBlack' });
  triggerGuard(b, 0.006, 0.06, 0.032, 0.0, 'steel');
  trigger(b, 0.03, -0.0315);

  // ---------------------------------------------------------- plywood paddle stock with a leather butt
  const stock = [[-0.11, 0.118], [-0.2, 0.108], [-0.345, 0.128], [-0.352, 0.012], [-0.27, 0.034], [-0.17, 0.07], [-0.11, 0.072]];
  b.ext('ply', roundPoly(stock, [0.004, 0.05, 0.012, 0.014, 0.04, 0.04, 0.004], 3), { width: 0.036, bevel: 0.007, soft: 2, inset: true });
  b.ext('leather', roundPoly([[-0.334, 0.129], [-0.358, 0.13], [-0.366, 0.01], [-0.342, 0.01]], 0.006, 2), { width: 0.041, bevel: 0.005, inset: true });

  // ---------------------------------------------------------- magazine: a curved nickel tin
  const mag = [[0.048, 0.036], [0.098, 0.036], [0.106, -0.04], [0.124, -0.1], [0.078, -0.112], [0.058, -0.04]];
  b.part('mag', [0, -0.03, -0.08], null);
  b.ext('steel', roundPoly(mag, [0, 0, 0.05, 0.006, 0.006, 0.05], 2), { width: 0.026, bevel: 0.005, soft: 2, inset: true });
  b.box('paintWhite', [0.03, 0.01, 0.052], [0, -0.107, -0.1015], { bevel: 0.0035, rot: [-0.26, 0, 0] });
  if (hi) for (let i = 0; i < 3; i++) b.box('steelDark', [0.0272, 0.004, 0.036], [0, -0.005 - i * 0.03, -0.08 - i * i * 0.004], { bevel: 0.0014, rot: [-0.08 - i * 0.07, 0, 0] });

  // ---------------------------------------------------------- charging knob
  b.part('bolt', [0, 0.112, 0.0], null);
  b.cyl('steel', { r: 0.0042, len: 0.02, axis: 'x', pos: [-0.032, 0.116, 0.022], seg: 8 });
  b.sphere('porcelain', 0.0085, [-0.045, 0.116, 0.022], { ws: 12, hs: 8 });
  b.use('body');

  // ---------------------------------------------------------- ring sight on the front of the body, low rear notch
  ringSight(b, { y: RIFLE.sight[1], z: RIFLE.sight[2], r: 0.0205, base: 0.12 });

  b.marker('muzzle', RIFLE.muzzle).marker('sight', RIFLE.sight).marker('ejectPort', RIFLE.ejectPort);
  if (view) addRifleArms(b);
}

function addRifleArms(b) {
  // right hand: pistol grip, index finger on the trigger, thumb over the left side of the lower receiver
  const O = [0, -0.032, 0.0];
  addArm(b, {
    side: 'right', origin: O, u: [1, 0, 0], v: G.V, t: G.T, hu: 0.0195, hv: 0.0225, rr: 0.006, dir: -1, s0: -0.014, palmLen: 0.078,
    thumb: [[0.012, 0.028, -0.048], [-0.02, 0.016, -0.09], [-0.03, -0.006, -0.108]], thumbUp: [0, 1, 0],
    elbow: [0.34, -0.32, 0.50], armUp: [0.3, 1, 0],
    fingerOverride: { 0: { target: [0.004, 0.0125, -0.0275], bend: [0.008, 0, 0] } },
  });
  // left hand: C-clamp under the handguard, thumb along the left side
  addArm(b, {
    side: 'left', origin: [0, BORE, -0.318], u: [1, 0, 0], v: [0, 1, 0], t: [0, 0, 1], hu: 0.030, hv: 0.033, rr: 0.012, dir: 1,
    startUV: [0.004, -0.045], palmLen: 0.07, spacing: 0.0172,
    thumb: [[-0.03, -0.012, -0.016], [-0.038, 0.014, -0.055], [-0.036, 0.03, -0.1]], thumbUp: [-0.4, 1, 0],
    elbow: [-0.52, -0.24, 0.42], armUp: [-0.5, 1, 0],
  });
}

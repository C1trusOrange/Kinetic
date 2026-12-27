/**
 * Javelin RG-2 - high-voltage lance: two bare copper busbars carried through four stacks of white porcelain insulators
 * (part `rings`), a glass rectifier valve glowing at the breech, a plum enamel body and a nickel crutch stock. View model:
 * the insulator filaments / channel / valve use the view-only glow materials (glowRing / glowChannel / glowCell) that
 * WeaponSystem ramps with the charge and the remaining ammo.
 */
import { roundPoly } from './ModelKit.js';
import { addArm } from './Arms.js';
import { gripFrame, pistolGrip, triggerGuard, trigger, ringSight, screws } from './parts.js';
import { labelMaterial } from './WeaponMaterials.js';

const BORE = 0.115;
const RAKE = 0.34;
const G = gripFrame(RAKE, [-0.02, 0.0]);
const SIGHT_Y = 0.18;

export const RAIL = {
  id: 'rail',
  hip: [0.17, -0.245, -0.55],
  adsDistance: 0.27,
  sight: [0, SIGHT_Y, -0.15],
  muzzle: [0, BORE, -0.968],
  ejectPort: null,
};

/**
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {boolean} view
 */
export function buildRail(b, view) {
  const hi = b.hi;
  const ringGlow = view ? 'glowRing' : 'glowAmber';
  const channelGlow = view ? 'glowChannel' : 'glowCyan';
  const cellGlow = view ? 'glowCell' : 'glowAmber';
  b.use('body');

  // ---------------------------------------------------------- plum body, open cradle at the back for the valve
  const body = [[-0.085, 0.066], [-0.085, 0.09], [-0.04, 0.136], [0.13, 0.14], [0.2, 0.118], [0.2, 0.07], [0.14, 0.052], [-0.05, 0.05]];
  b.ext('paintViolet', roundPoly(body, [0.01, 0.01, 0.03, 0.03, 0.012, 0.012, 0.03, 0.02], 4), { width: 0.05, bevel: 0.009, soft: 2, inset: true });
  b.box('brass', [0.0025, 0.03, 0.09], [-0.0248, 0.098, -0.06], { bevel: 0.001 });
  b.decal(labelMaterial('rail-name', 'Javelin', { w: 256, h: 84, size: 66, color: '#2b1408', weight: '700 italic', spacing: 2 }), [0.078, 0.0256], [-0.0263, 0.098, -0.06]);
  if (hi) screws(b, [[-0.025, 0.074, -0.14], [-0.025, 0.12, 0.0], [-0.025, 0.066, 0.025]], -1, 0.004);

  // ---------------------------------------------------------- timber fore-end
  const fore = roundPoly([[-0.027, 0.054], [0.027, 0.054], [0.026, 0.103], [-0.026, 0.103]], [0.014, 0.014, 0.004, 0.004], 2);
  b.ext('wood', fore, { axis: 'z', z0: -0.4, z1: -0.186, bevel: 0.006, soft: 2, inset: true });
  b.cyl('brass', { r: 0.0032, len: 0.0555, axis: 'x', pos: [0, 0.078, -0.21], seg: 8 });
  b.cyl('brass', { r: 0.0032, len: 0.0555, axis: 'x', pos: [0, 0.078, -0.375], seg: 8 });

  // ---------------------------------------------------------- copper busbars and the plasma channel between them
  for (const sy of [-1, 1]) {
    b.box('copper', [0.02, 0.009, 0.79], [0, BORE + sy * 0.0165, -0.55], { bevel: 0.0022 });
    // rolled-over noses that pinch the field at the muzzle
    b.cyl('copper', { r: 0.0095, len: 0.022, axis: 'x', pos: [0, BORE + sy * 0.0195, -0.945], seg: 14 });
  }
  b.cyl(channelGlow, { r: 0.0042, len: 0.74, pos: [0, BORE, -0.56], seg: 8 });

  // ---------------------------------------------------------- porcelain insulator stacks (tiny jitter while charging)
  b.part('rings', [0, BORE, -0.55], null);
  const skirt = [[0.025, -0.021], [0.038, -0.0145], [0.029, -0.007], [0.0395, 0.0], [0.029, 0.007], [0.0375, 0.0145], [0.025, 0.021]];
  for (let i = 0; i < 4; i++) {
    const z = -0.44 - i * 0.145;
    b.lathe('porcelain', skirt, { seg: hi ? 11 : 6, axis: 'z', pos: [0, BORE, z] });
    b.cyl(ringGlow, { r: 0.028, len: 0.047, pos: [0, BORE, z], seg: hi ? 9 : 6 });                  // filament glow at both ends
    b.cyl('steelBlack', { r: 0.0245, len: 0.0485, pos: [0, BORE, z], seg: hi ? 9 : 5 });
  }
  b.use('body');

  // ---------------------------------------------------------- rectifier valve lying in the breech cradle
  const VZ = 0.17, VY = 0.1;
  b.cyl('bakelite', { r: 0.031, len: 0.03, pos: [0, VY, VZ - 0.075], seg: 18 });
  b.cyl('brass', { r: 0.0325, len: 0.006, pos: [0, VY, VZ - 0.059], seg: 18 });
  b.cyl('steelBlack', { r: 0.0115, len: 0.07, pos: [0, VY, VZ - 0.02], seg: 10 });                 // anode
  for (const a of [0.5, 2.6, 4.7]) b.limb(cellGlow, [Math.cos(a) * 0.017, VY + Math.sin(a) * 0.017, VZ - 0.052], [Math.cos(a) * 0.014, VY + Math.sin(a) * 0.014, VZ + 0.024], 0.0022, 0.0022, { seg: 5 });
  b.lathe('lens', [[0.0265, 0.056], [0.0285, 0.04], [0.0285, -0.012], [0.024, -0.034], [0.012, -0.046], [0, -0.049]], { seg: 14, axis: 'z', pos: [0, VY, VZ] });
  b.sphere('brass', 0.0065, [0, VY, VZ + 0.05], { ws: 10, hs: 6 });

  // ---------------------------------------------------------- nickel crutch stock around the valve
  for (const sx of [-1, 1]) {
    b.pipe('steel', [[sx * 0.022, 0.068, 0.05], [sx * 0.036, 0.06, 0.12], [sx * 0.034, 0.06, 0.24], [sx * 0.014, 0.066, 0.33], [sx * 0.008, 0.07, 0.42]], 0.0058, { steps: 12, seg: 6 });
  }
  b.ext('leather', roundPoly([[-0.408, 0.138], [-0.436, 0.14], [-0.444, 0.012], [-0.416, 0.012]], 0.01, 3), { width: 0.042, bevel: 0.008, inset: true });

  // ---------------------------------------------------------- grip, trigger
  pistolGrip(b, G, { t0: -0.066, t1: 0.077, halfDepth: 0.0215, width: 0.034, mat: 'wood', cap: 'brass' });
  triggerGuard(b, 0.012, 0.064, 0.054, 0.024, 'brass');
  trigger(b, 0.054, -0.038, 'steel');

  // ---------------------------------------------------------- slug magazine: brass box with bright slugs in the window
  b.part('mag', [0, 0.02, -0.09], null);
  b.box('brass', [0.03, 0.1, 0.056], [0, 0.006, -0.09], { bevel: 0.006 });
  b.box('steelBlack', [0.034, 0.01, 0.06], [0, -0.045, -0.09], { bevel: 0.004 });
  if (hi) for (let i = 0; i < 3; i++) b.cyl('steel', { r: 0.0068, len: 0.0325, axis: 'x', pos: [0, 0.028 - i * 0.022, -0.09], seg: 12 });
  b.use('body');

  ringSight(b, { y: SIGHT_Y, z: RAIL.sight[2], r: 0.0195, base: 0.13 });

  b.marker('muzzle', RAIL.muzzle).marker('sight', RAIL.sight);
  if (view) addRailArms(b);
}

function addRailArms(b) {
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

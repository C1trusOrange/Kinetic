/**
 * Shared sub-assemblies used by several weapons: raked grips, trigger loops, ring and lens sights, handwheels.
 */
import { roundPoly } from './ModelKit.js';

/**
 * Geometry helper for a raked (tilted) grip. The grip axis passes through `axis` = [y, z] (root space, x = 0),
 * runs down and to the rear at angle `rake` (radians from vertical).
 * @param {number} rake
 * @param {number[]} axis [y, z] of the palm point
 */
export function gripFrame(rake, axis = [-0.04, 0]) {
  const s = Math.sin(rake), c = Math.cos(rake);
  const T = [0, -c, s];   // towards the heel (down + back)
  const V = [0, s, c];    // out of the back strap (up + back)
  const O = [0, axis[0], axis[1]];
  return {
    rake, T, V, O,
    /** Root-space point at grip-axis parameter t, lateral x and depth offset v (rear positive). */
    at(t, x = 0, v = 0) {
      return [x, O[1] + T[1] * t + V[1] * v, O[2] + T[2] * t + V[2] * v];
    },
    /** Side-profile polygon ([forward, up] pairs) from (t, v) pairs along the grip axis. */
    shape(tv) {
      return tv.map(([t, v]) => { const p = this.at(t, 0, v); return [-p[2], p[1]]; });
    },
  };
}

/**
 * Carved grip: a waist under the web of the hand, a palm swell and a flared heel, with a brass medallion on each side.
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {ReturnType<typeof gripFrame>} g
 * @param {{t0:number,t1:number,halfDepth:number,width:number,mat?:string,cap?:string,medal?:string|null}} o
 */
export function pistolGrip(b, g, o) {
  const mat = o.mat || 'wood', d = o.halfDepth, L = o.t1 - o.t0;
  const prof = g.shape([
    [o.t0, -d * 1.1], [o.t0 + L * 0.4, -d * 0.86], [o.t0 + L * 0.72, -d], [o.t1, -d * 1.22],
    [o.t1 + 0.004, d * 1.24], [o.t0 + L * 0.66, d * 1.06], [o.t0 + L * 0.38, d * 0.9], [o.t0, d * 1.1],
  ]);
  b.ext(mat, roundPoly(prof, [0.004, 0.02, 0.02, 0.007, 0.007, 0.02, 0.02, 0.004], 2), { width: o.width, bevel: 0.006, inset: true });
  if (o.cap) b.ext(o.cap, roundPoly(g.shape([[o.t1 - 0.004, -d * 1.24], [o.t1 + 0.003, -d * 1.24], [o.t1 + 0.007, d * 1.26], [o.t1, d * 1.26]]), 0.002, 1), { width: o.width + 0.003, bevel: 0.0014, inset: true });
  if (b.hi && o.medal !== null) {
    const p = g.at(0.022, 0, 0);
    b.cyl(o.medal || 'brass', { r: 0.0062, len: o.width + 0.0016, axis: 'x', pos: p, seg: 12 });
  }
}

/** Bent-wire trigger loop. Coordinates in (forward, up); f0 = rear leg, f1 = front leg. */
export function triggerGuard(b, f0, f1, yTop, yBot, mat = 'steel', r = 0.0032) {
  const m = (f0 + f1) / 2;
  b.pipe(mat, [[0, yTop, -f0], [0, yBot + (yTop - yBot) * 0.3, -f0 - 0.002], [0, yBot, -m + 0.012], [0, yBot, -m - 0.012], [0, yBot + (yTop - yBot) * 0.3, -f1 + 0.002], [0, yTop, -f1]], r, { seg: 5, steps: 10 });
}

/**
 * Curved trigger blade as the animated part `trigger`.
 * @param {number} y pivot height
 * @param {number} z
 */
export function trigger(b, y, z, mat = 'brass', len = 0.028) {
  b.part('trigger', [0, y, z], null);
  const f = -z;
  b.ext(mat, roundPoly([[f - 0.004, y + 0.004], [f + 0.004, y + 0.004], [f + 0.0015, y - len * 0.55], [f + 0.0065, y - len], [f + 0.0025, y - len - 0.001], [f - 0.0045, y - len * 0.55]], 0.002, 1), { width: 0.006, bevel: 0.001 });
  b.use('body');
}

/**
 * Ring sight: a thin hoop on a stalk with cross-wires and a lit bead at the centre (old anti-aircraft ring sights).
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {{x?:number, y:number, z:number, r?:number, base:number, mat?:string, wires?:boolean, dot?:string}} o y = sight height, base = where the stalk starts
 */
export function ringSight(b, o) {
  const x = o.x ?? 0, r = o.r ?? 0.018, mat = o.mat || 'brass';
  b.torus(mat, r, 0.0017, [x, o.y, o.z], { ts: 4, rs: 16 });
  b.cyl(mat, { r: 0.0036, r2: 0.0024, len: Math.max(0.002, o.y - r - o.base), axis: 'y', pos: [x, (o.y - r + o.base) / 2, o.z], seg: 8 });
  if (o.wires !== false && b.hi) {
    const inner = 0.007, L = r - inner;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      b.cube('steelBlack', [dx ? L : 0.0007, dy ? L : 0.0007, 0.0007], [x + dx * (inner + L / 2), o.y + dy * (inner + L / 2), o.z]);
    }
  }
  b.decal(o.dot || 'reticleDot', [0.0145, 0.0145], [x, o.y, o.z - 0.0006], { face: 'back' });
}

/**
 * Lens sight: a round glass in a turned bezel on a hinged foot, with the dot floating in it.
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {{y:number, z:number, r?:number, base:number, mat?:string}} o
 */
export function lensSight(b, o) {
  const r = o.r ?? 0.015, mat = o.mat || 'brass';
  if (!b.hi) b.torus(mat, r, 0.0028, [0, o.y, o.z], { rs: 10 });
  else b.lathe(mat, [[r, -0.006], [r + 0.0028, -0.006], [r + 0.0034, 0], [r + 0.0028, 0.006], [r, 0.006], [r, -0.006]], { seg: 20, axis: 'z', pos: [0, o.y, o.z] });
  b.decal('lens', [r * 1.4, r * 1.4], [0, o.y, o.z - 0.001], { face: 'back' });
  b.decal('reticleDot', [0.0145, 0.0145], [0, o.y, o.z - 0.0015], { face: 'back' });
  const top = o.y - r - 0.001;
  b.box(mat, [0.011, Math.max(0.003, top - o.base + 0.002), 0.011], [0, (top + o.base) / 2, o.z], { bevel: 0.0016 });
  if (b.hi) b.cyl('steel', { r: 0.0034, len: 0.018, axis: 'x', pos: [0, o.base + 0.004, o.z], seg: 10 });
}

/**
 * Spoked handwheel with its axle along X or Z, built around `pos` (the caller selects the part).
 * @param {import('./ModelKit.js').ModelBuilder} b
 * @param {{pos:number[], r:number, axis?:'x'|'z', spokes?:number, rim?:string, hub?:string, tube?:number}} o
 */
export function spokedWheel(b, o) {
  const [x, y, z] = o.pos, r = o.r, ax = o.axis || 'x', n = b.hi ? (o.spokes ?? 5) : 3;
  b.torus(o.rim || 'brass', r, o.tube ?? 0.0036, o.pos, { rot: ax === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0], ts: 4, rs: 16 });
  b.cyl(o.hub || 'steel', { r: r * 0.24, len: 0.012, axis: ax, pos: o.pos, seg: 12 });
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
    b.limb(o.rim || 'brass', o.pos, ax === 'x' ? [x, y + s, z + c] : [x + c, y + s, z], 0.0026, 0.0018, { seg: 5, capFrom: false, capTo: false });
  }
}

/** Slotted screws on a flat side (view models only). `side` -1 = left face (-X), +1 = right face (+X). */
export function screws(b, points, side = -1, r = 0.0032, mat = 'brass') {
  if (!b.hi) return;
  for (const p of points) {
    b.cyl(mat, { r, len: 0.0022, axis: 'x', pos: [p[0] + side * 0.0006, p[1], p[2]], seg: 8 });
    b.cube('void', [0.0004, 0.0007, r * 1.6], [p[0] + side * 0.0018, p[1], p[2]], { rot: [p[1] * 90, 0, 0] });
  }
}

// "Spillway": a hydroelectric dam in an alpine gorge at golden hour. ~86 x 76 m: tight halls and tunnels in the
// middle, three long lanes round the edge (closed in, with some long-range fights).
//
//   x: west(-) .. east(+)   z: north(-) .. south(+)   y: up.   Gorge walls west / east / south (+ invisible walls to
//   y 40), the reservoir behind the dam to the north.
//
//   North   Dam crest road (y 9, ~80 m: lane 1). Cover is sparse on purpose: gate hoists, the gantry crane, a parked
//           truck, barriers. The east end crosses the spillway gates to the gatehouse (sniper pad, in the open).
//           Inside the dam under the road: the inspection gallery (y 4.5), a tunnel with a dogleg at the valve
//           chamber, doors into the turbine hall, onto the west terrace, the alley bridge and the gate bays.
//   Centre  Turbine hall (x -24..16, z -30..-12): three generators on the floor, a y 4.5 gallery round the walls
//           with two steel cross bridges, crane girders and skylights overhead. The alley runs along its east side.
//   East    Spillway chute (lane 2): 10 m wide, falling 7 m from the gate bays to the stilling basin; walkway (west
//           bank) and access road (east bank) at y 4.5, two footbridges, baffle blocks in the basin.
//   West    West court: switchback stairs down the dam face (crest -> terrace -> court), valve house. Control block
//           (x -42..-24, z -6..18): lobby + switchgear hall, control room upstairs, roof at y 9 (rail pad).
//   South   Switchyard (transformers between blast walls) under the cable bridge (control room <-> turbine hall),
//           the workshop and the loading yard, then the quay and the river (lane 3, knee deep, y -2.6).
//
// Bots reach every floor by stairs (switchback, hall stairs, alley stair, control block stairs, access road stairs,
// workshop roof stair, river and basin stairs) or the two jump pads (apron -> crest, river -> workshop roof).
// The turbine hall roof, the gantry and the crane girders are grapple-only.

const T1 = 4.5;
const T2 = 9;
const RIVER = -2.6;   // river bed and stilling basin floor
const WATER = -2.1;   // river surface (knee deep)
const RES = 6.6;      // reservoir level behind the dam

const solids = [];
const add = s => { solids.push(s); return s; };

// ------------------------------------------------------------------ deterministic random
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(51023);
const rr = (a, b) => a + (b - a) * R();

// ------------------------------------------------------------------ primitives
const box = (x0, y0, z0, x1, y1, z1, mat = 'concrete', o) => add({
  type: 'box', min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...o,
});
/** Box standing on y, centred on x / z, yawed by rot. */
const obox = (x, y, z, w, h, d, rot, mat, o) => add({ type: 'box', pos: [x, y + h / 2, z], size: [w, h, d], rot, mat, ...o });
const stairs = (x0, z0, x1, z1, y0, y1, dir, mat = 'concrete', top = 'concrete_dark', o) => add({
  type: 'stairs', pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], dir, mat, top, nosing: 'metal_painted_yellow', ...o,
});
const ramp = (x0, z0, x1, z1, y0, y1, dir, mat = 'concrete', top = 'concrete_dark', o) => add({
  type: 'ramp', pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)], dir, mat, top, ...o,
});
const cyl = (x, y0, z, r, h, mat, o) => add({ type: 'cylinder', pos: [x, y0 + h / 2, z], radius: r, height: h, mat, ...o });
const pipe = (axis, x, y, z, len, r, mat = 'metal_rust', o) => add({ type: 'cylinder', pos: [x, y, z], radius: r, height: len, sides: 10, axis, mat, ...o });
const rail = (x0, y0, z0, x1, y1, z1, o) => add({ type: 'railing', from: [x0, y0, z0], to: [x1, y1, z1], ...o });
const door = (x, y, z, nx, nz, o) => add({ type: 'door', pos: [x, y, z], rot: Math.atan2(nx, nz), ...o });
const deck = (a, b, w = 2.6, railings = 'both', o) => add({ type: 'catwalk', from: a, to: b, width: w, railings, ...o });
const crate = (x, y, z, s = 1.2, rot = 0) => add({ type: 'crate', pos: [x, y + (Array.isArray(s) ? s[1] : s) / 2, z], size: s, rot });
const barrel = (x, z, y = 0, mat = 'container_orange') => add({ type: 'cylinder', pos: [x, y + 0.55, z], radius: 0.42, height: 1.1, sides: 10, mat, top: 'metal_dark' });
const cont = (x, y, z, color, rot = 0) => add({ type: 'container', pos: [x, y + 1.3, z], rot, color });
/** Emissive panel looking along (nx, nz). */
const glow = (x, y, z, w, h, nx, nz, mat = 'light_panel') => add({ type: 'panel', pos: [x, y, z], size: [w, h], rot: Math.atan2(nx, nz), mat });
/** Flush light under a ceiling whose underside is at y. */
const ceilLight = (x, y, z, w, d) => box(x - w / 2, y - 0.07, z - d / 2, x + w / 2, y, z + d / 2, 'light_panel', { collide: false });
/** Concrete K-rail barrier (1 m), rot 0 = long along X. */
const krail = (x, y, z, rot = 0, len = 3) => add({ type: 'box', pos: [x, y + 0.5, z], size: [len, 1.0, 0.6], rot, mat: 'concrete', top: 'concrete_dark', bevel: 0.1, nav: false });
/** Parapet / low wall that bots must never treat as a floor. */
const parapet = (x0, y0, z0, x1, y1, z1, mat = 'concrete_dark') => box(x0, y0, z0, x1, y1, z1, mat, { nav: false });
/** Invisible boundary wall. */
const inv = (x0, y0, z0, x1, y1, z1) => box(x0, y0, z0, x1, y1, z1, 'concrete', { visible: false, nav: false });

/**
 * Straight wall along X (axis 'x', centred on z = at) or along Z (axis 'z', centred on x = at) from a0 to a1,
 * y0..y1, thickness t, with rectangular holes [centre, width, bottom, top] (stacked holes in one column are fine).
 */
function wall(axis, at, a0, a1, y0, y1, t, mat, holes = [], o) {
  const H = holes.map(([c, w, h0, h1]) => [c - w / 2, c + w / 2, Math.max(y0, h0), Math.min(y1, h1)]).filter(h => h[3] > h[2]);
  const cuts = [a0, a1];
  for (const h of H) for (const v of [h[0], h[1]]) if (v > a0 && v < a1) cuts.push(v);
  const xs = [...new Set(cuts)].sort((p, q) => p - q);
  const seg = (s0, s1, ya, yb) => {
    if (s1 - s0 < 0.01 || yb - ya < 0.01) return;
    if (axis === 'x') box(s0, ya, at - t / 2, s1, yb, at + t / 2, mat, o);
    else box(at - t / 2, ya, s0, at + t / 2, yb, s1, mat, o);
  };
  let run = null;   // start of a run of solid full-height strips (merged into one box)
  for (let i = 0; i + 1 < xs.length; i++) {
    const s0 = xs[i], s1 = xs[i + 1], mid = (s0 + s1) / 2;
    const hs = H.filter(h => h[0] < mid && h[1] > mid).sort((p, q) => p[2] - q[2]);
    if (!hs.length) { if (run === null) run = s0; continue; }
    if (run !== null) { seg(run, s0, y0, y1); run = null; }
    let cy = y0;
    for (const h of hs) { seg(s0, s1, cy, h[2]); cy = Math.max(cy, h[3]); }
    seg(s0, s1, cy, y1);
  }
  if (run !== null) seg(run, a1, y0, y1);
}

/** Painted frame round a door in a wall of thickness t (both faces): jambs + lintel, no collision. */
function frame(axis, at, t, c, w, h0, h1, mat = 'metal_painted_yellow') {
  const p = t / 2 + 0.06, j = 0.18;
  const B = (s0, s1, ya, yb) => (axis === 'x'
    ? box(s0, ya, at - p, s1, yb, at + p, mat, { collide: false })
    : box(at - p, ya, s0, at + p, yb, s1, mat, { collide: false }));
  B(c - w / 2 - j, c - w / 2 + 0.02, h0, h1 + j);
  B(c + w / 2 - 0.02, c + w / 2 + j, h0, h1 + j);
  B(c - w / 2 - j, c + w / 2 + j, h1 - 0.02, h1 + j);
}

/** Lamp post on the crest parapet, the arm reaching over the road (+z). */
function lampPost(x, y, z) {
  cyl(x, y, z, 0.1, 4.4, 'metal_dark', { sides: 6, collide: false });
  box(x - 0.12, y + 4.3, z, x + 0.12, y + 4.48, z + 1.5, 'metal_dark', { collide: false });
  box(x - 0.16, y + 4.2, z + 0.9, x + 0.16, y + 4.3, z + 1.55, 'light_panel', { collide: false });
}

/**
 * Gorge wall: a row of faceted rock frustums along a line - axis 'x' = along X at z = at ('z': along Z at x = at),
 * from a0 to a1. `inward` (+1 / -1) points at the arena; `out` = how far a corner may poke out past the line (m).
 */
function cliffRow(axis, at, a0, a1, inward, y0, top, out = 0.5, o = {}) {
  const n = Math.max(2, Math.round(Math.abs(a1 - a0) / 6.5) + 1);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / (n - 1);
    const r = rr(5, 7.5);
    const c = at - inward * (r - out + rr(0, 0.6));
    const [x, z] = axis === 'x' ? [a, c] : [c, a];
    cyl(x, y0, z, r, top - y0 + rr(-4, 3), 'gorge_rock', { radiusTop: r * rr(0.45, 0.7), sides: 6, flat: true, rot: rr(0, 6.3), top: 'grass', ...o });
  }
}

function pine(x, y, z, h = rr(5, 8)) {
  cyl(x, y, z, h * 0.24, h, 'grass', { radiusTop: 0, sides: 7, rot: rr(0, 1), collide: false });
}

/** Steel plate under a jump pad. */
function padPlate(x, y, z) {
  box(x - 1.6, y - 0.4, z - 1.6, x + 1.6, y + 0.05, z + 1.6, 'metal_dark', { top: 'hazard' });
}

// ================================================================== 0. GROUND, RIVER, BASIN
const G = (x0, z0, x1, z1, top) => box(x0, -4, z0, x1, 0, z1, 'concrete', { top });
G(-42, -30, -24, 18, 'concrete_floor');   // west court + control block
G(-24, -30, 16, -12, 'stone_tiles');      // turbine hall floor
G(16, -30, 22, -12, 'asphalt');           // alley
G(-24, -12, 22, -6, 'asphalt');           // apron
G(-24, -6, 10, 14, 'roof_gravel');        // switchyard
G(10, -6, 22, 14, 'asphalt');             // loading yard (north)
G(10, 14, 28, 30, 'asphalt');             // loading yard (south) + basin edge
G(-24, 14, 10, 26, 'concrete_floor');     // workshop + west lane
G(-42, 18, -24, 26, 'asphalt');           // parking
G(-42, 26, 10, 30, 'concrete_floor');     // quay
box(-42, 0, 29.65, 28, 0.02, 30, 'hazard', { collide: false });                    // quay edge
box(-46, -6, 30, 48, RIVER, 42, 'rock');                                            // river bed
box(-42, RIVER, 30, 44, WATER, 36.6, 'water', { collide: false, shadow: false });
box(28, -6, 14, 44, RIVER, 30, 'concrete', { top: 'concrete_dark' });               // stilling basin
box(28, RIVER, 14, 44, WATER, 30, 'water', { collide: false, shadow: false });

// ================================================================== 1. DAM, CREST ROAD, INSPECTION GALLERY
// The dam body is built round the gallery voids (floor T1, ceiling 7.6): west half z -34..-31 (x -36..-8),
// valve chamber x -8..-2 (z -37.5..-31), east half z -37.5..-34.5 (x -2..26) with side passages to two doors.
box(-42, -4, -40, 26, T1, -30, 'concrete', { top: 'concrete_floor' });     // foundation = gallery floor
box(-42, T1, -40, 26, 7.6, -37.5);                                          // north block
box(-42, T1, -37.5, -8, 7.6, -34);                                          // beside the west half
box(-42, T1, -34, -36, 7.6, -31);                                           // west end cap
box(-2, T1, -34.5, 4.9, 7.6, -31);                                          // east half: south side, between doors
box(7.1, T1, -34.5, 17.9, 7.6, -31);
box(20.1, T1, -34.5, 26, 7.6, -31);
box(-42, 7.6, -40, 26, T2, -31, 'concrete', { top: 'asphalt' });            // crest road slab = gallery ceiling
// dam face (gallery south wall): parapet to 10.1, the turbine hall's upper north wall (brick) to 12.4
wall('x', -30.5, -42, -24, T1, 10.1, 1, 'concrete', [[-40.7, 2.6, T2, 99], [-30, 2.2, T1, 7.0]], { nav: false });
wall('x', -30.5, -24, 16, T1, 12.4, 1, 'brick', [[-14, 2.2, T1, 7.0], [6, 2.2, T1, 7.0]]);
wall('x', -30.5, 16, 26, T1, 10.1, 1, 'concrete', [[19, 2.2, T1, 7.0]], { nav: false });
for (const c of [-30, -14, 6, 19]) frame('x', -30.5, 1, c, 2.2, T1, 7.0);
// gallery fittings: valve chamber penstock, pipe runs, ceiling lights, numbered bulkheads
cyl(-5, T1, -34.25, 1.05, 3.1, 'metal_rust', { sides: 14 });
cyl(-5, 5.4, -34.25, 1.2, 0.3, 'metal_dark', { sides: 14 });
cyl(-5, 6.9, -34.25, 1.2, 0.3, 'metal_dark', { sides: 14 });
pipe('z', -5, 6.0, -36.1, 0.3, 0.55, 'metal_painted_yellow', { sides: 12, collide: false });   // hand wheel
pipe('z', -5, 6.0, -35.65, 0.9, 0.09, 'metal_dark', { collide: false });                       // and its spindle
pipe('x', -22, 7.05, -33.7, 28, 0.2, 'metal_rust', { collide: false });
pipe('x', 12, 7.05, -37.2, 28, 0.2, 'metal_rust', { collide: false });
for (const x of [-32, -24, -16]) ceilLight(x, 7.6, -32.5, 1.8, 0.4);
for (const x of [2, 10, 18, 24]) ceilLight(x, 7.6, -36, 1.8, 0.4);
ceilLight(-5, 7.6, -31.8, 1.8, 0.4);
glow(-8.05, 6.4, -32.5, 1.2, 0.3, -1, 0, 'neon_amber');      // chamber signs
glow(-1.95, 6.4, -36, 1.2, 0.3, 1, 0, 'neon_amber');
for (const [x, z] of [[-8.05, -32.5], [-1.95, -36]]) for (const d of [-0.45, 0.45]) cyl(x, 6.54, z + d, 0.02, 1.06, 'metal_dark', { sides: 4, collide: false });   // hung from the ceiling

// spillway section (x 26..40): sill at T1, three piers carrying the crest bridge, radial gates
box(26, -6, -40, 40, T1, -30, 'concrete', { top: 'concrete_dark' });
box(26, T1, -40, 28, 7.6, -37.5);
box(26, T1, -34.5, 28, 7.6, -30);
box(26, 7.0, -37.5, 28, 7.6, -34.5);                                         // gallery portal lintel
box(32.5, T1, -40, 33.5, 7.6, -30.6);
cyl(33, T1, -30.6, 0.5, 3.1, 'concrete', { sides: 10 });                     // pier nose
box(38, T1, -40, 40, 7.6, -30);
box(26, 7.6, -40, 40, T2, -31, 'concrete', { top: 'asphalt' });             // crest bridge deck
rail(26.4, T2, -31.15, 40, T2, -31.15);
for (const [x0, x1] of [[28, 32.5], [33.5, 38]]) box(x0, T1, -38.6, x1, 7.3, -38.2, 'metal_rust');   // gate leaves
box(28, T1, -40, 38, RES, -38.6, 'water', { collide: false, shadow: false }); // reservoir behind the gates
// east abutment + gatehouse (x 40..44)
box(40, -6, -40, 44, T2, -30, 'concrete', { top: 'asphalt' });
wall('x', -39.8, 40, 44, T2, 12.6, 0.4, 'concrete');
wall('z', 43.8, -39.6, -33.4, T2, 12.6, 0.4, 'concrete');
wall('x', -33.2, 40, 44, T2, 12.6, 0.4, 'concrete', [[42.1, 1.8, 10.3, 11.7]]);
wall('z', 40.2, -39.6, -33.4, T2, 12.6, 0.4, 'concrete', [[-36.4, 2.0, T2, 11.7]]);
frame('z', 40.2, 0.4, -36.4, 2.0, T2, 11.7);
box(39.7, 12.6, -40.3, 44.3, 13.0, -32.7, 'concrete', { top: 'roof_gravel' });
glow(39.96, 12.2, -36.4, 1.6, 0.36, -1, 0, 'neon_amber');
box(42.3, T2, -39.2, 43.4, 10.2, -37, 'metal_panel', { top: 'metal_dark' });  // gate control desk

// crest road: north parapet, lamp posts, gate hoists, gantry crane, truck, barriers
parapet(-42, 5.6, -40.6, 44, 10.2, -40, 'concrete');
for (const x of [-36, -24, -12, 0, 12, 24]) lampPost(x, 10.2, -40.3);
function hoist(x) {
  box(x - 2, T2, -40, x + 2, 9.35, -37.2, 'concrete_dark');
  box(x - 1.7, 9.35, -39.9, x + 1.7, 11.9, -37.5, 'metal_panel', { top: 'metal_dark' });
  box(x - 1.75, 10.6, -37.5, x + 1.75, 10.85, -37.44, 'hazard', { collide: false });
  pipe('x', x, 12.15, -38.7, 3.0, 0.25, 'metal_painted_yellow', { collide: false });   // hoist drum
}
for (const x of [-16, 4, 30.25, 35.75]) hoist(x);
for (const x of [-9.1, -2.9]) {
  for (const z of [-39.6, -31.6]) box(x - 0.4, T2, z - 0.4, x + 0.4, 16.2, z + 0.4, 'metal_painted_yellow');
  box(x - 0.5, 16.2, -40.2, x + 0.5, 17.2, -31, 'metal_painted_yellow');
}
box(-9.8, 17.2, -39.4, -2.2, 19.6, -32, 'metal_panel', { top: 'metal_dark' });    // crane machinery house
box(-6.25, 13.3, -36.05, -5.75, 17.2, -35.55, 'metal_dark', { collide: false });  // hoist ropes
box(-6.6, 12.5, -36.4, -5.4, 13.3, -35.2, 'metal_painted_yellow', { collide: false });   // hook block
// maintenance truck (body, cab, chassis, wheels)
box(-31.4, T2 + 0.55, -34.4, -26.2, T2 + 3.1, -32, 'container_white');
box(-26.2, T2 + 0.55, -34.3, -24.4, T2 + 2.6, -32.1, 'container_orange');
box(-31.3, T2 + 0.3, -34.1, -24.5, T2 + 0.6, -32.3, 'metal_dark', { collide: false });
for (const wx of [-30.2, -25.4]) for (const wz of [-34.2, -32.2]) pipe('z', wx, T2 + 0.45, wz, 0.34, 0.45, 'metal_dark', { collide: false });
krail(0.5, T2, -32.2);
krail(13.5, T2, -32.2);
krail(21.5, T2, -38.8);
crate(-37.5, T2, -38.9, 1.2, 0.2);
crate(-36.2, T2, -39.1, 1.0, -0.3);

// ================================================================== 2. TURBINE HALL (x -24..16, z -30..-12)
wall('x', -12.3, -24, 16, 0, 12.4, 0.6, 'brick', [
  [-21, 2.4, 5.4, 7.6], [-17, 3.2, 0, 3.4], [-17, 3.2, 9, 11.4], [-9, 2.4, T1, 7.3],
  [-2, 3.0, 5.4, 7.6], [-2, 3.0, 9, 11.4], [7, 3.2, 0, 3.4], [7, 3.2, 9, 11.4], [12, 2.4, 5.4, 7.6],
]);
wall('z', -23.7, -30, -12.6, 0, 12.4, 0.6, 'brick', [[-15, 3.0, 0, 3.4], [-28.1, 2.4, T1, 7.3], [-21, 3.0, 9, 11.4]]);
wall('z', 15.7, -30, -12.6, 0, 12.4, 0.6, 'brick', [[-16, 3.0, 0, 3.4], [-28.4, 2.4, T1, 7.3], [-21, 3.0, 9, 11.4]]);
for (const x of [-23.7, 15.7]) {
  frame('z', x, 0.6, x < 0 ? -15 : -16, 3, 0, 3.4);
  frame('z', x, 0.6, x < 0 ? -28.1 : -28.4, 2.4, T1, 7.3);
}
frame('x', -12.3, 0.6, -17, 3.2, 0, 3.4);
frame('x', -12.3, 0.6, 7, 3.2, 0, 3.4);
frame('x', -12.3, 0.6, -9, 2.4, T1, 7.3);
// roof with two open skylights (x -12..-9 and 1..4, z -26..-16) + parapet
const RF = 12.4, RT = 12.9;
const roofTop = { top: 'roof_gravel' };
box(-24.2, RF, -31, -12, RT, -11.8, 'concrete', roofTop);
box(-12, RF, -31, -9, RT, -26, 'concrete', roofTop);
box(-12, RF, -16, -9, RT, -11.8, 'concrete', roofTop);
box(-9, RF, -31, 1, RT, -11.8, 'concrete', roofTop);
box(1, RF, -31, 4, RT, -26, 'concrete', roofTop);
box(1, RF, -16, 4, RT, -11.8, 'concrete', roofTop);
box(4, RF, -31, 16.2, RT, -11.8, 'concrete', roofTop);
parapet(-24.2, RT, -31, 16.2, 13.6, -30.6);
parapet(-24.2, RT, -12.2, 16.2, 13.6, -11.8);
parapet(-24.2, RT, -30.6, -23.8, 13.6, -12.2);
parapet(15.8, RT, -30.6, 16.2, 13.6, -12.2);
for (const x0 of [-12, 1]) {   // skylight curbs
  box(x0 - 0.15, RT, -26.15, x0 + 3.15, 13.3, -25.85, 'metal_dark', { nav: false });
  box(x0 - 0.15, RT, -16.15, x0 + 3.15, 13.3, -15.85, 'metal_dark', { nav: false });
}
// generators: plinth, stator housing (machine-room teal), bracket, exciter
for (const x of [-14, -4, 6]) {
  cyl(x, 0, -21, 3.3, 0.5, 'concrete_dark', { sides: 18 });
  cyl(x, 0.5, -21, 2.8, 2.1, 'ceramic_teal', { sides: 20, top: 'metal_dark' });
  cyl(x, 2.6, -21, 1.9, 0.6, 'metal_dark', { sides: 16 });
  cyl(x, 3.2, -21, 0.95, 1.1, 'ceramic_teal', { sides: 14, top: 'metal_painted_yellow' });
  box(x - 2.9, 0, -24.9, x + 2.9, 0.02, -24.6, 'hazard', { collide: false, shadow: false });   // walkway markings
}
// T1: concrete gallery along the dam face and along the windows, steel cross bridges
box(-23.4, 4.1, -30, 15.4, T1, -27.4, 'concrete', { top: 'concrete_floor' });
box(-23.4, 4.1, -15.2, 15.4, T1, -12.6, 'concrete', { top: 'concrete_floor' });
deck([-9, T1, -27.4], [-9, T1, -15.2]);
deck([1, T1, -27.4], [1, T1, -15.2]);
for (const [x0, x1] of [[-20.8, -10.3], [-7.7, -0.3], [2.3, 12.8]]) rail(x0, T1, -27.45, x1, T1, -27.45);
for (const [x0, x1] of [[-23.4, -10.3], [-7.7, -0.3], [2.3, 15.4]]) rail(x0, T1, -15.15, x1, T1, -15.15);
for (const x of [-20, -6, 8]) for (const z of [-27.7, -14.9]) box(x - 0.3, 3.3, z - 0.3, x + 0.3, 4.1, z + 0.3, 'concrete_dark', { collide: false });   // corbels
// stairs from the floor up onto the north gallery at both ends
stairs(-23.4, -27.4, -20.8, -19.4, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'right' });
stairs(12.8, -27.4, 15.4, -19.4, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'left' });
// overhead crane: runway girders on the walls, the bridge girder across the hall, trolley and hook
box(-23.4, 9.6, -30, 15.4, 10.2, -29.4, 'metal_dark');
box(-23.4, 9.6, -13.2, 15.4, 10.2, -12.6, 'metal_dark');
box(-4.7, 10.2, -29.6, -3.3, 11.0, -12.8, 'metal_painted_yellow');
box(-5, 9.6, -22.2, -3, 10.2, -20.6, 'metal_dark');
cyl(-4, 7.2, -21.4, 0.06, 2.4, 'metal_dark', { sides: 4, collide: false });
box(-4.35, 6.6, -21.75, -3.65, 7.2, -21.05, 'metal_painted_yellow', { collide: false });
// floor clutter: spare rotor shaft, oil drums, control desk, crates
pipe('x', -19.5, 0.55, -13.8, 4, 0.5, 'metal_dark', { sides: 12 });
barrel(11, -28.6); barrel(12, -28.9); barrel(11.6, -27.8);
box(9, 0, -14.4, 12, 1.1, -13.4, 'metal_panel', { top: 'metal_dark' });
glow(10.5, 1.0, -14.45, 2.4, 0.18, 0, -1, 'neon_steel');
crate(-21.5, 0, -28.5, 1.3, 0.1);
crate(-6.5, 0, -28.6, 1.2, -0.2);
crate(-6.6, 1.2, -28.5, 0.9, 0.3);

// ================================================================== 3. WEST COURT, SWITCHBACK STAIRS, VALVE HOUSE
box(-42, 0, -30, -39.4, T2, -27, 'concrete', { top: 'concrete_dark' });     // buttress: the crest's west landing
box(-39.4, 0, -30, -31.4, T1, -27);                                          // under flight A
stairs(-39.4, -30, -31.4, -27, T1, T2, '-x', 'concrete', 'concrete_dark', { rails: 'left' });                                // flight A: crest -> terrace
box(-31.4, 4.0, -30, -24, T1, -26, 'concrete', { top: 'concrete_floor' });  // terrace (T1)
box(-31.4, 0, -26.8, -30.6, 4.0, -26, 'concrete_dark');                      // terrace columns
box(-28.2, 0, -26.8, -27.4, 4.0, -26, 'concrete_dark');
stairs(-27, -26, -24, -18, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'left' });                                     // flight B: terrace -> court
rail(-42, T2, -27.05, -39.4, T2, -27.05);
rail(-31.4, T1, -26.05, -27.4, T1, -26.05);
// valve house (closed block) + spare penstock sections + crates
box(-40.5, 0, -22, -35, 3.4, -16, 'brick', { top: 'roof_gravel' });
box(-40.7, 3.4, -22.2, -34.8, 3.7, -15.8, 'concrete_dark', { top: 'roof_gravel' });
door(-37.75, 0, -16, 0, 1, { style: 'double', light: false });
glow(-37.75, 2.75, -15.97, 1.4, 0.3, 0, 1, 'neon_amber');
pipe('z', -32, 0.9, -11.5, 4.5, 0.9);
pipe('z', -30.1, 0.9, -11.5, 4.5, 0.9);
pipe('z', -31.05, 2.5, -11.5, 4.5, 0.9);
crate(-26.2, 0, -8.6, 1.3, 0.2);
crate(-26.1, 1.3, -8.5, 1.0, -0.1);
crate(-40.6, 0, -9, 1.2, 0.4);

// ================================================================== 4. ALLEY, SPILLWAY CHUTE, ACCESS ROAD
box(22, -4, -30, 26, T1, 14, 'concrete', { top: 'concrete_floor' });         // west bank: the walkway
box(19, 0, -24, 22, T1, -22, 'concrete', { top: 'concrete_floor' });          // alley stair landing
stairs(19, -22, 22, -14, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'left' });                                         // alley -> walkway
rail(19, T1, -23.95, 22, T1, -23.95);
box(16, 4.1, -30, 22, T1, -26.8, 'concrete', { top: 'concrete_floor' });      // alley bridge
rail(16, T1, -26.85, 22, T1, -26.85);
rail(22.15, T1, -26.8, 22.15, T1, -24);
rail(22.15, T1, -22, 22.15, T1, 14);
stairs(22, 14, 27.4, 22, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'both' });                                          // walkway -> loading yard
// the chute: base, floor (8.4 deg), a sheet of water down the middle, walls
box(28, -6, -30, 38, RIVER, 14);
ramp(28, -30, 38, 18, RIVER, T1, '-z', 'concrete', 'concrete_dark');
ramp(30.5, -30, 35.5, 18, RIVER + 0.05, T1 + 0.05, '-z', 'water', 'water', { collide: false, shadow: false });
box(26, RIVER, -30, 28, T1, 14, 'concrete', { top: 'concrete_dark' });
box(38, -6, -30, 44, T1, 14, 'concrete', { top: 'concrete_floor' });          // east wall + access road
for (const [z0, z1] of [[-26, -7.4], [-4.6, 8.6], [11.4, 14]]) {
  parapet(27.4, T1, z0, 28, 5.6, z1);
  parapet(38, T1, z0, 38.6, 5.6, z1);
}
for (const z of [-6, 10]) {
  // spans the chute wall to wall (x 28..38); it used to run 0.6 m onto both wall tops, grate on concrete at y T1
  deck([28, T1, z], [38, T1, z]);
  box(32.5, RIVER, z - 0.6, 33.5, 4.0, z + 0.6, 'concrete_dark');             // pier
}
// access road: stairs up to the crest's east end and down into the basin
stairs(40, -30, 44, -22, T1, T2, '-z', 'concrete', 'concrete_dark', { rails: 'left' });
stairs(39.5, 14, 44, 26.5, RIVER, T1, '-z', 'concrete', 'concrete_dark', { rails: 'left' });
// stilling basin: baffle blocks, stairs up to the loading yard
for (const x of [29.6, 32.2, 34.8, 37.4]) box(x - 0.6, RIVER, 19.4, x + 0.6, RIVER + 1.1, 20.6, 'concrete_dark');
for (const x of [30.9, 33.5, 36.1]) box(x - 0.6, RIVER, 22.9, x + 0.6, RIVER + 1.1, 24.1, 'concrete_dark');
stairs(28, 25.4, 33, 28.9, RIVER, 0, '-x', 'concrete', 'concrete_dark', { rails: 'both' });
// access road dressing: cable reel, barrier, lamp
pipe('z', 42.6, 1.0 + T1, -12, 1.2, 1.0, 'wood_planks', { sides: 12 });
krail(41.2, T1, 2, Math.PI / 2, 2.6);
barrel(43, -1, T1); barrel(43.2, 0.1, T1);

// ================================================================== 5. SWITCHYARD, CABLE BRIDGE, APRON
function transformer(x, z) {
  box(x - 3, 0, z - 2.3, x + 3, 0.3, z + 2.3, 'concrete_dark');
  box(x - 2.2, 0.3, z - 1.3, x + 2.2, 3.5, z + 1.3, 'metal_panel', { top: 'metal_dark' });
  box(x - 1.8, 0.7, z - 2.0, x + 1.8, 3.0, z - 1.3, 'metal_corrugated');
  box(x - 1.8, 0.7, z + 1.3, x + 1.8, 3.0, z + 2.0, 'metal_corrugated');
  pipe('x', x, 4.05, z + 0.5, 3.2, 0.45, 'metal_panel', { sides: 12 });
  for (const dx of [-1.1, 1.1]) box(x + dx - 0.12, 3.5, z + 0.15, x + dx + 0.12, 3.85, z + 0.85, 'metal_dark', { collide: false });   // saddles
  for (const dx of [-1.2, 0, 1.2]) cyl(x + dx, 3.5, z - 0.5, 0.16, 1.5, 'ceramic_white', { sides: 8, collide: false });
}
for (const x of [-16, -4, 8]) transformer(x, 5);
box(-10.25, 0, 1.5, -9.75, 5.6, 8.5, 'concrete', { top: 'concrete_dark', nav: false });   // blast walls
box(1.75, 0, 1.5, 2.25, 5.6, 8.5, 'concrete', { top: 'concrete_dark', nav: false });
for (const x of [-20, 12]) box(x - 0.35, 0, 10.65, x + 0.35, 12, 11.35, 'metal_dark');     // line gantry
box(-20.5, 11.4, 10.6, 12.5, 12.2, 11.4, 'metal_dark', { top: 'metal_painted_yellow' });
for (const x of [-12, -2, 8]) cyl(x, 9.9, 11, 0.14, 1.5, 'ceramic_white', { sides: 8, collide: false });
// cable bridge (T1): turbine hall south door -> control room east door
deck([-9, T1, -12], [-9, T1, -0.7], 2.6, 'none');
deck([-24, T1, -2], [-10.3, T1, -2], 2.6, 'none');
rail(-7.75, T1, -12, -7.75, T1, -0.7);
rail(-10.25, T1, -12, -10.25, T1, -3.3);
rail(-24, T1, -3.25, -10.3, T1, -3.25);
rail(-24, T1, -0.75, -7.7, T1, -0.75);
for (const [x, z] of [[-9, -7], [-9, -2], [-17, -2]]) box(x - 0.25, 0, z - 0.25, x + 0.25, 4.25, z + 0.25, 'metal_dark');
pipe('x', -16.5, 4.0, -2, 13, 0.18, 'metal_dark', { collide: false });     // cable trays under the bridge
pipe('z', -9, 4.0, -6.5, 10.5, 0.18, 'metal_dark', { collide: false });
// apron + yard cover
pipe('z', -15, 1.0, -8.6, 1.2, 1.0, 'wood_planks', { sides: 12 });
pipe('z', 8.5, 1.0, -9.2, 1.2, 1.0, 'wood_planks', { sides: 12 });
krail(-2.5, 0, -8.6, 0.06);
krail(-20.5, 0, 12.6, 0.0);
krail(-6, 0, 12.4, -0.1);
crate(-1.5, 0, -3.8, 1.3, 0.3);
crate(0.2, 0, -4.2, 1.1, -0.2);
crate(-0.6, 1.3, -3.9, 1.0, 0.1);
crate(-18.6, 0, 2.2, 1.2, 0.5);

// ================================================================== 6. CONTROL BLOCK (x -42..-24, z -6..18)
// walls stop at the roof slab's underside (8.6); the roof parapet sits on the slab
wall('x', -5.75, -42, -24, 0, 8.6, 0.5, 'concrete', [[-33, 2.4, 0, 3], [-38.5, 2.2, 5.4, 7.6], [-26.5, 2.2, 5.4, 7.6]]);
wall('x', 17.75, -42, -24, 0, 8.6, 0.5, 'concrete', [[-30, 2.4, 0, 3], [-34, 3, 5.4, 7.4], [-27.5, 2, 5.4, 7.4]]);
wall('z', -24.25, -5.5, 17.5, 0, 8.6, 0.5, 'concrete', [[0, 2.4, 0, 3], [-2, 2.4, T1, 7.3], [5.5, 9, 5.4, 7.8], [13, 2.4, 0, 3], [14.5, 3, 5.4, 7.6]]);
wall('z', -41.75, -5.5, 17.5, 0, 8.6, 0.5, 'concrete');
frame('x', -5.75, 0.5, -33, 2.4, 0, 3);
frame('x', 17.75, 0.5, -30, 2.4, 0, 3);
frame('z', -24.25, 0.5, 13, 2.4, 0, 3);
frame('z', -24.25, 0.5, 0, 2.4, 0, 3);
frame('z', -24.25, 0.5, -2, 2.4, T1, 7.3);
glow(-24.3, 8.0, 5.5, 5, 0.5, 1, 0, 'neon_steel');          // name band over the control room windows
// floors: T1 slab round the stairwell (x -41.5..-38.7, z 0..8); roof slab round the roof stair (z 9.5..16.4)
const slab = { top: 'stone_tiles', bottom: 'plaster' };
box(-41.5, 4.1, -5.5, -24.5, T1, 0, 'concrete', slab);
box(-38.7, 4.1, 0, -24.5, T1, 8, 'concrete', slab);
box(-41.5, 4.1, 8, -24.5, T1, 17.5, 'concrete', slab);
const roofSlab = { top: 'roof_gravel', bottom: 'plaster' };
box(-42.2, 8.6, -6.2, -23.8, T2, 9.5, 'concrete', roofSlab);
box(-38.7, 8.6, 9.5, -23.8, T2, 18.2, 'concrete', roofSlab);
box(-42.2, 8.6, 16.4, -38.7, T2, 18.2, 'concrete', roofSlab);
box(-42.2, 8.6, 9.5, -41.5, T2, 16.4, 'concrete', roofSlab);
parapet(-42.2, T2, -6.2, -23.8, 10, -5.8, 'concrete');
parapet(-38.3, T2, 17.8, -23.8, 10, 18.2, 'concrete');
parapet(-24.2, T2, -5.8, -23.8, 10, 17.8, 'concrete');
parapet(-42.2, T2, -5.8, -41.8, 10, 9.1, 'concrete');
// stairs: ground -> T1 (rises north), T1 -> roof (rises south) under a bulkhead
stairs(-41.5, 0, -38.7, 8, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'right' });
// 1.4 m of landing at the top, inside the bulkhead; the guard starts past the plaster wall (z 9.85 .. 10.15)
stairs(-41.5, 8.9, -38.7, 16.4, T1, T2, '+z', 'concrete', 'concrete_dark', { rails: 'left', railCut: { left: [[0, 1.35]] } });
rail(-38.65, T1, 0, -38.65, T1, 8);
rail(-41.5, T1, 8.05, -38.7, T1, 8.05);
box(-42.2, T2, 9.1, -38.3, 12, 9.5);                                        // bulkhead: north wall
wall('z', -38.5, 9.5, 18.2, T2, 12, 0.4, 'concrete', [[16.75, 2.1, T2, 11.4]]); // east wall with the exit onto the landing
box(-42.2, T2, 9.5, -41.8, 12, 18.2);                                       // west wall
box(-41.8, T2, 17.8, -38.7, 12, 18.2);                                      // south wall
box(-42.4, 12, 8.9, -38.1, 12.4, 18.4, 'concrete', { top: 'roof_gravel' }); // bulkhead roof
// ground floor: lobby / switchgear hall partition, cabinets, desk
wall('x', 4, -38.7, -24.5, 0, 4.1, 0.3, 'plaster', [[-31, 2.4, 0, 3]]);
frame('x', 4, 0.3, -31, 2.4, 0, 3);
for (const z of [7.5, 11.5, 15]) box(-36.5, 0, z - 0.4, -30.5, 2.2, z + 0.4, 'metal_panel', { top: 'metal_dark' });
box(-33, 0, -1.5, -29.5, 1.1, -0.6, 'wood_planks', { top: 'metal_dark' });
box(-38.4, 0, -5.5, -35.4, 2.1, -4.95, 'metal_panel', { top: 'metal_dark' });                    // lockers
box(-25.9, 0, 2.4, -24.5, 2.0, 3.6, 'container_orange', { top: 'metal_dark' });                 // vending machine
glow(-25.93, 1.25, 3.0, 0.9, 1.1, -1, 0, 'neon_amber');
for (const x of [-36, -29]) ceilLight(x, 4.1, -1, 1.6, 0.4);
for (const z of [9.5, 13.3]) ceilLight(-33.5, 4.1, z, 1.6, 0.4);
// T1: control room / office partition, consoles, mimic board
wall('x', 10, -38.7, -24.5, T1, 8.6, 0.3, 'plaster', [[-31, 2.2, T1, 7.2]]);
frame('x', 10, 0.3, -31, 2.2, T1, 7.2);
box(-35.2, T1, -3.6, -27.6, T1 + 1.05, -2.7, 'metal_panel', { top: 'metal_dark' });
box(-35.2, T1, -2.7, -34.3, T1 + 1.05, 2.6, 'metal_panel', { top: 'metal_dark' });
box(-28.5, T1, 2.4, -25.6, T1 + 1.05, 3.3, 'metal_panel', { top: 'metal_dark' });
glow(-31, 6.7, -5.47, 6.2, 1.5, 0, 1, 'neon_steel');
for (const z of [-2, 4]) ceilLight(-31, 8.6, z, 2.2, 0.5);
box(-37.8, T1, 11, -34, T1 + 2.2, 11.8, 'metal_dark');                        // office shelving
box(-30, T1, 14.2, -27, T1 + 0.8, 16.2, 'wood_planks', { top: 'wood_planks' });
// roof: AC units, water tank, radio mast
box(-34, T2, 1, -31, 10.4, 3.5, 'metal_panel', { top: 'metal_dark' });
box(-29.5, T2, -4, -27, 10.2, -1.5, 'metal_panel', { top: 'metal_dark' });
cyl(-27.5, T2, 14.5, 1.3, 2.2, 'metal_panel', { sides: 14, top: 'metal_dark' });
cyl(-36.5, T2, -3.5, 0.12, 9, 'metal_dark', { sides: 6, collide: false });

// ================================================================== 7. WORKSHOP (x -16..10, z 16..26), roof at T1
const WM = 'metal_corrugated';
wall('x', 16.2, -16, 10, 0, 4.1, 0.4, WM, [[-10, 3.2, 0, 3.4], [-3, 3, 1.5, 3.2], [4, 3.2, 0, 3.4]]);
wall('x', 25.8, -16, 10, 0, 4.1, 0.4, WM, [[-4, 5, 0, 3.6], [6, 2.4, 0, 3]]);
wall('z', -15.8, 16.4, 25.6, 0, 4.1, 0.4, WM);
wall('z', 9.8, 16.4, 25.6, 0, 4.1, 0.4, WM, [[21, 3, 0, 3.4]]);
frame('x', 16.2, 0.4, -10, 3.2, 0, 3.4, 'hazard');
frame('x', 16.2, 0.4, 4, 3.2, 0, 3.4, 'hazard');
frame('x', 25.8, 0.4, -4, 5, 0, 3.6, 'hazard');
frame('x', 25.8, 0.4, 6, 2.4, 0, 3);
frame('z', 9.8, 0.4, 21, 3, 0, 3.4, 'hazard');
box(-16.2, 4.1, 15.8, 10.2, T1, 26.2, 'metal_dark', { top: 'roof_gravel' });
parapet(-16.2, T1, 15.8, 10.2, 5.1, 16.2, 'metal_dark');
parapet(-16.2, T1, 25.8, 10.2, 5.1, 26.2, 'metal_dark');
parapet(9.8, T1, 16.2, 10.2, 5.1, 25.8, 'metal_dark');
parapet(-16.2, T1, 19.6, -15.8, 5.1, 25.8, 'metal_dark');      // west: gap where the stair arrives
stairs(-19, 17, -16, 25, 0, T1, '-z', 'concrete', 'concrete_dark', { rails: 'left' });
box(-19, 4.1, 15.6, -16.2, T1, 17, 'concrete', { top: 'concrete_dark' });    // landing: turn left onto the roof
box(-18.9, 0, 15.7, -18.5, 4.1, 16.1, 'concrete_dark');
rail(-18.93, T1, 15.6, -18.93, T1, 17);
rail(-19, T1, 15.67, -16.2, T1, 15.67);
// roof: skylight humps, AC unit, water tank (cover)
box(-11, T1, 19, -8, 5.2, 23, 'metal_corrugated', { top: 'metal_dark' });
box(1, T1, 19, 4, 5.2, 23, 'metal_corrugated', { top: 'metal_dark' });
box(-4.6, T1, 23.2, -2.4, 5.7, 24.8, 'metal_panel', { top: 'metal_dark' });
cyl(7.2, T1, 18.6, 1.0, 1.8, 'metal_panel', { sides: 12, top: 'metal_dark' });
// interior: turbine runner on a stand, workbenches, racks, crates
cyl(-4, 0, 21, 1.2, 0.8, 'metal_dark', { sides: 12 });
cyl(-4, 0.8, 21, 1.7, 0.9, 'metal_rust', { sides: 16, top: 'metal_dark' });
cyl(-4, 1.7, 21, 0.5, 1.6, 'metal_dark', { sides: 10 });
box(-14.6, 0, 17, -11, 0.95, 18, 'metal_panel', { top: 'wood_planks' });
box(3.6, 0, 24.3, 8.4, 0.95, 25.3, 'metal_panel', { top: 'wood_planks' });
box(-15.5, 0, 21.8, -14.8, 2.6, 25.2, 'metal_dark');
crate(8.2, 0, 18.1, 1.2, 0.15);
crate(8.3, 1.2, 18.2, 0.9, -0.2);
crate(-12.6, 0, 24.4, 1.4, 0.3);
for (const x of [-10, 2]) ceilLight(x, 4.1, 21, 2.4, 0.4);

// ================================================================== 8. LOADING YARD, QUAY, PARKING
cont(15, 0, 24, 'blue', 0);
cont(20.5, 0, 27.6, 'orange', Math.PI / 2);
// flatbed truck carrying a transformer tank (cab north)
box(17, 0.6, 1.8, 19.4, 1.2, 11.4, 'metal_dark');
box(16.9, 0.6, -0.8, 19.5, 3.2, 1.8, 'container_orange');
box(17.2, 1.2, 4.4, 19.2, 3.8, 8.6, 'metal_panel', { top: 'metal_dark' });
for (const wz of [0.4, 6.4, 9.9]) for (const wx of [16.95, 19.45]) pipe('x', wx, 0.5, wz, 0.34, 0.5, 'metal_dark', { collide: false });
crate(14, 0, 16.2, 1.3, 0.2);
crate(15.4, 0, 16.4, 1.1, -0.3);
crate(20.8, 0, 23.4, 1.2, 0.5);
barrel(20.8, 13.2); barrel(21.3, 12.2);
// quay: bollards, jib crane over the river, stacked crates
for (const x of [-32, -20, -8, 4, 16]) cyl(x, 0, 29.3, 0.24, 0.75, 'metal_dark', { sides: 8 });
cyl(-26, 0, 28.4, 0.35, 6.5, 'metal_painted_yellow', { sides: 10 });
box(-26.3, 6.1, 27.6, -25.7, 6.7, 34, 'metal_painted_yellow', { collide: false });
box(-26.05, 3.4, 33.85, -25.95, 6.1, 33.95, 'metal_dark', { collide: false });
crate(-12, 0, 27.2, 1.3, 0.1);
crate(-10.7, 0, 27.4, 1.2, -0.25);
crate(-11.5, 1.3, 27.3, 1.0, 0.3);
crate(-36.5, 0, 27.1, 1.2, 0.2);
// parking: a utility van and a planter
box(-36.6, 0.45, 20.5, -34.4, 2.7, 25.6, 'container_white');
box(-36.5, 0.45, 25.6, -34.5, 2.2, 26.6, 'container_white');
for (const wz of [21.6, 24.8]) for (const wx of [-36.65, -34.35]) pipe('x', wx, 0.42, wz, 0.3, 0.42, 'metal_dark', { collide: false });
box(-30, 0, 21, -26, 0.8, 23, 'concrete_dark', { top: 'grass' });

// ================================================================== 9. RIVER (lane 3)
stairs(-38, 30, -35, 34.6, RIVER, 0, '-z', 'concrete', 'concrete_dark', { rails: 'both' });
stairs(8, 30, 11, 34.6, RIVER, 0, '-z', 'concrete', 'concrete_dark', { rails: 'both' });
obox(-2, RIVER - 0.4, 33.3, 11, 2.2, 3.6, 0.06, 'metal_rust', { top: 'metal_dark' });    // half-sunk barge
obox(-5.5, -0.8, 33.4, 2.6, 1.6, 2.4, 0.06, 'metal_panel', { top: 'metal_dark' });       // its wheelhouse
box(-14, RIVER, 31.6, -10, -1.9, 34.6, 'concrete_dark', { top: 'concrete_dark' });       // pad platform
obox(-27, RIVER, 33.8, 2.6, 1.9, 2.1, 0.6, 'rock');
obox(16, RIVER, 33.2, 2.9, 2.0, 2.3, 1.1, 'rock');
obox(23.5, RIVER, 34.4, 2.0, 1.5, 1.8, 0.3, 'rock');

// ================================================================== 10. GORGE WALLS, PLATEAUS, RESERVOIR, FAR RIDGES
cliffRow('z', -42, -40, -6, 1, -6, 25);                 // west: court
cliffRow('z', -42, -6, 18, 1, -6, 25, -0.4);            // west: behind the control block (nothing pokes in)
cliffRow('z', -42, 18, 36, 1, -6, 25);                  // west: parking, quay
cliffRow('z', 44, -40, 36, -1, -6, 25, -0.2);           // east: clear of the access road
cliffRow('x', 36.6, -46, 48, -1, -6, 19);               // south, beyond the river
const VIEW = { collide: false };                        // scenery outside the arena: visual only
cliffRow('z', -42, -86, -40, 1, -2, 26, 0.5, VIEW);     // gorge sides along the reservoir
cliffRow('z', 44, -86, -40, -1, -2, 26, 0.5, VIEW);
box(-150, -6, -86, -46, 21, 100, 'gorge_rock', { top: 'grass', ...VIEW });     // plateaus above the rims
box(48, -6, -86, 150, 21, 100, 'gorge_rock', { top: 'grass', ...VIEW });
box(-46, -6, 40, 48, 17, 100, 'gorge_rock', { top: 'grass', ...VIEW });
box(-260, 5.6, -330, 260, RES, -40, 'water', { collide: false, shadow: false });
// the lake opens out past the gorge: wooded hills on both shores, far ridges in the haze
for (const [x, z, r, h] of [[-72, -112, 30, 30], [-118, -150, 34, 38], [-70, -180, 26, 26], [76, -116, 30, 32], [124, -158, 36, 42], [70, -190, 24, 24]]) {
  cyl(x, -2, z, r, h, 'ridge_rock', { radiusTop: r * rr(0.45, 0.6), sides: 7, flat: true, rot: rr(0, 6.3), top: 'grass', collide: false, shadow: false });
}
for (let i = 0; i < 13; i++) {   // the far range: uneven peaks, overlapping
  const x = -270 + i * 45 + rr(-12, 12), r = rr(32, 58);
  cyl(x, -2, rr(-275, -235), r, rr(55, 120), 'ridge_rock', { radiusTop: r * rr(0.06, 0.2), sides: R() < 0.5 ? 6 : 7, flat: true, rot: rr(0, 6.3), collide: false, shadow: false });
}
for (const [x, z] of [[-235, -150], [240, -140]]) cyl(x, -2, z, 52, rr(55, 70), 'ridge_rock', { radiusTop: 9, sides: 7, flat: true, rot: rr(0, 6.3), collide: false, shadow: false });
// pines on the rims and the lake hills
for (let i = 0; i < 12; i++) pine(rr(-74, -52), 21, -80 + i * 15 + rr(-4, 4));
for (let i = 0; i < 12; i++) pine(rr(54, 76), 21, -80 + i * 15 + rr(-4, 4));
for (let i = 0; i < 8; i++) pine(-40 + i * 12 + rr(-3, 3), 17, rr(46, 60));
for (const [x, z, y] of [[-72, -112, 28], [-64, -104, 25], [76, -116, 30], [84, -108, 27], [-118, -150, 36], [124, -158, 40]]) pine(x + rr(-3, 3), y - 2, z + rr(-3, 3), rr(7, 10));
// invisible walls behind the gorge faces all the way down (the rock frustums taper, so gaps open between them higher
// up) and over the north parapet
inv(-46, -6, -46, -42.3, 40, 42);
inv(44.3, -6, -46, 48, 40, 42);
inv(-46, -6, 37.2, 48, 40, 42);
inv(-46, 10.2, -41.2, 48, 40, -40.6);

// ================================================================== JUMP PADS
const pads = [
  { pos: [18.5, 0, -9], target: [19, T2, -35.5], apex: 3 },        // apron -> crest, over the alley
  { pos: [-12, -1.9, 33.1], target: [-9, T1, 22], apex: 3 },       // river -> workshop roof
];
for (const p of pads) padPlate(p.pos[0], p.pos[1], p.pos[2]);

// ================================================================== DEFINITION
export default {
  id: 'spillway',
  name: 'Spillway',
  subtitle: 'Hydro dam · Golden hour',
  description: 'A hydro dam in an alpine gorge. Brawl through the turbine hall and the tunnel inside the dam, hold the crest road and the spillway chute, and risk the open crest for the only sniper.',
  colors: ['#f2a65a', '#1f3b4d'],
  bounds: { min: [-46, -8, -46], max: [48, 40, 42] },
  killY: -16,
  previewCamera: { pos: [44, 24, 30], lookAt: [-2, 3, -14] },
  theme: {
    sky: { hdri: { image: 'spillway', gain: 0.4, tint: '#ffe2c4' }, top: '#3a6db5', horizon: '#f2c79b', bottom: '#6b6a72', sunColor: '#ffd49a', sunSize: 1.5, stars: false, clouds: 0.3 },
    sun: { dir: [-0.56, 0.42, 0.71], color: '#ffc98a', intensity: 2.8 },
    hemi: { sky: '#b4bfd0', ground: '#6b5236', intensity: 0.66 },
    fog: { color: '#aab3c2', near: 70, far: 330 },
    exposure: 0.95,
    envIntensity: 0.55,
    bloom: { strength: 2.4, radius: 0.8, threshold: 0.7, knee: 0.3 },
    wet: 0.42,
    reflection: { y: -2.1, areas: [[-42, 30, 44, 36.6], [28, 14, 44, 30]], brightness: 1.1 },   // the river (WATER)
    air: { density: 0.000315, falloff: 0.05, noise: 0.8, focus: 0.58, halo: 1.2 },
    ambient: { count: 230, color: '#fff2dc', color2: '#d8e6f2', size: 0.015, velocity: [0.45, 0.06, -0.2], sway: 0.5, shade: 0.2, twinkle: 0.25, opacity: 0.7 },
    grade: { contrast: 0.2, gamma: [1.13, 1.13, 1.13], gain: [1.03, 1.0, 0.97], shadows: '#4f7390', highlights: '#ffc880', split: 0.14, vignette: 0.26 },
  },
  solids,
  lights: [
    { pos: [-4, 9.4, -21], color: '#ffcf8a', intensity: 60, distance: 30 },
    { pos: [-5, 6.8, -33], color: '#8fd8ff', intensity: 22, distance: 14 },
    { pos: [-31, 7.6, 3], color: '#d6ecff', intensity: 30, distance: 16 },
    { pos: [-3, 3.7, 21], color: '#ffb46b', intensity: 34, distance: 16 },
  ],
  spawns: [
    { pos: [-40.5, T2, -35.5], lookAt: [0, T2, -35.5] },
    { pos: [12, T2, -35.5], lookAt: [-20, T2, -35.5] },
    { pos: [-32, T1, -32.5], lookAt: [-8, T1, -32.5] },
    { pos: [16, T1, -36], lookAt: [0, T1, -36] },
    { pos: [-19.5, 0, -26], lookAt: [0, 0, -21] },
    { pos: [10, 0, -15.5], lookAt: [-4, 0, -21] },
    { pos: [10, T1, -28.7], lookAt: [-10, T1, -28.7] },
    { pos: [-38, 0, -11], lookAt: [-28, 0, -20] },
    { pos: [-35, 0, 1], lookAt: [-24, 0, 0] },
    { pos: [-33, T1, 6], lookAt: [-24, T1, 4] },
    { pos: [-15, 0, -4], lookAt: [0, 0, 5] },
    { pos: [-6, 0, 10.5], lookAt: [0, 0, 0] },
    { pos: [19, 0, 20], lookAt: [0, 0, 10] },
    { pos: [-11, 0, 21], lookAt: [0, 0, 21] },
    { pos: [-38, 0, 28], lookAt: [0, 0, 28] },
    { pos: [41.5, T1, -14], lookAt: [33, 2, 0] },
    { pos: [24, T1, 2], lookAt: [24, T1, -20] },
    { pos: [3, T1, 17.5], lookAt: [-10, T1, 21] },
  ],
  pickups: [
    { type: 'weapon', weapon: 'rocket', pos: [1, 0, -21] },
    { type: 'weapon', weapon: 'sniper', pos: [36.5, T2, -35] },
    { type: 'weapon', weapon: 'rail', pos: [-31, T2, 12] },
    { type: 'weapon', weapon: 'arc', pos: [-5, T1, -32] },
    { type: 'weapon', weapon: 'drum', pos: [5, 0, 20.5] },
    { type: 'weapon', weapon: 'gale', pos: [-20, 0, 28] },
    { type: 'weapon', weapon: 'smg', pos: [-20, 0, -3] },
    { type: 'weapon', weapon: 'bow', pos: [41.5, T1, -4] },
    { type: 'health', pos: [-31, 0, 9.5], amount: 50 },
    { type: 'health', pos: [-24, T1, -32.5], amount: 50 },
    { type: 'health', pos: [8, 0, 28], amount: 25 },
    { type: 'health', pos: [41.5, T1, 8], amount: 25 },
    { type: 'armor', pos: [-18, T1, -13.9] },
    { type: 'armor', pos: [-20, RIVER, 33.5] },
    { type: 'ammo', pos: [-36, 0, -11] },
    { type: 'ammo', pos: [18, 0, 18] },
    { type: 'ammo', pos: [-20, T2, -33] },
    { type: 'ammo', pos: [6, T1, 23.5] },
    { type: 'grenades', pos: [18, 0, -28], amount: 2 },
    { type: 'grenades', pos: [-12, 0, 12.4], amount: 2 },
  ],
  // King of the Hill control zones, in rotation order: pos = floor centre [x, y, z], radius (m); entities count with feet within [-1.2, +3.2] m of the floor
  zones: [
    { id: 'hall', name: 'Turbine Hall', pos: [1, 0, -21], radius: 6 },
    { id: 'crest', name: 'Dam Crest', pos: [-6, T2, -35.5], radius: 6 },
    { id: 'yard', name: 'Switchyard', pos: [-4, 0, -1.5], radius: 7 },
    { id: 'control', name: 'Control Room', pos: [-31, T1, 2], radius: 6 },
  ],
  jumpPads: pads,
};

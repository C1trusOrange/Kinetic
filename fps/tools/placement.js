/**
 * Pickup and jump pad placement check (tools/viewer.html?kind=map&id=<map>&placement=1 calls it).
 *
 * World.load() snaps every pickup and pad onto the COLLISION floor under it, but players see the RENDERED floor:
 * wherever something visual-only sits on top of the collision surface (a road overlay, an inlay, a grate, a trim) or
 * the floor under a pad's rim is higher than at its centre (a kerb, a step), the pad looks sunk, and where the pad
 * reaches into a wall, a column or a crate, it clips through it. This measures the rendered meshes around each one:
 *
 *   sink   how far the visible floor rises above the pad's base anywhere under its rim (the trim of a pickup pad is
 *          7 cm tall, a jump pad's 14 cm: a few cm already reads as buried)
 *   float  how far the pad's base hangs above the visible floor under its centre
 *   wall   the nearest visible geometry within the pad's radius at its own height (it clips into that)
 *   head   clear height above the pad: under ITEM_HEAD the item (or a jump) runs into whatever is overhead
 *
 * Rays test the map's static solids only (World._solidsGroup): the pads, the items floating over them and the sky
 * dome would otherwise be found by every ray.
 */
import * as THREE from 'three';

/** Pad footprints (m): radius, height. src/world/Pickups.js and src/world/World.js PAD_ASSETS build these. */
const PICKUP_PAD = { radius: 0.66, height: 0.10 };
const JUMP_PAD = { radius: 1.35, height: 0.17 };
/** Clear height a pickup needs above its pad (the item floats and bobs up to about this). */
const ITEM_HEAD = 1.3;
/**
 * Rays look down from this far above a pad's base (m): World._floorY snaps from 1.2 m up, so anything a pad stands
 * inside, up to that height, is found here as the game would find it (and a shelf low over a pad counts too).
 */
const PROBE = 1.25;
/** Report thresholds (m). */
const SINK_MIN = 0.03;
const FLOAT_MIN = 0.05;

const _ray = new THREE.Raycaster();
/** Rays cast by the last checkPlacement (for timing). */
export let rayCount = 0;
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

/** First front-facing hit from origin along dir within far, or null. */
function cast(root, ox, oy, oz, dx, dy, dz, far) {
  rayCount++;
  _ray.set(_o.set(ox, oy, oz), _d.set(dx, dy, dz).normalize());
  _ray.near = 0;
  _ray.far = far;
  const hits = _ray.intersectObject(root, true);
  return hits.length ? hits[0] : null;
}

/** Visible floor height under (x, z), looking down from y0; null when there is none within reach. */
function floorAt(root, x, y0, z, reach) {
  const h = cast(root, x, y0, z, 0, -1, 0, reach);
  return h && h.face && h.face.normal ? h.point.y : null;
}

/**
 * Measure one pad.
 * @param {THREE.Object3D} root map render group
 * @param {THREE.Vector3} p pad base position (feet of the pad, as the game places it)
 * @param {{radius: number, height: number}} pad footprint
 */
function measure(root, p, pad) {
  const lift = PROBE;
  const reach = lift + 1.5;
  const centre = floorAt(root, p.x, p.y + lift, p.z, reach);
  // the material of what covers the floor here (merged meshes: one material per mesh)
  const top = cast(root, p.x, p.y + lift, p.z, 0, -1, 0, reach);
  const floorMat = top ? (top.object.material && top.object.material.name) || top.object.name : null;
  let sink = centre === null ? 0 : Math.max(0, centre - p.y);
  const ringR = pad.radius * 0.95;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const f = floorAt(root, p.x + Math.cos(a) * ringR, p.y + lift, p.z + Math.sin(a) * ringR, reach);
    if (f !== null && f - p.y < lift - 0.02) sink = Math.max(sink, f - p.y);   // ignore a hit at the ray's start (inside a solid)
  }
  // walls: rays out from the centre at mid-pad height; a hit inside the radius is geometry the pad cuts into
  let wall = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const h = cast(root, p.x, p.y + pad.height * 0.5, p.z, Math.cos(a), 0, Math.sin(a), pad.radius);
    if (h) wall = Math.min(wall, h.distance);
  }
  const up = cast(root, p.x, p.y + pad.height + 0.01, p.z, 0, 1, 0, 6);
  return {
    sink: +sink.toFixed(3),
    float: centre === null ? null : +Math.max(0, p.y - centre).toFixed(3),
    wall: Number.isFinite(wall) ? +wall.toFixed(2) : null,
    head: up ? +(up.distance + pad.height + 0.01).toFixed(2) : null,
    floorMat,
  };
}

/** Issues of one measurement (empty = placed well). */
function issuesOf(m, pad, item) {
  const issues = [];
  if (m.sink >= SINK_MIN) issues.push(`sunk ${Math.round(m.sink * 100)} cm`);
  if (m.float !== null && m.float >= FLOAT_MIN) issues.push(`floats ${Math.round(m.float * 100)} cm`);
  if (m.float === null) issues.push('no visible floor under it');
  if (m.wall !== null) issues.push(`cuts ${Math.round((pad.radius - m.wall) * 100)} cm into geometry`);
  if (item && m.head !== null && m.head < ITEM_HEAD) issues.push(`only ${m.head} m clear above`);
  return issues;
}

/**
 * Would the GAME put a pad defined at q there, and leave it unflagged? World snaps through collision (game.floorY),
 * which can differ from the rendered floor (invisible walls, collision-only boxes), keeps a defined y up to
 * REST_ON_MAX (0.25) above that floor, and flags a pickup whose point 0.5 m up (a pad's 0.3 m) is inside a solid.
 */
function gameAgrees(game, q, item) {
  if (!game) return true;
  const cf = game.floorY(q.x, q.y, q.z);
  if (cf === null || q.y < cf - 0.005 || q.y - cf > 0.25) return false;
  return !game.inside(q.x, q.y + (item ? 0.5 : 0.3), q.z);
}

/**
 * The nearest spot (within SUGGEST_RANGE, on the same floor level) where the pad has no issues, or null: rings of
 * candidates around it, each settled onto the visible floor and measured like the original.
 */
const SUGGEST_RANGE = 2.4;
function suggest(root, p, pad, item, range = SUGGEST_RANGE, levelTol = 0.3, game = null) {
  // first: the same spot, resting on whatever thin layer covers the floor there (World REST_ON_MAX = 0.25)
  const here = floorAt(root, p.x, p.y + PROBE, p.z, PROBE + 1.5);
  if (here !== null && here > p.y + 0.005 && here - p.y <= 0.25) {
    const q = new THREE.Vector3(p.x, here, p.z);
    if (!issuesOf(measure(root, q, pad), pad, item).length && gameAgrees(game, q, item)) return [+p.x.toFixed(2), +here.toFixed(3), +p.z.toFixed(2)];
  }
  for (let r = 0.3; r <= range + 1e-6; r += 0.3) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      const fy = floorAt(root, x, p.y + Math.max(PROBE, levelTol + 0.3), z, PROBE + 1.5 + levelTol * 2);
      if (fy === null || Math.abs(fy - p.y) > levelTol) continue;      // another level: not the same spot
      const q = new THREE.Vector3(x, fy, z);
      if (!issuesOf(measure(root, q, pad), pad, item).length && gameAgrees(game, q, item)) return [+x.toFixed(2), +fy.toFixed(2), +z.toFixed(2)];
    }
  }
  return null;
}

/**
 * Check every pickup and jump pad of a loaded world.
 * @param {import('../src/world/World.js').World} world after load()
 * @param {THREE.Object3D} solids the map's static solids (world._solidsGroup)
 * @param {{range?: number, levelTol?: number, game?: {floorY: Function, inside: Function}}} [opts] how far, and how
 *   far up or down, to look for a better spot; `game` checks suggestions against World's own snap and buried test
 * @returns {{checked: number, problems: Array<{what: string, at: number[], sink: number, float: number|null,
 *   wall: number|null, head: number|null, issues: string[]}>}}
 */
export function checkPlacement(world, solids, opts = {}) {
  rayCount = 0;
  const root = solids;
  root.updateMatrixWorld(true);
  const items = [];
  const pickups = (world.pickups && world.pickups.list) || [];
  pickups.forEach((pk, i) => items.push({ what: `pickup #${i} (${pk.type}${pk.weapon ? ':' + pk.weapon : ''})`, p: pk.position, pad: PICKUP_PAD, item: true }));
  // jump pads are measured where they draw (visualY), which a map may lift onto a layer (World REST_ON_MAX)
  (world.jumpPads || []).forEach((jp, i) => items.push({ what: `jumpPad #${i}`, p: new THREE.Vector3(jp.position.x, jp.visualY ?? jp.position.y, jp.position.z), pad: JUMP_PAD, item: false }));
  const problems = [];
  for (const it of items) {
    const m = measure(root, it.p, it.pad);
    const issues = issuesOf(m, it.pad, it.item);
    // buried in COLLISION (an invisible wall, a collision-only box): fine to look at, unreachable to play
    if (opts.game && opts.game.inside(it.p.x, it.p.y + (it.item ? 0.5 : 0.3), it.p.z)) issues.push('inside a solid (collision)');
    if (issues.length) {
      problems.push({ what: it.what, at: [it.p.x, it.p.y, it.p.z].map(v => +v.toFixed(2)), ...m, issues,
        suggest: suggest(root, it.p, it.pad, it.item, opts.range, opts.levelTol, opts.game) });
    }
  }
  return { checked: items.length, problems, rays: rayCount };
}

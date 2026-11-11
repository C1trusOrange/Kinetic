/**
 * Props poking through walls (tools/viewer.html?kind=map&id=<map>&pierce=1 calls it).
 *
 * A beam, pipe, crate or trim that runs into a wall and out of its far side shows a stub on the other side, which
 * reads as a mistake (it usually is one: a length or a position a little off). This finds solids that cross a thin
 * wall and stick out past BOTH of its faces, from the world bounds of what each solid draws (MapBuilder.solidBounds).
 *
 * Not reported, because they are built that way on purpose: floors and roofs passing under or over a wall (big
 * horizontal slabs), walls meeting walls (T and cross junctions), caps and copings over a wall's top, frames and trims
 * standing equally proud of both faces (door and window frames wrap the wall), water channels through a dam, and
 * anything that only enters a wall from one side (a beam end resting in it). Girders are not walls (under 2 m tall).
 * Bounds are axis-aligned, so only axis-aligned walls are tested: a rotated wall's bounds are not thin.
 */

/** A wall: collides, at most this thick (m) on its thin horizontal axis, at least this long and tall. */
const WALL_MAX_THICK = 1.2;
const WALL_MIN_LONG = 2.0;
const WALL_MIN_TALL = 2.0;
/** Beyond each face by more than this (m) counts as poking out. */
const POKE = 0.03;
/** Overlap below this (m) on any axis is contact, not crossing. */
const TOUCH = 0.05;
/** Solids spanning more than this (m) on both horizontal axes are floors / roofs / slabs. */
const SLAB = 4;
/** A frame or trim: proud of both faces by at most this (m), the two sides within FRAME_EVEN of each other. */
const FRAME_OUT = 0.25;
const FRAME_EVEN = 0.05;
/** Materials that run through walls by design. */
const THROUGH_OK = new Set(['water']);

const AX = ['x', 'y', 'z'];

function size(b) {
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
}

function isWall(s) {
  if (!s.collide || s.box.isEmpty()) return false;
  const [sx, sy, sz] = size(s.box);
  return Math.min(sx, sz) <= WALL_MAX_THICK && Math.max(sx, sz) >= WALL_MIN_LONG && sy >= WALL_MIN_TALL;
}

/**
 * @param {Array<{index: number, type: string, mat: string|null, collide: boolean, box: import('three').Box3}>} solids
 *   MapBuilder.solidBounds
 * @returns {{walls: number, problems: Array<{solid: string, wall: string, at: number[], out: number, axis: string,
 *   size: number[]}>}}
 */
export function findPiercing(solids) {
  const walls = solids.filter(isWall);
  const problems = [];
  for (const w of walls) {
    const ws = size(w.box);
    const k = ws[0] <= ws[2] ? 0 : 2;                 // the wall's thin horizontal axis
    const a = AX[k];
    for (const s of solids) {
      if (s === w || s.box.isEmpty() || isWall(s)) continue;
      const ss = size(s.box);
      if (ss[0] > SLAB && ss[2] > SLAB) continue;      // a floor or roof slab
      if (THROUGH_OK.has(s.mat)) continue;
      if (s.box.min.y >= w.box.max.y - 0.3 && s.box.max.y >= w.box.max.y) continue;   // a cap over the wall's top
      // a real crossing: overlapping on every axis by more than contact
      let crossing = true;
      for (const c of AX) if (Math.min(s.box.max[c], w.box.max[c]) - Math.max(s.box.min[c], w.box.min[c]) < TOUCH) crossing = false;
      if (!crossing) continue;
      const before = w.box.min[a] - s.box.min[a], after = s.box.max[a] - w.box.max[a];
      if (before <= POKE || after <= POKE) continue;   // enters from one side only
      if (before <= FRAME_OUT && after <= FRAME_OUT && Math.abs(before - after) <= FRAME_EVEN) continue;   // a frame
      const at = AX.map(c => +(((Math.max(s.box.min[c], w.box.min[c]) + Math.min(s.box.max[c], w.box.max[c])) / 2).toFixed(2)));
      problems.push({
        solid: `#${s.index} ${s.type}${s.mat ? ` (${s.mat})` : ''}`,
        wall: `#${w.index}${w.mat ? ` (${w.mat})` : ''}`,
        at, axis: a, out: +Math.min(before, after).toFixed(2), size: ss.map(v => +v.toFixed(2)),
      });
    }
  }
  problems.sort((p, q) => q.out - p.out);
  return { walls: walls.length, problems };
}

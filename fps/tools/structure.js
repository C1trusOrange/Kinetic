/**
 * Does the architecture of a map make sense? (tools/viewer.html?kind=structure&id=<map>|all calls it.)
 *
 * Measures what each stair, railing, ledge and slab of a map definition does against how real ones are built, on the
 * collision geometry MapBuilder makes from it (no textures or lights needed, so it takes a second per map).
 *
 * The limits come from OSHA 1910.25 (stairs), 1910.28 (when an edge or stair needs a guard) and 1910.29 (guard sizes),
 * relaxed or tightened where the game's own movement needs it (ARCHITECTURE.md 6.3 "Architecture that makes sense"):
 *
 *   stair-riser   riser over 0.24 m, or tread under 0.24 m
 *   stair-foot    the first step starts above or below the floor in front of it
 *   stair-head    the last step does not meet the floor it leads to, or leads nowhere
 *   stair-head-blocked / stair-foot-blocked   something solid stands where people step on or off
 *   stair-headroom  less than 2.2 m clear above a step
 *   stair-side    an open side more than 1.2 m above what is next to it, without a rail or wall
 *   rail-float    a railing whose foot is not on a floor
 *   rail-pointless  a railing with floor at the same level on both sides
 *   hover         a solid hanging 2-40 cm above the floor below it (a slit of light under a wall or a crate)
 *   floating      solids that touch nothing that reaches the ground
 *   edge          walkable edges with a drop over 1.2 m and no guard (total metres and the longest runs; many are
 *                 deliberate in a movement shooter, so this one is information)
 */
import * as THREE from 'three';

const LIMIT = {
  riser: 0.24, tread: 0.24, headroom: 2.2, guardDrop: 1.2, meet: 0.06, landing: 0.76,
  hoverMin: 0.02, hoverMax: 0.4, touch: 0.06,
};
const DIRS = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const DOWN = new THREE.Vector3(0, -1, 0), UPV = new THREE.Vector3(0, 1, 0);
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
const r2 = v => +v.toFixed(2);

/**
 * @param {object} def map definition
 * @param {{MapBuilder: Function, CollisionWorld: Function}} mods the game's own builders
 * @returns {{map: string, counts: Object<string, number>, issues: Array<object>, edgeMetres: number}}
 */
export function auditStructure(def, { MapBuilder, CollisionWorld }) {
  const col = new CollisionWorld();
  const builder = new MapBuilder(def, col, () => {});
  builder.buildGeometry();
  col.build();
  const solids = def.solids, issues = [];
  const add = (type, i, at, info) => issues.push({ type, i, solid: i >= 0 ? solids[i].type : '', mat: i >= 0 ? solids[i].mat : '', at: at.map(r2), ...info });
  /** Height of the first floor under (x, y, z), or null within `max`. */
  const floor = (x, y, z, max = 60) => { const h = col.raycast(_o.set(x, y, z), DOWN, max); return h ? h.point.y : null; };
  const ray = (x, y, z, dx, dy, dz, max) => col.raycast(_o.set(x, y, z), _d.set(dx, dy, dz).normalize(), max);
  const inside = (x, y, z) => col.isInsideXYZ(x, y, z);

  // ---- stairs
  solids.forEach((s, i) => {
    if (s.type !== 'stairs' && !(s.type === 'ramp' && s.collide !== false && s.visible !== false)) return;
    if (s.rot || s.visible === false) return;
    const stair = s.type === 'stairs';
    const [dx, dz] = DIRS[s.dir ?? '+x'];
    const [w, h, d] = s.size, [px, py, pz] = s.pos;
    const run = dx ? w : d, wid = dx ? d : w, y0 = py - h / 2, y1 = py + h / 2;
    const n = Math.max(2, Math.round(s.steps ?? h / 0.22)), riser = h / n, tread = run / n;
    const at = (along, across, y) => [px + dx * along - dz * across, y, pz + dz * along + dx * across];
    const base = { size: [r2(run), r2(h), r2(wid)], deg: r2(Math.atan2(h, run) * 57.2958) };
    if (stair && (riser > LIMIT.riser + 1e-3 || tread < LIMIT.tread - 1e-3)) add('stair-riser', i, s.pos, { riser: r2(riser), tread: r2(tread), ...base });
    // foot and head: what is LIMIT.landing in front of the first step and behind the last
    let feet = [], heads = [];
    for (const k of [-0.3, 0, 0.3]) {
      const f = at(-run / 2 - 0.35, k * wid, y0 + 0.6); feet.push(floor(...f, 3));
      const g = at(run / 2 + 0.35, k * wid, y1 + 0.6); heads.push(floor(...g, 3));
    }
    const fo = feet.map(v => v == null ? 99 : y0 - v), he = heads.map(v => v == null ? 99 : y1 - v);
    if (fo.some(v => Math.abs(v) > LIMIT.meet)) add('stair-foot', i, at(-run / 2, 0, y0), { gap: fo.map(r2), ...base });
    if (he.some(v => Math.abs(v) > LIMIT.meet)) add('stair-head', i, at(run / 2, 0, y1), { gap: he.map(r2), ...base });
    for (const [name, along, y, sg] of [['stair-foot-blocked', -run / 2, y0, -1], ['stair-head-blocked', run / 2, y1, 1]]) {
      const hits = [];
      for (const k of [-0.42, -0.21, 0, 0.21, 0.42]) {
        const p = at(along - sg * 0.3, k * wid, y + 0.9 + (sg < 0 ? 0.2 : 0));
        const hit = ray(...p, dx * sg, 0, dz * sg, 0.3 + LIMIT.landing);
        if (hit) hits.push([r2(k * wid), r2(hit.distance - 0.3)]);
      }
      if (hits.length) add(name, i, at(along, 0, y), { hits, ...base });
    }
    // headroom above the treads, and guards along the open sides
    let low = 99, lowAt = null;
    for (let a = 0.05; a < 1; a += 0.1) for (const k of [-0.35, 0, 0.35]) {
      const p = at((a - 0.5) * run, k * wid, y0 + a * h + 0.3);
      const up = ray(...p, 0, 1, 0, LIMIT.headroom);
      // an upward ray only sees undersides
      if (up && up.distance + 0.3 < low) { low = up.distance + 0.3; lowAt = p; }
    }
    if (low < LIMIT.headroom) add('stair-headroom', i, lowAt, { clear: r2(low), ...base });
    for (const side of [-1, 1]) {
      let open = 0, total = 0, worst = 0;
      for (let a = 0.05; a < 1; a += 0.05) {
        const y = y0 + a * h;
        total++;
        const g = at((a - 0.5) * run, side * (wid / 2 + 0.3), y + 0.5);
        if (inside(...g)) continue;
        const fl = floor(...g, 80), drop = y - (fl ?? -80);
        if (drop <= LIMIT.guardDrop) continue;
        const p = at((a - 0.5) * run, side * (wid / 2 - 0.45), y + 0.75);
        if (ray(...p, -dz * side, 0, dx * side, 1.0)) continue;
        open++; worst = Math.max(worst, Math.min(drop, 80));
      }
      if (open) add('stair-side', i, at(0, side * wid / 2, py), { side, openMetres: r2(open / total * run), drop: r2(worst), ...base });
    }
  });

  // ---- railings
  solids.forEach((s, i) => {
    if (s.type !== 'railing') return;
    const a = s.from, b = s.to, len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 0.3) return;
    const ux = (b[0] - a[0]) / len, uz = (b[2] - a[2]) / len;
    let off = 0, both = 0, total = 0, gap = 0;
    for (let t = 0.1; t < len; t += 0.4) {
      const k = t / len, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k;
      total++;
      const f = [0.03, 0.2, -0.2].map(o => floor(x - uz * o, y + 0.3, z + ux * o, 40));
      const near = Math.min(...f.map(v => v == null ? 99 : Math.abs(v - y)));
      if (near > 0.08) { off++; gap = Math.max(gap, near); }
      const l = floor(x - uz * 0.6, y + 0.3, z + ux * 0.6, 40), r = floor(x + uz * 0.6, y + 0.3, z - ux * 0.6, 40);
      const lv = v => v != null && Math.abs(v - y) < 0.5;
      if (lv(l) && lv(r) && !inside(x - uz * 0.6, y + 0.6, z + ux * 0.6) && !inside(x + uz * 0.6, y + 0.6, z - ux * 0.6)) both++;
    }
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    if (off / total > 0.12) add('rail-float', i, mid, { from: a, to: b, metres: r2(off / total * len), gap: r2(gap) });
    if (both / total > 0.5) add('rail-pointless', i, mid, { from: a, to: b, metres: r2(both / total * len) });
  });

  // ---- hovering solids, and groups that hang in the air
  const B = builder.solidBounds;
  const ok = B.map((b, i) => !b.box.isEmpty() && solids[b.index].visible !== false);
  for (let i = 0; i < B.length; i++) {
    if (!ok[i]) continue;
    const { box, index } = B[i], s = solids[index];
    if (s.collide === false || !['box', 'wall', 'crate', 'container', 'pillar', 'arch', 'cylinder'].includes(s.type) || s.axis) continue;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y = box.min.y;
    const gaps = [];
    for (const [kx, kz] of [[0, 0], [-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
      const gx = cx + kx * (box.max.x - box.min.x), gz = cz + kz * (box.max.z - box.min.z);
      const f = inside(gx, y - 0.01, gz) ? y : floor(gx, y - 0.005, gz, 3);
      gaps.push(f == null ? 99 : y - f);
    }
    // wheels and legs that do not collide still hold a thing up
    const carried = B.some((b, j) => j !== i && ok[j] && solids[b.index].collide === false && b.box.min.y < y - 0.02 && b.box.intersectsBox(box));
    if (!carried && gaps.every(g => g > LIMIT.hoverMin && g < LIMIT.hoverMax)) add('hover', index, [cx, y, cz], { gap: r2(Math.max(...gaps)) });
  }
  const parent = B.map((_, i) => i), root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const grown = B.map(b => b.box.clone().expandByScalar(LIMIT.touch / 2));
  for (let i = 0; i < B.length; i++) if (ok[i]) for (let j = i + 1; j < B.length; j++) if (ok[j] && grown[i].intersectsBox(grown[j])) parent[root(i)] = root(j);
  const groups = new Map();
  for (let i = 0; i < B.length; i++) if (ok[i]) { const r = root(i); (groups.get(r) || groups.set(r, []).get(r)).push(i); }
  const sorted = [...groups.values()].sort((p, q) => q.length - p.length);
  for (const g of sorted.slice(1)) {
    const u = new THREE.Box3(); for (const i of g) u.union(B[i].box);
    const c = u.getCenter(new THREE.Vector3()), z = u.getSize(new THREE.Vector3());
    const bd = def.bounds;   // scenery outside the arena may do what it likes
    if (u.min.y <= bd.min[1] + 2.5 || c.x < bd.min[0] || c.x > bd.max[0] || c.z < bd.min[2] || c.z > bd.max[2]) continue;
    add('floating', B[g[0]].index, [c.x, c.y, c.z], { solids: g.length, size: [r2(z.x), r2(z.y), r2(z.z)], under: r2(u.min.y - (floor(c.x, u.min.y - 0.01, c.z) ?? -99)) });
  }

  // ---- unguarded edges: walk a 0.5 m grid over every floor
  const runs = []; let edgeMetres = 0;
  const STEP = 0.5, bn = def.bounds.min, bx = def.bounds.max, seen = new Map();
  for (let x = bn[0] + 0.25; x < bx[0]; x += STEP) for (let z = bn[2] + 0.25; z < bx[2]; z += STEP) {
    let y = Math.min(bx[1] - 0.5, 40);
    for (let k = 0; k < 6; k++) {
      const h = col.raycast(_o.set(x, y, z), DOWN, y - bn[1] + 20);
      if (!h) break;
      const fy = h.point.y; y = fy - 0.05;
      if (h.normal.y < 0.7 || fy > 20) continue;
      if (col.raycast(_o.set(x, fy + 0.1, z), UPV, 1.9) || inside(x, fy + 0.5, z)) continue;
      for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ex * STEP, nz = z + ez * STEP;
        if (ray(x, fy + 0.6, z, ex, 0, ez, STEP + 0.35)) continue;
        const f = floor(nx, fy + 0.6, nz, 80);
        if (f != null && fy - f <= LIMIT.guardDrop) continue;
        edgeMetres += STEP;
        const key = `${ex},${ez},${r2(fy)},${ex ? r2(x) : r2(z)}`;
        (seen.get(key) || seen.set(key, []).get(key)).push(ex ? z : x);
      }
    }
  }
  for (const [key, list] of seen) {
    list.sort((p, q) => p - q);
    const [ex, , y, c] = key.split(',').map(Number);
    for (let i = 0, j = 0; i < list.length; i = j) {
      for (j = i + 1; j < list.length && list[j] - list[j - 1] < STEP * 1.5;) j++;
      const m = (j - i) * STEP;
      if (m >= 3) runs.push({ metres: m, y, at: ex ? `x=${c} z=${list[i]}..${list[j - 1]}` : `z=${c} x=${list[i]}..${list[j - 1]}` });
    }
  }
  runs.sort((p, q) => q.metres - p.metres);
  const counts = {};
  for (const p of issues) counts[p.type] = (counts[p.type] || 0) + 1;
  return { map: def.id, counts, edgeMetres: Math.round(edgeMetres), issues, edges: runs.slice(0, 25) };
}

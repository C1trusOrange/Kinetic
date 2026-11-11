/**
 * Z-fighting finder for built map geometry (tools/viewer.html?kind=map&id=<map>&zfight=1 calls it).
 *
 * Two visible surfaces that lie in the same plane, face the same way and overlap are drawn into the same depth
 * values, and which one wins flips from pixel to pixel and frame to frame: the flickering "texture overlay" look.
 * A depth gap of a few millimetres does the same thing at range (a 24-bit buffer resolves about
 * distance^2 / (CAMERA_NEAR * 2^24): ~1.5 mm at 50 m with the 0.1 m near plane), so surfaces closer than GAP are
 * reported too, with the gap. Material UVs are world-space projected (MapBuilder), so two coplanar faces of the
 * SAME material sample the same texels and cannot visibly fight: the ones that matter differ in material.
 *
 * Works on the meshes World.load() really built (merged by material), so every solid type, its rotation and any
 * merge offset are already applied: what this reports is what the GPU draws. Back-to-back faces (opposite normals:
 * two boxes touching) are not reported, because back faces are culled; for double-sided materials they are.
 *
 * Output (findZFighting): clusters of overlapping triangle pairs grouped by plane and material pair, biggest
 * overlapping area first, each with a world position to look at.
 */
import * as THREE from 'three';

/** Surfaces this close (metres) along their normal count as fighting. */
const GAP = 0.02;
/** Triangles smaller than this (m^2) are trims too small to see flicker on. */
const MIN_TRI_AREA = 1e-4;
/** Overlaps smaller than this (m^2) are edge contact and rounding, not a visible fight. */
const MIN_OVERLAP = 0.0025;
/** Normal quantisation for bucketing (two normals closer than ~1 degree share a bucket or a neighbour). */
const N_Q = 50;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _n = new THREE.Vector3();

/** Name for a material in the report: its name, else its type and a short id. */
function matName(m) {
  return m.name || `${m.type}#${m.id}`;
}

/** World-space triangles of every visible mesh under root: {a, b, c, n, d, area, mat, double, obj}. */
function collectTriangles(root) {
  const tris = [];
  root.updateMatrixWorld(true);
  root.traverseVisible(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = g.groups && g.groups.length ? g.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    for (const grp of groups) {
      const m = mats[grp.materialIndex || 0];
      if (!m || m.visible === false || (m.transparent && m.opacity === 0) || m.colorWrite === false) continue;
      const name = matName(m), double = m.side === THREE.DoubleSide;
      for (let i = grp.start; i + 2 < grp.start + grp.count; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        _a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
        _b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
        _c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
        _n.crossVectors(_ab.subVectors(_b, _a), _ac.subVectors(_c, _a));
        const len = _n.length();
        if (len / 2 < MIN_TRI_AREA) continue;
        _n.divideScalar(len);
        tris.push({ uid: tris.length, a: _a.clone(), b: _b.clone(), c: _c.clone(), n: _n.clone(), d: _n.dot(_a), area: len / 2, mat: name, double, obj: o.name || o.uuid.slice(0, 8) });
      }
    }
  });
  return tris;
}

/** Orthonormal 2D basis (u, v) of the plane with normal n. */
function planeBasis(n) {
  const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(ref, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  return { u, v };
}

/** Triangle t projected into the basis: [[x, y] x3], counter-clockwise. */
function project(t, basis) {
  const p = [t.a, t.b, t.c].map(q => [q.dot(basis.u), q.dot(basis.v)]);
  const cross = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
  return cross < 0 ? [p[0], p[2], p[1]] : p;
}

/** Area and centroid of the overlap of two convex CCW polygons (Sutherland-Hodgman clip of `subject` by `clip`). */
function overlap(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const [ax, ay] = clip[i], [bx, by] = clip[(i + 1) % clip.length];
    const side = p => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
  }
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < out.length; i++) {
    const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % out.length];
    const w = x0 * y1 - x1 * y0;
    area += w;
    cx += (x0 + x1) * w;
    cy += (y0 + y1) * w;
  }
  if (Math.abs(area) < 1e-12) return { area: 0, cx: 0, cy: 0 };
  return { area: Math.abs(area) / 2, cx: cx / (3 * area), cy: cy / (3 * area) };
}

/** Axis-aligned bounds of a triangle, for a cheap reject before clipping. */
function bbox(t) {
  return {
    min: [Math.min(t.a.x, t.b.x, t.c.x), Math.min(t.a.y, t.b.y, t.c.y), Math.min(t.a.z, t.b.z, t.c.z)],
    max: [Math.max(t.a.x, t.b.x, t.c.x), Math.max(t.a.y, t.b.y, t.c.y), Math.max(t.a.z, t.b.z, t.c.z)],
  };
}

function boxesTouch(p, q, pad) {
  for (let k = 0; k < 3; k++) if (p.min[k] > q.max[k] + pad || q.min[k] > p.max[k] + pad) return false;
  return true;
}

/** How far in front of a fighting face something must not be, for the face to count as uncovered (m). */
const COVER_DEPTH = 0.2;
const _ray = new THREE.Raycaster();

/**
 * True when rendered geometry sits right in front of point `at` (a face of normal `n`): the face is inside a trim,
 * frame or panel box and nobody sees it. The ray runs from COVER_DEPTH in front of the face back toward it, so a
 * covering box shows its outward (front-facing) side to it; it stops just short of the fighting faces themselves.
 */
function covered(at, n, gap, root) {
  _ray.set(_o.set(at[0] + n[0] * COVER_DEPTH, at[1] + n[1] * COVER_DEPTH, at[2] + n[2] * COVER_DEPTH), _dir.set(-n[0], -n[1], -n[2]).normalize());
  _ray.near = 0;
  _ray.far = COVER_DEPTH - gap - 0.004;
  return _ray.intersectObject(root, true).some(h => h.object.visible !== false);
}

/** Furthest a player is assumed to notice flicker from (m). */
const SEE_RANGE = 90;
/** Eye height above a nav node or spawn (m). */
const EYE_HEIGHT = 1.6;
/** At most this many eyes are tried per cluster (spread over the list). */
const MAX_EYES = 900;

const _o = new THREE.Vector3(), _dir = new THREE.Vector3(), _target = new THREE.Vector3();

/**
 * The nearest eye that sees point `at` on the front of a surface with normal `n`, or null.
 * @param {number[]} at @param {number[]} n
 * @param {THREE.Vector3[]} eyes
 * @param {(origin: THREE.Vector3, dir: THREE.Vector3, max: number) => ({distance: number}|null)} raycast sight ray
 */
function nearestSeeingEye(at, n, eyes, raycast) {
  _target.set(at[0] + n[0] * 0.02, at[1] + n[1] * 0.02, at[2] + n[2] * 0.02);   // just off the face, toward the eye
  let best = null;
  for (const e of eyes) {
    _dir.subVectors(_target, e);
    const dist = _dir.length();
    if (dist > SEE_RANGE || dist < 0.3) continue;
    // in front of the face, and not edge-on (a face seen at > ~85 degrees covers no pixels)
    if (-(_dir.x * n[0] + _dir.y * n[1] + _dir.z * n[2]) / dist < 0.08) continue;
    if (best && dist >= best.dist) continue;
    _dir.divideScalar(dist);
    const hit = raycast(_o.copy(e), _dir, dist);
    if (!hit || hit.distance >= dist - 0.05) best = { dist: +dist.toFixed(1), from: [e.x, e.y, e.z].map(v => +v.toFixed(2)) };
  }
  return best;
}

/**
 * Find coplanar (or nearly coplanar) overlapping visible surfaces under `root`.
 * With `opts.cover`, drops clusters whose overlap has rendered geometry right in front of it (inside a trim box).
 * With `opts.eyes` and `opts.raycast`, keeps only the clusters some eye can see (in front of the surface, in
 * range, nothing in between) and records the nearest such eye as `seen` - the place to stand to look at it.
 * @param {THREE.Object3D} root the map's render group (World.group)
 * @param {{cover?: boolean, eyes?: THREE.Vector3[], raycast?: Function}} [opts]
 * @returns {{triangles: number, candidates: number, clusters: Array<{mats: string[], area: number, gap: number,
 *   normal: number[], at: number[], pairs: number, objects: string[], seen?: {dist: number, from: number[]}}>}}
 */
export function findZFighting(root, opts = {}) {
  const tris = collectTriangles(root);
  // bucket by quantised normal; same-direction faces only, plus the flipped normal for double-sided materials
  const buckets = new Map();
  const key = n => `${Math.round(n.x * N_Q)},${Math.round(n.y * N_Q)},${Math.round(n.z * N_Q)}`;
  for (const t of tris) {
    t.box = bbox(t);
    const k = key(t.n);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(t);
  }
  const flip = new THREE.Vector3();
  const clusters = new Map();
  const seen = new Set();
  for (const [k, list] of buckets) {
    // compare within the bucket, and against the flipped bucket when double-sided materials are involved
    const others = [list];
    const anyDouble = list.some(t => t.double);
    if (anyDouble) {
      const fk = key(flip.copy(list[0].n).negate());
      if (buckets.has(fk) && fk !== k) others.push(buckets.get(fk).filter(t => t.double));
    }
    list.sort((p, q) => p.d - q.d);
    for (let oi = 0; oi < others.length; oi++) {
      const other = others[oi];
      const flipped = oi > 0;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const basis = planeBasis(t.n);
        const pt = project(t, basis);
        // within one bucket the list is sorted by d, so stop scanning once the planes are further apart than GAP
        const start = flipped ? 0 : i + 1;
        for (let j = start; j < other.length; j++) {
          const s = other[j];
          const gap = flipped ? Math.abs(t.d + s.d) : s.d - t.d;
          if (!flipped && gap > GAP) break;
          if (flipped && gap > GAP) continue;
          // the same face of the same merged primitive is split into adjacent, not overlapping, triangles
          if (s === t || !boxesTouch(t.box, s.box, GAP)) continue;
          const ov = overlap(pt, project(s, basis));
          const area = ov.area;
          if (area < MIN_OVERLAP) continue;
          const pairKey = t.uid < s.uid ? `${t.uid}|${s.uid}` : `${s.uid}|${t.uid}`;
          if (seen.has(pairKey)) continue;
          seen.add(pairKey);
          const mats = [t.mat, s.mat].sort();
          const ck = `${mats.join('+')}@${key(t.n)}@${Math.round(t.d * 10)}`;
          let c = clusters.get(ck);
          if (!c) {
            c = { mats, area: 0, gap: 0, normal: [t.n.x, t.n.y, t.n.z].map(v => +v.toFixed(2)), at: null, pairs: 0, objects: new Set(), _w: 0 };
            clusters.set(ck, c);
          }
          c.area += area;
          c.gap = Math.max(c.gap, gap);
          c.pairs++;
          c.objects.add(t.obj).add(s.obj);
          // the reported position is the centre of the cluster's largest overlap, on the front one of the two planes
          if (area > c._w) {
            c._w = area;
            const d = flipped ? t.d : Math.max(t.d, s.d);
            c.at = [0, 1, 2].map(k => basis.u.getComponent(k) * ov.cx + basis.v.getComponent(k) * ov.cy + t.n.getComponent(k) * d).map(v => +v.toFixed(3));
          }
        }
      }
    }
  }
  let out = [...clusters.values()]
    .map(c => ({ mats: c.mats, area: +c.area.toFixed(3), gap: +c.gap.toFixed(4), normal: c.normal, at: c.at, pairs: c.pairs, objects: [...c.objects].slice(0, 6) }))
    .sort((p, q) => q.area - p.area);
  const candidates = out.length;
  if (opts.cover) out = out.filter(c => !covered(c.at, c.normal, c.gap, root));
  if (opts.eyes && opts.raycast) {
    const step = Math.max(1, Math.ceil(opts.eyes.length / MAX_EYES));
    const eyes = opts.eyes.filter((_, i) => i % step === 0);
    for (const c of out) c.seen = nearestSeeingEye(c.at, c.normal, eyes, opts.raycast);
    out = out.filter(c => c.seen);
  }
  return { triangles: tris.length, candidates, clusters: out };
}

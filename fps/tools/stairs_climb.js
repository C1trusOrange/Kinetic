/**
 * Autotest scenario: the real player controller walks up and down every staircase of the map, on the middle line.
 *   python tools/run.py "index.html?autotest=1&map=foundry&bots=0&god=1&scenario=/tools/stairs_climb.js&duration=170"
 *       --wait "window.__CLIMB" --eval "JSON.stringify(window.__CLIMB)"
 * Fails (console.error) for each flight where the feet do not arrive at the other end in time.
 */
import * as THREE from 'three';

const DIRS = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const runs = [], failed = [];
let k = -1, t0 = 0, cur = null;

export function setup(g) {
  g.player.god = true;
  g.world.def.solids.forEach((s, index) => {
    if ((s.type !== 'stairs' && s.type !== 'ramp') || s.collide === false) return;
    const [dx, dz] = DIRS[s.dir], [w, h, d] = s.size, run = dx ? w : d;
    if (run > 25) return;   // Spillway's water chute
    const end = (f, over) => new THREE.Vector3(s.pos[0] + dx * (run * f + over), s.pos[1] + h * f, s.pos[2] + dz * (run * f + over));
    // start one step in and aim at the last one: a landing may turn, or be shorter than a stride
    runs.push({ index, way: 'up', a: end(-0.5, 0.35), b: end(0.5, -0.3), len: run }, { index, way: 'down', a: end(0.5, -0.9), b: end(-0.5, 0.3), len: run });
  });
}

export function drive(t, dt, g) {
  const p = g.player, input = g.input;
  if (window.__CLIMB) return;
  if (cur) {
    const flat = Math.hypot(p.position.x - cur.b.x, p.position.z - cur.b.z), dy = p.position.y - cur.b.y;
    const ok = flat < 0.75 && Math.abs(dy) < 0.8;
    if (!ok && t - t0 < cur.len / 4 + 1.5) return;
    if (!ok) failed.push({ solid: cur.index, way: cur.way, stopped: p.position.toArray().map(v => +v.toFixed(2)), goal: cur.b.toArray().map(v => +v.toFixed(2)) });
  }
  cur = runs[++k];
  if (!cur) {
    input.setVirtual('forward', false);
    for (const f of failed) console.error('[stairs]', JSON.stringify(f));
    window.__CLIMB = { flights: runs.length / 2, failed };
    return;
  }
  t0 = t;
  p.spawn(cur.a.clone().add(new THREE.Vector3(0, 0.3, 0)), Math.atan2(cur.a.x - cur.b.x, cur.a.z - cur.b.z));
  input.setVirtual('forward', true);
}

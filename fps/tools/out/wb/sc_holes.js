// Scan the arena for holes: per 0.5 m column, follow the ray down through every floor; report columns whose lowest
// floor is below -3.5 (or missing). Also traces the player when it drops below -3.
// python tools/run.py "index.html?autotest=1&map=spillway&bots=0&duration=3&scenario=tools/out/wb/sc_holes.js" --report
import * as THREE from 'three';

export function setup(game, report) {
  const col = game.world.collision;
  const holes = [];
  const o = new THREE.Vector3(), d = new THREE.Vector3(0, -1, 0);
  const b = game.world.bounds;
  for (let x = -41.75; x <= 43.75; x += 0.5) {
    for (let z = -39.75; z <= 36.25; z += 0.5) {
      o.set(x, 39, z);
      let low = null;
      for (let k = 0; k < 20; k++) {
        const h = col.raycast(o, d, 60);
        if (!h) break;
        low = h.point.y;
        o.y = h.point.y - 0.02;
      }
      if (low === null || low < -3.5) holes.push([+x.toFixed(2), +z.toFixed(2), low === null ? null : +low.toFixed(1)]);
    }
  }
  report.custom = { holes: holes.length, sample: holes.slice(0, 2000) };
}

export function drive() {}

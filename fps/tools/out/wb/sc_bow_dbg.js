import * as THREE from 'three';
let dummy = null; const log = [];
export function setup(game, report) {
  report.custom = { log };
  const proj = game.projectiles;
  const orig = proj.spawnArrow.bind(proj);
  proj.spawnArrow = o => { const a = orig(o); log.push({ spawn: [o.origin.x, o.origin.y, o.origin.z].map(v => +v.toFixed(2)), vel: [o.velocity.x, o.velocity.y, o.velocity.z].map(v => +v.toFixed(1)), dummy: dummy ? [dummy.position.x, dummy.position.y, dummy.position.z].map(v => +v.toFixed(2)) : null, dmg: o.damage }); return a; };
  const origU = proj._updateArrow.bind(proj);
  proj._updateArrow = (a, dt, k) => { const st = a.state; const r = origU(a, dt, k); if (r || st !== a.state) log.push({ end: a.state, done: r, pos: [a.position.x, a.position.y, a.position.z].map(v => +v.toFixed(2)), t: +game.time.toFixed(2) }); return r; };
  game.events.on('damage', e => log.push({ dmg: e.amount, w: e.weapon, tgt: e.target === dummy }));
}
export function drive(t, dt, game) {
  const p = game.player;
  if (!dummy) { dummy = game.bots.list[0] || null; if (dummy) { dummy.update = () => {}; dummy.maxHealth = 1e6; } }
  if (dummy && dummy.alive) {
    dummy.health = 1e6; dummy.spawnProtectedUntil = 0;
    const f = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const v = p.position.clone().addScaledVector(f, 10);
    dummy.position.copy(v); dummy.velocity.set(0, 0, 0); dummy._syncCapsule && dummy._syncCapsule();
    const eye = p.getEyePosition(new THREE.Vector3()), chest = dummy.getChestPosition(new THREE.Vector3());
    p.pitch = Math.atan2(chest.y - eye.y, Math.hypot(chest.x - eye.x, chest.z - eye.z));
  }
  if (t > 0.8 && t < 1.9) game.input.setVirtual('fire', true); else game.input.setVirtual('fire', false);
}

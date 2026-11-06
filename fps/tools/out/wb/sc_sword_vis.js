import * as THREE from 'three';
let dummy = null;
export function setup(game, report) { report.custom = {}; }
export function drive(t, dt, game) {
  const p = game.player;
  if (!dummy) { dummy = game.bots.list[0] || null; if (dummy) { dummy.update = () => {}; dummy.maxHealth = 1e6; } }
  if (dummy && dummy.alive && p.alive) {
    dummy.health = 1e6; dummy.spawnProtectedUntil = 0;
    const f = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const v = p.position.clone().addScaledVector(f, 5);
    dummy.position.copy(v); dummy._syncCapsule && dummy._syncCapsule(); if (dummy.model) dummy.model.root.position.copy(v);
    const eye = p.getEyePosition(new THREE.Vector3()), chest = dummy.getChestPosition(new THREE.Vector3());
    p.pitch = Math.atan2(chest.y - eye.y, Math.hypot(chest.x - eye.x, chest.z - eye.z));
  }
  // swing at t 4.0 (lunge cooling down after a lunge at 3.0)
  game.input.setVirtual('fire', (t > 3.0 && t < 3.05) || (t > 4.4 && t < 4.45));
}

import * as THREE from 'three';
import { MOVE as M } from '../../player/MoveConfig.js';
import { saturate } from '../../core/utils.js';

const UP = new THREE.Vector3(0, 1, 0);
const _o = new THREE.Vector3();

/**
 * Shock wave of a ground slam: damage and throw every enemy standing near the impact. Authority only (offline, or the
 * online host for its own player, its bots and the clients' slams).
 * @param {object} game @param {object} attacker @param {THREE.Vector3} pos feet position of the impact
 * @param {number} [scale=1] damage factor (bot difficulty)
 * @returns {number} enemies hit
 */
export function slamWave(game, attacker, pos, scale = 1) {
  let hits = 0;
  const from = new THREE.Vector3(pos.x, pos.y + 1.1, pos.z);
  for (let i = 0; i < game.entities.length; i++) {
    const e = game.entities[i];
    if (e === attacker || !e.alive || e.netHold || e.team === attacker.team) continue;
    const at = e.authPos, dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz);
    if (d > M.SLAM_RADIUS || Math.abs(at.y - pos.y) > 1.8) continue;
    const point = e.getChestPosition();
    if (!game.combat.canSee(from, point)) continue;
    const dealt = game.combat.applyDamage(e, {
      amount: M.SLAM_DAMAGE * scale * (1 - 0.67 * d / M.SLAM_RADIUS), attacker, weapon: 'slam', point,
      direction: point.clone().sub(from).normalize(),
      knockback: new THREE.Vector3(dx, 0, dz).normalize().multiplyScalar(2.5).setY(M.SLAM_LIFT),
    });
    if (dealt > 0) hits++;
  }
  return hits;
}

/** Dust and the white ring where a slam lands (mirrored online while a capture window is open). */
export function slamFx(game, pos, fallen) {
  const fx = game.effects;
  if (!fx) return;
  fx.dust(pos, { amount: 1.4 });
  _o.set(pos.x, pos.y + 0.12, pos.z);
  fx.galeRing(_o, UP, { size: M.SLAM_RADIUS * (1.2 + 0.4 * saturate(fallen / 12)), white: true, life: 0.3 });
}

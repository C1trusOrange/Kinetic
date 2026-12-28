import { PARRY } from '../../core/constants.js';
import { reflectProjectiles } from './gale.js';

/**
 * One frame of a melee parry: throw every hostile rocket and grenade in front of `entity` back where it looks. A
 * success heals it and emits 'parry' (replicated online). Authority only.
 * @param {object} game @param {object} entity @param {THREE.Vector3} eye @param {THREE.Vector3} dir unit aim
 * @param {number} [extra=0] metres added to the range (a client sees projectiles late: the host allows for that)
 * @returns {number} projectiles thrown back
 */
export function parry(game, entity, eye, dir, extra = 0) {
  const count = reflectProjectiles(game, eye, dir, {
    range: PARRY.range + extra, halfAngle: PARRY.halfAngle, radius: PARRY.radius, owner: entity, speedMul: PARRY.speedMul,
  });
  if (count > 0) {
    entity.heal(PARRY.heal);
    game.events.emit('parry', { entity, count });
  }
  return count;
}

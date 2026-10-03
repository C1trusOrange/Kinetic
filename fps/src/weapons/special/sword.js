// Ion Blade (weapon 'sword') mechanics shared by the player's WeaponSystem and by bots.
//
//   swing  : `def.melee.hitAt` s after the press, a fan of rays (+-melee.halfAngle, def.melee.reach m) hits the nearest
//            body in front for def.damage (knockback 3.5 m/s), else sparks on the wall.
//   lunge  : a press with an enemy under the crosshair (findLungeTarget: beyond swing reach and within lunge.range, inside
//            lunge.angle of the aim, in sight, not spawn-protected) dashes at lunge.speed toward it for up to lunge.maxTime, then strikes for
//            lunge.damage; lunge.cooldown s before the next one. A Gale shove cancels it (no strike).
import * as THREE from 'three';

const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);

/**
 * The enemy a lunge from `eye` along the unit aim `dir` would go for, or null.
 * @param {object} game
 * @param {object} shooter
 * @param {THREE.Vector3} eye
 * @param {THREE.Vector3} dir
 * @param {object} def sword def
 * @returns {object|null}
 */
export function findLungeTarget(game, shooter, eye, dir, def) {
  const L = def.lunge;
  let best = null, bestA = Infinity;
  for (const e of game.entities) {
    if (!e.alive || e === shooter || e.team === shooter.team || e.netHold) continue;
    if (e.isProtected && e.isProtected()) continue;
    e.getChestPosition(_c);
    _d.subVectors(_c, eye);
    const dist = _d.length();
    if (dist > L.range || dist < def.melee.reach) continue;   // a gap closer: in reach, a press is a plain swing
    _d.multiplyScalar(1 / dist);
    // a little more slack up close, where a body covers more of the view
    const a = Math.acos(Math.max(-1, Math.min(1, _d.dot(dir))));
    if (a > L.angle * (1 + 1.5 / Math.max(1.5, dist))) continue;
    if (a >= bestA) continue;
    if (!game.combat.canSee(eye, _c)) continue;
    best = e;
    bestA = a;
  }
  return best;
}

/**
 * One blade strike: a fan of rays across the aim (and two above / below it) out to `reach`; the nearest body takes
 * `damage` (weapon 'sword'), else a wall gets sparks.
 * @param {object} game
 * @param {object} shooter
 * @param {THREE.Vector3} eye
 * @param {THREE.Vector3} dir unit aim
 * @param {object} def sword def
 * @param {{damage?:number, reach?:number, knock?:number}} [o]
 * @returns {{entity:object|null, world:boolean}}
 */
export function swordStrike(game, shooter, eye, dir, def, o = {}) {
  const m = def.melee;
  const reach = o.reach ?? m.reach;
  const damage = o.damage ?? def.damage;
  _r.crossVectors(dir, _UP);
  if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0);
  _r.normalize();
  _u.crossVectors(_r, dir).normalize();
  let best = null, world = null;
  const fan = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
  const tries = fan.length + 2;
  for (let i = 0; i < tries; i++) {
    _d.copy(dir);
    if (i < fan.length) _d.addScaledVector(_r, Math.tan(m.halfAngle * fan[i]));
    else _d.addScaledVector(_u, i === fan.length ? 0.22 : -0.3);
    _d.normalize();
    const hit = game.combat.raycast(eye, _d, reach, shooter);
    if (!hit) continue;
    if (hit.entity) { if (!best || hit.distance < best.distance) best = hit; }
    else if (!world || hit.distance < world.distance) world = hit;
  }
  if (best && (!world || best.distance <= world.distance + 0.25)) {
    game.effects.hitSpark(best.point, best.normal, best.entity);
    game.combat.applyDamage(best.entity, {
      amount: damage, attacker: shooter, weapon: 'sword', headshot: false, point: best.point, direction: dir.clone(),
      knockback: dir.clone().multiplyScalar(o.knock ?? 3.5),
    });
    game.audio.play('sword_hit', { position: best.point });
    return { entity: best.entity, world: false };
  }
  if (world) {
    game.effects.impact(world.point, world.normal, world.surface);
    game.audio.play('sword_clash', { position: world.point, volume: 0.7 });
    return { entity: null, world: true };
  }
  return { entity: null, world: false };
}

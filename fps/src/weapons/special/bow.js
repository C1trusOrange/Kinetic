// Kestrel (weapon 'bow') mechanics: draw power -> arrow damage / speed, and the shot itself (player, bots, the host
// executing a client's shot).
//
//   hold fire -> draw 0..1 over def.charge.time (the charge state machine of special/rail.js, without its cancel or
//   auto-fire); release -> an arrow (Projectiles.spawnArrow) with
//     speed  = arrow.minSpeed + (arrow.speed - arrow.minSpeed) * power
//     damage = charge.minDamage + (damage - charge.minDamage) * power^1.3   (x headshotMult on the head, x0.8 on the legs)
//   Arrows leave along the crosshair with no spread and fall at GRAVITY x arrow.gravity (0 = dead straight).
import { clamp } from '../../core/utils.js';

/** Draw power clamped to the weapon's floor (an early release still looses a weak arrow). */
export function drawPower(def, power) {
  return clamp(power ?? 1, def.charge ? def.charge.minFrac : 0, 1);
}

/** Damage of an arrow loosed at `power`. */
export function arrowDamage(def, power) {
  const c = def.charge;
  const p = drawPower(def, power);
  return c.minDamage + (def.damage - c.minDamage) * Math.pow(p, 1.3);
}

/** Launch speed (m/s) of an arrow loosed at `power`. */
export function arrowSpeed(def, power) {
  const a = def.arrow;
  return a.minSpeed + (a.speed - a.minSpeed) * drawPower(def, power);
}

/**
 * Loose an arrow from `origin` along the unit `dir` (offline / host; damage happens when it lands).
 * @param {object} game
 * @param {object} shooter entity
 * @param {{origin:THREE.Vector3, dir:THREE.Vector3, def:object, power?:number, dmgScale?:number}} o
 * @returns {object|null} the arrow
 */
export function fireArrow(game, shooter, o) {
  const def = o.def;
  const speed = arrowSpeed(def, o.power);
  return game.projectiles.spawnArrow({
    owner: shooter, origin: o.origin, velocity: o.dir.clone().multiplyScalar(speed),
    damage: arrowDamage(def, o.power) * (o.dmgScale ?? 1), headMult: def.headshotMult,
  });
}

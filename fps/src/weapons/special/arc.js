/**
 * Tempest (weapon 'arc') - one tick of the continuous chain-lightning beam, its damage ramp and its heat.
 *
 * Shared by the player's WeaponSystem and by Bot so both behave identically (and so it can be driven from a test):
 *   fireArc(game, shooter, { origin, dir, muzzle, def, dmgScale, fresh }) -> { hit, dist, chained, stage }
 * One call = one tick (def.fireRate ticks per second while the trigger is held): a ray from `origin` along `dir`
 * (range def.range) damages the first entity with falloff, then up to def.beam.chainMax further hostile entities
 * within def.beam.chainRadius of the impact point (in line of sight of it) take def.beam.chainScale of that damage.
 *
 * Damage ramp (def.ramp, the "Inferno Dragon"): the tick damage depends on how long the beam has stayed on ONE target
 * (stage i from ramp.at[i] seconds: 60 / 105 / 180 dps). It starts over on a new target, after ramp.grace seconds off
 * the target, and on a fresh trigger pull (`fresh`). Chain arcs always deal stage-0 damage. The stage drives the beam's
 * colour / width (updateBeamVisual) so the victim can see it coming. State lives on the shooter (`shooter.arcRamp`).
 *
 * Heat (def.heat, BeamHeat): no magazine - continuous fire heats the gun; full heat locks it for heat.lockout seconds;
 * releasing the trigger cools it; a vent (R) dumps the heat in heat.ventTime seconds.
 *
 * The visuals (beam channel, chain arcs, impact) are emitted here too; callers may re-call `updateBeamVisual` every
 * frame between ticks so the beam stays glued to the muzzle.
 */
import * as THREE from 'three';

const _end = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _at = new THREE.Vector3();
const _org = new THREE.Vector3();
const _best = [null, null];
const _bestD = [Infinity, Infinity];

/**
 * Damage multiplier of a beam tick at distance `d` (linear falloff def.falloff.start..end down to .min).
 * @param {object} def weapon def
 * @param {number} d
 */
export function arcFalloff(def, d) {
  const f = def.falloff;
  if (!f || d <= f.start) return 1;
  const k = Math.min(1, (d - f.start) / Math.max(1e-3, f.end - f.start));
  return 1 - (1 - f.min) * k;
}

const _cad = { n: 1, next: 0 };

/**
 * Tick cadence of a held beam that stays exact at any frame rate. `dueAt` is when this tick was scheduled, `lastTickAt`
 * the time of the previous tick. While the beam is continuous (previous tick less than 3 intervals ago) a frame that
 * arrives late owes up to 3 ticks, which the caller applies at once (damage x n, ammo - n); a fresh burst owes one.
 * Returns a shared object { n, next } (next = the next scheduled tick time).
 * @param {number} now
 * @param {number} dueAt
 * @param {number} lastTickAt
 * @param {number} step seconds per tick
 */
export function beamCadence(now, dueAt, lastTickAt, step) {
  if (!(dueAt > 0) || now - lastTickAt >= step * 3) { _cad.n = 1; _cad.next = now + step; return _cad; }
  const n = Math.min(3, 1 + Math.max(0, Math.floor((now - dueAt) / step)));
  _cad.n = n;
  _cad.next = dueAt + n * step;
  return _cad;
}

/**
 * Ramp stage index for `held` seconds on one target (0 without a ramp).
 * @param {object} def
 * @param {number} held
 */
export function rampStage(def, held) {
  const r = def.ramp;
  if (!r) return 0;
  let i = r.at.length - 1;
  while (i > 0 && held < r.at[i]) i--;
  return i;
}

/** Highest ramp stage index of a weapon (0 without a ramp). */
export function maxRampStage(def) {
  return def.ramp ? def.ramp.at.length - 1 : 0;
}

/** Highest per-tick damage of a beam weapon (its top ramp stage). */
export function maxTickDamage(def) {
  return def.ramp ? Math.max(...def.ramp.damage) : def.damage;
}

/** Forget a shooter's ramp (death, weapon switch). */
export function resetRamp(shooter) {
  const st = shooter && shooter.arcRamp;
  if (st) { st.target = null; st.since = 0; st.last = -10; st.stage = 0; }
}

/**
 * Fire one beam tick.
 * @param {object} game
 * @param {object} shooter entity
 * @param {{origin:THREE.Vector3, dir:THREE.Vector3, muzzle?:THREE.Vector3, def:object, dmgScale?:number, fresh?:boolean}} o
 *   dmgScale multiplies the damage (owed ticks, bot difficulty); fresh = first tick of a trigger pull (the ramp starts over)
 * @returns {{hit:object|null, dist:number, chained:number, stage:number}}
 */
export function fireArc(game, shooter, o) {
  const def = o.def;
  const b = def.beam;
  const combat = game.combat;
  const fx = game.effects;
  const range = def.range;
  const now = game.time;
  const hit = combat.raycast(o.origin, o.dir, range, shooter);
  const dist = hit ? hit.distance : range;
  _end.copy(o.origin).addScaledVector(o.dir, dist);

  // ---- ramp: time on the same target
  let stage = 0;
  let tick = def.damage;
  const r = def.ramp;
  if (r) {
    const st = shooter.arcRamp || (shooter.arcRamp = { target: null, since: 0, last: -10, stage: 0 });
    if (o.fresh) st.target = null;
    const ent = hit && hit.entity;
    if (ent) {
      if (ent !== st.target || now - st.last > r.grace) { st.target = ent; st.since = now; }
      st.last = now;
    } else if (now - st.last > r.grace) {
      st.target = null;
    }
    stage = st.target ? rampStage(def, now - st.since) : 0;
    st.stage = stage;
    tick = r.damage[stage];
  }

  let chained = 0;
  let dmg = 0;
  const team = shooter ? shooter.team : 0;
  const scale = o.dmgScale ?? 1;
  const fall = arcFalloff(def, dist);
  if (hit && hit.entity) {
    dmg = tick * scale * fall;
    fx.arcHit(hit.point, hit.normal, hit.entity);
    combat.applyDamage(hit.entity, {
      amount: dmg, attacker: shooter, weapon: def.id, headshot: false, point: hit.point, direction: o.dir.clone(),
    });
  } else if (hit) {
    fx.arcHit(hit.point, hit.normal, null);
  }

  // ---- chain: the nearest hostile entities around the impact point (stage-0 damage, so the ramp never melts a group)
  if (hit && b.chainMax > 0) {
    const chainDmg = (r ? r.damage[0] : def.damage) * scale * fall * b.chainScale;
    _at.copy(hit.point);
    if (!hit.entity) _at.addScaledVector(hit.normal, 0.12);
    const cr2 = b.chainRadius * b.chainRadius;
    _best[0] = _best[1] = null;
    _bestD[0] = _bestD[1] = Infinity;
    const ents = game.entities;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || e === shooter || e === hit.entity || e.team === team) continue;
      e.getChestPosition(_chest);
      const d2 = _chest.distanceToSquared(_at);
      if (d2 > cr2) continue;
      if (d2 < _bestD[0]) {
        _best[1] = _best[0]; _bestD[1] = _bestD[0];
        _best[0] = e; _bestD[0] = d2;
      } else if (d2 < _bestD[1]) {
        _best[1] = e; _bestD[1] = d2;
      }
    }
    const n = Math.min(b.chainMax, 2);
    for (let k = 0; k < n; k++) {
      const e = _best[k];
      if (!e) break;
      e.getChestPosition(_chest);
      if (!combat.canSee(_at, _chest)) continue;
      chained++;
      fx.lightning(_at, _chest, { color: b.color, core: b.core, width: 0.05, life: 0.07, jitter: 0.22 });
      fx.arcHit(_chest, null, e);
      combat.applyDamage(e, {
        amount: chainDmg, attacker: shooter, weapon: def.id, headshot: false, point: _chest.clone(), direction: o.dir.clone(),
      });
    }
  }

  // ---- the beam itself
  updateBeamVisual(game, shooter, o.muzzle || o.origin, _end, def, stage);
  return { hit, dist, chained, stage };
}

/**
 * (Re)draw the beam of `shooter` from `from` to `to`; call every tick and, for the local player, every frame. The ramp
 * stage widens the beam, shifts its colour (cyan -> violet -> magenta-hot) and adds a fork.
 * @param {object} game
 * @param {object} shooter
 * @param {THREE.Vector3} from
 * @param {THREE.Vector3} to
 * @param {object} def weapon def (uses def.beam, def.ramp)
 * @param {number} [stage=0]
 */
export function updateBeamVisual(game, shooter, from, to, def, stage = 0) {
  const b = def.beam;
  const r = def.ramp;
  const s = r ? Math.max(0, Math.min(r.colors.length - 1, stage | 0)) : 0;
  game.effects.channel('arc:' + (shooter ? shooter.id : 0), from, to, {
    color: r ? r.colors[s] : b.color, core: b.core, width: b.width * (1 + 0.45 * s), jitter: b.jitter * (1 + 0.15 * s), forks: s >= 2 ? 2 : 1,
  });
}

/**
 * Tempest heat (def.heat): one per shooter (WeaponSystem, Bot). `heat` 0..1; full heat locks the weapon for
 * heat.lockout seconds (the heat bleeds off over that time); `vent()` dumps it over heat.ventTime seconds.
 */
export class BeamHeat {
  constructor() { this.reset(); }

  reset() {
    this.heat = 0;
    this.lockUntil = 0;
    this.ventUntil = 0;
    this._ventFrom = 0;
    this.lastTick = -10;
    this._locked = false;
  }

  /** True while the beam may not fire (overheat lockout or a vent). @param {number} now */
  blocked(now) {
    return now < this.lockUntil || now < this.ventUntil;
  }

  /** True during the overheat lockout. @param {number} now */
  overheated(now) {
    return now < this.lockUntil;
  }

  /** True while venting. @param {number} now */
  venting(now) {
    return now < this.ventUntil;
  }

  /**
   * Heat from `ticks` beam ticks.
   * @returns {boolean} true when this tick overheated the weapon (the lockout starts now)
   */
  add(def, ticks, now) {
    const h = def.heat;
    if (!h) return false;
    this.lastTick = now;
    this.heat = Math.min(1, this.heat + ticks / (def.fireRate * h.overheat));
    if (this.heat < 1 - 1e-6) return false;   // (fireRate x overheat) ticks fill it exactly, despite float rounding
    this.heat = 1;
    this.lockUntil = now + h.lockout;
    this._locked = true;
    return true;
  }

  /**
   * Start a vent: the heat drains in heat.ventTime seconds, no firing meanwhile.
   * @returns {boolean} false when there is (almost) nothing to vent or the weapon is already blocked
   */
  vent(def, now) {
    const h = def.heat;
    if (!h || this.heat < 0.05 || this.blocked(now)) return false;
    this.ventUntil = now + h.ventTime;
    this._ventFrom = this.heat;
    return true;
  }

  /** Per-frame cooling (whatever weapon is in hand). */
  update(def, now, dt) {
    const h = def.heat;
    if (!h) return;
    if (now < this.lockUntil) { this.heat = Math.max(0, (this.lockUntil - now) / h.lockout); return; }
    if (this._locked) { this._locked = false; this.heat = 0; }
    if (now < this.ventUntil) { this.heat = this._ventFrom * Math.max(0, (this.ventUntil - now) / h.ventTime); return; }
    if (now - this.lastTick > h.coolDelay) this.heat = Math.max(0, this.heat - h.coolRate * dt);
  }
}

/**
 * Battery weapons (def.battery): the next feed chunk moves from the reserve into the "magazine" at once (no reload).
 * @param {object} def
 * @param {{ammo?:number, mag?:number, reserve:number}} inv a WeaponSystem ({ammo, reserve}) or Bot ({mag, reserve}) record
 * @returns {boolean} true when cells were fed
 */
export function feedBattery(def, inv) {
  if (!def.battery || !(inv.reserve > 0)) return false;
  const key = inv.ammo !== undefined ? 'ammo' : 'mag';
  const need = def.magSize - inv[key];
  if (need <= 0) return false;
  const take = Number.isFinite(inv.reserve) ? Math.min(need, inv.reserve) : need;
  inv[key] += take;
  if (Number.isFinite(inv.reserve)) inv.reserve -= take;
  return take > 0;
}

/**
 * Number of hostile entities the beam would chain to right now (test helper).
 * @param {object} game
 * @param {THREE.Vector3} point
 * @param {object} shooter
 * @param {object} def
 */
export function countChainTargets(game, point, shooter, def) {
  let n = 0;
  const r2 = def.beam.chainRadius * def.beam.chainRadius;
  for (const e of game.entities) {
    if (!e.alive || e === shooter || e.team === shooter.team) continue;
    e.getChestPosition(_org);
    if (_org.distanceToSquared(point) <= r2) n++;
  }
  return Math.min(n, def.beam.chainMax);
}

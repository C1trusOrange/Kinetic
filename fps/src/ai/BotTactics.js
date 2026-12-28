import * as THREE from 'three';
import { MOVE as M } from '../player/MoveConfig.js';
import { PARRY } from '../core/constants.js';
import { MELEE } from '../weapons/WeaponDefs.js';
import { chance, randRange } from '../core/utils.js';
import { parry } from '../weapons/special/parry.js';
import { ledgeAhead } from './BotNav.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const _eye = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _d = new THREE.Vector3();

const THREAT_TIME = 0.42;      // s before a projectile arrives in which it counts as a threat
const THREAT_MISS = 2.4;       // m: it has to pass this close
const PARRY_AT = 3.6;          // m: swing when the projectile is this close
const EDGE_BRAKE = 14;         // 1/s: slowing down before a deadly edge
const SLAM_REACH = 3.6;        // m around the landing spot an enemy has to be in
const PAD_FLIGHT = 3;          // s after a jump pad in which crossing a void is the plan
const LEAP_TIME = 0.65;        // s from the jump to the top of the second one
const SLAM_FROM = 15;          // m: farthest start of a jump that is meant to end on an enemy
/** Weapons that want to be close. */
const CLOSE_WEAPONS = new Set(['shotgun', 'drum', 'sword', 'gale', 'arc', 'smg']);
/** Upward angles tried for a grapple towards somewhere (rad). */
const HOOK_PITCH = [0.12, 0.3, 0.5, 0.75];
const RESCUE_YAW = [0, 0.4, -0.4, 0.9, -0.9, 1.6, -1.6, 3.14];

/**
 * When a bot uses the special moves (BotMoves carries them out): dodging rockets and gunfire with a dash, parrying,
 * closing in, slamming from the air, sliding / wall-running / grappling on the way somewhere, and saving itself from a
 * fall. How often depends on the difficulty (`moves`, `parry` in BotConfig presets).
 */
export class BotTactics {
  /** @param {import('./BotBrain.js').BotBrain} brain */
  constructor(brain) {
    this.brain = brain;
    this.bot = brain.bot;
    this.game = brain.game;
    this.cfg = brain.cfg;
    /** Last place the bot stood on (falls lead back there). */
    this.safe = new THREE.Vector3();
    this.land = new THREE.Vector3();
    this.reset();
  }

  reset() {
    const t = this.game.time;
    this.fightAt = t + 1;
    this.travelAt = t + 1;
    this.threatAt = 0;
    this.dodgedFired = 0;
    this.dodged = null;          // the projectile already decided about
    this.parrying = null;
    this.parryUntil = 0;
    this.slideUntil = 0;
    this.hopAfter = false;
    this.airJumpAt = 0;          // planned second jump
    this.slamOn = null;
    this.slamPlanUntil = 0;      // in the air with a slam on `slamOn` in mind
    this.slamReadyAt = t + 2;
    this.airborne = false;
    this.airChecked = false;     // the "slam from here?" roll of this airtime
    this.fallRolled = false;
    this.fallAt = 0;
    this.saving = false;         // falling with nothing below: everything else waits
    this.dashReadyAt = 0;
    this.wallJumpAt = 0;
    this.rode = false;           // came here by grapple or wall-run: plan again after landing
    this.fallSkill = false;
    this.safe.copy(this.bot.position);
    /** Where the grapple ride is meant to end. */
    this.landing = false;
    this.edgeAt = 0;
    this.edge = false;
  }

  /**
   * Nothing but the kill height below a point `len` metres along (x, z) from the bot.
   * @returns {boolean}
   */
  _void(x, z, len) {
    const p = this.bot.position, y = p.y + 0.6;
    _q.set(p.x + x * len, y, p.z + z * len);
    return !this.game.world.collision.raycast(_q, DOWN, Math.min(30, y - this.game.world.killY));
  }

  /** On the ground: no jump out over a void, and no running / sliding over its edge at more than running speed. */
  _mindEdge(dt, t) {
    const b = this.bot, v = b.velocity, it = this.brain.intent, nav = this.brain.nav, sp = b.speed;
    if (nav.leapAhead() || b.moves.dashing) return;
    const x = sp > 0.5 ? v.x / sp : 0, z = sp > 0.5 ? v.z / sp : 0;
    if (it.jump && !nav.jump && (this._void(x, z, sp * 0.4) || this._void(x, z, sp * 0.75) || this._void(x, z, sp + 0.5)
      || (it.speed > 1 && (this._void(it.moveX, it.moveZ, 2) || this._void(it.moveX, it.moveZ, 4))))) {
      it.jump = false;
      this.slamPlanUntil = this.airJumpAt = 0;
    }
    if (sp < 4) return;
    if (t >= this.edgeAt) { this.edgeAt = t + 0.03; this.edge = this._void(x, z, 0.6 + sp * 0.2); }
    if (!this.edge) return;
    b.moves.endSlide();
    const k = Math.exp(-EDGE_BRAKE * dt);
    v.x *= k;
    v.z *= k;
  }

  /** In the air: do not drift out over a void. */
  _stayOver(t) {
    const b = this.bot, v = b.velocity, sp = b.speed;
    if (t >= this.edgeAt) { this.edgeAt = t + 0.05; this.edge = sp > 1 && this._void(v.x / sp, v.z / sp, 0.8 + sp * 0.35); }
    if (this.edge) this._steer(this.safe);
  }

  /** Once per frame after the ordinary movement decisions; may overwrite them. */
  update(dt, t) {
    this._decide(t);
    if (this.bot.onGround) this._mindEdge(dt, t);
  }

  _decide(t) {
    const b = this.bot, mv = b.moves, it = this.brain.intent;
    if (b.onGround) {
      if (this.airborne) this._landed();
      if (t >= this.fallAt) { this.fallAt = t + 0.15; this.safe.copy(b.position); }
    } else {
      this.airborne = b.moves.airT > 0.12;
      this._air(t);
      if (mv.busy || this.saving) { /* the move, or the rescue, steers */ }
      else if (this.landing) this._steer(this.land);
      else if (!this.brain.nav.leapAhead() && b.velocity.y > -8 && t - b.lastLaunchTime > PAD_FLIGHT) this._stayOver(t);
    }
    if (t >= this.threatAt) { this.threatAt = t + 0.05; this._threats(t); }
    if (t < this.parryUntil) this._parry(t);
    if (mv.sliding && t >= this.slideUntil) {
      if (this.hopAfter) it.jump = true;
      mv.endSlide();
    }
    if (mv.busy || this.saving) return;
    if (this.landing && !b.onGround) return;
    const rec = this.brain.targetRec;
    if (this.brain.state === 'engage' && rec && rec.visible) {
      if (t >= this.fightAt) { this.fightAt = t + randRange(0.2, 0.32); this._fight(t, rec); }
    } else if (t >= this.travelAt) {
      this.travelAt = t + randRange(0.28, 0.45);
      this._travel(t);
    }
  }

  // ------------------------------------------------------------------ dodging and parrying

  /** Rockets and arrows about to arrive: parry or dash out of the way (decided once per projectile). */
  _threats(t) {
    const pj = this.game.projectiles;
    if (!pj || (pj.rockets.length === 0 && (!pj.arrows || pj.arrows.length === 0))) return;
    const hit = this._incoming(pj.rockets, true) || (pj.arrows ? this._incoming(pj.arrows, false) : null);
    if (!hit) return;
    const fired = t - hit.age;                                  // the objects are pooled: the next shot may be the same one
    if (hit === this.dodged && Math.abs(fired - this.dodgedFired) < 0.1) return;
    this.dodged = hit;
    this.dodgedFired = fired;
    if (hit.speed && t >= this.parryUntil && this._facing(hit.position) && chance(this.cfg.parry)) {
      this.parrying = hit;
      this.parryUntil = t + THREAT_TIME + 0.1;
    } else if (chance(this.cfg.moves * 0.75)) {
      this._sidestep(hit.position);
    }
  }

  _incoming(list, rocket) {
    const b = this.bot, eye = b.getChestPosition(_eye);
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r.active || r.state === 'stuck' || !r.owner || r.owner === b || r.owner.team === b.team) continue;
      if (r.age < this.cfg.reaction * 0.6) continue;            // not noticed yet
      if (rocket) _d.copy(r.direction).multiplyScalar(r.speed); else _d.copy(r.velocity);
      _p.subVectors(eye, r.position);
      const v2 = _d.lengthSq(), tca = _p.dot(_d) / Math.max(1, v2);
      if (tca < 0.03 || tca > THREAT_TIME) continue;
      if (_p.addScaledVector(_d, -tca).lengthSq() < THREAT_MISS * THREAT_MISS) return r;
    }
    return null;
  }

  _facing(p) {
    const b = this.bot;
    _q.subVectors(p, b.getEyePosition(_eye)).normalize();
    return _q.dot(b.getAimDirection(_aim)) > Math.cos(PARRY.halfAngle);
  }

  _parry(t) {
    const b = this.bot, r = this.parrying;
    if (!r || !r.active || t < b.moves.meleeAt) { this.parryUntil = 0; return; }
    if (r.position.distanceTo(b.getEyePosition(_eye)) > PARRY_AT) return;
    b.moves.meleeAt = t + MELEE.cooldown;
    b._firingUntil = t + 0.25;
    this.game.audio.play('melee_swing', { position: b.position });
    if (parry(this.game, b, _eye, b.getAimDirection(_aim)) > 0) {
      b.moves.stamina = M.STAMINA_MAX;
      b.moves.count.parry++;
    }
    this.parryUntil = 0;
  }

  /** Dash across the line from `from`, to whichever side is free. */
  _sidestep(from) {
    const b = this.bot, dx = b.position.x - from.x, dz = b.position.z - from.z, l = Math.hypot(dx, dz) || 1;
    const s = this.brain.strafeDir;
    return this._dash(-dz / l * s, dx / l * s) || this._dash(dz / l * s, -dx / l * s);
  }

  /** The brain was hit. @param {object} attacker */
  onHurt(attacker) {
    const t = this.game.time;
    if (t < this.dashReadyAt || !chance(this.cfg.moves * 0.3)) return;
    this.dashReadyAt = t + 1.2;
    this._sidestep(attacker.position);
  }

  /** Dash if the way is clear and ends on ground. @returns {boolean} */
  _dash(x, z, len = 5) {
    const b = this.bot, col = this.game.world.collision;
    if (b.moves.stamina < 1 || b.moves.busy) return false;
    b.getChestPosition(_p);
    const wall = col.raycast(_p, _d.set(x, 0, z), len);
    const reach = wall ? wall.distance - 0.5 : len;
    if (reach < 2.2) return false;
    _p.y = b.position.y + 0.35;
    if (col.raycast(_p, _d, Math.min(reach, 2.5))) return false;   // knee-high obstacle right ahead
    if (b.onGround && (ledgeAhead(col, b.position, x, z, reach) || ledgeAhead(col, b.position, x, z, reach * 0.5))) return false;
    if (this._void(x, z, reach) || (!wall && this._void(x, z, len + 2.5))) return false;
    return b.moves.dash(x, z);
  }

  // ------------------------------------------------------------------ fighting

  _fight(t, rec) {
    const b = this.bot, mv = b.moves, k = this.cfg.moves, e = rec.ent, br = this.brain, it = br.intent;
    const dx = e.position.x - b.position.x, dz = e.position.z - b.position.z, dy = e.position.y - b.position.y;
    const d = Math.max(0.1, Math.hypot(dx, dz)), ux = dx / d, uz = dz / d;
    if (d < MELEE.range - 0.2 && Math.abs(dy) < 1.4 && b.weaponId !== 'sword' && t >= mv.meleeAt && !b.charging && this._facing(e.getChestPosition(_p)) && chance(0.3 + 0.5 * k)) {
      mv.melee(e);
      return;
    }
    if (b.charging || !b.onGround) return;
    const near = CLOSE_WEAPONS.has(b.weaponId);
    // up and over: jump, second jump towards it, slam on its head
    if (t >= this.slamReadyAt && d > 2.5 && d < (dy < -2 ? 9 : SLAM_FROM) && dy < 0.5 && chance(k * (near ? 0.5 : 0.35)) && this._leap(t, e, dy < -2)) return;
    // close the distance with a short-range weapon, on a weak enemy, or to win health back
    const eager = near || e.health < 35 || b.health < 45;
    if (eager && d > 6 && d < 17 && Math.abs(dy) < 1.5 && chance(k * 0.3) && this._dash(ux, uz)) return;
    if (d < 25 && t >= this.dashReadyAt && chance(k * 0.07)) {
      this.dashReadyAt = t + 1.5;
      if (this._dash(-uz * br.strafeDir, ux * br.strafeDir)) return;
    }
    if (d > 5 && b.speed > M.SLIDE_MIN_START && chance(k * 0.2) && this._clearRun(b.velocity.x / b.speed, b.velocity.z / b.speed, 7) && mv.slide()) {
      this.slideUntil = t + randRange(0.45, 0.9);
      this.hopAfter = chance(0.4);
      return;
    }
    // swing in on someone far away or higher up, with a slam in mind
    if ((dy > 3.5 || d > (near ? 13 : 18)) && b.health > 40 && chance(k * (near ? 0.3 : 0.12)) && this._hookTowards(e.position, t)) {
      this.slamOn = e;
      this.slamPlanUntil = t + 3.5;
    }
  }

  /** Start the jump that ends in a slam on `e` (where it will be by then). @returns {boolean} */
  _leap(t, e, below) {
    const b = this.bot, p = b.position;
    const dx = e.position.x + e.velocity.x * LEAP_TIME - p.x, dz = e.position.z + e.velocity.z * LEAP_TIME - p.z;
    const d = Math.max(0.1, Math.hypot(dx, dz)), ux = dx / d, uz = dz / d;
    if (d > SLAM_FROM || !this._headroom(4.2) || !this._clearRun(ux, uz, Math.max(1, d - 1), below) || this._void(ux, uz, d + 1.5)) return false;
    if (d >= 8) {
      if (!this._dash(ux, uz, 5)) return false;           // far away: a dash jump
    } else {
      const sp = Math.min(9.6, d / LEAP_TIME);            // over it when the second jump tops out
      b.velocity.x = ux * sp;
      b.velocity.z = uz * sp;
    }
    this.slamReadyAt = t + randRange(4, 7) / (0.5 + this.cfg.moves);
    this.slamPlanUntil = t + 1.4;
    this.slamOn = e;
    this.airJumpAt = t + 0.3;
    this.brain.intent.jump = true;
    return true;
  }

  /** Free height above the head. */
  _headroom(h) {
    const b = this.bot;
    b.getEyePosition(_eye);
    return !this.game.world.collision.raycast(_eye, _q.set(0, 1, 0), h);
  }

  /** Slam impact. @param {number} hits enemies caught */
  onSlamLand(hits) {
    if (hits > 0 && chance(this.cfg.moves * 0.45)) this.brain.forceJumpUntil = this.game.time + 0.1;   // bounce back up
  }

  // ------------------------------------------------------------------ in the air

  _air(t) {
    const b = this.bot, mv = b.moves, it = this.brain.intent;
    if (this.airJumpAt > 0 && t >= this.airJumpAt) {
      this.airJumpAt = 0;
      it.airJump = true;
    }
    if (mv.wallSide && this.wallJumpAt > 0 && t >= this.wallJumpAt) {
      this.wallJumpAt = 0;
      it.airJump = true;
    }
    if (t < this.slamPlanUntil && !mv.busy && this.slamOn.alive) this._steer(_q.copy(this.slamOn.velocity).multiplyScalar(0.25).add(this.slamOn.position));
    // over an enemy: come down on it
    if (!mv.busy && b.velocity.y < 3 && t >= this.threatAt - 0.02) {
      const planned = t < this.slamPlanUntil;
      if (planned || !this.airChecked) this._slamCheck(t, planned);
    }
    if (this.saving && !mv.busy && mv.airJumps > 0 && b.velocity.y < 1 && b.position.y < this.safe.y) it.airJump = true;
    if (b.velocity.y < (b.position.y < this.safe.y ? -1.5 : -6) && !mv.slamming && !mv.hooked && mv.hook.state !== 'flying') this._save(t);
    else if (this.saving) this._steer(this.safe);        // over the rim, or up onto it (Bot moves reach for every ledge now)
  }

  _slamCheck(t, planned) {
    const b = this.bot, ents = this.game.entities;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || e === b || e.team === b.team || e.isProtected()) continue;
      const h = b.position.y - e.position.y;
      if (h < 1.75 || h > 25) continue;
      const fall = h / M.SLAM_SPEED;
      const dx = e.position.x + e.velocity.x * fall - b.position.x, dz = e.position.z + e.velocity.z * fall - b.position.z;
      if (dx * dx + dz * dz > SLAM_REACH * SLAM_REACH) continue;
      const rec = this.brain.mem.get(e);
      if (!(planned && e === this.slamOn) && !(rec && t - rec.lastSeen < 0.8)) continue;   // right below it is out of view
      this.airChecked = true;
      if (planned || (t >= this.slamReadyAt - 3 && chance(this.cfg.moves * 0.7))) {
        this.slamPlanUntil = 0;
        b.moves.slam();
      }
      return;
    }
  }

  /** Falling with nothing below: hook something, or jump and dash back to where the ground was. */
  _save(t) {
    const b = this.bot, mv = b.moves, col = this.game.world.collision;
    if (t < this.fallAt) { if (this.saving) this._steer(this.safe); return; }
    this.fallAt = t + 0.12;
    _p.set(b.position.x, b.position.y + 0.5, b.position.z);
    // ground counts only above the height that kills
    if (col.raycast(_p, DOWN, Math.min(45, _p.y - this.game.world.killY))) { this.saving = false; return; }
    if (!this.fallRolled) {
      this.fallRolled = true;
      this.fallSkill = chance(0.25 + 0.75 * this.cfg.moves);
    }
    if (!this.fallSkill) return;
    this.saving = true;
    const dx = this.safe.x - b.position.x, dz = this.safe.z - b.position.z, l = Math.hypot(dx, dz) || 1;
    if (this._hookRescue(dx / l, dz / l)) return;
    if (mv.airJumps > 0) this.brain.intent.airJump = true;
    else if (l > 1.5 && b.position.y > this.safe.y - 2.2) mv.dash(dx / l, dz / l);   // the mantle does the rest
    this._steer(this.safe);
  }

  _steer(p) {
    const b = this.bot, it = this.brain.intent, dx = p.x - b.position.x, dz = p.z - b.position.z, l = Math.hypot(dx, dz) || 1;
    it.moveX = dx / l;
    it.moveZ = dz / l;
    it.speed = 8;
  }

  /** Any wall or rim that can still be reached; first towards the ground it came from. */
  _hookRescue(ux, uz) {
    const b = this.bot, mv = b.moves, col = this.game.world.collision;
    if (this.game.time < mv.hook.readyAt || mv.hook.state !== 'idle') return false;
    b.getEyePosition(_eye);
    // the rim itself: a little below the edge of the ground it left
    let x = this.safe.x, z = this.safe.z;
    for (let i = 0; i < 12; i++) {
      const g = col.raycast(_q.set(x - ux * 0.5, this.safe.y + 0.5, z - uz * 0.5), DOWN, 1.5);
      if (!g) break;
      x -= ux * 0.5;
      z -= uz * 0.5;
    }
    _d.set(x, this.safe.y - 0.3, z).sub(_eye).normalize();
    let hit = this._holds(col.raycast(_eye, _d, M.GRAPPLE_RANGE));
    for (let i = 0; i < RESCUE_YAW.length && !hit; i++) {
      const c = Math.cos(RESCUE_YAW[i]), s = Math.sin(RESCUE_YAW[i]);
      for (let k = 1; k < HOOK_PITCH.length && !hit; k++) {
        const cp = Math.cos(HOOK_PITCH[k]);
        _d.set((ux * c - uz * s) * cp, Math.sin(HOOK_PITCH[k]), (ux * s + uz * c) * cp);
        hit = this._holds(col.raycast(_eye, _d, M.GRAPPLE_RANGE));
      }
    }
    return !!hit && mv.grapple(hit.point, hit.normal);
  }

  /** An anchor worth having: not the underside of something. */
  _holds(hit) { return hit && hit.normal.y > -0.4 ? hit : null; }

  _landed() {
    this.airborne = false;
    this.landing = false;
    this.airChecked = false;
    this.fallRolled = false;
    this.airJumpAt = 0;
    this.slamPlanUntil = 0;
    this.wallJumpAt = 0;
    if (this.saving || this.rode) this.brain.nav.invalidate();   // somewhere else than planned
    this.saving = false;
    this.rode = false;
  }

  // ------------------------------------------------------------------ on the way somewhere

  /** Metres the current path goes on roughly straight and level from here. */
  _straight() {
    const nav = this.brain.nav, b = this.bot, path = nav.path;
    if (nav.mode !== 'path' || !path) return 0;
    let x = b.position.x, y = b.position.y, z = b.position.z, len = 0;
    for (let i = nav.index; i < path.length; i++) {
      const w = path[i], dx = w.x - x, dz = w.z - z, l = Math.hypot(dx, dz);
      if (w.type === 'drop' || w.type === 'jump' || w.pad || Math.abs(w.y - y) > 0.5) break;
      if (l > 0.3 && dx * nav.dirX + dz * nav.dirZ < 0.96 * l) break;
      len += l;
      x = w.x; y = w.y; z = w.z;
    }
    return len;
  }

  /** Nothing in the way and (unless `overEdge`) ground under it for `len` metres along (x, z). */
  _clearRun(x, z, len, overEdge = false) {
    const b = this.bot, col = this.game.world.collision;
    b.getChestPosition(_p);
    if (col.raycast(_p, _d.set(x, 0, z), len)) return false;
    _p.y = b.position.y + 0.35;
    if (col.raycast(_p, _d, len)) return false;
    return overEdge || !ledgeAhead(col, b.position, x, z, len * 0.5) && !ledgeAhead(col, b.position, x, z, len);
  }

  _travel(t) {
    const b = this.bot, br = this.brain, nav = br.nav, mv = b.moves, k = this.cfg.moves, it = br.intent;
    if (!b.onGround || it.speed < 4 || !nav.hasGoal || nav.arrived) return;
    const gx = nav.goal.x - b.position.x, gz = nav.goal.z - b.position.z, gy = nav.goal.y - b.position.y, gd = Math.hypot(gx, gz);
    const hurry = br.state === 'retreat' || br.state === 'collect' || br.state === 'chase';
    if ((gd > 16 || (gy > 3 && gd > 5)) && t >= mv.hook.readyAt && chance(k * (hurry ? 0.3 : 0.18)) && this._hookTravel(t)) return;
    const len = this._straight();
    if (len < 7 || b.speed < M.SLIDE_MIN_START) return;
    const x = nav.dirX, z = nav.dirZ;
    if (len > 9 && chance(k * 0.7) && this._jumpAtWall(x, z, len, t)) return;
    if (chance(k * (hurry ? 0.25 : 0.08)) && len > 8 && this._dash(x, z)) return;
    if (chance(k * 0.28) && this._clearRun(x, z, 6) && mv.slide()) {
      this.slideUntil = t + Math.min(1.1, len / 13);
      this.hopAfter = len > 11 && chance(0.6);
    }
  }

  /** A wall alongside a long straight: jump at it, run along it, jump off. */
  _jumpAtWall(x, z, len, t) {
    const b = this.bot, col = this.game.world.collision, it = this.brain.intent;
    for (let s = -1; s <= 1; s += 2) {
      const sx = -z * s, sz = x * s;                                  // s = +1: right-hand side
      b.getChestPosition(_p);
      const a = col.raycast(_p, _d.set(sx, 0, sz), 2.2);
      if (!a || Math.abs(a.normal.y) > M.WALLRUN_MAX_NORMAL_Y) continue;
      // still there further on, and high enough
      _q.set(_p.x + x * 6, _p.y + 1, _p.z + z * 6);
      const c = col.raycast(_q, _d, 2.6);
      if (!c || Math.abs(c.normal.y) > M.WALLRUN_MAX_NORMAL_Y || Math.abs(c.distance - a.distance) > 0.6) continue;
      if (col.raycast(_p, _d.set(x, 0, z), 8)) continue;
      if (this._void(x, z, 6) || this._void(x, z, 12) || this._void(x * 0.8 - sx * 0.4, z * 0.8 - sz * 0.4, 13)) continue;
      it.jump = true;
      const in_ = Math.min(0.5, Math.max(0, a.distance - 0.5) * 0.45), v = b.velocity, sp = Math.max(b.speed, 7);
      v.x = (x + sx * in_) * sp;
      v.z = (z + sz * in_) * sp;
      b.moves.wantWallUntil = t + 0.8;
      this.wallJumpAt = t + Math.min(1.3, len / 11);
      this.rode = true;
      return true;
    }
    return false;
  }

  /** Grapple along the path (or straight at the goal) when that is a real shortcut. */
  _hookTravel(t) {
    const nav = this.brain.nav, path = nav.path;
    // the farthest waypoint within the rope's reach
    let to = null;
    if (path) {
      for (let i = path.length - 1; i > nav.index; i--) {
        const d = path[i].distanceTo(this.bot.position);
        if (d < 34 && d > 11) { to = path[i]; break; }
      }
    }
    return this._hookTowards(to || nav.goal, t);
  }

  /** Free line from `h` metres above the feet to just before an anchor. */
  _reaches(h, hit) {
    const p = this.bot.position;
    _p.set(p.x, p.y + h, p.z);
    _aim.copy(hit.point).addScaledVector(hit.normal, 0.15).sub(_p);
    const l = _aim.length();
    return !this.game.world.collision.raycast(_p, _aim.multiplyScalar(1 / l), l - M.GRAPPLE_RELEASE_DIST);
  }

  /**
   * Throw the grapple at a surface above `goal`'s direction, if letting go there lands on known ground nearer to it.
   * @param {THREE.Vector3} goal @returns {boolean}
   */
  _hookTowards(goal, t) {
    const b = this.bot, mv = b.moves, world = this.game.world, col = world.collision, nav = world.nav;
    if (mv.hook.state !== 'idle' || t < mv.hook.readyAt || !nav || !nav.nodes || !nav.nodes.length) return false;
    b.getEyePosition(_eye);
    const dx = goal.x - _eye.x, dz = goal.z - _eye.z, d = Math.hypot(dx, dz) || 1, before = goal.distanceTo(b.position);
    const base = Math.atan2(goal.y + 1 - _eye.y, d);
    for (let i = 0; i < HOOK_PITCH.length; i++) {
      const p = Math.min(1.2, Math.max(-0.1, base) + HOOK_PITCH[i]), c = Math.cos(p);
      _d.set(dx / d * c, Math.sin(p), dz / d * c);
      const hit = col.raycast(_eye, _d, M.GRAPPLE_RANGE);
      if (!hit || hit.distance < 9 || hit.normal.y < -0.5 || hit.point.y < b.position.y + 2) continue;
      // the body's way there: low and high, or the rope would be cut by an edge
      if (!this._reaches(0.4, hit) || !this._reaches(2.3, hit)) continue;
      // where it lets go, and where it comes down from there (carried on for a moment by its speed)
      const back = hit.normal.y > 0.6 ? 0 : M.GRAPPLE_RELEASE_DIST * 0.6;
      _q.copy(hit.point).addScaledVector(_d, -back);
      _q.y += 0.3;
      const floor = col.raycast(_q, DOWN, 26);
      if (!floor || floor.normal.y < 0.65) continue;
      if (!nav.nearestNode(floor.point, 1.8)) continue;
      if (floor.point.distanceTo(goal) > before - 7) continue;
      if (!nav.isConnected(floor.point, goal)) continue;
      _p.subVectors(floor.point, b.position);
      if (this._void(dx / d, dz / d, Math.hypot(_p.x, _p.z) + (hit.normal.y > 0.6 ? 2.5 : 0))) continue;   // carried over the edge
      if (!mv.grapple(hit.point, hit.normal)) return false;
      this.rode = true;
      this.landing = true;
      this.land.copy(floor.point);
      b.velocity.y = Math.max(b.velocity.y, 5);     // the hop everyone starts a grapple with
      b.onGround = false;
      b._noSnapUntil = t + 0.3;
      return true;
    }
    return false;
  }
}

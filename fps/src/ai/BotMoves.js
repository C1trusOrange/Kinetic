import * as THREE from 'three';
import { MOVE as M } from '../player/MoveConfig.js';
import { HUMANOID } from '../core/constants.js';
import { clamp, lerp, saturate } from '../core/utils.js';
import { MELEE } from '../weapons/WeaponDefs.js';
import { ropeForces } from '../player/Grapple.js';
import { slamWave, slamFx } from '../weapons/special/slam.js';
import { MOVE } from './BotConfig.js';

const R = HUMANOID.radius;
const DOWN = new THREE.Vector3(0, -1, 0);
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _up = new THREE.Vector3();

/**
 * The player's special moves for one bot, with the player's numbers (player/MoveConfig.js): dash and stamina, ground slam
 * and slam jump, slide, double jump, wall-run and wall jump, mantle, grapple, melee. This class only carries them out;
 * BotTactics decides when. Bot._move asks drive() for the velocity each frame and reports the result to after().
 */
export class BotMoves {
  /** @param {import('./Bot.js').Bot} bot */
  constructor(bot) {
    this.bot = bot;
    this.game = bot.game;
    /** Grapple: state as in player/Grapple.js; `point` = where the hook goes / sits. */
    this.hook = {
      state: 'idle', point: new THREE.Vector3(), normal: new THREE.Vector3(), anchor: null, ropeLength: 0,
      t: 0, flight: 0, stuck: 0, readyAt: 0, losAt: 0, blocked: 0,
    };
    this.hook.anchor = this.hook.point;
    this.wallN = new THREE.Vector3();
    this.mFrom = new THREE.Vector3();
    this.mTo = new THREE.Vector3();
    /** Uses per move since the match began (tests, --report). */
    this.count = { dash: 0, slam: 0, slamJump: 0, slide: 0, doubleJump: 0, wallRun: 0, wallJump: 0, mantle: 0, grapple: 0, melee: 0, parry: 0 };
    this._loop = null;
    this.reset();
  }

  /** Forget everything in progress (spawn, teleport, death). */
  reset() {
    this._setLoop(null);
    this.stamina = M.STAMINA_MAX;
    this.dashT = 0;
    this.dashX = this.dashZ = 0;
    this.dashFrom = 0;
    this.slamming = false;
    this.slamY = 0;
    this.slamJumpUntil = -99;
    this.slamJumpV = 0;
    this.sliding = false;
    this.slideAt = -99;
    this.airJumps = 1;
    this.airT = 0;
    this.wallSide = 0;          // 0 = not running; +1 wall on the right
    this.wallT = 0;
    this.wallSign = 1;
    this.wallRuns = 0;
    this.wallLockAt = -99;
    /** Game time until which the bot looks for a wall to run on (set by tactics with a jump at one). */
    this.wantWallUntil = 0;
    this.mantleT = -1;
    this.mantleAt = 0;
    this.meleeAt = 0;
    this.hook.state = 'idle';
    this.hook.readyAt = 0;
  }

  get dashing() { return this.dashT > 0; }
  get hooked() { return this.hook.state === 'attached'; }
  /** True while a move owns the body: tactics starts nothing else. */
  get busy() { return this.dashT > 0 || this.slamming || this.wallSide !== 0 || this.mantleT >= 0 || this.hook.state === 'flying' || this.hook.state === 'attached'; }

  /** A jump pad or a throw takes over. */
  onLaunch() {
    this.dashT = 0;
    this.slamming = false;
    this.endSlide();
    if (this.wallSide) this._endWall();
    if (this.hook.state !== 'idle') this.release();
    if (this.bot.brain) this.bot.brain.tactics.landing = false;
  }

  // ------------------------------------------------------------------ starting moves

  /** @param {number} x @param {number} z unit direction @returns {boolean} */
  dash(x, z) {
    const b = this.bot, g = this.game;
    if (this.stamina < 1 || this.dashT > 0 || this.hooked || this.mantleT >= 0 || b.shockedUntil > g.time) return false;
    this.stamina -= 1;
    this.dashFrom = Math.min(b.speed, M.DASH_JUMP_SPEED);
    this.endSlide();
    if (this.wallSide) this._endWall();
    this.slamming = false;
    this.dashX = x;
    this.dashZ = z;
    this.dashT = M.DASH_TIME;
    this.count.dash++;
    b.untouchableUntil = g.time + M.DASH_TIME + M.DASH_IMMUNE_TAIL;
    g.audio.play('sword_lunge', { position: b.position, volume: 0.55, rate: 1.25 });
    b.getChestPosition(_p);
    g.effects.galeRing(_p, _d.set(-x, 0, -z), { size: 1.7, white: true, life: 0.2 });
    return true;
  }

  /** Straight down; needs SLAM_MIN_HEIGHT of free air. @returns {boolean} */
  slam() {
    const b = this.bot;
    if (b.onGround || this.slamming || this.wallSide || this.hooked || this.mantleT >= 0) return false;
    if (this.game.world.collision.probeGround(b.capsule, M.SLAM_MIN_HEIGHT, M.GROUND_MIN_Y)) return false;
    this.slamming = true;
    this.dashT = 0;
    this.slamY = b.position.y;
    this.count.slam++;
    this.game.audio.play('sword_swing', { position: b.position, volume: 0.5, rate: 0.7 });
    return true;
  }

  /** Crouch-slide from a run. @returns {boolean} */
  slide() {
    const b = this.bot, v = b.velocity, t = this.game.time;
    if (this.sliding || !b.onGround || b.speed < M.SLIDE_MIN_START || this.dashT > 0) return false;
    this.sliding = true;
    this.count.slide++;
    if (t - this.slideAt >= M.SLIDE_BOOST_COOLDOWN && b.speed < M.SLIDE_BOOST_CAP) {
      const k = Math.min(M.SLIDE_BOOST_CAP, b.speed + M.SLIDE_BOOST) / b.speed;
      v.x *= k;
      v.z *= k;
      this.slideAt = t;
    }
    this._setLoop('slide');
    return true;
  }

  endSlide() {
    if (!this.sliding) return;
    this.sliding = false;
    this._setLoop(null);
  }

  /** The looping slide / wall-run sound (one at a time), or null to stop it. */
  _setLoop(name) {
    if (this._loop) { this._loop.stop(); this._loop = null; }
    if (!name || this.game.camera.position.distanceToSquared(this.bot.position) > 900) return;
    this._loop = this.game.audio.playLoop(name, { volume: 0.5, position: this.bot.position }) || null;
  }

  /**
   * Jump in the air: off the wall while running on one, else the double jump (towards the wish direction).
   * @returns {boolean}
   */
  airJump(wx, wz) {
    const b = this.bot, v = b.velocity;
    if (this.wallSide) { this._wallJump(); return true; }
    if (this.airJumps <= 0 || b.onGround || this.slamming || this.hooked) return false;
    this.airJumps--;
    this.count.doubleJump++;
    v.y = Math.max(M.DOUBLE_JUMP_SPEED, v.y);
    const w = Math.hypot(wx, wz);
    if (w > 0.1) {
      const sp = Math.max(Math.hypot(v.x, v.z), 4.2);
      let dx = lerp(v.x / sp, wx / w, M.DOUBLE_JUMP_REDIRECT), dz = lerp(v.z / sp, wz / w, M.DOUBLE_JUMP_REDIRECT);
      const l = Math.hypot(dx, dz) || 1;
      v.x = dx / l * sp;
      v.z = dz / l * sp;
    }
    b._playNear('double_jump', 0.5, 22);
    return true;
  }

  /**
   * Throw the grapple at a point the caller already found with a ray.
   * @param {THREE.Vector3} point @param {THREE.Vector3} normal @returns {boolean}
   */
  grapple(point, normal) {
    const h = this.hook, b = this.bot, t = this.game.time;
    if (h.state !== 'idle' || t < h.readyAt || this.mantleT >= 0 || b.shockedUntil > t) return false;
    h.state = 'flying';
    h.point.copy(point).addScaledVector(normal, 0.03);
    h.normal.copy(normal);
    h.t = 0;
    h.flight = b.getChestPosition(_p).distanceTo(h.point) / M.GRAPPLE_HOOK_SPEED;
    this.game.audio.play('grapple_fire', { position: b.position, volume: 0.7 });
    return true;
  }

  release() {
    const h = this.hook;
    if (h.state !== 'attached' && h.state !== 'flying') return;
    const held = h.state === 'attached' ? h.t : 0;
    h.readyAt = this.game.time + Math.min(M.GRAPPLE_COOLDOWN, M.GRAPPLE_COOLDOWN_MIN + M.GRAPPLE_COOLDOWN_PER_S * held);
    h.state = 'idle';
    this.game.audio.play('grapple_release', { position: this.bot.position, volume: 0.6 });
  }

  /** Rifle-butt an enemy in reach. @param {object} e @returns {boolean} */
  melee(e) {
    const b = this.bot, g = this.game, t = g.time;
    if (t < this.meleeAt) return false;
    this.meleeAt = t + MELEE.cooldown;
    this.count.melee++;
    b._firingUntil = t + 0.25;
    g.audio.play('melee_swing', { position: b.position });
    b.getEyePosition(_o);
    e.getChestPosition(_p);
    _d.subVectors(_p, _o).normalize();
    const hit = g.combat.raycast(_o, _d, MELEE.range, b);
    if (!hit || hit.entity !== e) return true;
    g.effects.hitSpark(hit.point, hit.normal, e);
    const dir = _d.clone();
    g.combat.applyDamage(e, {
      amount: MELEE.damage * b.preset.damageScale, attacker: b, weapon: 'melee', headshot: hit.part === 'head',
      point: hit.point, direction: dir, knockback: dir.clone().multiplyScalar(4.5),
    });
    g.audio.play('melee_hit', { position: hit.point });
    return true;
  }

  // ------------------------------------------------------------------ per frame (Bot._move)

  /** Timers and the hook's flight; before the velocity is worked out. */
  begin(dt) {
    const b = this.bot, h = this.hook;
    if (this._loop) this._loop.setPosition(b.position);
    if (this.dashT <= 0) this.stamina = Math.min(M.STAMINA_MAX, this.stamina + M.STAMINA_REGEN * dt);
    this.airT = b.onGround ? 0 : this.airT + dt;
    if (b.onGround && !this.sliding) { this.airJumps = 1; this.wallRuns = 0; }
    if (h.state === 'flying') {
      h.t += dt;
      if (h.t >= h.flight) {
        h.state = 'attached';
        h.t = 0;
        h.blocked = 0;
        h.stuck = 0;
        h.ropeLength = b.getChestPosition(_p).distanceTo(h.point);
        this.count.grapple++;
        this.airJumps = 1;
        this.wallRuns = 0;
        this.endSlide();
        this.game.audio.play('grapple_attach', { position: h.point, volume: 0.7 });
        this.game.effects.dust(h.point, { amount: 0.4 });
      }
    }
  }

  /**
   * Set the velocity when a move owns the body this frame.
   * @param {number} dt @param {number} wx @param {number} wz wish velocity (m/s)
   * @returns {number} the gravity factor to use, or -1 when no move is active (normal running / air control)
   */
  drive(dt, wx, wz) {
    const b = this.bot, v = b.velocity;
    if (this.dashT > 0) {
      v.set(this.dashX * M.DASH_SPEED, 0, this.dashZ * M.DASH_SPEED);
      return 0;
    }
    if (this.slamming) {
      v.set(0, -M.SLAM_SPEED, 0);
      return 0;
    }
    if (this.hooked) {
      b.onGround = false;
      b._noSnapUntil = this.game.time + 0.05;
      b.getChestPosition(_p);
      ropeForces(this.hook, v, _p, dt);
      return M.GRAPPLE_GRAVITY;
    }
    if (this.wallSide) return this._driveWall(dt);
    if (this.sliding) {
      const sp = Math.hypot(v.x, v.z), w = Math.hypot(wx, wz);
      if (!b.onGround || sp < M.SLIDE_END_SPEED) { this.endSlide(); return -1; }
      let ux = v.x / sp, uz = v.z / sp;
      if (w > 0.1) {
        const a = clamp(Math.atan2(ux * wz / w - uz * wx / w, ux * wx / w + uz * wz / w), -M.SLIDE_STEER * dt, M.SLIDE_STEER * dt);
        const c = Math.cos(a), s = Math.sin(a), nx = ux * c - uz * s;
        uz = ux * s + uz * c;
        ux = nx;
      }
      const ns = Math.max(0, sp - (sp * M.SLIDE_FRICTION + M.SLIDE_DECEL) * dt);
      v.x = ux * ns;
      v.z = uz * ns;
      return 1;
    }
    return -1;
  }

  /** The upward speed of a ground jump now (a slam just before it gives height back). */
  jumpSpeed() {
    if (this.game.time <= this.slamJumpUntil) {
      this.slamJumpUntil = -99;
      this.count.slamJump++;
      return this.slamJumpV;
    }
    return MOVE.jump;
  }

  /** A jump during (or right after) a dash keeps its speed for one more charge, like the player's. */
  dashJump() {
    if (this.dashT <= 0) return;
    const keep = this.stamina >= 1;
    if (keep) this.stamina -= 1;
    this._endDash(keep ? M.DASH_JUMP_SPEED : M.DASH_EXIT_SPEED);
  }

  _endDash(speed) {
    const v = this.bot.velocity, hs = Math.hypot(v.x, v.z), k = Math.min(speed, hs) / Math.max(1e-3, hs);
    v.x *= k;
    v.z *= k;
    this.dashT = 0;
  }

  /**
   * After the capsule moved.
   * @param {number} dt @param {{hitWall: boolean, hitCeiling: boolean}} res @param {boolean} ground on walkable ground now
   * @param {number} wx @param {number} wz wish velocity
   */
  after(dt, res, ground, wx, wz) {
    const b = this.bot, v = b.velocity, t = this.game.time;
    if (this.dashT > 0) {
      this.dashT -= dt;
      if (this.dashT <= 0) this._endDash(Math.max(M.DASH_EXIT_SPEED, this.dashFrom));
    }
    if (this.slamming && ground) this._slamLand();
    if (this.wallSide && (ground || res.hitCeiling || Math.hypot(v.x, v.z) < 3.5)) this._endWall();
    if (this.hooked) this._updateHook(dt);
    if (ground || this.mantleT >= 0 || this.slamming) return;
    // walls and ledges in the air
    const w = Math.hypot(wx, wz);
    if (t < this.wantWallUntil && !this.wallSide && !this.hooked && this.airT > 0.06) this._findWall();
    if (t >= this.mantleAt && (res.hitWall || this.hooked || b.brain.tactics.saving)) {
      this.mantleAt = t + 0.07;
      if (this.hooked) {
        const h = this.hook.point, dx = h.x - b.position.x, dz = h.z - b.position.z, l = Math.hypot(dx, dz);
        if (l > 0.3) this.tryMantle(dx / l, dz / l);
      } else if (w > 0.5) this.tryMantle(wx / w, wz / w);
    }
  }

  // ------------------------------------------------------------------ slam

  _slamLand() {
    const b = this.bot, g = this.game, fallen = Math.max(0, this.slamY - b.position.y);
    this.slamming = false;
    this.slamJumpV = Math.min(M.SLAM_JUMP_MAX, Math.sqrt(2 * M.GRAVITY * (M.JUMP_SPEED * M.JUMP_SPEED / (2 * M.GRAVITY) + fallen * M.SLAM_JUMP_RETURN)));
    this.slamJumpUntil = g.time + M.SLAM_JUMP_WINDOW;
    g.audio.play('splat', { position: b.position, volume: 0.35 + 0.35 * saturate(fallen / 12), rate: 0.75 });
    slamFx(g, b.position, fallen);
    const hits = slamWave(g, b, b.position, b.preset.damageScale);
    if (b.alive && b.brain) b.brain.tactics.onSlamLand(hits);
  }

  // ------------------------------------------------------------------ grapple

  _updateHook(dt) {
    const h = this.hook, b = this.bot, v = b.velocity, t = this.game.time;
    h.t += dt;
    b.getChestPosition(_p);
    const d = _p.distanceTo(h.point);
    if (d <= M.GRAPPLE_RELEASE_DIST) {
      if (h.point.y > b.position.y + 0.5) v.y = Math.max(v.y, 3);   // the player's lift over the ledge
      this.release();
      return;
    }
    // hanging under a lip: up onto it if that is possible (after() tries), else let go before the time is up
    h.stuck = v.lengthSq() < 9 && h.t > 0.35 ? h.stuck + dt : 0;
    if (h.t >= M.GRAPPLE_MAX_TIME || h.stuck > 0.3) { this.release(); return; }
    if (t >= h.losAt) {
      h.losAt = t + 0.1;
      _d.copy(h.point).addScaledVector(h.normal, 0.08).sub(_p).multiplyScalar(1 / d);
      h.blocked = this.game.world.collision.raycast(_p, _d, Math.max(0, d - 0.6)) ? h.blocked + 1 : 0;
      if (h.blocked >= 3) this.release();
    }
  }

  // ------------------------------------------------------------------ wall-run

  _findWall() {
    const b = this.bot, v = b.velocity, hs = Math.hypot(v.x, v.z), t = this.game.time;
    if (hs < M.WALLRUN_MIN_SPEED || this.wallRuns >= M.WALLRUN_MAX_PER_AIR || t - this.wallLockAt < M.WALLRUN_SAME_WALL_LOCK) return;
    const col = this.game.world.collision;
    b.getChestPosition(_o);
    for (let s = -1; s <= 1; s += 2) {
      _d.set(-v.z / hs * s, 0, v.x / hs * s);          // s = +1: right of the way it flies
      const hit = col.raycast(_o, _d, R + M.WALLRUN_REACH);
      if (!hit || Math.abs(hit.normal.y) > M.WALLRUN_MAX_NORMAL_Y) continue;
      if (col.probeGround(b.capsule, M.WALLRUN_MIN_HEIGHT * 0.7, M.GROUND_MIN_Y)) return;
      this.wallN.set(hit.normal.x, 0, hit.normal.z).normalize();
      this.wallSign = v.x * this.wallN.z - v.z * this.wallN.x >= 0 ? 1 : -1;
      this.wallSide = s;
      this.wallT = 0;
      this.wallRuns++;
      this.airJumps = 1;
      this.count.wallRun++;
      this._setLoop('wallrun');
      v.y = M.WALLRUN_ENTRY_POP * Math.pow(M.WALLRUN_POP_DECAY, this.wallRuns - 1);
      return;
    }
  }

  _driveWall(dt) {
    const b = this.bot, v = b.velocity, n = this.wallN;
    this.wallT += dt;
    b.getChestPosition(_o);
    const hit = this.game.world.collision.raycast(_o, _d.set(-n.x, 0, -n.z), R + M.WALLRUN_REACH + 0.12);
    if (!hit || Math.abs(hit.normal.y) > 0.3 || this.wallT >= M.WALLRUN_TIME) { this._endWall(); return -1; }
    n.set(hit.normal.x, 0, hit.normal.z).normalize();
    const tx = n.z * this.wallSign, tz = -n.x * this.wallSign, vt = v.x * tx + v.z * tz;
    const sp = vt > M.WALLRUN_MAX ? Math.max(M.WALLRUN_MAX, vt - 5 * dt) : Math.min(Math.max(vt, M.WALLRUN_SPEED), vt + 45 * dt);
    v.x = tx * sp - n.x * 1.2;
    v.z = tz * sp - n.z * 1.2;
    const u = saturate(this.wallT / M.WALLRUN_TIME);
    v.y = Math.max(v.y - M.GRAVITY * lerp(M.WALLRUN_GRAV_START, 1, u * u) * dt, -lerp(M.WALLRUN_SINK_START, M.WALLRUN_SINK_END, u * u * u));
    return 0;
  }

  _endWall() {
    if (this.wallSide) this._setLoop(null);
    this.wallSide = 0;
    this.wallLockAt = this.game.time;
    this.wantWallUntil = 0;
  }

  _wallJump() {
    const v = this.bot.velocity, n = this.wallN, tx = n.z, tz = -n.x, vt = v.x * tx + v.z * tz;
    v.x = tx * vt + n.x * M.WALLJUMP_NORMAL;
    v.z = tz * vt + n.z * M.WALLJUMP_NORMAL;
    v.y = Math.max(v.y, 0) * 0.2 + M.WALLJUMP_UP;
    this.count.wallJump++;
    this._endWall();
    this.bot._playNear('wall_jump', 0.5, 22);
  }

  // ------------------------------------------------------------------ mantle

  /**
   * Pull up onto a ledge in front (0.55 - 2.3 m above the feet) when there is room to stand and the nav graph knows the place.
   * @param {number} fx @param {number} fz unit direction @returns {boolean}
   */
  tryMantle(fx, fz) {
    const b = this.bot, col = this.game.world.collision, nav = this.game.world.nav, c = b.capsule, feet = b.position.y;
    _o.set(c.start.x, feet + 0.45, c.start.z);
    const wall = col.raycast(_o, _d.set(fx, 0, fz), R + M.MANTLE_REACH);
    if (!wall || Math.abs(wall.normal.y) > 0.3) return false;
    const l = Math.hypot(wall.normal.x, wall.normal.z), nx = wall.normal.x / l, nz = wall.normal.z / l;
    if (nx * fx + nz * fz > -0.35) return false;
    // the space over the ledge must be open from the bot's own column
    const oy = feet + M.MANTLE_MAX + 0.45;
    _o.set(c.start.x, oy, c.start.z);
    _v.set(wall.point.x - nx * 0.3, oy, wall.point.z - nz * 0.3);
    if (this._blocked(_o, _v)) return false;
    const top = col.raycast(_v, DOWN, M.MANTLE_MAX + 0.15);
    if (!top || top.normal.y < 0.85) return false;
    const h = top.point.y - feet;
    if (h < M.MANTLE_MIN || h > M.MANTLE_MAX) return false;
    const tx = wall.point.x - nx * (R + 0.07), tz = wall.point.z - nz * (R + 0.07), ty = top.point.y;
    if (nav && nav.nodes && nav.nodes.length && !nav.nearestNode(_p.set(tx, ty, tz), 1.6)) return false;
    // room to stand on the ledge, and up the wall in the bot's own column
    if (!this._clear(tx, ty, tz) || !this._clear(c.start.x, ty, c.start.z)) return false;
    if (this._blocked(_o.set(c.start.x, feet + 1.7, c.start.z), _v.set(c.start.x, ty + 1.75, c.start.z))) return false;
    if (this._blocked(_o.set(c.start.x, ty + 1, c.start.z), _v.set(tx, ty + 1, tz))) return false;
    if (this.hooked) this.release();
    if (this.wallSide) this._endWall();
    this.dashT = 0;
    this.mFrom.set(c.start.x, feet, c.start.z);
    this.mTo.set(tx, ty + 0.005, tz);
    this.mantleT = 0;
    this.count.mantle++;
    b.velocity.set(0, 0, 0);
    b._playNear('mantle', 0.6, 22);
    return true;
  }

  /** Move along the mantle; true while it lasts (Bot._move does nothing else then). */
  stepMantle(dt) {
    if (this.mantleT < 0) return false;
    const b = this.bot, from = this.mFrom, to = this.mTo;
    this.mantleT += dt;
    const s = saturate(this.mantleT / M.MANTLE_TIME), rise = saturate(s / 0.58), fwd = saturate((s - 0.46) / 0.54);
    b.position.set(lerp(from.x, to.x, fwd), lerp(from.y, to.y, 1 - (1 - rise) * (1 - rise)), lerp(from.z, to.z, fwd));
    b.velocity.set(0, 0, 0);
    b._syncCapsule();
    if (s >= 1) {
      this.mantleT = -1;
      this.mantleAt = this.game.time + M.MANTLE_COOLDOWN;
      const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
      b.velocity.set(dx / l * M.MANTLE_EXIT_SPEED, 0, dz / l * M.MANTLE_EXIT_SPEED);
      b.onGround = true;
    }
    return true;
  }

  _blocked(a, b) {
    _up.subVectors(b, a);
    const l = _up.length();
    return l > 1e-3 && !!this.game.world.collision.raycast(a, _up.multiplyScalar(1 / l), l);
  }

  _clear(x, y, z) {
    const cap = this._cap || (this._cap = this.bot.capsule.clone());
    cap.radius = R - 0.02;
    cap.start.set(x, y + R + 0.03, z);
    cap.end.set(x, y + HUMANOID.height - R + 0.03, z);
    const r = this.game.world.collision.capsuleIntersect(cap);
    return !r || r.depth < 0.02;
  }
}


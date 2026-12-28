// Autotest scenario: dash, dash jump, slam, slam jump, slam slide, siphon, dash immunity, parry, always run.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=1&script=idle&duration=40&scenario=/tools/moves_test.js" --wait "window.__MOVES" --eval "JSON.stringify(window.__MOVES)"
import * as THREE from 'three';
import { MOVE as M } from '../src/player/MoveConfig.js';

const out = {}, fails = [];
let step = 0, t0 = 0, mem = {};
const check = (name, value, lo, hi) => { out[name] = +value.toFixed(3); if (!(value >= lo && value <= hi)) fails.push(`${name} = ${value.toFixed(3)}, expected ${lo}..${hi}`); };

/** Flat open spot and heading of the sandbox map used for every measurement. */
const SPOT = [28, 0.05, 6], YAW = Math.PI / 2;
const put = (g, y = 0) => { const p = g.player; p.spawn(new THREE.Vector3(SPOT[0], SPOT[1] + y, SPOT[2]), YAW); p.spawnProtectedUntil = 0; p.health = 50; for (const k of ['forward', 'crouch', 'jump', 'dash', 'melee']) g.input.setVirtual(k, false); mem = { peak: 0, x: p.position.x, z: p.position.z }; };
const foe = g => g.bots.list[0];
/** Park the bot `d` metres in front of the player, unable to act. */
const park = (g, d) => { const b = foe(g); if (!b.alive) b.spawn(new THREE.Vector3(SPOT[0] - d, 0.05, SPOT[2]), -YAW); b.position.set(SPOT[0] - d, 0.05, SPOT[2]); b.velocity.set(0, 0, 0); b.health = 100; b.armor = 0; b.spawnProtectedUntil = 0; b.shockedUntil = g.time + 99; };

const tests = [
  { name: 'run', time: 1.2, start: g => { put(g); g.input.setVirtual('forward', true); }, end: g => check('runSpeed', g.player.speed, M.SPRINT_SPEED - 0.3, M.SPRINT_SPEED + 0.3) },
  { name: 'dash', time: 0.6, start: g => { put(g); g.input.setVirtual('dash', true); },
    end: g => { const p = g.player; check('dashDistance', Math.hypot(p.position.x - mem.x, p.position.z - mem.z), 4.2, 7); check('dashPeak', mem.speed, M.DASH_SPEED - 1, M.DASH_SPEED + 0.5); check('staminaAfterDash', p.stamina, 1.99, 2.5); } },
  { name: 'dashJump', time: 0.5, start: g => { put(g); g.input.setVirtual('forward', true); g.input.setVirtual('dash', true); }, at: { 0.1: g => g.input.setVirtual('jump', true) },
    end: g => check('dashJumpSpeed', g.player.speed, 14, 17.5) },
  { name: 'slamJump', time: 2.2, start: g => put(g, 9), at: { 0.15: g => g.input.setVirtual('crouch', true), 0.24: g => g.input.setVirtual('crouch', false) },
    each: g => { const p = g.player; if (p.onGround && !mem.jumped) { mem.jumped = true; mem.landV = mem.fall; g.input.setVirtual('jump', true); } if (mem.jumped) mem.high = Math.max(mem.high || 0, p.position.y); },
    end: () => { check('slamFall', mem.landV, M.SLAM_SPEED - 1, M.SLAM_SPEED + 1); check('slamJumpHeight', mem.high, 5, 8); } },
  { name: 'slamSlide', time: 0.75, start: g => put(g, 7), at: { 0.1: g => g.input.setVirtual('crouch', true) }, end: g => { check('slamSlideSpeed', g.player.speed, 10, 17); check('slamSlideState', g.player.isSliding ? 1 : 0, 1, 1); } },
  { name: 'lowCrouchNoSlam', time: 0.4, start: g => put(g, 1.2), at: { 0.05: g => g.input.setVirtual('crouch', true) }, end: () => check('lowSlam', mem.slammed ? 1 : 0, 0, 0) },
  { name: 'slamWave', time: 0.8, start: g => { put(g, 7); park(g, 2); const off = g.events.on('damage', e => { if (e.weapon === 'slam') { mem.wave = e.amount; off(); } }); },
    at: { 0.1: g => g.input.setVirtual('crouch', true) }, each: g => { if (!mem.wave) park(g, 2); mem.up = Math.max(mem.up || 0, foe(g).velocity.y); },
    end: () => { check('slamDamage', mem.wave || 0, 15, 35); check('slamLift', mem.up, 5, 9); } },
  { name: 'siphon', time: 0.2, start: g => { put(g); park(g, 3); g.combat.applyDamage(foe(g), { amount: 50, attacker: g.player, weapon: 'rifle' }); mem.near = g.player.health - 50; g.player.health = 50; park(g, 12); g.combat.applyDamage(foe(g), { amount: 50, attacker: g.player, weapon: 'rifle' }); mem.farHeal = g.player.health - 50; },
    end: () => { check('siphonNear', mem.near, 19.9, 20.1); check('siphonFar', mem.farHeal, 0, 0); } },
  { name: 'dashImmune', time: 0.4, start: g => { put(g); g.input.setVirtual('dash', true); }, at: { 0.08: g => { mem.d = g.combat.applyDamage(g.player, { amount: 10, attacker: foe(g), weapon: 'rifle' }); }, 0.35: g => { mem.d2 = g.combat.applyDamage(g.player, { amount: 10, attacker: foe(g), weapon: 'rifle' }); } },
    end: () => { check('hitInDash', mem.d, 0, 0); check('hitAfterDash', mem.d2, 10, 10); } },
  { name: 'parry', time: 0.8, start: g => { put(g); park(g, 25); g.events.once('parry', () => { mem.parried = true; }); mem.hp = g.player.health;
      const o = g.player.getEyePosition(new THREE.Vector3()); const from = o.clone(); from.x -= 12; g.projectiles.spawnRocket({ owner: foe(g), origin: from, direction: o.sub(from).normalize() }); },
    each: g => { const r = g.projectiles.rockets.find(q => q.active); if (r && !mem.swung && r.position.distanceTo(g.player.position) < 4.5) { mem.swung = true; g.input.setVirtual('melee', true); } },
    end: g => { check('parried', mem.parried ? 1 : 0, 1, 1); check('parryHeal', g.player.health - mem.hp, 39, 60); } },
];

/** @param {object} g game */
export function setup(g) { g.settings.data.motionBlur = 0; }

/** @param {number} t @param {number} dt @param {object} g */
export function drive(t, dt, g) {
  if (t < 0.6 || window.__MOVES) return;
  const T = tests[step], p = g.player;
  if (!T) { window.__MOVES = { ok: fails.length === 0, fails, out }; if (fails.length) console.error('[moves] ' + fails.join('; ')); return; }
  if (!T.on) { T.on = true; t0 = t; T.done = {}; T.start(g); return; }
  const e = t - t0;
  mem.speed = Math.max(mem.speed || 0, p.speed); mem.fall = Math.max(mem.fall || 0, -p.velocity.y); if (p.isSlamming) mem.slammed = true;
  if (mem.wasGround === false && p.onGround) mem.fall = mem.lastFall; mem.lastFall = mem.fall; mem.wasGround = p.onGround;
  for (const k in T.at || {}) if (e >= +k && !T.done[k]) { T.done[k] = true; T.at[k](g); }
  if (T.each) T.each(g);
  if (e >= T.time) { T.end(g); step++; }
}

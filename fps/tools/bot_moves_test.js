// Autotest scenario: every special move of the bots, one at a time, staged on the sandbox map, then their decisions
// to dodge and to parry a rocket.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=2&diff=insane&script=idle&god=1&duration=45&scenario=/tools/bot_moves_test.js" --wait "window.__BOTMOVES" --eval "JSON.stringify(window.__BOTMOVES)"
import * as THREE from 'three';
import { MOVE as M } from '../src/player/MoveConfig.js';

const out = {}, fails = [], SPOT = [28, 0.05, 6];
let step = 0, t0 = 0, mem = {}, frozen = true;
const check = (name, value, lo, hi) => { out[name] = +(+value).toFixed(3); if (!(value >= lo && value <= hi)) fails.push(`${name} = ${value}, expected ${lo}..${hi}`); };
const bot = g => g.bots.list[0], foe = g => g.bots.list[1];
/** Bot 0 at the spot heading -X with a wish direction, its brain off; bot 1 parked `d` metres ahead. */
const put = (g, { y = 0, vx = 0, move = 1, d = 60 } = {}) => {
  const b = bot(g), f = foe(g), it = b.brain.intent;
  b.spawn(new THREE.Vector3(SPOT[0], SPOT[1] + y, SPOT[2]), Math.PI / 2); f.spawn(new THREE.Vector3(SPOT[0] - d, 0.05, SPOT[2]), -Math.PI / 2);
  b.spawnProtectedUntil = f.spawnProtectedUntil = 0; b.health = 50; b.velocity.x = vx; it.moveX = -1; it.moveZ = 0; it.speed = 8 * move;
  g.player.move.place(new THREE.Vector3(SPOT[0] + 6, 0.05, SPOT[2] + 14)); mem = { x: b.position.x, top: 0, n: { ...b.moves.count }, t0: g.time }; frozen = true;
};
const did = (g, k) => bot(g).moves.count[k] - mem.n[k];

const tests = [
  { name: 'dash', time: 0.35, start: g => put(g), at: { 0.1: g => { bot(g).moves.dash(-1, 0); }, 0.15: g => { mem.hit = g.combat.applyDamage(bot(g), { amount: 10, attacker: foe(g), weapon: 'rifle' }); } },
    end: g => { check('dashDistance', mem.x - bot(g).position.x, 3.5, 7); check('hitInDash', mem.hit, 0, 0); check('dashCharge', bot(g).moves.stamina, 1.99, 2.3); } },
  { name: 'doubleJump', time: 1.2, start: g => put(g), at: { 0.3: g => { bot(g).brain.intent.jump = true; }, 0.6: g => { bot(g).brain.intent.airJump = true; } }, end: () => check('doubleJumpHeight', mem.top, 2, 2.9) },
  { name: 'slam', time: 1, start: g => put(g, { y: 7, move: 0, d: 2 }), at: { 0.1: g => bot(g).moves.slam() }, each: g => { mem.v = Math.min(mem.v || 0, bot(g).velocity.y); }, end: g => { check('slamSpeed', -mem.v, M.SLAM_SPEED - 1, M.SLAM_SPEED + 1); check('slamHurt', 100 - foe(g).health, 12, 40); } },
  { name: 'slide', time: 0.8, start: g => put(g, { vx: -8 }), at: { 0.3: g => { mem.x = bot(g).position.x; bot(g).moves.slide(); } }, end: g => { check('slideDistance', mem.x - bot(g).position.x, 4, 7); check('sliding', bot(g).isSliding ? 1 : 0, 1, 1); } },
  { name: 'melee', time: 0.3, start: g => put(g, { move: 0, d: 1.6 }), at: { 0.05: g => bot(g).moves.melee(foe(g)) }, end: g => { check('meleeHurt', 100 - foe(g).health, 40, 100); check('meleeSiphon', bot(g).health, 51, 100); } },
  { name: 'grapple', time: 2.6, start: g => { put(g); const e = bot(g).getEyePosition(new THREE.Vector3()); let best = null; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, d = new THREE.Vector3(Math.cos(a), 0.45, Math.sin(a)).normalize(), h = g.world.collision.raycast(e, d, 40); if (h && h.distance > 12 && h.point.y > 4 && (!best || h.distance < best.distance)) best = h; } mem.hit = best; mem.d = best ? best.distance : 0; },
    at: { 0.1: g => { bot(g).moves.grapple(mem.hit.point, mem.hit.normal); } }, each: g => { mem.near = Math.min(mem.near ?? 99, bot(g).position.distanceTo(mem.hit.point)); }, end: g => { check('grappled', did(g, 'grapple'), 1, 1); check('grapplePull', mem.d - mem.near, 4, 40); /* to the anchor, or onto a ledge on the way */ } },
  { name: 'dodge', time: 1.6, start: g => { put(g, { move: 0, d: 25 }); bot(g).brain.tactics.cfg.parry = 0; frozen = 'tactics'; mem.shots = 0; }, each: g => volley(g), end: g => check('dodged', did(g, 'dash'), 1, 3) },
  { name: 'parry', time: 1.6, start: g => { put(g, { move: 0, d: 25 }); bot(g).brain.tactics.cfg.parry = 1; frozen = 'tactics'; mem.shots = 2; }, each: g => volley(g), end: g => { check('parried', did(g, 'parry'), 1, 3); check('parryHeals', bot(g).health, 89, 100); } },
  { name: 'slamCombo6', time: 1.9, start: g => { put(g, { move: 0, d: 6 }); frozen = 'tactics'; }, each: g => combo(g), end: g => { check('slamCombo6', did(g, 'slam'), 1, 1); check('slamCombo6Hurt', 100 - foe(g).health, 10, 40); } },
  { name: 'slamCombo11', time: 1.9, start: g => { put(g, { move: 0, d: 11 }); frozen = 'tactics'; }, each: g => combo(g), end: g => { check('slamCombo11', did(g, 'slam'), 1, 1); check('slamCombo11Hurt', 100 - foe(g).health, 10, 40); } },
];
/** The decision to jump on an enemy, with every roll won once. */
const combo = g => {
  const T = bot(g).brain.tactics;
  if (mem.asked || g.time < mem.t0 + 0.35) return;
  mem.asked = true;
  T.slamReadyAt = bot(g).moves.meleeAt = 0;
  const r = Math.random;
  Math.random = () => 0.001;
  try { T._fight(g.time, { ent: foe(g) }); } finally { Math.random = r; }
};
/** Three rockets at bot 0, one every half second. */
const volley = g => { const b = bot(g), t = g.time; b.yaw = Math.PI / 2; b.pitch = 0; if (mem.shots >= 3 || t < (mem.next || 0)) return; mem.next = t + 0.5; mem.shots++; const o = b.getEyePosition(new THREE.Vector3()), from = o.clone(); from.x -= 18; g.projectiles.spawnRocket({ owner: foe(g), origin: from, direction: o.sub(from).normalize() }); };

export function setup(g) {
  for (const b of g.bots.list) {
    const real = b.brain.update.bind(b.brain);
    b.brain.update = dt => { if (!frozen) return real(dt); if (frozen === 'tactics' && b === bot(g)) { b.brain.intent.moveX = b.brain.intent.moveZ = 0; b.brain.tactics.update(dt, g.time); } };
  }
}
export function drive(t, dt, g) {
  if (window.__BOTMOVES || t < 1) return;
  const T = tests[step];
  if (!T) { window.__BOTMOVES = { ok: fails.length === 0, fails, out }; return; }
  if (!t0) { t0 = t; T.start(g); mem.done = new Set(); return; }
  const e = t - t0, b = bot(g);
  b.brain.intent.jump = b.brain.intent.airJump = false;
  for (const k in T.at || {}) if (e >= +k && !mem.done.has(k)) { mem.done.add(k); T.at[k](g); }
  if (T.each) T.each(g);
  mem.top = Math.max(mem.top, b.position.y);
  if (e >= T.time) { T.end(g); step++; t0 = 0; }
}

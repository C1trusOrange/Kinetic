// Special moves online, a client against the host's bot (checks/dash.py, tracks as in the move suite):
//  0 - 10 s  the client dashes, dash-jumps and slams about while the host tracks it
//  11 s      siphon: the host credits it with close-range damage, its own health must rise
//  13 s      dash immunity: the host shoots it in the middle of a dash, and again when it is over
//  15 s      slam: it drops next to the bot, which must be hurt and thrown up by the host
//  17 s      parry: the bot's rocket comes at it, it swings; the host turns the rocket round
//  19 s      bot moves: the bot dashes and grapples; the client must see both in its snapshots, and a hit it claims on the
//            dashing bot must be refused by the host
// Needs a machine that is not busy: a client frozen for 100 ms as the rocket arrives swings too late, as a player would.
import * as THREE from 'three';
import { Tracker, hold, look, place, role } from '../lib.js';

const SPOT = new THREE.Vector3(28, 0.05, 6);
let tracker = null, C = null, host = false, dashSeen = 0;
const once = new Set();
const at = (t, when, fn) => { if (t >= when && !once.has(when)) { once.add(when); fn(); } };

export function setup(game, report) {
  tracker = new Tracker(game, 20);
  host = role(game) === 'host';
  C = report.custom = { dashes: 0, slams: 0, hp: [], parry: 0, parryEvents: [], seen: { dash: 0, hook: 0, slam: 0 } };
  const ev = game.events;
  ev.on('player:dash', e => { if (e) C.dashes++; });
  ev.on('player:slam', e => { if (e.state === 'land') C.slams++; });
  ev.on('siphon', e => { if (e.entity === game.player) C.siphonShown = true; });
  ev.on('parry', e => C.parryEvents.push(e.entity ? !!e.entity.isHuman : null));
  ev.on('damage', e => { if (e.weapon === 'slam') C.slamDamage = Math.round(e.amount); });
  if (!host) { const c = game.net.client, claim = c.claimDamage.bind(c); C.sent = []; c.claimDamage = (e, i) => { C.sent.push(`${i.weapon} ${Math.round(i.amount)}`); return claim(e, i); }; }
  if (host) for (const b of game.bots.list) b.brain.update = () => { const it = b.brain.intent; it.fire = it.jump = it.crouch = false; it.speed = 0; };   // stands still
}

/** Seconds of match time (time=5 in run_all.sh): the same clock on both pages. */
const LIMIT = 300;

export function drive(own, dt, game) {
  const m = game.match;
  if (!m || m.phase !== 'live' || !Number.isFinite(m.timeLeft)) return;
  const t = LIMIT - m.timeLeft;
  C.t = +t.toFixed(1);
  if (t < 10) tracker.sample();
  const c = t % 5, S = (a, b) => c >= a && c < b, p = game.player;
  if (!host) {
    const hp = Math.round(p.health);
    if (C.hp.at(-1) !== hp) C.hp.push(hp);
    for (const e of game.entities) if (e.isProxy && e.isBot) { if (e.netFlags2 & 32) { C.seen.dash++; if (t >= 19) dashSeen ||= t; if (dashSeen && t - dashSeen > 0.05) at(t, 19, () => { e.untouchableUntil = -1; game.net.client.claimDamage(e, { attacker: p, weapon: 'melee', amount: 55 }); }); } if ((e.netFlags2 & 3) === 2) C.seen.hook++; if (e.netFlags2 & 64) C.seen.slam++; }
    if (t < 10) {
      hold(game, 'forward', S(0.3, 4.6));
      hold(game, 'dash', S(0.8, 0.9) || S(2.0, 2.1));
      hold(game, 'jump', S(2.08, 2.16) || S(2.4, 2.5) || S(3.4, 3.5) || S(3.75, 3.85));
      hold(game, 'crouch', S(4.0, 4.1));
      look(game, S(4.6, 5) ? 1500 * dt : 0, 0);
      return;
    }
    for (const k of ['forward', 'jump']) hold(game, k, false);
    hold(game, 'dash', t > 13 && t < 13.1);
    hold(game, 'crouch', t > 15.12 && t < 15.3);
    at(t, 10.5, () => place(game, SPOT.toArray(), 0));
    at(t, 12.5, () => place(game, SPOT.toArray(), 0));
    at(t, 15, () => place(game, [SPOT.x, 8, SPOT.z], 0));
    at(t, 16.5, () => place(game, SPOT.toArray(), Math.PI / 2));
    if (t > 17) { const r = nearestRocket(game); C.nearest = Math.min(C.nearest ?? 99, r); if (r < 5.5) C.swung = true; hold(game, 'melee', !!C.swung && t < 18.5); }
    return;
  }
  const human = game.entities.find(e => e.isRemote), bot = game.bots.list[0];
  if (!human || !bot || t < 10) return;
  if (!bot.alive) return;
  bot.spawnProtectedUntil = human.spawnProtectedUntil = 0;
  at(t, 11, () => { human.health = 40; park(bot, 2); bot.health = 100; bot.armor = 0; game.combat.applyDamage(bot, { amount: 50, attacker: human, weapon: 'rifle' }); C.after = human.health; });
  // a shot every host frame around the dash: none may count while the host sees the dash, one must before and after it
  if (t > 12.7 && t < 14) { const was = human.untouchableUntil > game.time, d = game.combat.applyDamage(human, { amount: 0.05, attacker: bot, weapon: 'rifle' }); if (was) { C.inDash = (C.inDash || 0) + 1; C.hurtInDash = (C.hurtInDash || 0) + d; } else C.hurtOutside = (C.hurtOutside || 0) + d; }
  at(t, 14.9, () => { park(bot, 2); bot.health = 100; bot.armor = 0; bot.velocity.set(0, 0, 0); });
  if (t > 15 && t < 16.4) { C.botHp = Math.round(bot.health); C.botUp = Math.max(C.botUp || 0, bot.velocity.y); }
  at(t, 16.6, () => { park(bot, 25); bot.health = 100; bot.god = true; human.health = 50; });   // the rocket coming back must not end the test
  at(t, 17.2, () => { const o = human.getEyePosition(new THREE.Vector3()), from = o.clone(); from.x -= 18; game.projectiles.spawnRocket({ owner: bot, origin: from, direction: o.sub(from).normalize() }); });
  if (t > 17.2 && t < 18.8) { const r = game.projectiles.rockets.find(q => q.active); if (r && r.owner === human) C.turned = true; C.hpParry = Math.round(human.health); }
  at(t, 19, () => { park(bot, 0); bot.moves.dash(-1, 0); });
  at(t, 19.5, () => { const e = bot.getEyePosition(new THREE.Vector3()); let best = null; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, h = game.world.collision.raycast(e, new THREE.Vector3(Math.cos(a), 0.45, Math.sin(a)).normalize(), 40); if (h && h.distance > 10 && (!best || h.distance > best.distance)) best = h; } if (best) bot.moves.grapple(best.point, best.normal); });
}

function park(bot, d) { bot.position.set(SPOT.x - d, 0.05, SPOT.z); bot._syncCapsule(); bot.velocity.set(0, 0, 0); }
/** Distance of the nearest visible projectile mesh (a client's copies of the host's projectiles come from the shared pools). */
function nearestRocket(game) {
  let d = 99;
  for (const g of game.projectiles.root.children) if (g.visible) d = Math.min(d, g.position.distanceTo(game.player.position));
  return d;
}

export function finish(game, report) {
  if (tracker) report.custom.track = tracker.toReport();
  if (host) C.claims = game.net.host.stats.claims.rejected;
}

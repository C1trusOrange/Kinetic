// Scenario: Ion Blade swings (60), lunge (dash + 100, 4 s cooldown), no lunge out of range, V swings, Gale shove cancel.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=1&god=1&duration=16&pool=all&loadout=sword,rifle,pistol:sword&scenario=tools/out/wb/sc_sword.js" --report
import * as THREE from 'three';

const hits = [];
const steps = [];
const at = (t, fn) => steps.push({ t, fn, done: false });
let dummy = null, dist = 1.8, follow = true;
const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export function setup(game, report) {
  report.custom = { checks: {}, fails: [] };
  const c = (name, ok, info) => { report.custom.checks[name] = !!ok; if (!ok) report.custom.fails.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
  game.events.on('damage', e => { if (e.attacker === game.player && e.target === dummy) hits.push({ t: game.time, a: Math.round(e.amount), w: e.weapon }); });
  const w = () => game.weapons;
  const sum = (a, b) => hits.filter(h => h.t >= a && h.t < b && h.w === 'sword').reduce((s, h) => s + h.a, 0);
  const tap = (g, a) => { g.input.setVirtual(a, true); setTimeout(() => g.input.setVirtual(a, false), 40); };
  let t0 = 0, p0 = null;
  at(0.8, g => { c('blade drawn', w().currentId === 'sword', w().currentId); c('lunge ready', w().lungeCharge === 1); t0 = g.time; tap(g, 'fire'); });
  at(1.6, g => { c('swing hits 60', sum(t0, g.time) === 60, hits.slice(-3)); c('no lunge in reach', w().lungeCharge === 1, w().lungeCharge); t0 = g.time; tap(g, 'melee'); });
  at(2.4, g => { c('V swings the blade', sum(t0, g.time) === 60, hits.slice(-3)); dist = 5; });
  at(3.0, g => { c('lunge target at 5 m', w().lungeTarget === dummy, !!w().lungeTarget); c('red crosshair', document.querySelector('[data-r="cross"]').classList.contains('lunge')); follow = false; t0 = g.time; p0 = g.player.position.clone(); tap(g, 'fire'); });
  at(3.8, g => {
    c('lunge hits 100', sum(t0, g.time) === 100, hits.slice(-3));
    const near = dummy.position.distanceTo(g.player.position);
    c('lunge closed the gap', near < 2.6, +near.toFixed(2));
    c('cooldown running', w().lungeCharge < 0.3, w().lungeCharge);
    follow = true; dist = 5;
  });
  at(4.4, g => { c('no lunge while cooling', !w().lungeTarget, !!w().lungeTarget); t0 = g.time; tap(g, 'fire'); });
  at(5.1, g => { c('swing out of reach whiffs', sum(t0, g.time) === 0, hits.slice(-2)); dist = 9; });
  at(8.2, g => { c('ready after 4 s', w().lungeCharge === 1, w().lungeCharge); c('no lunge at 9 m', !w().lungeTarget, !!w().lungeTarget); dist = 5; });
  at(8.8, g => { follow = false; t0 = g.time; tap(g, 'fire'); });
  at(8.86, g => { g.events.emit('shove', { target: g.player, attacker: dummy, weapon: 'gale', speed: 12 }); });
  at(9.7, g => { c('shove cancels the lunge', sum(t0, g.time) === 0, hits.slice(-2)); report.custom.hits = hits.map(h => `${h.w}:${h.a}@${h.t.toFixed(2)}`); });
}

export function drive(t, dt, game) {
  const p = game.player;
  if (!dummy) { dummy = game.bots.list[0] || null; if (dummy) { dummy.update = () => {}; dummy.maxHealth = 1e6; } }
  if (dummy && p.alive && dummy.alive) {
    dummy.health = 1e6; dummy.armor = 0; dummy.spawnProtectedUntil = 0;
    if (follow) {
      _f.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
      _v.copy(p.position).addScaledVector(_f, dist);
      dummy.position.copy(_v);
      dummy.velocity.set(0, 0, 0);
      if (dummy._syncCapsule) dummy._syncCapsule();
      if (dummy.model) dummy.model.root.position.copy(_v);
    }
    const eye = p.getEyePosition(new THREE.Vector3()), chest = dummy.getChestPosition(new THREE.Vector3());
    p.yaw = Math.atan2(-(chest.x - eye.x), -(chest.z - eye.z));
    p.pitch = Math.atan2(chest.y - eye.y, Math.hypot(chest.x - eye.x, chest.z - eye.z));
  }
  if (t > 2.98 && t < 3.9 && game.weapons) {
    const r = game.__trace || (game.__trace = []);
    if (r.length < 120) r.push([+t.toFixed(3), +p.position.x.toFixed(2), +p.position.y.toFixed(2), +p.position.z.toFixed(2), +Math.hypot(p.velocity.x, p.velocity.z).toFixed(1), +p.velocity.y.toFixed(1), game.weapons._lunge ? 1 : 0, dummy ? +dummy.position.distanceTo(p.position).toFixed(2) : -1].join(' '));
  }
  for (const s of steps) if (!s.done && t >= s.t) { s.done = true; s.fn(game); }
}
export function finish(game, report) { report.custom.trace = game.__trace; }

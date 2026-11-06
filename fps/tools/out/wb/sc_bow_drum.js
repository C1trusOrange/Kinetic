// Scenario: Kestrel draw / arrow damage / quiver / stuck arrows, Thresher auto fire + reload.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=1&god=1&duration=16&pool=all&loadout=bow,drum,pistol:bow&scenario=tools/out/wb/sc_bow_drum.js" --report
import * as THREE from 'three';

const hits = [];
const steps = [];
const at = (t, fn) => steps.push({ t, fn, done: false });
let dummy = null;
let dist = 10;
let hide = false;
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

export function setup(game, report) {
  report.custom = { checks: {}, fails: [], hits: [] };
  const c = (name, ok, info) => { report.custom.checks[name] = !!ok; if (!ok) report.custom.fails.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
  game.events.on('damage', e => { if (e.attacker === game.player && e.target === dummy) { hits.push({ t: game.time, a: e.amount, w: e.weapon, h: e.headshot }); } });
  report.custom.arrows = [];
  const proj = game.projectiles, orig = proj.spawnArrow.bind(proj);
  const origU = proj._updateArrow.bind(proj);
  proj._updateArrow = (a, dt, k) => { const st = a.state; const r = origU(a, dt, k); if (r || st !== a.state) report.custom.arrows.push({ end: a.state, done: r, t: +game.time.toFixed(2), y: +a.position.y.toFixed(2), dd: dummy ? +dummy.position.distanceTo(a.position).toFixed(2) : -1 }); return r; };
  game.events.on('damage', e => report.custom.arrows.push({ dmgEv: Math.round(e.amount), w: e.weapon, att: e.attacker === game.player, tgt: e.target === dummy }));
  proj.spawnArrow = o => { report.custom.arrows.push({ t: +game.time.toFixed(2), dmg: +o.damage.toFixed(1), d: dummy ? +dummy.position.distanceTo(o.origin).toFixed(1) : -1 }); return orig(o); };
  const w = () => game.weapons;
  const sum = (a, b, wpn) => hits.filter(h => h.t >= a && h.t < b && (!wpn || h.w === wpn)).reduce((s, h) => s + h.a, 0);
  let t0 = 0;
  at(0.8, g => { c('bow drawn', w().currentId === 'bow', w().currentId); c('quiver 24', w().ammo + w().reserve === 24, [w().ammo, w().reserve]); g.input.setVirtual('fire', true); t0 = g.time; });
  at(1.2, g => { c('drawing', w().charging && w().chargeAmount > 0.4 && w().chargeAmount < 0.7, w().chargeAmount); });
  at(1.9, g => { c('full draw', w().chargeAmount >= 0.999, w().chargeAmount); g.input.setVirtual('fire', false); t0 = g.time; });
  at(2.6, g => {
    const d = sum(t0, g.time, 'bow');
    c('full-draw arrow ~85', Math.abs(d - 85) < 1 || Math.abs(d - 68) < 1 || Math.abs(d - 170) < 1, { n: hits.length, t0, now: g.time, last: hits.slice(-2) });
    c('one arrow spent', w().ammo + w().reserve === 23, [w().ammo, w().reserve]);
    g.input.setVirtual('fire', true);
  });
  at(2.82, g => { g.input.setVirtual('fire', false); t0 = g.time; });
  at(3.6, g => {
    const d = sum(t0, g.time, 'bow');
    c('weak arrow 25-45', d > 25 && d < 45, hits.slice(-2));
    hide = true;   // next: an arrow into the wall
    g.input.setVirtual('fire', true);
  });
  at(4.5, g => { g.input.setVirtual('fire', false); });
  at(5.4, g => {
    const stuck = g.projectiles.arrows.filter(a => a.state === 'stuck').length;
    c('arrow stuck in the world', stuck >= 1, g.projectiles.arrows.map(a => a.state));
    hide = false;
    dist = 3;
    g.input.setVirtual('weapon2', true);
  });
  at(5.5, g => g.input.setVirtual('weapon2', false));
  at(6.3, g => { c('thresher up', w().currentId === 'drum', w().currentId); t0 = g.time; g.input.setVirtual('fire', true); });
  at(8.9, g => {
    g.input.setVirtual('fire', false);
    const n = hits.filter(h => h.t >= t0 && h.w === 'drum').length;
    const d = sum(t0, g.time, 'drum');
    c('thresher hit hard up close', d > 250, { d: Math.round(d), pellets: n });
    c('thresher emptied + reloading', w().reloading || w().inv.drum.ammo < 8, { ammo: w().inv.drum.ammo, rel: w().reloading });
  });
  at(12.5, g => { c('thresher reloaded', w().inv.drum.ammo === 8 && w().inv.drum.reserve === 16, [w().inv.drum.ammo, w().inv.drum.reserve]); });
  at(13, g => { report.custom.hits = hits.map(h => `${h.w}:${Math.round(h.a)}${h.h ? 'H' : ''}@${h.t.toFixed(2)}`).slice(0, 40); });
}

export function drive(t, dt, game) {
  const p = game.player;
  if (!dummy) {
    dummy = game.bots.list[0] || null;
    if (dummy) { dummy.update = () => {}; dummy.maxHealth = 1e6; }
  }
  if (dummy && p.alive && dummy.alive) {
    dummy.health = 1e6;
    dummy.armor = 0;
    dummy.spawnProtectedUntil = 0;
    _f.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    if (hide) _v.copy(p.position).addScaledVector(_f, -6);   // behind the player: arrows go into whatever is ahead
    else _v.copy(p.position).addScaledVector(_f, dist);
    dummy.position.copy(_v);
    dummy.velocity.set(0, 0, 0);
    if (dummy._syncCapsule) dummy._syncCapsule();
    if (dummy.model) dummy.model.root.position.copy(_v);
    const eye = p.getEyePosition(new THREE.Vector3());
    const chest = dummy.getChestPosition(new THREE.Vector3());
    if (!hide) p.pitch = Math.atan2(chest.y - eye.y, Math.hypot(chest.x - eye.x, chest.z - eye.z));
    else p.pitch = -0.25;   // down at the floor ahead
  }
  for (const s of steps) if (!s.done && t >= s.t) { s.done = true; s.fn(game); }
}

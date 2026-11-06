// Scenario: Tempest ramp (60 / 105 / 180 dps), overheat after 3 s, lockout 2 s, vent on R, ramp reset on release,
// battery feed (no reload). A stationary bot "dummy" with huge health stands 8 m in front of the player.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=1&god=1&duration=14&pool=all&loadout=arc,rifle,pistol:arc&scenario=tools/out/wb/sc_tempest.js" --report
import * as THREE from 'three';

const hits = [];
const steps = [];
const at = (t, fn) => steps.push({ t, fn, done: false });
let dummy = null;
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

export function setup(game, report) {
  report.custom = { checks: {}, fails: [], dps: [] };
  const c = (name, ok, info) => { report.custom.checks[name] = !!ok; if (!ok) report.custom.fails.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
  game.events.on('damage', e => { if (e.attacker === game.player && e.target === dummy) hits.push({ t: game.time, a: e.amount }); });
  const w = () => game.weapons;
  const dmgIn = (a, b) => hits.filter(h => h.t >= a && h.t < b).reduce((s, h) => s + h.a, 0);
  let t0 = 0, t1 = 0;
  at(0.8, g => { c('tempest drawn', w().currentId === 'arc', w().currentId); c('cells 240', w().ammo + w().reserve === 240, [w().ammo, w().reserve]); });
  at(1.0, g => { t0 = g.time; g.input.setVirtual('fire', true); });
  at(4.6, g => {
    // ramp: per-window dps
    for (let k = 0; k < 10; k++) report.custom.dps.push(Math.round(dmgIn(t0 + k * 0.3, t0 + (k + 1) * 0.3) / 0.3));
    const d1 = dmgIn(t0 + 0.05, t0 + 0.55) / 0.5, d2 = dmgIn(t0 + 0.65, t0 + 1.15) / 0.5, d3 = dmgIn(t0 + 1.3, t0 + 2.8) / 1.5;
    c('stage 1 ~60 dps', Math.abs(d1 - 60) < 9, d1);
    c('stage 2 ~105 dps', Math.abs(d2 - 105.6) < 12, d2);
    c('stage 3 ~180 dps', Math.abs(d3 - 180) < 15, d3);
    c('overheated', w().overheated, { heat: w().heat });
    const last = hits.length ? hits[hits.length - 1].t - t0 : -1;
    c('overheat at ~3 s', last > 2.85 && last < 3.2, last);
    c('battery fed', w().ammo + w().reserve === 240 - 72 && w().reserve === 120, [w().ammo, w().reserve]);
    t1 = g.time;
  });
  at(5.6, g => { c('no damage while locked', dmgIn(t1, g.time) === 0, dmgIn(t1, g.time)); g.input.setVirtual('fire', false); });
  at(6.4, g => { c('lockout over', !w().overheated && w().heat < 0.01, { o: w().overheated, h: w().heat }); t0 = g.time; g.input.setVirtual('fire', true); });
  at(7.9, g => { g.input.setVirtual('fire', false); c('heat ~0.5', Math.abs(w().heat - 0.5) < 0.07, w().heat); });
  at(8.0, g => { g.input.setVirtual('reload', true); });
  at(8.05, g => { g.input.setVirtual('reload', false); c('venting', w().venting, w().heat); g.input.setVirtual('fire', true); t1 = g.time; });
  at(8.7, g => { c('no fire while venting', dmgIn(t1, g.time) === 0, dmgIn(t1, g.time)); });
  at(9.1, g => {
    c('vent done', !w().venting && w().heat < 0.2, { v: w().venting, h: w().heat });
    g.input.setVirtual('fire', false);
  });
  // ramp reset on release: fire 1.4 s (stage 3), release 0.3 s, fire again -> stage 1 damage first
  at(9.4, g => { g.input.setVirtual('fire', true); });
  at(10.9, g => { g.input.setVirtual('fire', false); });
  at(11.25, g => { t0 = g.time; g.input.setVirtual('fire', true); });
  at(11.7, g => {
    const d = dmgIn(t0 + 0.05, t0 + 0.4) / 0.35;
    c('ramp reset after release', Math.abs(d - 60) < 12, d);
    g.input.setVirtual('fire', false);
    report.custom.heatEnd = +w().heat.toFixed(2);
  });
}

export function drive(t, dt, game) {
  const p = game.player;
  if (!dummy) {
    dummy = game.bots.list[0] || null;
    if (dummy) {
      dummy.update = () => {};   // stand still, never shoot back
      dummy.maxHealth = 1e6;
    }
  }
  if (dummy && p.alive) {
    dummy.health = 1e6;
    dummy.armor = 0;
    dummy.spawnProtectedUntil = 0;
    if (!dummy.alive) return;
    // keep the dummy 8 m in front of the player (no falloff) and aim at its chest
    _f.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    _v.copy(p.position).addScaledVector(_f, 8);
    dummy.position.copy(_v);
    dummy.velocity.set(0, 0, 0);
    if (dummy._syncCapsule) dummy._syncCapsule();
    if (dummy.model) dummy.model.root.position.copy(_v);
    const eye = p.getEyePosition(new THREE.Vector3());
    const chest = dummy.getChestPosition(new THREE.Vector3());
    p.pitch = Math.atan2(chest.y - eye.y, Math.hypot(chest.x - eye.x, chest.z - eye.z));
  }
  for (const s of steps) if (!s.done && t >= s.t) { s.done = true; s.fn(game); }
}

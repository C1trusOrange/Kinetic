// Scenario: number keys select by inventory position; P-9 Hornet bursts only while aiming down sights.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=0&god=1&duration=11&pool=all&loadout=glock,rifle,pistol:rifle&scenario=tools/out/wb/sc_keys_burst.js" --report
const shots = [];
let started = false;
const steps = [];
const at = (t, fn) => steps.push({ t, fn, done: false });
const tap = (g, action, hold = 0.04) => { g.input.setVirtual(action, true); setTimeout(() => g.input.setVirtual(action, false), hold * 1000); };
const count = (from, to, weapon) => shots.filter(s => s.t >= from && s.t < to && (!weapon || s.weapon === weapon)).length;

export function setup(game, report) {
  report.custom = { checks: {}, fails: [] };
  game.events.on('weapon:fire', e => { if (e.shooter === game.player) shots.push({ t: game.time, weapon: e.weapon }); });
  const c = (name, ok, info) => { report.custom.checks[name] = !!ok; if (!ok) report.custom.fails.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); };
  const w = () => game.weapons;
  let t0 = 0;
  at(0.6, g => { t0 = g.time; c('spawn order', JSON.stringify(w().owned) === '["glock","rifle","pistol"]', w().owned); c('spawn primary', w().currentId === 'rifle', w().currentId); tap(g, 'weapon1'); });
  at(1.5, g => { c('key 1 = glock', w().currentId === 'glock', w().currentId); tap(g, 'weapon3'); });
  at(2.4, g => { c('key 3 = viper', w().currentId === 'pistol', w().currentId); w().giveWeapon('smg'); });
  at(3.3, g => { c('pickup appended', JSON.stringify(w().owned) === '["glock","rifle","pistol","smg"]' && w().currentId === 'smg', { owned: w().owned, cur: w().currentId }); tap(g, 'weapon1'); });
  at(4.2, g => { c('back to glock', w().currentId === 'glock', w().currentId); t0 = g.time; tap(g, 'fire'); });
  at(4.8, g => { c('hip = 1 shot', count(t0, g.time, 'glock') === 1, count(t0, g.time, 'glock')); g.input.setVirtual('ads', true); });
  at(5.4, g => { c('ads in', w().adsAmount >= 0.6, w().adsAmount); t0 = g.time; tap(g, 'fire'); });
  at(6.0, g => {
    const list = shots.filter(s => s.t >= t0 && s.weapon === 'glock');
    c('ads = 3-round burst', list.length === 3, list.length);
    if (list.length === 3) c('burst cadence', Math.abs(list[2].t - list[0].t - 0.1) < 0.05, list.map(s => +(s.t - t0).toFixed(3)));
    t0 = g.time; tap(g, 'fire');
  });
  at(6.7, g => {
    c('second burst', count(t0, g.time, 'glock') === 3, count(t0, g.time, 'glock'));
    c('glock mag 18 - 7', w().inv.glock.ammo === 18 - 7, w().inv.glock.ammo);
    g.input.setVirtual('ads', false);
    tap(g, 'weapon3');
  });
  at(7.6, g => { c('viper up', w().currentId === 'pistol', w().currentId); t0 = g.time; tap(g, 'fire'); });
  at(8.15, g => tap(g, 'fire'));
  at(8.7, g => tap(g, 'fire'));
  at(9.3, g => {
    c('viper 3 shots', count(t0, g.time, 'pistol') === 3, count(t0, g.time, 'pistol'));
    c('viper mag 7 - 3', w().inv.pistol.ammo === 4, w().inv.pistol.ammo);
    c('viper finite reserve', w().inv.pistol.reserve === 28, w().inv.pistol.reserve);
    report.custom.shots = shots.map(s => s.weapon + '@' + s.t.toFixed(2));
  });
  started = true;
}

export function drive(t, dt, game) {
  if (!started) return;
  for (const s of steps) if (!s.done && t >= s.t) { s.done = true; s.fn(game); }
}

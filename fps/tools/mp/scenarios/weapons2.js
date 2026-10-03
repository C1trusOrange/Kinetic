// New-weapons suite (host + 1 client, no bots) on the Proving Grounds deck, 12 m apart:
//   A 3..9 s   the client looses Kestrel arrows at the host (host-flown, predicted on the client)
//   B 9..14 s  the client holds the Tempest on the host (claims at every ramp stage, heat)
//   C 14..18 s the client fires P-9 Hornet bursts at the host (ADS)
//   D 18..22 s the client fires the Thresher at the host
//   E 22..28 s the host looses arrows at the client (replicated arrows on the client)
//   F 28..33 s the client closes in with the Ion Blade: a lunge (100) from 4 m, then swings (claims incl. knockback)
// Each page logs damage taken by weapon; NetArsenal stats count arrow actions / replicated projectiles.
import { aimAt, hold, otherHuman, place, releaseAll, role } from '../lib.js';

const SPOT = { host: [[-6, 4.6, 0], -Math.PI / 2], client: [[6, 4.6, 0], Math.PI / 2] };
const log = { taken: {}, maxTick: {}, deaths: 0 };
let place_ = true, hooked = false, given = false, lastPhase = null;

function phase(t) {
  return t >= 3 && t < 9 ? 'A' : t >= 9 && t < 14 ? 'B' : t >= 14 && t < 18 ? 'C' : t >= 18 && t < 22 ? 'D' : t >= 22 && t < 28 ? 'E'
    : t >= 28 && t < 33 ? 'F' : null;
}
const WEAPON_OF = { A: 'bow', B: 'arc', C: 'glock', D: 'drum', E: 'bow', F: 'sword' };
const SPOT_F = [[-2.2, 4.6, 0], Math.PI / 2];   // the client, 3.8 m from the host: a lunge closes the rest

export function setup(game) {
  if (hooked) return;
  hooked = true;
  const ev = game.events;
  ev.on('spawn', e => {
    if (!e || !e.entity) return;
    if (e.entity === game.player) { place_ = true; given = false; }
    if (role(game) === 'host' && e.entity.isHuman) e.entity.maxHealth = e.entity.health = 5000;
  });
  ev.on('damage', e => {
    if (!e || e.target !== game.player || !e.attacker || e.attacker === game.player) return;
    log.taken[e.weapon] = (log.taken[e.weapon] || 0) + 1;
    log.maxTick[e.weapon] = Math.max(log.maxTick[e.weapon] || 0, Math.round(e.amount * 10) / 10);
  });
  ev.on('death', e => { if (e && e.victim === game.player) log.deaths++; });
  if (role(game) === 'host') for (const e of game.entities) if (e.isHuman) e.maxHealth = e.health = 5000;
}

export function drive(t, dt, game, report) {
  const me = game.player;
  const mine = role(game) === 'host' ? 'host' : 'client';
  releaseAll(game);
  if (!me.alive) return;
  const ph0 = phase(t);
  if (ph0 !== lastPhase) { lastPhase = ph0; place_ = true; }
  if (place_ && t > 0.1) {
    place_ = false;
    const spot = ph0 === 'F' && mine === 'client' ? SPOT_F : SPOT[mine];
    place(game, spot[0], spot[1]);
  }
  const w = game.weapons;
  if (!given) {
    given = true;
    for (const id of ['bow', 'arc', 'glock', 'drum', 'sword']) w.giveWeapon(id);
  }
  const ph = phase(t);
  const foe = otherHuman(game);
  report.custom = { ...(report.custom || {}), weapons2: log };
  if (!ph || !foe || !foe.alive) return;
  const shooter = ph === 'E' ? 'host' : 'client';
  if (mine !== shooter) return;
  aimAt(game, foe, ph === 'A' || ph === 'E' ? 'head' : 'chest');
  const want = WEAPON_OF[ph];
  if (w.currentId !== want) { w._requestSwitch(want); return; }
  if (ph === 'A' || ph === 'E') {
    me.pitch += 0.012;                                    // hold over a little for the drop at 12 m
    hold(game, 'fire', (t % 1.5) < 1.0);                  // draw ~1 s, release, nock
  } else if (ph === 'B') {
    hold(game, 'fire', true);                             // ramps to the top stage, overheats after 3 s
  } else if (ph === 'C') {
    hold(game, 'ads', true);
    hold(game, 'fire', (t % 0.6) < 0.05);
  } else if (ph === 'D') {
    hold(game, 'fire', true);
  } else if (ph === 'F') {
    hold(game, 'fire', (t % 0.7) < 0.05);                 // lunge first (out of reach), then swings in reach
  }
}

export function finish(game, report) {
  report.custom = { ...(report.custom || {}), weapons2: log };
}

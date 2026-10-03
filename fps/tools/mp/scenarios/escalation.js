// Escalation online (host + 1 client, no bots, ?mode=escalation): once the match is live the host stages a kill every
// time it is alive and 1 s has passed: the client's fighter kills the host's (combat.applyDamage on the host, as a
// claim would). With two kills per weapon the client must climb one tier per two kills; the client logs the
// esc:kill / esc:tier events it gets for itself, its own tier / kills on it and what its ladder HUD shows.
// tools/mp/checks/escalation.py checks the climb on both machines.
import { role } from '../lib.js';

const log = { staged: 0, events: [], hostView: null, own: null, hud: null, weapon: null };
let hooked = false, nextKill = 0;

function hook(game) {
  if (hooked) return;
  hooked = true;
  game.events.on('esc:kill', e => { if (e.entity === game.player) log.events.push(['kill', e.tier, e.kills, e.need]); });
  game.events.on('esc:tier', e => { if (e.entity === game.player) log.events.push(['tier', e.tier, e.delta]); });
}

export function setup(game, report) {
  hook(game);
  report.custom = { ...(report.custom || {}), esc: log };
}

export function drive(t, dt, game, report) {
  const m = game.match;
  const stopAt = parseFloat(game.params.get('duration') || '20') - 2.5;   // the last kills must reach the client in time
  if (role(game) === 'host' && m && m.phase !== 'countdown' && !m.over && t < stopAt) {
    const p = game.player;
    const rp = game.entities.find(e => e.isHuman && e !== p);
    if (rp && rp.alive && p.alive && performance.now() >= nextKill) {
      nextKill = performance.now() + 1000;
      p.spawnProtectedUntil = 0;
      p.armor = 0;
      if (game.combat.applyDamage(p, { amount: 1000, attacker: rp, weapon: 'pistol' }) > 0) log.staged++;
    }
    if (rp) log.hostView = [rp.tier | 0, rp.tierKills | 0];
  }
  const p = game.player;
  log.own = [p.tier | 0, p.tierKills | 0];
  const hud = game.hud && game.hud.modeHud;
  if (hud && hud._chips) {
    const cur = hud._chips.findIndex(c => c.classList.contains('cur'));
    const pips = cur >= 0 ? hud._chips[cur].querySelectorAll('.lc-k i.on').length : -1;
    log.hud = [cur, pips];
  }
  log.weapon = game.weapons.currentId;
  report.custom = { ...(report.custom || {}), esc: log };
}

export function finish(game, report) {
  log.ladder = game.match && game.match.ladder;
  report.custom = { ...(report.custom || {}), esc: log };
}

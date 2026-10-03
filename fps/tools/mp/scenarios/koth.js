// King of the Hill + host-assigned teams (host + 1 client; host page ?mode=koth&players=99, so the scenario starts it):
//   lobby  the host puts itself and the client on Blue (net.assignTeam; the automatic balance would split them),
//          then starts; both pages log the teams the lobby showed.
//   match  every 0.25 s both pages log the hill they show: phase, zone index, owner, seconds left, whether the world
//          zone and the HUD widget / marker are up; the client counts the hill:* events it got from the host.
// tools/mp/checks/koth.py compares the client's hill with the host's at the same host time.
import { hostNow, role } from '../lib.js';

const log = { lobby: null, teams: null, samples: [], events: {}, assignedAt: 0 };
let startAt = 0, hooked = false, next = 0;

function hook(game) {
  if (hooked) return;
  hooked = true;
  for (const ev of ['hill:move', 'hill:relocate', 'hill:preview', 'hill:capture', 'hill:contested', 'hill:score']) {
    game.events.on(ev, () => { log.events[ev] = (log.events[ev] || 0) + 1; });
  }
  game.events.on('match:start', () => {
    log.teams = game.entities.filter(e => e.isHuman || e === game.player).map(e => [e.name, e.team | 0]);
  });
}

export function setup(game, report) {
  hook(game);
  report.custom = { ...(report.custom || {}), koth: log };
}

export function frame(game, report) {
  hook(game);
  const net = game.net, host = role(game) === 'host';
  const room = net.room;
  if (net.phase === 'lobby' && room && (room.players || []).length >= 2) {
    if (host && !log.assignedAt) {
      for (const p of room.players) net.assignTeam(p.peer, 1);
      log.assignedAt = performance.now();
      startAt = performance.now() + 1500;
    }
    if (room.players.every(p => p.assigned)) log.lobby = room.players.map(p => [p.name, p.team | 0, !!p.assigned]);
    if (host && startAt && performance.now() >= startAt) { startAt = 0; net.start(); }
  }
  const m = game.match, k = m && m.koth;
  if (k && performance.now() >= next) {
    next = performance.now() + 250;
    const hud = game.hud && game.hud.modeHud;
    const zones = game.modes.koth.zones;
    log.samples.push([
      Math.round(hostNow(game)), k.phase, k.index, k.owner | 0, Math.round(k.left * 10) / 10,
      zones.group.visible && !!zones.state.active ? 1 : 0,
      hud && hud.hill.classList.contains('on') ? 1 : 0,
      hud && hud.mark.classList.contains('on') ? 1 : 0,
    ]);
  }
  report.custom = { ...(report.custom || {}), koth: log };
}

export function drive() {}

export function finish(game, report) {
  report.custom = { ...(report.custom || {}), koth: log };
}

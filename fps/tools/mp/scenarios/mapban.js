// Map ban vote suite (host + 2 clients, host page ?mapvote=ban): the host's START opens the vote.
//   Round 1: nobody bans; the host calls the vote off after 1 s: everyone is back in the lobby; the host starts again.
//   Round 2: the host and C1 ban Foundry; C2 bans Ruins first, then changes its mind to Skyline. Everyone has voted,
//   so the vote closes early; Foundry (2 bans) and Skyline (1) are out, Ruins (taken back) is not, and every page
//   loads the same map, drawn from the rest.
// Each page logs the votes it saw (net.vote), its phases and the map its match started on.
import { hostNow, role } from '../lib.js';

const log = { votes: 0, pool: null, openedAt: 0, bans: [], result: null, closedAfter: null, phases: [], cancelled: false };
let switchAt = 0, lastPhase = '', voteSeenAt = 0, restartAt = 0;

export function setup(game, report) {
  report.custom = { ...(report.custom || {}), mapban: log };
}

// runs every frame in every state (lobby, vote, loading, match)
export function frame(game, report) {
  const net = game.net, host = role(game) === 'host';
  if (net.phase !== lastPhase) {
    lastPhase = net.phase;
    log.phases.push(net.phase);
    if (net.phase === 'vote') { log.votes++; voteSeenAt = performance.now(); }
  }
  const v = net.vote;
  if (net.phase === 'vote' && v && !v.result) {
    if (log.votes === 1) {
      // round 1: the host calls it off
      if (host && !log.cancelled && performance.now() - voteSeenAt > 1000) {
        log.cancelled = true;
        net.cancelVote();
        restartAt = performance.now() + 800;
      }
    } else {
      if (!log.pool) {
        log.pool = v.pool.slice();
        log.openedAt = hostNow(game);
      }
      const name = game.params.get('name') || (host ? 'Host' : 'Player');
      if (!log.bans.length) {
        const first = name === 'C2' ? 'ruins' : 'foundry';
        net.ban(first);
        log.bans.push(first);
        switchAt = performance.now() + 700;
      } else if (name === 'C2' && log.bans.length === 1 && performance.now() >= switchAt) {
        net.ban('skyline');
        log.bans.push('skyline');
      }
    }
  }
  if (host && log.cancelled && restartAt && net.phase === 'lobby' && performance.now() >= restartAt) {
    restartAt = 0;
    net.start();
  }
  if (v && v.result && !log.result) {
    log.result = { banned: v.result.banned.slice(), map: v.result.map, tally: { ...v.result.tally } };
    log.closedAfter = Math.round(hostNow(game) - log.openedAt);
  }
  report.custom = { ...(report.custom || {}), mapban: log };
}

export function drive() {}

export function finish(game, report) {
  log.matchMap = game.world && game.world.mapId;
  report.custom = { ...(report.custom || {}), mapban: log };
}

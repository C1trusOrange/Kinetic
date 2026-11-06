// UI look of the map vote: host bans Foundry at once, C1 bans Stratos after 2 s, C2 never votes (the vote runs its
// full time). Screenshots: the vote screen mid-vote and the result reveal.
import { role } from '../../mp/lib.js';

let done = false, t0 = 0;
export function frame(game) {
  const net = game.net, v = net.vote;
  if (net.phase !== 'vote' || !v || v.result) return;
  if (!t0) t0 = performance.now();
  const name = game.params.get('name') || (role(game) === 'host' ? 'Host' : '');
  if (done) return;
  if (role(game) === 'host') { net.ban('foundry'); done = true; }
  else if (name === 'C1' && performance.now() - t0 > 2000) { net.ban('stratos'); done = true; }
}
export function drive() {}

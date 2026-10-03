/**
 * Map ban vote (multiplayer). The room rule `cfg.mapVote === 'ban'` turns the host's START into a vote; offline
 * matches, rematches and a host alone in the room never vote. Every human bans one map at the same time and may
 * change it until the timer runs out (it closes early once everyone has banned); bots don't vote and a player who
 * doesn't vote bans nothing. Then the two most-banned maps are out (ties broken at random; a map nobody banned is
 * never out) and the next map is drawn at random from the rest. The vote is blind: until the result, everyone sees
 * who has banned, not what.
 *
 * The host decides everything (NetHost.vote = HostVote); clients send their ban and show what the host sends.
 * JSON messages: client -> host `ban {m}` (map id, '' takes the ban back);
 * host -> clients `vote {pool, until, voted, n}` (state: host-clock deadline, peers who have banned, voters) and
 * `vres {banned, map, tally}` (the result, shown for REVEAL_MS, then the usual `load` on the drawn map).
 * Every machine mirrors the vote into `net.vote` = {pool, until, voted, n, mine, result} and emits `net:vote`.
 */
import { MAPS } from '../world/maps/index.js';

export const VOTE_MS = 20000;    // how long a vote stays open
export const EARLY_MS = 1500;    // everyone has banned: the vote closes this long after the last change
export const REVEAL_MS = 3500;   // the result stays on screen this long before the map loads
export const MAX_BANS = 2;       // maps taken out per vote

/** Map ids a vote is about: every map except the training arena. */
export function votePool(maps = MAPS) {
  return maps.filter(m => m && m.id && m.id !== 'sandbox').map(m => m.id);
}

/**
 * Tally the bans (one map id per voter; ids outside the pool are ignored), take out up to MAX_BANS maps that were
 * banned at least once (most bans first, ties in random order) and draw the next map from the rest.
 * @param {string[]} pool
 * @param {Iterable<string>} bans
 * @param {() => number} [rnd] uniform [0, 1)
 * @returns {{banned: string[], map: string, tally: Object<string, number>}}
 */
export function resolveVote(pool, bans, rnd = Math.random) {
  const tally = {};
  for (const id of pool) tally[id] = 0;
  for (const id of bans) if (Object.prototype.hasOwnProperty.call(tally, id)) tally[id]++;
  const order = pool.map(id => ({ id, n: tally[id], r: rnd() })).sort((a, b) => b.n - a.n || a.r - b.r);
  const banned = order.filter(o => o.n > 0).slice(0, Math.min(MAX_BANS, Math.max(0, pool.length - 1))).map(o => o.id);
  const left = pool.filter(id => !banned.includes(id));
  const map = left.length ? left[Math.min(left.length - 1, Math.floor(rnd() * left.length))] : (pool[0] || '');
  return { banned, map, tally };
}

/** Host side of the vote (NetHost.vote). Peer 0 is the host itself. */
export class HostVote {
  /** @param {import('./NetHost.js').NetHost} host */
  constructor(host) {
    this.host = host;
    this.net = host.net;
    /** {pool, bans: Map(peer -> map id), until, closeAt, result, revealUntil, dirty, sentAt, n} | null */
    this.s = null;
  }

  get active() { return !!this.s; }

  /** Who votes right now: the host and every connected client in the room. */
  voters() {
    const list = [0];
    for (const r of this.host.peers.values()) if (r.helloed && r.connected) list.push(r.peer);
    return list;
  }

  /** START with the ban vote: open it. @returns {boolean} false = nobody to vote with (start right away) */
  open() {
    const net = this.net;
    const pool = votePool();
    if (this.voters().length < 2 || pool.length < 2) return false;
    this.s = {
      pool, bans: new Map(), until: net.clock.hostNowMs() + VOTE_MS, closeAt: Infinity, result: null, revealUntil: 0,
      dirty: false, sentAt: 0, n: this.voters().length,
    };
    net._setPhase('vote');
    this.host.broadcastLobby();
    this._send('all');
    this._mirror();
    return true;
  }

  /** A ban (or '' to take it back) from a voter. */
  ban(peer, id) {
    const s = this.s;
    if (!s || s.result) return;
    id = typeof id === 'string' ? id : '';
    if (id && !s.pool.includes(id)) return;
    if (id) s.bans.set(peer, id);
    else s.bans.delete(peer);
    s.dirty = true;
    this._mirror();
  }

  /** Host: close the vote now. */
  closeNow() {
    if (this.s && !this.s.result) this._resolve();
  }

  /** Back to the lobby without a result (host cancel, everyone back to the lobby, the session ends). */
  cancel() {
    if (!this.s) return;
    this.s = null;
    this._mirror();
    if (this.net.phase === 'vote') {
      this.net._setPhase('lobby');
      this.host.broadcastLobby();
    }
  }

  /** Every host frame: deadlines, the debounced state broadcast, the reveal -> start. */
  update() {
    const s = this.s;
    if (!s) return;
    const net = this.net, now = net.clock.hostNowMs();
    if (s.result) {
      if (now >= s.revealUntil) {
        this.s = null;
        this._mirror();
        this.host.start();
      }
      return;
    }
    const voters = this.voters();
    if (voters.length !== s.n) { s.n = voters.length; s.dirty = true; this._mirror(); }
    if (voters.length < 2) { this.cancel(); return; }   // everyone else left: back to the lobby
    const all = voters.every(p => s.bans.has(p));
    if (!all) s.closeAt = Infinity;
    else if (s.closeAt === Infinity || s.dirty) s.closeAt = now + EARLY_MS;
    if (now >= s.until || now >= s.closeAt) { this._resolve(); return; }
    if (s.dirty && performance.now() - s.sentAt >= 100) this._send('all');
  }

  /** A player joined during the vote: the state (and the result, if there is one) for them alone. */
  sendTo(peer) {
    const s = this.s;
    if (!s) return;
    this._send(peer, false);
    if (s.result) this.net.send({ k: 'vres', ...s.result }, peer);
  }

  _resolve() {
    const s = this.s, net = this.net;
    if (s.dirty) this._send('all');
    const voters = new Set(this.voters());
    const bans = [...s.bans].filter(([peer]) => voters.has(peer)).map(([, id]) => id);
    s.result = resolveVote(s.pool, bans);
    s.revealUntil = net.clock.hostNowMs() + REVEAL_MS;
    net.room.cfg = { ...net.room.cfg, mapId: s.result.map };
    net.send({ k: 'vres', ...s.result }, 'all');
    this.host.broadcastLobby();
    this._mirror();
  }

  _send(to, clean = true) {
    const s = this.s;
    if (clean) { s.dirty = false; s.sentAt = performance.now(); }
    this.net.send({ k: 'vote', pool: s.pool, until: Math.round(s.until), voted: [...s.bans.keys()], n: s.n }, to);
  }

  /** net.vote (the same shape the clients build from the messages) + 'net:vote'. */
  _mirror() {
    const s = this.s, net = this.net;
    net.vote = s ? { pool: s.pool, until: s.until, voted: [...s.bans.keys()], n: s.n, mine: s.bans.get(0) || '', result: s.result } : null;
    net.game.events.emit('net:vote', { vote: net.vote });
  }
}

/** Client side: apply the host's `vote` / `vres` messages to net.vote. */
export function applyVoteState(net, m) {
  if (!m || !Array.isArray(m.pool)) return false;
  const prev = net.vote;
  const fresh = !prev || !!prev.result;   // a new vote (the previous one ended)
  net.vote = {
    pool: m.pool.map(String), until: Number(m.until) || 0, voted: Array.isArray(m.voted) ? m.voted.map(v => v | 0) : [],
    n: m.n | 0, mine: fresh ? '' : prev.mine, result: fresh ? null : prev.result,
  };
  return true;
}

export function applyVoteResult(net, m) {
  if (!net.vote || !m || !Array.isArray(m.banned)) return false;
  const tally = {};
  if (m.tally && typeof m.tally === 'object') for (const id of net.vote.pool) tally[id] = m.tally[id] | 0;
  net.vote = { ...net.vote, result: { banned: m.banned.map(String), map: String(m.map || ''), tally } };
  return true;
}

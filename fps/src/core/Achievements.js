// Achievements and stats (docs/STEAM.md): turns game events into the INT stats and unlocks of AchievementDefs.js,
// for the local player only, on every machine (offline, online host, online client: a client's 'death' events are
// the host's, replayed by net/NetEvents.js; results come with 'match:end').
//
// Backend: Steam (window.kineticDesktop.steam, desktop/steam.js) when the desktop app is connected, always mirrored
// in localStorage, which keeps progress without Steam (browser build, Steam not running) and across a quit
// mid-match. When Steam connects the two merge (counts: the larger value, bit masks: OR, unlocks: the union), so
// nothing earned while Steam was away is lost. Unlocks go to Steam right away (the main process stores them, which
// shows Steam's toast); stats at match end. On App 480 (before launch) Steam defines none of these ids: they stay
// local, and Steam answers them as missing.
//
// The training map counts for nothing (bots there are targets), except Redline (pure movement).
// Emits 'achievement' {id, def} on every new unlock.

import { WEAPON_IDS } from './constants.js';
import { ACHIEVEMENTS, STATS, ARENAS, WIN_MODES, REDLINE_SPEED, LONG_SHOT_M } from './AchievementDefs.js';

const STORE_KEY = 'kinetic.achievements';
const SAVE_MS = 3000;          // the local copy is written at most this often (and at match end / on unlock)
const MULTI_WINDOW = 4.2;      // s between chained kills, the same as the HUD's multi-kill announcement (ui/HUD.js)
const TRAINING_MAP = 'sandbox';
const WIN_ACH = { ffa: 'WIN_FFA', tdm: 'WIN_TDM', escalation: 'WIN_ESCALATION', koth: 'WIN_KOTH' };
const ACH_BY_ID = new Map(ACHIEVEMENTS.map(a => [a.id, a]));
const fullMask = n => (2 ** n) - 1;

export class Achievements {
  constructor(game) {
    this.game = game;
    /** stat id -> value */
    this.stats = {};
    for (const s of STATS) this.stats[s.id] = 0;
    /** Ids of unlocked achievements. */
    this.unlocked = new Set();
    /** 'local' | 'steam' */
    this.backend = 'local';
    /** Resolves once the Steam merge is done (or Steam is not there). */
    this.ready = null;

    this._steam = null;              // kineticDesktop.steam once connected
    this._steamStats = new Set();    // stats Steam defines for this App ID
    this._pending = new Set();       // unlocks not sent to Steam yet
    this._statsDirty = false;        // stats changed since the last send to Steam
    this._missingLogged = false;
    this._saveAt = 0;
    this._m = null;                  // the current match: {firstKill, streak, multi, lastKillAt, redline}

    this._load();
    const ev = game.events;
    ev.on('match:start', () => this._onMatchStart());
    ev.on('death', e => this._onDeath(e));
    ev.on('match:end', m => this._onMatchEnd(m));
    this.ready = this._connect();
  }

  /** Every achievement with its state; `progress` = the stat value toward `goal` (stat achievements only). */
  list() {
    return ACHIEVEMENTS.map(a => ({
      ...a, unlocked: this.unlocked.has(a.id), progress: a.stat ? Math.min(this.stats[a.stat] | 0, a.goal) : null,
    }));
  }

  /** Per frame while a match runs (Game): Redline, and the throttled local save. */
  update() {
    const g = this.game, m = this._m, p = g.player;
    if (m && !m.redline && g.match && !g.match.over && p && p.alive && (p.speed || 0) >= REDLINE_SPEED) {
      m.redline = true;
      this._unlock('REDLINE');
    }
    if (this._saveAt && performance.now() >= this._saveAt) this._save();
  }

  // ------------------------------------------------------------------------------------------------ game events

  _onMatchStart() {
    const g = this.game;
    // a late joiner may arrive after the first kill
    this._m = { firstKill: g.entities.some(e => (e.kills | 0) > 0), streak: 0, multi: 0, lastKillAt: -Infinity, redline: false };
  }

  _counts(match) {
    return !!match && !this.game.spectate && match.mapId !== TRAINING_MAP;
  }

  _onDeath(e) {
    const g = this.game, m = this._m, p = g.player;
    if (!m || !e || !e.victim || !this._counts(g.match)) return;
    const { victim, attacker } = e;
    const kill = !!attacker && attacker !== victim;
    if (victim === p) {
      this._add('deaths', 1);
      m.streak = 0;
      m.multi = 0;
    }
    if (kill && attacker === p) this._onKill(e);
    if (kill) m.firstKill = true;
  }

  _onKill(e) {
    const g = this.game, m = this._m, p = g.player;
    this._add('kills', 1);
    if (!m.firstKill) this._unlock('FIRST_BLOOD');
    m.streak++;
    m.multi = g.time - m.lastKillAt <= MULTI_WINDOW ? m.multi + 1 : 1;
    m.lastKillAt = g.time;
    if (m.multi >= 3) this._unlock('MULTI_KILL');
    if (m.streak >= 5) this._unlock('KILLING_SPREE');
    if (m.streak >= 12) this._unlock('UNSTOPPABLE');
    if (e.headshot) {
      this._add('headshots', 1);
      const vp = e.victim.position;
      if (vp && p.position && p.position.distanceTo(vp) >= LONG_SHOT_M) this._unlock('LONG_SHOT');
    }
    const wi = WEAPON_IDS.indexOf(e.weapon);
    if (wi >= 0) this._setBit('weapon_kills_mask', wi);
    if (e.weapon === 'sword') this._add('blade_kills', 1);
    if (!p.onGround) this._add('air_kills', 1);
    if (p.isGrappling) this._unlock('REEL_THEM_IN');
  }

  _onMatchEnd(match) {
    const g = this.game;
    const m = this._m;
    this._m = null;
    const me = match && Array.isArray(match.results) ? match.results.find(r => r.isLocal) : null;
    // a finished match against somebody (bots or players)
    if (m && me && this._counts(match) && match.results.length >= 2) {
      const online = !!match.online;
      this._add('matches', 1);
      if (online) this._add('online_matches', 1);
      const ai = ARENAS.indexOf(match.mapId);
      if (ai >= 0) this._setBit('maps_played_mask', ai);
      if (match.playerWon) {
        this._add('wins', 1);
        const mi = WIN_MODES.indexOf(match.mode);
        if (mi >= 0) this._setBit('modes_won_mask', mi);
        if (WIN_ACH[match.mode]) this._unlock(WIN_ACH[match.mode]);
        if (online) {
          this._add('online_wins', 1);
          this._unlock('ONLINE_WIN');
        }
        if ((me.deaths | 0) === 0 && (me.kills | 0) >= 10) this._unlock('FLAWLESS');
        if (!online && match.mode === 'ffa' && match.difficulty === 'insane' && (match.botCount | 0) >= 3) this._unlock('INSANE');
      }
      if (online && g.net && g.net.role === 'host' && match.results.filter(r => r.isHuman).length >= 4) this._unlock('OPEN_HOUSE');
    }
    this._save();
    this._flush();
  }

  // ------------------------------------------------------------------------------------------------ stats / unlocks

  _add(id, n) {
    this.stats[id] = (this.stats[id] | 0) + n;
    this._statChanged(id);
  }

  _setBit(id, bit) {
    const v = this.stats[id] | 0;
    const next = v | (1 << bit);
    if (next === v) return;
    this.stats[id] = next;
    this._statChanged(id);
  }

  _statChanged(id) {
    this._statsDirty = true;
    if (!this._saveAt) this._saveAt = performance.now() + SAVE_MS;
    this._checkGoals(id);
  }

  /** Unlocks earned by stat values (`id` = only the achievements of that stat). */
  _checkGoals(id) {
    for (const a of ACHIEVEMENTS) {
      if (a.stat && (!id || a.stat === id) && (this.stats[a.stat] | 0) >= a.goal) this._unlock(a.id);
    }
    const all = (s, n) => (this.stats[s] & fullMask(n)) === fullMask(n);
    if ((!id || id === 'weapon_kills_mask') && all('weapon_kills_mask', WEAPON_IDS.length)) this._unlock('FULL_ARSENAL');
    if ((!id || id === 'maps_played_mask') && all('maps_played_mask', ARENAS.length)) this._unlock('TOURIST');
  }

  _unlock(id) {
    if (this.unlocked.has(id) || !ACH_BY_ID.has(id)) return;
    this.unlocked.add(id);
    this._pending.add(id);
    this.game.events.emit('achievement', { id, def: ACH_BY_ID.get(id) });
    this._save();
    this._flush();
  }

  // ------------------------------------------------------------------------------------------------ backends

  _load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || raw.v !== 1) return;
      for (const s of STATS) {
        const v = raw.stats && raw.stats[s.id];
        if (Number.isInteger(v) && v >= 0) this.stats[s.id] = v;
      }
      if (Array.isArray(raw.unlocked)) for (const id of raw.unlocked) if (ACH_BY_ID.has(id)) this.unlocked.add(id);
    } catch { /* storage unavailable or unreadable: start empty */ }
  }

  _save() {
    this._saveAt = 0;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, stats: this.stats, unlocked: [...this.unlocked] }));
    } catch { /* storage unavailable */ }
  }

  async _connect() {
    const api = typeof window !== 'undefined' && window.kineticDesktop ? window.kineticDesktop.steam : null;
    if (!api) return;
    try {
      const st = await api.status();
      if (!st.available) return;
      const [values, states] = await Promise.all([api.stats(STATS.map(s => s.id)), api.achievements(ACHIEVEMENTS.map(a => a.id))]);
      for (const s of STATS) {
        const v = values[s.id];
        if (!Number.isInteger(v)) continue;
        this._steamStats.add(s.id);
        this.stats[s.id] = s.mask ? (this.stats[s.id] | v) : Math.max(this.stats[s.id] | 0, v);
      }
      for (const a of ACHIEVEMENTS) {
        if (states[a.id] === true) this.unlocked.add(a.id);
        else if (states[a.id] === false && this.unlocked.has(a.id)) this._pending.add(a.id);   // earned while Steam was away
      }
      this._steam = api;
      this.backend = 'steam';
      this._statsDirty = this._steamStats.size > 0;
      this._checkGoals(null);
      this._save();
      await this._flush();
    } catch (err) {
      console.warn('[achievements] Steam is not available:', (err && err.message) || err);
    }
  }

  /** Send pending unlocks and (when changed) the stats Steam defines. */
  async _flush() {
    const api = this._steam;
    if (!api || (!this._pending.size && !this._statsDirty)) return;
    const unlock = [...this._pending];
    const stats = {};
    if (this._statsDirty) for (const id of this._steamStats) stats[id] = this.stats[id] | 0;
    this._statsDirty = false;
    try {
      const r = await api.progress({ unlock, stats });
      for (const id of unlock) this._pending.delete(id);   // sent, or not defined for this App ID (480)
      if (r.missing.length && !this._missingLogged) {
        this._missingLogged = true;
        console.info(`[achievements] not defined for this Steam App ID (kept locally): ${r.missing.join(', ')}`);
      }
    } catch (err) {
      if (Object.keys(stats).length) this._statsDirty = true;   // try again with the next change
      console.warn('[achievements] Steam did not take the update:', (err && err.message) || err);
    }
  }
}

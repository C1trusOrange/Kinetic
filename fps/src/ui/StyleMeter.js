// The style meter: how well the local player is fighting, as a rank that climbs with varied, aggressive play and drains
// whenever nothing happens. Presentation only - it reads events and player state, changes nothing in the match and is
// never sent over the network.

import { clamp } from '../core/utils.js';
import { weaponName } from '../weapons/WeaponDefs.js';

/** Ranks from the bottom up: points needed, letter, name, colour, points lost per second while holding it. */
export const STYLE_RANKS = [
  { at: 0, letter: '', name: '', color: '#8aa0b4', drain: 40 },
  { at: 80, letter: 'D', name: 'DRIFTING', color: '#7fb4ff', drain: 26 },
  { at: 220, letter: 'C', name: 'CHARGED', color: '#4fe0c0', drain: 32 },
  { at: 400, letter: 'B', name: 'BRUTISH', color: '#a6ee4c', drain: 40 },
  { at: 620, letter: 'A', name: 'AIRBORNE', color: '#ffd23d', drain: 50 },
  { at: 880, letter: 'S', name: 'SAVAGE', color: '#ff9a3d', drain: 62 },
  { at: 1180, letter: 'SS', name: 'SUPERSONIC', color: '#ff5a4a', drain: 76 },
  { at: 1500, letter: 'K', name: 'KINETIC', color: '#ff4fd0', drain: 95 },
];
const STYLE_MAX = 1800;
/** Points: per damage point, per kill, and the bonuses a kill can earn. */
const POINTS = {
  damage: 0.55, kill: 90, headshot: 45, airborne: 35, slide: 35, wallrun: 45, dash: 40, grapple: 50, airshot: 40,
  close: 25, far: 40, multi: 45, lowHealth: 40, slam: 60, melee: 60, parry: 130, swap: 30,
};
/** Share of the points left for the 1st, 2nd, 3rd ... kill in a row with the same weapon. */
const FRESHNESS = [1, 0.8, 0.6, 0.45, 0.35];
/** Share of the meter lost per health point lost, and on death. */
const HURT_LOSS = 0.004, MULTI_WINDOW = 3.5;
const ROWS = 6, ROW_LIFE = 3.2;

const HTML = `<div class="st-rank"><b data-s="letter"></b><span data-s="name"></span></div>
<div class="st-bar"><i data-s="bar"></i></div><div class="st-list" data-s="list"></div>`;

/** HUD widget; the HUD owns one, calls init() once and update() every frame. */
export class StyleMeter {
  /** @param {object} game @param {HTMLElement} root the widget's element (class hud-style) */
  constructor(game, root) {
    this.game = game;
    this.root = root;
    root.innerHTML = HTML;
    this.el = {};
    for (const e of root.querySelectorAll('[data-s]')) this.el[e.dataset.s] = e;
    this.reset();
  }

  /** Subscribe to the events it scores. @returns {Function[]} unsubscribe functions */
  init() {
    const ev = this.game.events, mine = e => e && e.attacker === this.game.player && (e.target || e.victim) !== this.game.player;
    return [
      ev.on('damage', e => { if (mine(e)) { this.add(e.amount * POINTS.damage * this._fresh(e.weapon)); if (e.weapon === 'slam') this.add(POINTS.slam, 'SLAM'); } else if (e.target === this.game.player) this.points *= 1 - Math.min(0.5, e.amount * HURT_LOSS); }),
      ev.on('death', e => { if (e.victim === this.game.player) this.points *= 0.25; else if (mine(e)) this._kill(e); }),
      ev.on('parry', e => { if (e.entity === this.game.player) this.add(POINTS.parry, 'PARRY'); }),
      ev.on('match:start', () => this.reset()),
    ];
  }

  /** Back to nothing. */
  reset() {
    this.points = 0;
    this.rank = 0;
    this.best = 0;
    this._row = 0;          // time left before the oldest line goes
    this._weapon = null;
    this._repeats = 0;
    this._lastKill = -99;
    this._multi = 0;
    this._shown = {};
    this.el.list.textContent = '';
  }

  /** Add points; with a label also a line in the list. @param {number} n @param {string} [label] @param {number} [times] */
  add(n, label, times = 1) {
    this.points = Math.min(STYLE_MAX, this.points + n);
    if (!label) return;
    const list = this.el.list, row = document.createElement('div');
    row.textContent = '+ ' + label + (times > 1 ? ' ×' + times : '');
    if (list.childElementCount === 0) this._row = ROW_LIFE;
    list.appendChild(row);
    while (list.childElementCount > ROWS) list.firstElementChild.remove();
  }

  _fresh(weapon) { return weapon === this._weapon ? FRESHNESS[Math.min(this._repeats, FRESHNESS.length - 1)] : 1; }

  _kill(e) {
    const g = this.game, p = g.player, now = g.time, P = POINTS;
    const k = this._fresh(e.weapon);
    const swapped = this._weapon && this._weapon !== e.weapon && now - this._lastKill < MULTI_WINDOW;
    if (e.weapon === this._weapon) this._repeats++; else { this._weapon = e.weapon; this._repeats = 1; }
    this._multi = now - this._lastKill <= MULTI_WINDOW ? this._multi + 1 : 1;
    this._lastKill = now;
    this.add(P.kill * k, weaponName(e.weapon).toUpperCase() + (k < 1 ? ' (STALE)' : ''));
    if (e.headshot) this.add(P.headshot * k, 'HEADSHOT');
    if (e.weapon === 'melee') this.add(P.melee, 'BARE HANDS');
    // how the player was moving (only the most impressive one counts)
    if (now - (p.lastDashTime ?? -99) < 0.6) this.add(P.dash, 'DASH KILL');
    else if (p.isGrappling) this.add(P.grapple, 'ON THE HOOK');
    else if (p.isWallRunning) this.add(P.wallrun, 'WALL-RUN');
    else if (p.isSliding) this.add(P.slide, 'SLIDE');
    else if (!p.onGround && p.airTime > 0.25) this.add(P.airborne, 'AIRBORNE');
    const v = e.victim;
    if (v && v.position) {
      if (!v.onGround && v.velocity && Math.abs(v.velocity.y) > 3) this.add(P.airshot, 'AIRSHOT');
      const d = v.position.distanceTo(p.position);
      if (d > 38) this.add(P.far, 'LONG RANGE'); else if (d < 3.5 && e.weapon !== 'melee') this.add(P.close, 'POINT BLANK');
    }
    if (this._multi > 1) this.add(P.multi * Math.min(4, this._multi - 1), 'MULTIKILL', this._multi);
    if (swapped) this.add(P.swap, 'WEAPON SWAP');
    if (p.alive && p.health <= 25) this.add(P.lowHealth, 'LAST GASP');
  }

  /** @param {number} rdt real seconds since the last frame @param {boolean} on show it at all */
  update(rdt, on) {
    const R = STYLE_RANKS, s = this._shown, el = this.el;
    if (this.game.state === 'playing') this.points = Math.max(0, this.points - R[this.rank].drain * rdt);
    let r = 0;
    while (r < R.length - 1 && this.points >= R[r + 1].at) r++;
    // a rank is only lost once the meter is clearly below it, so it does not flicker at the border
    if (r < this.rank && this.points > R[this.rank].at - 25 && this.points > 0) r = this.rank;
    const up = r > this.rank;
    this.rank = r;
    this.best = Math.max(this.best, r);
    const show = on && (r > 0 || el.list.childElementCount > 0);
    if (s.show !== show) { s.show = show; this.root.classList.toggle('on', show); }
    if (el.list.childElementCount > 0 && (this._row -= rdt) <= 0) {
      el.list.firstElementChild.remove();
      this._row = el.list.childElementCount > 2 ? 0.5 : 1.2;
    }
    if (!show) return;
    if (s.rank !== r) {
      s.rank = r;
      el.letter.textContent = R[r].letter;
      el.name.textContent = R[r].name;
      this.root.style.setProperty('--sc', R[r].color);
      if (up) { this.root.classList.remove('up'); void this.root.offsetWidth; this.root.classList.add('up'); }
    }
    const top = r < R.length - 1 ? R[r + 1].at : STYLE_MAX;
    const f = Math.round(clamp((this.points - R[r].at) / (top - R[r].at), 0, 1) * 50) / 50;
    if (s.f !== f) { s.f = f; el.bar.style.transform = `scaleX(${f})`; }
  }
}

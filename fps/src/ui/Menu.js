// Main menu, match setup, settings, controls reference, loading screen, pause menu and the
// end-of-match screen. Pure DOM/CSS/SVG on top of the live 3D backdrop. See ARCHITECTURE.md 6.11.
//
// Buttons that start a match call game.startMatch() synchronously inside the click handler so
// the pointer-lock request keeps its user gesture.

import { clamp } from '../core/utils.js';
import { DIFFICULTIES, MODES, TEAM_COLORS, TEAM_NAMES, isTeamMode } from '../core/constants.js';
import { DEFAULT_SETTINGS } from '../core/Settings.js';
import {
  ARSENAL_IDS, ARSENAL_LEVELS, ARSENAL_PRESETS, DEFAULT_ARSENAL, sanitizeArsenal, arsenalPercents, matchArsenalPreset,
} from '../ai/BotConfig.js';
import { weaponName } from '../weapons/WeaponDefs.js';
import { esc, hexOf, keyLabel, fmtTime, ordinal } from './dom.js';
import { ICON, logoSVG, mapArt, mapPalette, tipDiagram, weaponIcon } from './Icons.js';
import { scoreboardHTML } from './Scoreboard.js';
import { modeName, modeShort } from './ModeHUD.js';
import { mountGraphicsInfo } from './GraphicsInfo.js';
import { resolveQuality } from '../core/GraphicsQuality.js';
import { CrosshairScreen } from './CrosshairScreen.js';
import { LoadoutScreen } from './LoadoutScreen.js';
import { NetMenu } from './NetMenu.js';
import { sanitizePool } from '../weapons/Loadout.js';
import { DEFAULT_BINDINGS, DESKTOP_ONLY_CODES, MAX_KEYS_PER_ACTION, canBind, isDesktopApp, resolveBindings } from '../core/Input.js';

const SCORE_OPTS = [10, 25, 50, 100, 0];
const TIME_OPTS = [3, 5, 10, 15, 20, 0];
const DIFF_INFO = {
  easy: 'Slow reactions, poor aim', normal: 'A fair fight', hard: 'Fast, accurate, aggressive', insane: 'Near-perfect machines',
};

// Bot arsenal (which weapons bots spawn with): labels + accent colours used by the summary card and the editor.
const ARS_LABEL = { pistol: 'Hand cannon', rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket launcher' };
const ARS_SHORT = { pistol: 'Viper', rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', rocket: 'Rocket' };
const ARS_COLOR = { pistol: '#9db3c6', rifle: '#3de0ff', shotgun: '#ff9a3c', sniper: '#5dff9a', rocket: '#ff4a5a' };
Object.assign(ARS_LABEL, { arc: 'Tempest arc gun', gale: 'Gale repulsor' });
Object.assign(ARS_SHORT, { arc: 'Tempest', gale: 'Gale' });
Object.assign(ARS_COLOR, { arc: '#b47bff', gale: '#bfeaff' });
const ARS_LEVEL_LABEL = { off: 'Off', rare: 'Rare', normal: 'Normal', common: 'Common' };
// Weapons added after the original five: anything not listed here still gets a row (weapon name + a palette colour).
const ARS_EXTRA = {
  smg: { label: 'Submachine gun', short: 'SMG', color: '#ffc23a' }, rail: { label: 'Railgun', short: 'Rail', color: '#e6f6ff' },
  glock: { label: 'Burst pistol', short: 'Hornet', color: '#f2c12e' },
  drum: { label: 'Auto shotgun', short: 'Thresher', color: '#ff5a64' },
  bow: { label: 'Recurve bow', short: 'Kestrel', color: '#e0b070' },
  sword: { label: 'Energy sword', short: 'Blade', color: '#9fe8ff' },
};
const ARS_FALLBACK_COLORS = ['#c58bff', '#7affc4', '#ff7aa8', '#d4ff3a'];
const arsLabel = id => ARS_LABEL[id] || (ARS_EXTRA[id] && ARS_EXTRA[id].label) || weaponName(id);
const arsShort = id => ARS_SHORT[id] || (ARS_EXTRA[id] && ARS_EXTRA[id].short) || weaponName(id);
const arsColor = id => ARS_COLOR[id] || (ARS_EXTRA[id] && ARS_EXTRA[id].color) || ARS_FALLBACK_COLORS[Math.max(0, ARSENAL_IDS.indexOf(id)) % ARS_FALLBACK_COLORS.length];

const LOADING_TIPS = [
  'Dash (Shift) has three charges. Jump out of a dash for a long, fast leap.',
  'Low on health? Damage at close range heals you.',
  'Slam (C in the air), then jump as you land to bounce back up.',
  'Kill with different weapons, in the air, sliding or dashing to raise your style rank.',
  'Slide (C) at full speed to keep your momentum — jump out of it to slide-hop.',
  'Wall-run needs speed and a tall wall: jump at it while holding W.',
  'Press Space during a wall-run to kick off the wall with your speed intact.',
  'Your grapple (E) recharges in 3.5 s — release it with a jump for an upward boost.',
  'Rocket jump: fire the Hammer at your feet. You only take 35% of the blast.',
  'Hold G to cook a grenade. The fuse burns while you hold it.',
  'Press X to cycle grenade types: Vortex pulls enemies in, Static shocks them, Kinetic launches, Smoke blocks sight.',
  'Headshots deal double damage. The Longbow one-shots to the head, but it only comes from weapon pads.',
  'Aim down sights with the P-9 Hornet to fire three-round bursts.',
  'Kestrel arrows drop over distance: aim a little high on far targets. A full draw headshot is a one-shot.',
  'The Tempest hits harder the longer it stays on one target, but overheats after three seconds. R vents it.',
  'Ion Blade: when the crosshair turns red, a swing lunges at the enemy. A Gale blast knocks a lunging enemy away.',
  'The number keys pick weapons in your loadout order; pad pickups get the next number.',
  'Spawn protection ends the moment you fire your weapon.',
  'Jump pads and double jumps refresh your wall-run and grapple.',
  'Bots dash, slam, grapple and wall-run too: high ground will not keep you safe.',
];

const SETTINGS_SPEC = [
  { group: 'Gameplay', col: 0, items: [
    { key: 'sensitivity', label: 'Mouse sensitivity', type: 'range', min: 0.1, max: 3, step: 0.05, fmt: v => v.toFixed(2) },
    { key: 'adsSensitivity', label: 'ADS sensitivity', hint: 'Multiplier while aiming', type: 'range', min: 0.2, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'invertY', label: 'Invert Y axis', type: 'toggle' },
    { key: 'autoRun', label: 'Always run', hint: 'Off: hold Sprint', type: 'toggle' },
    { key: 'fov', label: 'Field of view', hint: 'Horizontal', type: 'range', min: 70, max: 120, step: 1, fmt: v => Math.round(v) + '°' },
    { key: 'viewBob', label: 'View bob', type: 'toggle' },
    { key: 'hitStop', label: 'Hit stop', hint: 'Freeze on kills', type: 'toggle' },
    { key: 'styleMeter', label: 'Style meter', type: 'toggle' },
    { key: 'enemyOutline', label: 'Enemy outlines', hint: 'Not through walls', type: 'toggle' },
    { key: 'outlineColor', label: 'Outline colour', type: 'color' },
  ] },
  { group: 'Video', col: 1, items: [
    { key: 'quality', label: 'Graphics quality', type: 'seg', options: ['auto', 'low', 'medium', 'high', 'ultra'] },
    { key: 'retro', label: 'Retro pixels', type: 'seg', options: ['off', 'light', 'medium', 'heavy'] },
    { key: 'renderScale', label: 'Render scale', hint: 'Resolution', type: 'range', min: 0.5, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
    { key: 'adaptiveRes', label: 'Adaptive resolution', hint: 'Fps over sharpness', type: 'toggle' },
    { key: 'lowLatency', label: 'Low latency mode', type: 'toggle' },
    { key: 'glow', label: 'Glow', hint: 'Bloom, Medium and up', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
    { key: 'motionBlur', label: 'Motion blur', hint: 'Medium and up', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => (v > 0 ? Math.round(v * 100) + '%' : 'Off') },
    { key: 'colorGrade', label: 'Colour grading', hint: 'Map tint, contrast', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => (v > 0 ? Math.round(v * 100) + '%' : 'Off') },
    { key: 'brightness', label: 'Brightness', hint: 'Exposure', type: 'range', min: 0.7, max: 1.3, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
    { key: 'showFps', label: 'Show FPS counter', type: 'toggle' },
  ] },
  { group: 'Audio', col: 0, items: [
    { key: 'masterVolume', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.01, percentEntry: true, fmt: v => Math.round(v * 100) + '%' },
    { key: 'musicVolume', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.01, percentEntry: true, fmt: v => Math.round(v * 100) + '%' },
  ] },
  { group: 'Profile', col: 1, items: [
    { key: 'playerName', label: 'Player name', type: 'text', maxlength: 16 },
    { key: 'playerColor', label: 'Your colour', hint: 'Arm lights, name', type: 'color' },
  ] },
];

/** Rebindable actions on the Controls screen (every one of Input.DEFAULT_BINDINGS), grouped. */
const BIND_GROUPS = [
  { name: 'Movement', rows: [['forward', 'Move forward'], ['back', 'Move back'], ['left', 'Strafe left'], ['right', 'Strafe right'],
    ['jump', 'Jump / double jump'], ['dash', 'Dash'], ['crouch', 'Crouch / slide / ground slam'], ['sprint', 'Sprint (Always run off)'], ['grapple', 'Grappling hook']] },
  { name: 'Combat', rows: [['fire', 'Fire'], ['ads', 'Aim down sights'], ['reload', 'Reload'], ['grenade', 'Throw grenade (hold to cook)'],
    ['grenadeNext', 'Cycle grenade type'], ['melee', 'Melee / parry'], ['lastWeapon', 'Last weapon']] },
  // the number keys select by inventory position: your loadout in pick order, then weapon-pad pickups
  { name: 'Weapon slots', rows: Array.from({ length: 9 }, (_, i) => ['weapon' + (i + 1), i < 3 ? `Loadout weapon ${i + 1}` : `Weapon ${i + 1}`]) },
  { name: 'Interface', rows: [['scoreboard', 'Scoreboard (hold)']] },
];
/** Action -> label (the Controls screen's notes). */
const BIND_LABEL = Object.fromEntries(BIND_GROUPS.flatMap(g => g.rows));

const TIPS = [
  { id: 'dash', title: 'Dash', keys: ['SHIFT'], text: 'Burst in any direction, on the ground or in the air. Three charges, back in 1.4 s each. Nothing can hit you while it lasts; jump out of it for a long leap.' },
  { id: 'slam', title: 'Ground slam', keys: ['C'], text: 'Crouch high in the air to drop straight down. Jump right after the impact to bounce back up, or keep C held to slide off. The shock wave throws enemies up.' },
  { id: 'siphon', title: 'Siphon', keys: ['LMB'], text: 'Damage dealt within 9 m heals you, most of all under 4 m. Hurt? Get closer.' },
  { id: 'parry', title: 'Parry', keys: ['V'], text: 'Melee a rocket or grenade as it arrives to throw it back, heal 40 and refill your dashes.' },
  { id: 'slide', title: 'Slide', keys: ['C'], text: 'Crouch at speed for a burst of momentum. Slopes speed you up; jump out to slide-hop.' },
  { id: 'wallrun', title: 'Wall-run', keys: ['W', 'SPACE'], text: 'Jump at a tall wall while moving fast and holding forward. Run along it for about 1.7 s.' },
  { id: 'walljump', title: 'Wall-jump', keys: ['SPACE'], text: 'Jump while wall-running to kick off the wall, keeping your speed and gaining height.' },
  { id: 'doublejump', title: 'Double jump', keys: ['SPACE', 'SPACE'], text: 'Jump again in mid-air to redirect. Landing, wall-runs and grapples refresh it.' },
  { id: 'grapple', title: 'Grapple', keys: ['E'], text: 'Hook any surface within 45 m and reel in or swing. Jump to release with an upward boost.' },
  { id: 'rocket', title: 'Rocket jump', keys: ['HAMMER', 'LMB'], text: 'Fire the Hammer at your feet. Blast knockback is full, but self-damage is only 35%.' },
  { id: 'gale', title: 'Gale', keys: ['GALE', 'LMB'], text: 'Blast the floor or a wall to launch yourself. Shove enemies off ledges or into walls, or reflect their rockets.' },
  { id: 'mantle', title: 'Mantle', keys: ['W'], text: 'Run into a ledge between 0.6 and 2.3 m and you will vault up automatically.' },
  { id: 'smg', title: 'Slipstream', keys: ['SLIDE', 'LMB'], text: 'Speed feeds the Slipstream: slide, wall-run or grapple while firing for up to +40% damage and tighter spread.' },
  { id: 'rail', title: 'Javelin', keys: ['HOLD LMB'], text: 'Hold fire to charge, release for a beam that pierces up to three enemies and thin walls. Full charge one-shots; release early to cancel.' },
  { id: 'grenades', title: 'Grenade types', keys: ['X', 'G'], text: 'X cycles Frag, Vortex, Static, Kinetic and Smoke. Vortex drags enemies in, Static shocks, Kinetic launches, Smoke blocks sight.' },
  { id: 'cook', title: 'Cook grenades', keys: ['G'], text: 'Hold to pull the pin — the fuse burns while you hold. Release to throw. Do not hold too long!' },
];

/**
 * All non-HUD screens. Built once from init(); the loading overlay is created in the constructor
 * so the very first frame already shows something.
 */
export class Menu {
  /** @param {object} game */
  constructor(game) {
    this.game = game;
    this.built = false;
    this.screen = null;
    this._origin = 'main';
    this._cfg = null;
    this._ctl = {};
    this._ldVisible = false;
    this._ldLast = -1;
    this._hoverT = 0;
    this._quitArmed = 0;
    this._quitAppArmed = 0;
    /** Controls screen: the key slot waiting for its new key ({action, slot, at}) or null. */
    this._binding = null;
    /** {button, until}: the click / contextmenu / auxclick of a mouse button just captured as a key (eaten once). */
    this._swallow = null;
    this._ctlNoteSticky = false;
    this._shownAt = 0;
    this._buildLoading();
    this.showLoading('Starting KINETIC', 0.02);
  }

  // ================================================================== construction

  _buildLoading() {
    const el = document.createElement('div');
    el.className = 'k-loading on';
    el.innerHTML = `
      <div class="ld-bg"></div>
      <div class="ld-center">
        ${logoSVG('ld-logo')}
        <div class="ld-label" data-r="ldlabel">LOADING</div>
        <div class="ld-bar"><i class="ld-fill" data-r="ldfill"></i><i class="ld-shine"></i></div>
        <div class="ld-meta"><span data-r="ldpct">0%</span></div>
        <div class="ld-tip" data-r="ldtip"></div>
      </div>`;
    this.game.uiRoot.appendChild(el);
    this.loading = el;
    this._ld = {};
    for (const n of el.querySelectorAll('[data-r]')) this._ld[n.dataset.r] = n;
    this._ldVisible = true;
    this._pickTip();
  }

  /** Build all menu screens. */
  init() {
    if (this.built) return;
    this.built = true;
    const g = this.game;
    const s = g.settings;
    const maps = g.maps || [];
    const known = id => maps.some(m => m.id === id);
    this._cfg = {
      mapId: known(s.get('map')) ? s.get('map') : (maps[0] ? maps[0].id : ''),
      mode: MODES.includes(s.get('mode')) ? s.get('mode') : 'ffa',
      botCount: clamp(Math.round(s.get('bots')), 0, 15),
      difficulty: DIFFICULTIES.includes(s.get('difficulty')) ? s.get('difficulty') : 'normal',
      scoreLimit: Math.max(0, Math.round(s.get('scoreLimit'))),
      timeLimit: Math.max(0, s.get('timeLimit')),
      arsenal: sanitizeArsenal(s.get('botArsenal')),
      pool: sanitizePool(s.get('loadoutPool')),   // spawn weapon pool (match rule), edited on the Loadouts screen
      mapVote: s.get('mpMapVote') === 'ban' ? 'ban' : 'host',   // multiplayer rooms only: the host picks / ban vote
    };
    this.loadout = new LoadoutScreen(this);

    this.xhs = new CrosshairScreen(this);   // Settings > Crosshair (src/ui/CrosshairScreen.js)
    this.net = new NetMenu(this);           // Multiplayer hub / lobby and the online pause / end variants (src/ui/NetMenu.js)
    const root = document.createElement('div');
    root.className = 'k-menu';
    root.innerHTML = `<div class="k-scrim"></div><div class="k-grid"></div>`
      + this._mainHTML() + this._setupHTML() + this._arsenalHTML() + this.loadout.screenHTML() + this._settingsHTML() + this._controlsHTML()
      + this.xhs.html() + this._pauseHTML() + this._endHTML() + this.net.html();
    g.uiRoot.appendChild(root);
    this.root = root;
    this.screens = {};
    for (const sc of root.querySelectorAll('[data-screen]')) this.screens[sc.dataset.screen] = sc;
    this.r = {};
    for (const n of root.querySelectorAll('[data-r]')) this.r[n.dataset.r] = n;
    this.xhs.bind(root);
    this.loadout.bind(root);
    this.net.bind();
    // keep the loading overlay above the menu
    g.uiRoot.appendChild(this.loading);

    this._bindEvents();
    mountGraphicsInfo(root, g);   // Settings > Video: GPU, render resolution, dedicated-GPU tip
    this._syncSetup();
    this._syncSettings();
  }

  _mainHTML() {
    return `
    <section class="k-screen s-main" data-screen="main">
      <div class="main-left">
        <div class="main-logo">${logoSVG('big')}</div>
        <div class="tagline"><span>Arena shooter</span><i></i><span>Move fast. Stay alive.</span></div>
        <nav class="main-nav">
          <button class="k-btn primary" data-act="play"><span class="lbl">Play</span><em>Set up a match</em><b>${ICON.arrow}</b></button>
          <button class="k-btn" data-act="mp-hub"><span class="lbl">Multiplayer</span><em>Host or join a game</em></button>
          <button class="k-btn" data-act="quick"><span class="lbl">Quick play</span><em data-r="quicksum"></em><b>${ICON.bolt}</b></button>
          <button class="k-btn" data-act="settings"><span class="lbl">Settings</span><em>Controls, video, audio</em></button>
          <button class="k-btn" data-act="controls"><span class="lbl">Controls</span><em>Keys &amp; movement tech</em></button>
          <button class="k-btn danger" data-act="quit-app" data-r="quitapp" style="display:none"><span class="lbl">Quit game</span><em>Close KINETIC</em></button>
        </nav>
      </div>
      <div class="main-right">
        <div class="now-showing"><small>Now showing</small><b data-r="nowmap"></b><span data-r="nowsub"></span></div>
      </div>
      <footer class="main-foot"><span><kbd>WASD</kbd> move</span><span><kbd>SPACE</kbd> jump</span><span><kbd>E</kbd> grapple</span><span><kbd>SHIFT</kbd> dash</span><span><kbd>C</kbd> slide / slam</span><span><kbd>ESC</kbd> pause</span></footer>
    </section>`;
  }

  _setupHTML() {
    const cards = (this.game.maps || []).map(def => {
      const pal = mapPalette(def);
      return `<button class="k-map" data-map="${esc(def.id)}" style="--c0:${esc(pal.base)};--c1:${esc(pal.accent)}">
        <div class="mp-art">${mapArt(def)}</div><div class="mp-fade"></div>
        <div class="mp-info"><span class="mp-sub">${esc(def.subtitle || '')}</span><h3>${esc(def.name || def.id)}</h3><p>${esc(def.description || '')}</p></div>
        <span class="mp-check">${ICON.check}</span></button>`;
    }).join('');
    const seg = (opt, list, fmt) => `<div class="seg" data-opt="${opt}">${list.map(v => `<button data-v="${v}">${fmt(v)}</button>`).join('')}</div>`;
    return `
    <section class="k-screen s-setup" data-screen="setup">
      <header class="k-head"><button class="k-back" data-act="back">${ICON.back}<span>Back</span></button><div><h2>Match setup</h2><small>Choose your arena and rules</small></div></header>
      <div class="setup-body">
        <div class="setup-maps"><div class="k-sec sec-vote">Arena<div class="seg seg-mini" data-opt="mapVote" data-r="mapvote"
          title="Ban vote: before each match every player bans one map, the two most-banned are out and the map is drawn from the rest"><button data-v="host">Host pick</button><button data-v="ban">Ban vote</button></div></div>
          <div class="map-grid">${cards}</div></div>
        <div class="setup-opts k-cut">
          <div class="opt"><div class="opt-h">Mode</div>
            <div class="seg seg-mode" data-opt="mode">
              <button data-v="ffa"><b>Free for all</b><small>Every fighter for themselves</small></button>
              <button data-v="tdm"><b>Team deathmatch</b><small>Blue vs Red, you are Blue</small></button>
              <button data-v="escalation"><b>Escalation</b><small>Two kills per weapon to climb the ladder, two with the last one win</small></button>
              <button data-v="koth"><b>King of the Hill</b><small>Hold the moving zone, Blue vs Red</small></button>
            </div></div>
          <div class="opt"><div class="opt-h">Bots <output data-r="botsout">7</output></div>
            <input type="range" class="k-range" min="0" max="15" step="1" data-opt="bots"><div class="opt-note" data-r="botsnote"></div></div>
          <div class="opt"><div class="opt-h">Difficulty <output data-r="diffout"></output></div>
            ${seg('difficulty', DIFFICULTIES, v => v)}</div>
          <div class="opt-pair">
          <div class="opt"><div class="opt-h">Bot arsenal <output data-r="arsout"></output></div>
            <button class="ars-card" data-act="arsenal" title="Choose which weapons bots spawn with">
              <span class="ars-body"><span class="mix" data-r="arsmix"></span><span class="mix-key" data-r="arskey"></span><span class="ars-top" data-r="arstop"></span></span>
              <b class="ars-go"><span>Edit</span>${ICON.arrow}</b></button></div>${this.loadout.cardHTML()}
          </div>
          <div class="opt-row">
            <div class="opt"><div class="opt-h">Score limit <output data-r="slout"></output></div>${seg('scoreLimit', SCORE_OPTS, v => (v ? v : '∞'))}</div>
            <div class="opt"><div class="opt-h">Time limit</div>${seg('timeLimit', TIME_OPTS, v => (v ? v + 'm' : '∞'))}</div>
          </div>
        </div>
      </div>
      <footer class="k-foot"><div class="summary" data-r="summary"></div>
        <button class="k-btn ghost" data-act="back">Back</button>
        <button class="k-btn primary big" data-act="deploy"><span class="lbl" data-r="deploylbl">Deploy</span><b>${ICON.arrow}</b></button></footer>
    </section>`;
  }

  _arsenalHTML() {
    const rows = ARSENAL_IDS.map(id => `
        <div class="ars-row" data-w="${id}" style="--wc:${arsColor(id)}">
          <div class="ars-w"><span class="ars-ico">${weaponIcon(id)}</span><span class="ars-n"><b>${arsLabel(id)}</b><small>${esc(weaponName(id))}</small></span></div>
          <div class="seg" data-wpn="${id}">${ARSENAL_LEVELS.map(l => `<button data-v="${l}">${ARS_LEVEL_LABEL[l]}</button>`).join('')}</div>
          <div class="ars-share"><i class="ars-bar"><u></u></i><b data-r="arspct_${id}">0%</b></div>
        </div>`).join('');
    const presets = ARSENAL_PRESETS.map(p => `<button data-preset="${p.id}"><b>${esc(p.name)}</b><small>${esc(p.info)}</small></button>`).join('');
    return `
    <section class="k-screen s-arsenal" data-screen="arsenal">
      <header class="k-head"><button class="k-back" data-act="back">${ICON.back}<span>Back</span></button><div><h2>Bot arsenal</h2><small>Which weapons bots spawn with</small></div></header>
      <div class="ars-panel k-cut">
        <div class="k-sec">Presets</div>
        <div class="seg seg-presets" data-r="arspresets">${presets}</div>
        <div class="k-sec ars-sec">Spawn frequency<output>share of bot spawns</output></div>
        <div class="mix mix-lg" data-r="arsmix2"></div>
        <div class="ars-rows">${rows}</div>
        <div class="opt-note ars-note" data-r="arsnote"></div>
      </div>
      <footer class="k-foot"><div class="summary" data-r="arssum"></div><button class="k-btn ghost" data-act="reset-arsenal">Reset to Balanced</button><button class="k-btn primary" data-act="back"><span class="lbl">Done</span></button></footer>
    </section>`;
  }

  _settingsHTML() {
    const group = gr => `<div class="set-group"><div class="k-sec">${gr.group}</div>${gr.items.map(it => {
      let ctl = '';
      if (it.type === 'range') {
        const out = it.percentEntry
          ? `<input type="text" class="k-num" data-out="${it.key}" inputmode="numeric" maxlength="4" spellcheck="false" autocomplete="off" title="Click to type a value" aria-label="${it.label}, percent">`
          : `<output data-out="${it.key}"></output>`;
        ctl = `<input type="range" class="k-range" data-set="${it.key}" min="${it.min}" max="${it.max}" step="${it.step}">${out}`;
      }
      else if (it.type === 'toggle') ctl = `<button class="k-toggle" data-set="${it.key}" role="switch"><i></i></button>`;
      else if (it.type === 'seg') ctl = `<div class="seg" data-set="${it.key}">${it.options.map(o => `<button data-v="${o}">${o}</button>`).join('')}</div>`;
      else if (it.type === 'text') ctl = `<input type="text" class="k-text" data-set="${it.key}" maxlength="${it.maxlength}" spellcheck="false" autocomplete="off">`;
      else if (it.type === 'color') ctl = `<span class="k-color"><input type="color" data-set="${it.key}" aria-label="${it.label}"></span>`;
      // A seg row must not be a <label>: clicking its text would click the label's first button (quality -> low).
      const tag = it.type === 'seg' ? 'div' : 'label';
      return `<${tag} class="set-row"><span class="set-l">${it.label}${it.hint ? `<small>${it.hint}</small>` : ''}</span><span class="set-c">${ctl}</span></${tag}>`;
    }).join('')}</div>`;
    const col = c => `<div class="set-col">${SETTINGS_SPEC.filter(gr => gr.col === c).map(group).join('')}${c === 1 ? this.xhs.cardHTML() : ''}</div>`;
    return `
    <section class="k-screen s-settings" data-screen="settings">
      <header class="k-head"><button class="k-back" data-act="back">${ICON.back}<span>Back</span></button><div><h2>Settings</h2><small>Changes apply instantly</small></div></header>
      <div class="set-panel k-cut">${col(0)}${col(1)}</div>
      <footer class="k-foot"><div class="summary"></div><button class="k-btn ghost" data-act="reset-settings">Reset to defaults</button><button class="k-btn primary" data-act="back"><span class="lbl">Done</span></button></footer>
    </section>`;
  }

  _controlsHTML() {
    const tips = TIPS.map(t => `<div class="tip k-cut"><div class="tip-art">${tipDiagram(t.id)}</div>
      <div class="tip-txt"><h4>${t.title}</h4><p>${t.text}</p><div class="tip-keys">${t.keys.map(k => `<kbd>${k}</kbd>`).join('')}</div></div></div>`).join('');
    return `
    <section class="k-screen s-controls" data-screen="controls">
      <header class="k-head"><button class="k-back" data-act="back">${ICON.back}<span>Back</span></button><div><h2>Controls</h2><small>Key bindings and movement tech</small></div></header>
      <div class="ctl-body">
        <div class="ctl-keys k-cut" data-r="ctlkeys"></div>
        <div class="ctl-tips"><div class="k-sec">Movement tech</div><div class="tip-grid">${tips}</div></div>
      </div>
      <footer class="k-foot"><div class="summary ctl-note" data-r="ctlnote"></div>
        <button class="k-btn ghost" data-act="reset-keys">Reset keys</button>
        <button class="k-btn primary" data-act="back"><span class="lbl">Done</span></button></footer>
    </section>`;
  }

  _pauseHTML() {
    return `
    <section class="k-screen s-pause" data-screen="pause">
      <div class="pause-panel k-cut">
        <div class="pz-head"><small data-r="pzkicker">Match in progress</small><h2 data-r="pztitle">Paused</h2></div>
        <div class="pz-info" data-r="pzinfo"></div>
        <div class="pz-btns">
          <button class="k-btn primary" data-act="resume"><span class="lbl">Resume</span><b>${ICON.arrow}</b></button>
          <button class="k-btn" data-act="restart" data-r="pzrestart"><span class="lbl">Restart match</span></button>
          <button class="k-btn" data-act="mp-endall" data-r="pzendall" style="display:none"><span class="lbl">End match for all</span></button>
          <button class="k-btn" data-act="mp-tolobby" data-r="pztolobby" style="display:none"><span class="lbl">Back to lobby</span></button>
          <button class="k-btn" data-act="loadout"><span class="lbl">Loadout</span><em>Applies at your next respawn</em></button>
          <button class="k-btn" data-act="settings"><span class="lbl">Settings</span></button>
          <button class="k-btn" data-act="controls"><span class="lbl">Controls</span></button>
          <button class="k-btn danger" data-act="quit"><span class="lbl" data-r="quitlbl">Quit to menu</span></button>
          <button class="k-btn danger" data-act="quit-app" data-r="pzquitapp" style="display:none"><span class="lbl">Quit game</span></button>
        </div>
      </div>
    </section>`;
  }

  _endHTML() {
    return `
    <section class="k-screen s-end" data-screen="end">
      <div class="end-banner" data-r="endbanner"><small data-r="endkind"></small><h1 data-r="endtitle"></h1><p data-r="endsub"></p></div>
      <div class="end-body">
        <div class="end-board k-cut"><div class="board-head"><h3>Final scoreboard</h3><span data-r="endinfo"></span></div><div data-r="endboard"></div></div>
        <div class="end-side">
          <div class="end-stats k-cut" data-r="endstats"></div>
          <div class="end-btns">
            <div class="end-wait" data-r="endwait" style="display:none">Waiting for the host…</div>
            <button class="k-btn primary big" data-act="again" data-r="endagain"><span class="lbl">Play again</span><b>${ICON.arrow}</b></button>
            <button class="k-btn" data-act="mp-tolobby" data-r="endtolobby" style="display:none"><span class="lbl">Back to lobby</span></button>
            <button class="k-btn" data-act="menu" data-r="endmenu"><span class="lbl">Main menu</span></button>
          </div>
        </div>
      </div>
    </section>`;
  }

  // ================================================================== events

  _bindEvents() {
    const root = this.root;
    const g = this.game;
    root.addEventListener('pointerdown', () => { if (g.audio && g.audio.unlock) g.audio.unlock(); }, true);
    root.addEventListener('mouseover', e => {
      const t = e.target.closest && e.target.closest('button, .k-map');
      if (!t || t.disabled || t === this._lastHover) return;
      this._lastHover = t;
      const now = performance.now();
      if (now - this._hoverT > 45) { this._hoverT = now; this._sfx('ui_hover', 1); }
    });
    root.addEventListener('mouseout', e => {
      if (!e.relatedTarget || !root.contains(e.relatedTarget)) this._lastHover = null;
    });
    root.addEventListener('click', e => this._onClick(e));
    root.addEventListener('input', e => this._onInput(e));
    this._bindNumberFields();
    // Controls screen: while a key slot waits for its new key, the next key / mouse button is that key (capture phase,
    // ahead of every other handler; the click that ends a mouse capture is swallowed too)
    window.addEventListener('keydown', e => this._onBindKey(e), true);
    window.addEventListener('mousedown', e => this._onBindMouse(e), true);
    // the event a captured mouse button produces next (click for LMB, contextmenu for RMB, auxclick for the others) is eaten
    const swallow = (e, button) => {
      const w = this._swallow;
      if (!w || w.button !== button || performance.now() > w.until) return false;
      this._swallow = null;
      e.preventDefault();
      e.stopImmediatePropagation();
      return true;
    };
    window.addEventListener('click', e => swallow(e, 0), true);
    window.addEventListener('auxclick', e => swallow(e, e.button), true);
    window.addEventListener('contextmenu', e => { if (!swallow(e, 2) && this._binding) e.preventDefault(); }, true);
    if (isDesktopApp()) for (const k of ['quitapp', 'pzquitapp']) if (this.r[k]) this.r[k].style.display = '';

    window.addEventListener('keydown', e => {
      if (!this.root.classList.contains('open') || e.repeat || this._binding) return;
      if (performance.now() - this._shownAt < 400) return;   // ignore the Esc that opened the pause menu
      const t = e.target;
      const typing = t && t.tagName === 'INPUT' && t.type === 'text';
      if (this.net.onKey(e)) return;
      if (e.code === 'Escape' || (e.code === 'KeyP' && !typing)) {
        if (this.screen === 'pause') { if (g.state === 'paused') g.resume(); else if (g._matchMenu) g.closeMatchMenu(); }
        else if (this.screen === 'settings' || this.screen === 'controls') this._go(this._origin);
        else if (this.screen === 'crosshair') this._go('settings');
        else if (this.screen === 'setup') this._go('main');
        else if (this.screen === 'arsenal') this._go('setup');
        else if (this.screen === 'loadout') this.loadout.back();
      } else if (e.code === 'Enter' && this.screen === 'setup' && !typing && t && !t.closest('button')) {
        this._deploy();
      }
    });
  }

  _sfx(name, volume = 1) {
    const a = this.game.audio;
    if (a && a.play) a.play(name, { volume });
  }

  _onClick(e) {
    const t = e.target.closest && e.target.closest('button, .k-map');
    if (!t || t.disabled) return;
    const g = this.game;
    this._sfx('ui_click', 1);
    if (t.dataset.bind) { this._bindStart(t); return; }   // Controls screen: a key slot
    if (this.loadout.onClick(t)) return;   // Loadouts card / pause entry / screen controls
    if (t.dataset.map) { this._setCfg('mapId', t.dataset.map); return; }
    const seg = t.closest('.seg');
    if (seg && t.dataset.v !== undefined) {
      if (seg.dataset.opt) {
        const k = seg.dataset.opt;
        this._setCfg(k, k === 'mode' || k === 'difficulty' || k === 'mapVote' ? t.dataset.v : Number(t.dataset.v));
      } else if (seg.dataset.set) {
        g.settings.set(seg.dataset.set, t.dataset.v);
        this._syncSettings();
      } else if (seg.dataset.wpn) {
        this._setCfg('arsenal', { ...this._cfg.arsenal, [seg.dataset.wpn]: t.dataset.v });
      }
      t.blur();
      return;
    }
    if (t.dataset.preset) {
      const p = ARSENAL_PRESETS.find(x => x.id === t.dataset.preset);
      if (p) this._setCfg('arsenal', p.arsenal);
      t.blur();
      return;
    }
    if (t.classList.contains('k-toggle') && t.dataset.set) {
      g.settings.set(t.dataset.set, !g.settings.get(t.dataset.set));
      this._syncSettings();
      t.blur();
      return;
    }
    const act = t.dataset.act;
    if (!act) return;
    if (act !== 'quit') this._disarmQuit();
    if (act !== 'quit-app') this._disarmQuitApp();
    if (act === 'mp-room') { this.net.onRoomClick(t); return; }
    if (act.startsWith('mp-') && this.net.onClick(act, t)) { if (t.blur) t.blur(); return; }
    if (act === 'back' && this.screen === 'setup' && this.net.backFromSetup()) return;
    switch (act) {
      case 'play': this.net.setupMode = 'solo'; this._go('setup'); break;
      case 'quick': this._deploy(); break;
      case 'deploy': this._deploy(); break;
      case 'settings': this._go('settings'); break;
      case 'controls': this._go('controls'); break;
      case 'arsenal': this._go('arsenal'); break;
      case 'crosshair': this._go('crosshair'); break;
      case 'reset-arsenal': this._setCfg('arsenal', DEFAULT_ARSENAL); break;
      case 'back': this._go(this.screen === 'setup' ? 'main' : this.screen === 'arsenal' ? 'setup' : this.screen === 'crosshair' ? 'settings' : this._origin); break;
      case 'resume': g.resume(); break;
      case 'restart': g.restartMatch(); break;
      case 'again': g.restartMatch(); break;
      case 'menu': g.quitToMenu(); break;
      case 'quit': this._quit(); break;
      case 'quit-app': this._quitApp(t); break;
      case 'reset-keys':
        this._bindCancel(false);
        g.settings.set('keyBindings', {});
        this._ctlNote('Every key is back to its default.');
        this._fillControls();
        break;
      case 'reset-settings':
        for (const gr of SETTINGS_SPEC) for (const it of gr.items) g.settings.set(it.key, DEFAULT_SETTINGS[it.key]);
        this._syncSettings();
        break;
      default: break;
    }
    if (t.blur) t.blur();
  }

  _onInput(e) {
    const t = e.target;
    const g = this.game;
    if (t.dataset.opt === 'bots') { this._setCfg('botCount', Number(t.value)); return; }
    const key = t.dataset.set;
    if (!key) return;
    if (t.type === 'range') {
      g.settings.set(key, Number(t.value));
      this._paintRange(t);
      const spec = this._spec(key);
      if (spec) this._showValue(spec, Number(t.value));
    } else if (t.type === 'text') {
      g.settings.set(key, t.value.trim().slice(0, 16));
    } else if (t.type === 'color') {
      g.settings.set(key, t.value);
      t.parentElement.style.setProperty('--sw', g.settings.get(key));
    }
  }

  /** Write a slider's value next to it (left alone while the player is typing there). */
  _showValue(spec, v) {
    const out = this.root.querySelector(`[data-out="${spec.key}"]`);
    if (!out) return;
    if (out.tagName !== 'INPUT') out.textContent = spec.fmt(v);
    else if (document.activeElement !== out) out.value = spec.fmt(v);
  }

  /** Typed slider values (`percentEntry`): click the number, type 0-100. Enter or clicking away applies it, Escape cancels. */
  _bindNumberFields() {
    const settings = this.game.settings;
    for (const el of this.root.querySelectorAll('.k-num')) {
      const spec = this._spec(el.dataset.out);
      let cancelled = false;
      el.addEventListener('focus', () => {
        cancelled = false;
        el.value = String(Math.round(settings.get(spec.key) * 100));
        el.select();
      });
      el.addEventListener('click', () => el.select());   // the mouse press put the caret in after 'focus' selected it all
      el.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();   // Escape would also leave the Settings screen
        cancelled = e.key === 'Escape';
        el.blur();
      });
      el.addEventListener('blur', () => {
        const typed = parseFloat(el.value);
        if (!cancelled && Number.isFinite(typed)) settings.set(spec.key, Math.min(spec.max, Math.max(spec.min, Math.round(typed) / 100)));
        const v = settings.get(spec.key), range = this.root.querySelector(`[data-set="${spec.key}"]`);
        el.value = spec.fmt(v);
        range.value = String(v);
        this._paintRange(range);
      });
    }
  }

  _spec(key) {
    for (const gr of SETTINGS_SPEC) for (const it of gr.items) if (it.key === key) return it;
    return null;
  }

  _quit() {
    if (this._quitArmed > performance.now()) { this._disarmQuit(); this.game.quitToMenu(); return; }
    this._quitArmed = performance.now() + 3200;
    const lbl = this.r.quitlbl;
    lbl.textContent = 'Click again to confirm';
    clearTimeout(this._quitT);
    this._quitT = setTimeout(() => this._disarmQuit(), 3200);
  }

  /** Desktop app: Quit game (click twice). Online, the room or match ends with the app. */
  _quitApp(btn) {
    const app = typeof window !== 'undefined' ? window.kineticDesktop : null;
    if (!app || typeof app.quit !== 'function') return;
    if (this._quitAppArmed > performance.now()) {
      this._disarmQuitApp();
      app.quit().catch(err => console.error('[menu] quit failed', err));
      return;
    }
    this._quitAppArmed = performance.now() + 3200;
    const lbl = btn && btn.querySelector('.lbl');
    const net = this.game.net;
    if (lbl) lbl.textContent = net && net.online && net.isHost ? 'Click again: ends the game for everyone' : 'Click again to quit';
    clearTimeout(this._quitAppT);
    this._quitAppT = setTimeout(() => this._disarmQuitApp(), 3200);
  }

  _disarmQuitApp() {
    this._quitAppArmed = 0;
    for (const k of ['quitapp', 'pzquitapp']) {
      const lbl = this.r && this.r[k] && this.r[k].querySelector('.lbl');
      if (lbl) lbl.textContent = 'Quit game';
    }
  }

  _disarmQuit() {
    this._quitArmed = 0;
    const net = this.game.net;
    if (this.r && this.r.quitlbl) this.r.quitlbl.textContent = net && net.online ? (net.isHost ? 'End the game for everyone' : 'Leave match') : 'Quit to menu';
  }

  _deploy() {
    const c = this._cfg;
    if (!c || !c.mapId) return;
    if (this.net.setupMode !== 'solo') {   // multiplayer: create the room / change its rules (no match starts here)
      this.net.createOrApply({ ...c });
      return;
    }
    // Must run synchronously inside the click handler (pointer lock needs the gesture).
    this.game.startMatch({
      mapId: c.mapId, mode: c.mode, botCount: c.botCount, difficulty: c.difficulty,
      scoreLimit: c.scoreLimit, timeLimit: c.timeLimit, arsenal: c.arsenal, pool: c.pool,
    });
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  // ================================================================== screens

  _go(name) {
    if (!this.built) this.init();
    if (name !== 'controls') this._bindCancel(false);
    this.screen = name;
    this._shownAt = performance.now();
    this.root.classList.add('open');
    this.root.dataset.screen = name;
    for (const k in this.screens) this.screens[k].classList.toggle('on', k === name);
    if (name === 'main') this._fillMain();
    else if (name === 'setup') this._syncSetup();
    else if (name === 'arsenal') this._syncArsenal();
    else if (name === 'settings') this._syncSettings();
    else if (name === 'controls') this._fillControls();
    else if (name === 'crosshair') this.xhs.show();
    this.net.onShow(name);
    this._disarmQuit();
    this._disarmQuitApp();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  /** Title screen with Play / Quick play / Settings / Controls. */
  showMain() {
    if (!this.built) this.init();
    this._origin = 'main';
    this._go('main');
  }

  /** Pause menu (Resume / Restart / Settings / Controls / Quit). */
  showPause() {
    if (!this.built) this.init();
    this._origin = 'pause';
    this._fillPause();
    this.net.fillPause();
    this._go('pause');
  }

  /** End-of-match screen with banner, scoreboard, Play again / Main menu. */
  showEnd(match) {
    if (!this.built) this.init();
    this._origin = this.game.net.online ? 'lobby' : 'main';
    this._fillEnd(match || this.game.match);
    this.net.fillEnd(match || this.game.match);
    this._go('end');
  }

  /**
   * Show the loading overlay.
   * @param {string} text label
   * @param {number} [progress] 0..1
   */
  showLoading(text = 'Loading', progress) {
    const l = this._ld;
    if (!this._ldVisible) {
      this._ldVisible = true;
      this.loading.classList.add('on');
      this._pickTip();
    }
    const label = String(text).toUpperCase();
    if (l.ldlabel.textContent !== label) l.ldlabel.textContent = label;
    const p = progress == null ? null : clamp(progress, 0, 1);
    this.loading.classList.toggle('indet', p === null || p <= 0.001);
    if (p !== null) {
      const q = Math.round(p * 200) / 200;
      if (q !== this._ldLast) {
        this._ldLast = q;
        l.ldfill.style.transform = `scaleX(${q})`;
        l.ldpct.textContent = Math.round(q * 100) + '%';
      }
    }
  }

  /** Hide the loading overlay. */
  hideLoading() {
    if (!this._ldVisible) return;
    this._ldVisible = false;
    this._ldLast = -1;
    this.loading.classList.remove('on');
  }

  /** Hide every menu screen (not the loading overlay). */
  hide() {
    if (!this.built) return;
    this.screen = null;
    this.root.classList.remove('open');
    this.root.dataset.screen = '';   // drops the per-screen scrim (and its backdrop blur)
    for (const k in this.screens) this.screens[k].classList.remove('on');
    this._disarmQuit();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  _pickTip() {
    this._ld.ldtip.textContent = 'TIP  —  ' + LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)];
  }

  // ================================================================== screen content

  _mapDef(id) {
    const maps = this.game.maps || [];
    return maps.find(m => m.id === id) || maps[0] || { id, name: id };
  }

  _summary() {
    const c = this._cfg;
    const def = this._mapDef(c.mapId);
    const lim = c.mode === 'escalation' ? 'FINISH THE LADDER' : c.scoreLimit ? c.scoreLimit + (c.mode === 'koth' ? ' POINTS' : ' FRAGS') : 'NO SCORE LIMIT';
    const lo = this.loadout.summary();   // spawn loadout rules ('' in Escalation)
    const mapName = this.net.setupMode !== 'solo' && c.mapVote === 'ban' ? 'MAP BAN VOTE' : (def.name || c.mapId).toUpperCase();
    return `${mapName} · ${modeShort(c.mode)} · ${c.botCount} BOT${c.botCount === 1 ? '' : 'S'} · ${c.difficulty.toUpperCase()}`
      + ` · ${lim} · ${c.timeLimit ? c.timeLimit + ' MIN' : 'NO TIME LIMIT'}`
      + ` · ARSENAL: ${this._arsenalName().toUpperCase()}${lo ? ' · ' + lo : ''}`;
  }

  _fillMain() {
    const c = this._cfg;
    const def = this._mapDef(c.mapId);
    this.r.quicksum.textContent = `${(def.name || '').toUpperCase()} · ${modeShort(c.mode)} · ${c.botCount} bots`;
    const bd = this.game.world && this.game.world.def;
    this.r.nowmap.textContent = ((bd && bd.name) || def.name || '').toUpperCase();
    this.r.nowsub.textContent = (bd && bd.subtitle) || def.subtitle || '';
  }

  _setCfg(key, value) {
    const c = this._cfg;
    if (key === 'arsenal') value = sanitizeArsenal(value);
    if (key === 'pool') value = sanitizePool(value);
    c[key] = value;
    const s = this.game.settings;
    const map = { mapId: 'map', mode: 'mode', botCount: 'bots', difficulty: 'difficulty', scoreLimit: 'scoreLimit', timeLimit: 'timeLimit', arsenal: 'botArsenal', pool: 'loadoutPool', mapVote: 'mpMapVote' };
    if (map[key]) s.set(map[key], value);
    this._syncSetup();
  }

  _syncSetup() {
    if (!this.built) return;
    const c = this._cfg, root = this.root;
    for (const card of root.querySelectorAll('.k-map')) card.classList.toggle('sel', card.dataset.map === c.mapId);
    const setSeg = (opt, value) => {
      const seg = root.querySelector(`.seg[data-opt="${opt}"]`);
      if (!seg) return;
      // make sure an unusual stored value still has a button
      if (!seg.querySelector(`[data-v="${value}"]`) && (opt === 'scoreLimit' || opt === 'timeLimit')) {
        const b = document.createElement('button');
        b.dataset.v = String(value);
        b.textContent = opt === 'timeLimit' ? value + 'm' : String(value);
        seg.insertBefore(b, seg.lastElementChild);
      }
      for (const b of seg.children) b.classList.toggle('on', b.dataset.v === String(value));
      seg.dataset.value = String(value);
    };
    setSeg('mode', c.mode);
    setSeg('difficulty', c.difficulty);
    // a multiplayer room can let the players ban maps instead (net/MapVote.js); the picked map is then only the default
    const room = this.net.setupMode !== 'solo';
    setSeg('mapVote', c.mapVote);
    this.r.mapvote.style.display = room ? '' : 'none';
    root.querySelector('.setup-maps').classList.toggle('voting', room && c.mapVote === 'ban');
    setSeg('scoreLimit', c.scoreLimit);
    setSeg('timeLimit', c.timeLimit);
    // Escalation ends on the last-tier kills: the score limit is fixed (read-only); King of the Hill counts points
    const locked = c.mode === 'escalation';
    const slSeg = root.querySelector('.seg[data-opt="scoreLimit"]');
    if (slSeg) { slSeg.classList.toggle('locked', locked); for (const b of slSeg.children) b.disabled = locked; }
    this.r.slout.textContent = locked ? 'Fixed: the weapon ladder' : c.mode === 'koth' ? 'Points' : '';
    const bots = root.querySelector('input[data-opt="bots"]');
    bots.value = String(c.botCount);
    this._paintRange(bots);
    this.r.botsout.textContent = String(c.botCount);
    this.r.diffout.textContent = DIFF_INFO[c.difficulty] || '';
    const red = Math.ceil(c.botCount / 2), blue = Math.floor(c.botCount / 2);
    this.r.botsnote.textContent = isTeamMode(c.mode)
      ? `You + ${blue} on Blue · ${red} on Red` + (c.mode === 'koth' ? ' · hold the zone' : '')
      : (c.botCount === 0 ? 'Solo practice — nobody shoots back'
        : `You vs ${c.botCount} bot${c.botCount === 1 ? '' : 's'}, ` + (c.mode === 'escalation' ? 'everyone climbs the same ladder' : 'all against all'));
    this._syncArsenal();
    this.loadout.syncCard();   // Escalation locks it: 'Fixed: the weapon ladder'
    this.r.summary.textContent = this._summary();
    if (this.screen === 'main') this._fillMain();
  }

  /** Name of the arsenal preset in force ('Custom' when the levels match none). */
  _arsenalName() {
    const p = matchArsenalPreset(this._cfg.arsenal);
    return p ? p.name : 'Custom';
  }

  /** Stacked spawn-mix bar segments (width = share, label when wide enough). */
  _mixBar(pct, minLabel) {
    return ARSENAL_IDS.filter(id => pct[id] > 0)
      .map(id => `<i style="flex:${pct[id]} 1 0;--wc:${arsColor(id)}">${pct[id] >= minLabel ? pct[id] + '%' : ''}</i>`).join('');
  }

  /** Refresh the setup-panel summary card and the arsenal editor from this._cfg.arsenal. */
  _syncArsenal() {
    if (!this.built) return;
    const a = this._cfg.arsenal;
    const pct = arsenalPercents(a);
    const preset = matchArsenalPreset(a);
    const r = this.r;
    r.arsout.textContent = preset ? preset.name : 'Custom';
    r.arsmix.innerHTML = this._mixBar(pct, 20);   // half-width card (beside Loadouts): label only the big shares
    r.arskey.innerHTML = ARSENAL_IDS.map(id =>
      `<span class="mk${pct[id] ? '' : ' off'}" style="--wc:${arsColor(id)}"><b>${pct[id]}%</b><small>${arsShort(id)}</small></span>`).join('');
    // editor
    r.arsmix2.innerHTML = this._mixBar(pct, 6);
    for (const id of ARSENAL_IDS) {
      const row = this.root.querySelector(`.ars-row[data-w="${id}"]`);
      if (!row) continue;
      const seg = row.querySelector('.seg');
      for (const b of seg.children) b.classList.toggle('on', b.dataset.v === a[id]);
      seg.dataset.value = a[id];
      row.classList.toggle('off', a[id] === 'off');
      row.querySelector('.ars-bar u').style.width = pct[id] + '%';
      r['arspct_' + id].textContent = pct[id] + '%';
    }
    for (const b of r.arspresets.children) b.classList.toggle('on', !!preset && b.dataset.preset === preset.id);
    const allOff = ARSENAL_IDS.every(id => a[id] === 'off');
    let note;
    if (allOff) note = 'Every weapon is off: bots spawn with the pistol only (they always carry one as a sidearm).';
    else if (a.rocket === 'off') note = 'No bot will spawn with a rocket launcher, and bots will not pick one up from its pad. You still can.';
    else note = `Rocket launchers: ${pct.rocket}% of bot spawns${a.rocket === 'rare' ? ', and bots are less keen to grab the rocket pad' : ''}. Weapons set to Off are also ignored by bots on pickup pads.`;
    r.arsnote.textContent = note;
    const top = ARSENAL_IDS.filter(id => pct[id] > 0).sort((x, y) => pct[y] - pct[x]).slice(0, 5);
    r.arssum.textContent = `${(preset ? preset.name : 'Custom').toUpperCase()} · ` + top.map(id => `${arsShort(id).toUpperCase()} ${pct[id]}%`).join(' · ');
    r.arstop.textContent = top.slice(0, 2).map(id => `${arsShort(id)} ${pct[id]}%`).join(' · ');
  }

  _paintRange(input) {
    const min = Number(input.min), max = Number(input.max);
    const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--pct', pct.toFixed(1) + '%');
  }

  _syncSettings() {
    if (!this.built) return;
    const s = this.game.settings;
    // the Glow (bloom) and Motion blur sliders have no effect on presets without them (Low, or what 'auto' picked)
    const q = resolveQuality(s.get('quality'), this.game.gpu);
    for (const [key, on] of [['glow', q.bloom], ['motionBlur', q.ao > 0 || q.volumetric > 0]]) {
      const el = this.root.querySelector(`[data-set="${key}"]`), row = el && el.closest('.set-row');
      if (row) row.classList.toggle('dim', !on);
    }
    for (const gr of SETTINGS_SPEC) {
      for (const it of gr.items) {
        const el = this.root.querySelector(`[data-set="${it.key}"]`);
        if (!el) continue;
        const v = s.get(it.key);
        if (it.type === 'range') {
          el.value = String(v);
          this._paintRange(el);
          this._showValue(it, Number(v));
        } else if (it.type === 'toggle') {
          el.classList.toggle('on', !!v);
          el.setAttribute('aria-checked', v ? 'true' : 'false');
        } else if (it.type === 'seg') {
          for (const b of el.children) b.classList.toggle('on', b.dataset.v === String(v));
        } else if (it.type === 'text') {
          if (document.activeElement !== el) el.value = String(v ?? '');
        } else if (it.type === 'color') {
          el.value = String(v);
          el.parentElement.style.setProperty('--sw', String(v));
        }
      }
    }
  }

  /** Controls screen: every rebindable action with its two key slots (click one, then press the new key). */
  _fillControls() {
    const b = this.game.input.bindings || {};
    const wait = this._binding;
    const slot = (action, i) => {
      const code = (b[action] || [])[i];
      const on = !!wait && wait.action === action && wait.slot === i;
      const label = on ? 'PRESS A KEY' : code ? keyLabel(code) : '—';
      return `<button class="kb${code ? '' : ' empty'}${on ? ' wait' : ''}" data-bind="${action}" data-slot="${i}" title="${i ? 'Second key' : 'Key'}: click, then press a key or mouse button">${esc(label)}</button>`;
    };
    const slots = action => Array.from({ length: MAX_KEYS_PER_ACTION }, (_, i) => slot(action, i)).join('');
    const fixed = [['Pause', ['ESC']], ['Cycle weapons', ['WHEEL']]];
    this.r.ctlkeys.innerHTML = BIND_GROUPS.map(gr => `<div class="k-sec">${gr.name}</div>`
      + gr.rows.map(([action, l]) => `<div class="key-row"><span>${esc(l)}</span><span class="keys">${slots(action)}</span></div>`).join('')
      + (gr.name === 'Interface'
        ? fixed.map(([l, ks]) => `<div class="key-row fixed"><span>${l}</span><span class="keys">${ks.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</span></div>`).join('')
        : '')).join('');
    if (!this._ctlNoteSticky) {
      this.r.ctlnote.textContent = isDesktopApp()
        ? 'Click a key slot, then press the new key or mouse button. Esc cancels, Backspace clears the slot.'
        : 'Click a key slot, then press the new key or mouse button. Esc cancels, Backspace clears. Ctrl, Alt and Win can be bound in the desktop app only.';
    }
  }

  /** A note under the Controls screen (kept for a few seconds, then the usual hint returns). */
  _ctlNote(text) {
    if (!this.r || !this.r.ctlnote) return;
    this.r.ctlnote.textContent = text;
    this._ctlNoteSticky = true;
    clearTimeout(this._ctlNoteT);
    this._ctlNoteT = setTimeout(() => {
      this._ctlNoteSticky = false;
      if (this.screen === 'controls') this._fillControls();
    }, 4200);
  }

  /** Start capturing the new key of a key slot. */
  _bindStart(btn) {
    this._binding = { action: btn.dataset.bind, slot: Number(btn.dataset.slot) || 0, at: performance.now() };
    this._fillControls();
  }

  /** Stop a capture without a change. */
  _bindCancel(refresh = true) {
    if (!this._binding) return;
    this._binding = null;
    if (refresh && this.screen === 'controls') this._fillControls();
  }

  _onBindKey(e) {
    if (!this._binding) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') { this._bindCancel(); return; }
    if (e.code === 'Backspace' || e.code === 'Delete') { this._bindSet(null); return; }
    this._bindSet(e.code);
  }

  _onBindMouse(e) {
    if (!this._binding || performance.now() - this._binding.at < 120) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this._swallow = { button: e.button, until: performance.now() + 600 };   // the click / context menu this press produces
    this._bindSet('Mouse' + e.button);
  }

  /**
   * Put `code` into the capturing slot (null clears it). The key leaves any other action that had it (one key, one
   * action); the overrides saved are the actions whose keys now differ from the defaults.
   */
  _bindSet(code) {
    const w = this._binding;
    this._binding = null;
    if (!w) return;
    if (code && !canBind(code)) {
      this._ctlNote(DESKTOP_ONLY_CODES.has(code)
        ? `${keyLabel(code)} is kept by the browser (tab shortcuts). Bind it in the KINETIC desktop app.`
        : `${keyLabel(code)} cannot be bound.`);
      this._fillControls();
      return;
    }
    const eff = resolveBindings(this.game.settings.get('keyBindings'));
    const list = eff[w.action].slice();
    const moved = [];
    if (code) {
      for (const a of Object.keys(eff)) {
        if (a === w.action || !eff[a].includes(code)) continue;
        eff[a] = eff[a].filter(c => c !== code);
        moved.push(a);
      }
      const j = list.indexOf(code);
      if (j >= 0) list.splice(j, 1);
      if (w.slot < list.length) list[w.slot] = code; else list.push(code);
    } else if (w.slot < list.length) {
      list.splice(w.slot, 1);
    }
    eff[w.action] = list.slice(0, MAX_KEYS_PER_ACTION);
    const over = {};
    for (const a of Object.keys(DEFAULT_BINDINGS)) {
      const d = DEFAULT_BINDINGS[a];
      if (eff[a].length !== d.length || eff[a].some((c, i) => c !== d[i])) over[a] = eff[a];
    }
    this.game.settings.set('keyBindings', over);
    if (moved.length) this._ctlNote(`${keyLabel(code)} was taken off ${moved.map(a => BIND_LABEL[a] || a).join(', ')}.`);
    else if (!code) this._ctlNote(`${BIND_LABEL[w.action] || w.action}: key cleared.`);
    this._fillControls();
  }

  _fillPause() {
    const g = this.game, m = g.match;
    if (!m) { this.r.pzinfo.innerHTML = ''; return; }
    const p = g.player;
    const row = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const tdm = isTeamMode(m.mode);
    const score = tdm ? `<span style="color:${hexOf(TEAM_COLORS[1])}">${m.teamScores[1] || 0}</span> : <span style="color:${hexOf(TEAM_COLORS[2])}">${m.teamScores[2] || 0}</span>`
      : m.mode === 'escalation' ? `Tier ${(p.tier | 0) + 1} / ${m.ladder ? m.ladder.length : 0}` : `${p.kills} kills`;
    this.r.pzinfo.innerHTML = row('Arena', esc(m.mapName || ''))
      + row('Mode', modeName(m.mode))
      + row('Score', score)
      + row('Time', Number.isFinite(m.timeLeft) ? fmtTime(m.timeLeft) + ' left' : fmtTime(g.time - m.startTime, false) + ' elapsed')
      + row('Bots', `${m.botCount} · ${esc(m.difficulty)}`);
    this.loadout.syncPause();
  }

  _fillEnd(m) {
    const g = this.game;
    if (!m) return;
    const rows = m.results && m.results.length ? m.results : g.getScoreboard();
    const tdm = isTeamMode(m.mode);
    let kind, title, sub, tone;
    if (tdm) {
      if (!m.winnerTeam) { title = 'Draw'; sub = 'Both teams finished level'; tone = 'draw'; }
      else {
        title = m.playerWon ? 'Victory' : 'Defeat';
        sub = `${TEAM_NAMES[m.winnerTeam] || 'Team'} team wins ${m.teamScores[1] || 0} – ${m.teamScores[2] || 0}`.replace(/^(\w)/, c => c.toUpperCase());
        tone = m.playerWon ? 'win' : 'lose';
      }
      kind = modeName(m.mode);
    } else {
      const w = m.winner;
      title = m.playerWon ? 'Victory' : m.draw ? 'Draw' : 'Match over';
      sub = w ? (m.playerWon ? `You won with ${w.kills} kills` : `${w.name} wins with ${w.kills} kills`) : m.draw ? 'Tied for first place' : '';
      if (w && m.mode === 'escalation') {
        const L = m.ladder ? m.ladder.length : 0;
        sub = m.reason === 'ladder' ? (m.playerWon ? 'You finished the ladder' : `${w.name} finished the ladder`) : (m.playerWon ? `You led on tier ${(w.tier | 0) + 1} / ${L}` : `${w.name} led on tier ${(w.tier | 0) + 1} / ${L}`);
      }
      tone = m.playerWon ? 'win' : m.draw ? 'draw' : 'lose';
      kind = modeName(m.mode);
    }
    const reason = m.reason === 'time' ? 'Time expired' : m.reason === 'score' ? 'Score limit reached' : m.reason === 'ladder' ? 'Last weapon kill' : '';
    this.r.endbanner.dataset.tone = tone;
    if (tdm && m.winnerTeam) this.r.endbanner.style.setProperty('--tc', hexOf(TEAM_COLORS[m.winnerTeam]));
    else this.r.endbanner.style.removeProperty('--tc');
    this.r.endkind.textContent = `${kind}${reason ? ' · ' + reason : ''}`;
    this.r.endtitle.textContent = title;
    this.r.endsub.textContent = sub;
    this.r.endinfo.textContent = `${(m.mapName || '').toUpperCase()} · ${m.botCount} BOTS · ${String(m.difficulty || '').toUpperCase()}`;
    this.r.endboard.innerHTML = scoreboardHTML(rows, m, {});

    const me = rows.find(r => r.isLocal);
    let stats = '';
    if (me) {
      const rank = rows.indexOf(me) + 1;
      const kd = me.deaths > 0 ? (me.kills / me.deaths).toFixed(2) : me.kills.toFixed(2);
      const tile = (l, v, cls = '') => `<div class="st ${cls}"><small>${l}</small><b>${v}</b></div>`;
      stats = `<div class="k-sec">Your performance</div><div class="st-grid">`
        + tile('Kills', me.kills, 'c') + tile('Deaths', me.deaths)
        + (m.mode === 'escalation' ? tile('Tier', (me.tier | 0) + 1 + ' <em>of ' + (m.ladder ? m.ladder.length : 0) + '</em>')
          : m.mode === 'koth' ? tile('Zone time', Math.round(me.zoneTime || 0) + 's') : tile('K/D', kd))
        + tile(tdm ? 'Team' : 'Placement', tdm ? esc(TEAM_NAMES[me.team] || 'Blue') : ordinal(rank) + ' <em>of ' + rows.length + '</em>', tdm ? '' : 'o')
        + '</div>';
    }
    this.r.endstats.innerHTML = stats;
  }
}

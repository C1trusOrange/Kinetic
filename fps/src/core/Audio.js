import * as THREE from 'three';
import { SOUND_BANK, SOUND_FILE } from './SoundBank.js';

/**
 * KINETIC audio: every sound effect is a real recording. They ship as one file (sounds/sfx.ogg, built from CC0 recordings by
 * tools/sounds/build_sounds.py) that init() decodes and cuts into AudioBuffers (1-5 variations per sound; SoundBank.js says
 * where each one is). Playback is plain BufferSource voices (optionally spatialised with a PannerNode) through a master compressor.
 *
 * The system degrades to a silent no-op when WebAudio is unavailable, the file cannot be loaded, or the context has not been
 * unlocked by a user gesture yet (headless tests never log errors because of it).
 *
 * Music: the tracks in music/ (MUSIC_TRACKS) are fetched, decoded and played through their own gain (music volume x master
 * volume), bypassing the effects compressor (playMusic / stopMusic).
 */

const PACK_SR = 48000;
const MAX_VOICES = 32;

/**
 * Music tracks: files in music/, fetched and decoded on first use.
 * menu loops on the main menu; victory / defeat play once at the end of a match.
 */
const MUSIC_TRACKS = {
  menu: 'music/kinetic_menu.ogg',
  victory: 'music/kinetic_victory.ogg',
  defeat: 'music/kinetic_defeat.ogg',
};

// ================================================================== sounds

/**
 * How each sound of the pack is played. vol (playback gain), ref / max (metres: 3D reference distance / audibility cut-off),
 * roll (rolloff), prio (voice stealing), cd (min seconds between plays), maxInst, pitchVar (random speed change), loop.
 * What a sound IS (which recordings, how loud) is decided in tools/sounds/recipes.py.
 */
const DEFAULTS = { vol: 1, ref: 4, max: 90, roll: 1, prio: 5, cd: 0, maxInst: 8, pitchVar: 0.06, loop: false };

const SOUNDS = {
  // guns
  pistol_fire: { vol: 0.95, ref: 11, max: 230, prio: 8, maxInst: 5, pitchVar: 0.04 },
  glock_fire: { vol: 0.72, ref: 7, max: 160, prio: 7, pitchVar: 0.05 },
  rifle_fire: { vol: 0.75, ref: 8, max: 190, prio: 7, pitchVar: 0.045 },
  smg_fire: { vol: 0.72, ref: 8, max: 170, prio: 7, pitchVar: 0.05 },
  shotgun_fire: { vol: 0.95, ref: 12, max: 240, prio: 8, maxInst: 4, pitchVar: 0.04 },
  drum_fire: { vol: 0.9, ref: 11, max: 220, prio: 8, maxInst: 5, pitchVar: 0.05 },
  sniper_fire: { ref: 20, max: 420, prio: 8, maxInst: 3, pitchVar: 0.03 },
  rail_fire: { ref: 20, max: 420, prio: 9, maxInst: 3, pitchVar: 0.03 },
  rocket_fire: { vol: 0.95, ref: 14, max: 260, prio: 8, maxInst: 3, pitchVar: 0.04 },
  rocket_loop: { vol: 0.55, ref: 6, prio: 4, loop: true },
  gale_fire: { vol: 0.95, ref: 12, max: 200, prio: 8, maxInst: 3, pitchVar: 0.05 },
  gale_reflect: { vol: 0.85, ref: 8, max: 120, prio: 8, cd: 0.1, maxInst: 3 },
  bow_draw: { vol: 0.42, max: 30, loop: true },
  bow_ready: { vol: 0.4, max: 30 },
  bow_fire: { vol: 0.85, ref: 6, max: 70, prio: 7, maxInst: 4, pitchVar: 0.05 },
  // Railgun charge, Tempest, Ion Blade
  rail_charge: { vol: 0.5, ref: 8, max: 120, prio: 6, loop: true },
  rail_ready: { vol: 0.6, ref: 6, max: 60, prio: 6 },
  arc_start: { vol: 0.8, ref: 8, max: 130, prio: 7, maxInst: 3, pitchVar: 0.04 },
  arc_loop: { vol: 0.55, ref: 6, max: 70, prio: 4, loop: true },
  arc_end: { vol: 0.55, ref: 6, max: 70, cd: 0.05 },
  arc_overheat: { vol: 0.9, ref: 8, max: 120, prio: 8, cd: 0.2, maxInst: 3 },
  arc_vent: { vol: 0.7, ref: 6, max: 80, prio: 6, cd: 0.2, maxInst: 2 },
  arc_zap: { vol: 0.55, ref: 5, max: 60, prio: 3, cd: 0.05, maxInst: 4 },
  arc_burst: { vol: 0.7, ref: 8, max: 110, prio: 6, cd: 0.3, maxInst: 3 },
  sword_swing: { vol: 0.75, ref: 6, max: 60, prio: 7, maxInst: 4 },
  sword_lunge: { vol: 0.9, ref: 8, max: 80, prio: 8, cd: 0.2, maxInst: 3 },
  sword_hum: { vol: 0.3, ref: 3, max: 25, prio: 3, loop: true },
  sword_clash: { vol: 0.7, ref: 5, max: 50, cd: 0.05, maxInst: 3 },
  // weapon handling
  dry_fire: { vol: 0.6, ref: 3, max: 40, prio: 4 },
  reload_start: { vol: 0.65, ref: 3, max: 45, prio: 4 },
  reload_insert: { vol: 0.7, ref: 3, max: 45, prio: 4 },
  reload_end: { vol: 0.7, ref: 3, max: 45, prio: 4 },
  pump: { vol: 0.8, max: 55 },
  bolt: { vol: 0.8, max: 55 },
  weapon_switch: { vol: 0.6, ref: 3, max: 40, prio: 3 },
  melee_swing: { vol: 0.7, max: 45, prio: 4 },
  // grenades and explosions
  grenade_pin: { vol: 0.7, ref: 3, max: 40, prio: 4 },
  grenade_throw: { vol: 0.75, max: 50, prio: 4 },
  grenade_bounce: { vol: 0.8, ref: 5, max: 65, prio: 4, cd: 0.05 },
  charge_arm: { vol: 0.6, ref: 3, max: 40, prio: 4 },
  charge_blast: { vol: 0.95, ref: 12, max: 220, prio: 9, maxInst: 3, pitchVar: 0.04 },
  vortex_deploy: { vol: 0.85, ref: 8, max: 130, prio: 7, maxInst: 3 },
  vortex_loop: { vol: 0.75, ref: 6, prio: 6, loop: true },
  vortex_collapse: { ref: 20, max: 420, prio: 10, maxInst: 2, pitchVar: 0.04 },
  static_burst: { vol: 0.95, ref: 12, max: 240, prio: 9, maxInst: 3, pitchVar: 0.05 },
  smoke_pop: { vol: 0.85, ref: 10, max: 120, prio: 6, maxInst: 3 },
  explosion: { ref: 22, max: 520, prio: 10, maxInst: 3, pitchVar: 0.05 },
  // hits, kills and deaths
  hitmarker: { vol: 0.88, ref: 1, max: 9999, prio: 9, cd: 0.03, pitchVar: 0.03 },
  headshot: { vol: 0.95, ref: 1, max: 9999, prio: 9, cd: 0.05, pitchVar: 0.015 },
  kill_confirm: { vol: 0.8, ref: 1, max: 9999, prio: 9, pitchVar: 0.012 },
  ringout: { vol: 0.8, ref: 1, max: 9999, prio: 9 },
  hurt: { vol: 0.92, ref: 1, max: 9999, prio: 9, cd: 0.06 },
  melee_hit: { vol: 0.9, ref: 5, max: 60, prio: 6 },
  sword_hit: { vol: 0.9, ref: 6, max: 70, prio: 8, cd: 0.04, maxInst: 4 },
  arrow_hit: { vol: 0.85, ref: 6, max: 70, prio: 6, cd: 0.03, maxInst: 4 },
  shock_hit: { vol: 0.7, max: 60, prio: 6, cd: 0.03 },
  splat: { vol: 0.9, ref: 6, prio: 8, cd: 0.08 },
  death: { vol: 0.95, ref: 1, max: 9999, prio: 10 },
  bot_death: { vol: 0.95, ref: 9, max: 130, prio: 8, maxInst: 4 },
  // bullet impacts
  impact_metal: { vol: 0.62, ref: 3, max: 55, prio: 2, cd: 0.02, maxInst: 5 },
  impact_concrete: { vol: 0.6, ref: 3, max: 50, prio: 2, cd: 0.02, maxInst: 5 },
  impact_stone: { vol: 0.6, ref: 3, max: 50, prio: 2, cd: 0.02, maxInst: 5 },
  impact_wood: { vol: 0.68, ref: 3, max: 50, prio: 2, cd: 0.02, maxInst: 5 },
  impact_dirt: { vol: 0.62, ref: 3, max: 45, prio: 2, cd: 0.02, maxInst: 4 },
  impact_sand: { vol: 0.58, ref: 3, max: 45, prio: 2, cd: 0.02, maxInst: 4 },
  impact_glass: { vol: 0.65, ref: 3, max: 55, prio: 2, cd: 0.03, maxInst: 4 },
  impact_grass: { vol: 0.52, ref: 3, max: 40, prio: 2, cd: 0.02, maxInst: 4 },
  impact_energy: { vol: 0.65, ref: 3, max: 55, prio: 2, cd: 0.02, maxInst: 4 },
  impact_robot: { vol: 0.78, max: 60, prio: 3, cd: 0.02, maxInst: 5 },
  // movement
  footstep: { vol: 0.5, ref: 2.5, max: 32, prio: 2, cd: 0.035, maxInst: 6, pitchVar: 0.1 },
  jump: { vol: 0.55, ref: 3, max: 35, prio: 3 },
  double_jump: { vol: 0.65, max: 45, prio: 4 },
  land: { vol: 0.6, ref: 3, max: 40, prio: 3 },
  land_hard: { vol: 0.9, ref: 5, max: 70, prio: 6 },
  wall_jump: { vol: 0.7, max: 45, prio: 4 },
  mantle: { vol: 0.7, max: 45, prio: 4 },
  slide: { vol: 0.55, ref: 3, max: 40, prio: 3, loop: true },
  wallrun: { vol: 0.5, ref: 3, max: 40, prio: 3, loop: true },
  grapple_fire: { vol: 0.85, ref: 6, max: 70, prio: 6 },
  grapple_attach: { vol: 0.9, ref: 6, max: 75, prio: 6 },
  grapple_reel: { vol: 0.45, max: 50, prio: 3, loop: true },
  grapple_release: { vol: 0.7, max: 50, prio: 4 },
  jumppad: { vol: 0.85, ref: 8, prio: 6 },
  spawn: { vol: 0.7, ref: 3, prio: 7 },
  // pickups
  pickup_health: { vol: 0.8, ref: 5, max: 60 },
  pickup_armor: { vol: 0.85, ref: 5, max: 60 },
  pickup_ammo: { vol: 0.8, ref: 5, max: 55 },
  pickup_weapon: { vol: 0.88, ref: 6, max: 70, prio: 6 },
  pickup_grenade: { vol: 0.8, ref: 5, max: 55 },
  // storm (Stratos)
  thunder_near: { ref: 60, max: 700, prio: 9, maxInst: 2, pitchVar: 0.05 },
  thunder_far: { vol: 0.9, ref: 80, max: 900, prio: 8, maxInst: 2, pitchVar: 0.05 },
  storm_warning: { vol: 0.7, ref: 12, max: 110, prio: 7 },
  // menus and match signals
  ui_hover: { vol: 0.3, ref: 1, max: 9999, prio: 6, cd: 0.02, pitchVar: 0.03 },
  ui_click: { vol: 0.55, ref: 1, max: 9999, prio: 7, pitchVar: 0.02 },
  match_start: { vol: 0.85, ref: 1, max: 9999, prio: 10 },
  match_end: { vol: 0.85, ref: 1, max: 9999, prio: 10 },
  tier_up: { vol: 0.8, ref: 1, max: 9999, prio: 10 },
  tier_down: { vol: 0.75, ref: 1, max: 9999, prio: 9 },
  hill_move: { vol: 0.8, ref: 1, max: 9999, prio: 9 },
  hill_capture: { vol: 0.75, ref: 1, max: 9999, prio: 9 },
  hill_lost: { vol: 0.75, ref: 1, max: 9999, prio: 9 },
  hill_contested: { vol: 0.6, ref: 1, max: 9999, prio: 7, cd: 0.8 },
  hill_tick: { vol: 0.5, ref: 1, max: 9999, prio: 6, cd: 0.25 },
};
for (const name in SOUNDS) SOUNDS[name] = { name, ...DEFAULTS, ...SOUNDS[name] };

const SOUND_NAMES = Object.keys(SOUNDS);

/** Cuts one variation out of the decoded pack; 3D sounds become one channel (theirs are identical). */
function cut(pack, [start, dur], channels) {
  const i = Math.round(start * PACK_SR), n = Math.min(Math.round(dur * PACK_SR), pack.length - i);
  const buf = new AudioBuffer({ length: n, numberOfChannels: channels, sampleRate: PACK_SR });
  for (let c = 0; c < channels; c++) buf.copyToChannel(pack.getChannelData(c).subarray(i, i + n), c);
  return buf;
}

// ================================================================== runtime

const NO_LOOP = { setVolume() {}, setRate() {}, setPosition() {}, stop() {} };
const _f = new THREE.Vector3();
const _u = new THREE.Vector3();

/** Sound effects and music: 3D positional playback, loops, voice limiting. */
export class AudioSystem {
  constructor(game) {
    this.game = game;
    /** True once the sound effects are decoded. */
    this.ready = false;
    /** False when WebAudio is unsupported (everything is a silent no-op). */
    this.enabled = typeof window !== 'undefined'
      && !!(window.OfflineAudioContext || window.webkitOfflineAudioContext)
      && !!(window.AudioContext || window.webkitAudioContext);
    /** @type {Map<string, AudioBuffer[]>} */
    this.buffers = new Map();
    this.stats = { sounds: 0, buffers: 0, bytes: 0, ms: 0 };
    this.masterVolume = 0.8;
    this.musicVolume = 0.6;
    /** Music state: track loads (name -> Promise<AudioBuffer|null>), the playing track, a token that cancels stale requests. */
    this._music = { loading: new Map(), current: null, token: 0 };
    this.ctx = null;
    this.voices = [];
    this.loops = new Set();
    this._warned = new Set();
    this._last = new Map();
    this._lastVar = new Map();
    this._hrtf = 0;
    this._pauseMuffle = 0;
    this._loopGain = 1;
    this._gesture = () => this._onGesture();
    if (this.enabled && typeof window !== 'undefined') {
      for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, this._gesture, { capture: true, passive: true });
    }
  }

  /** Load the sound pack and cut it up. Without it the game plays on in silence (music is separate). */
  async init() {
    if (!this.enabled) return;
    const t0 = performance.now();
    try {
      const res = await fetch(SOUND_FILE);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const pack = await new OAC(2, 1, PACK_SR).decodeAudioData(await res.arrayBuffer());
      let bytes = 0, count = 0;
      for (const name of SOUND_NAMES) {
        const { channels, at } = SOUND_BANK[name];
        const list = at.map(slot => cut(pack, slot, channels));
        this.buffers.set(name, list);
        for (const b of list) { bytes += b.length * b.numberOfChannels * 4; count++; }
      }
      this.stats = { sounds: this.buffers.size, buffers: count, bytes, ms: Math.round(performance.now() - t0) };
      this.ready = true;
    } catch (err) {
      console.warn('[audio] sound effects unavailable:', err && err.message);
    }
  }

  /** Create / resume the AudioContext. Safe to call repeatedly; call from user gestures. */
  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) this._createContext();
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      } catch { /* not allowed yet - a later gesture retries */ }
    }
  }

  _onGesture() {
    this.unlock();
    if (this.ctx && this.ctx.state === 'running') {
      for (const ev of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(ev, this._gesture, { capture: true });
    }
  }

  _createContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    let ctx = null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      try { ctx = new AC(); } catch (err) {
        this.enabled = false;
        console.warn('[audio] AudioContext unavailable; sound disabled', err && err.message);
        return;
      }
    }
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this._gain(this.masterVolume);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.14;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 20000;
    lp.Q.value = 0.5;
    const sfx = ctx.createGain();
    const loopBus = ctx.createGain();
    sfx.connect(master);
    loopBus.connect(master);
    master.connect(comp);
    comp.connect(lp);
    lp.connect(ctx.destination);
    // music skips the effects compressor (gunfire would pump it) and the pause muffle; it follows master volume
    const musicOut = ctx.createGain();
    musicOut.gain.value = this._musicGain();
    musicOut.connect(ctx.destination);
    this.musicOut = musicOut;
    this.master = master;
    this.sfx = sfx;
    this.loopBus = loopBus;
    this.muffle = lp;
  }

  _gain(v) {
    return Math.pow(Math.max(0, Math.min(1, v)), 1.5);
  }

  /** Master volume 0..1. */
  setMasterVolume(v) {
    this.masterVolume = Number.isFinite(v) ? v : 0.8;
    if (this.master) this.master.gain.setTargetAtTime(this._gain(this.masterVolume), this.ctx.currentTime, 0.02);
    if (this.musicOut) this.musicOut.gain.setTargetAtTime(this._musicGain(), this.ctx.currentTime, 0.02);
  }

  /** Music volume 0..1 (on top of the master volume). */
  setMusicVolume(v) {
    this.musicVolume = Number.isFinite(v) ? v : 0.6;
    if (this.musicOut) this.musicOut.gain.setTargetAtTime(this._musicGain(), this.ctx.currentTime, 0.02);
  }

  _musicGain() {
    return this._gain(this.masterVolume) * this._gain(this.musicVolume);
  }

  // ---------------------------------------------------------------- music

  /**
   * Play a music track (MUSIC_TRACKS key), fading out whatever plays now. A looping track that is already playing
   * keeps going. Safe before the first user gesture: the context starts suspended and the track begins once it runs.
   * @param {string} name
   * @param {{loop?: boolean, fadeIn?: number}} [o]
   */
  playMusic(name, { loop = true, fadeIn = 0.8 } = {}) {
    if (!this.enabled || !MUSIC_TRACKS[name]) return;
    const m = this._music;
    if (m.current && m.current.name === name && m.current.loop && loop) return;
    this.stopMusic(0.8);
    const token = m.token;
    this.unlock();
    this._loadMusic(name).then(buf => {
      const ctx = this.ctx;
      if (!buf || !ctx || token !== m.token) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = loop;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(1, ctx.currentTime + fadeIn);
      src.connect(g);
      g.connect(this.musicOut);
      const cur = { name, loop, src, gain: g };
      src.onended = () => {
        if (m.current === cur) m.current = null;
        try { g.disconnect(); } catch { /* already gone */ }
      };
      src.start();
      m.current = cur;
    });
  }

  /** Fade the current track out; a track that is still loading will not start. @param {number} [fade] seconds */
  stopMusic(fade = 0.8) {
    const m = this._music;
    m.token++;
    const cur = m.current;
    m.current = null;
    if (!cur || !this.ctx) return;
    const t = this.ctx.currentTime;
    const gp = cur.gain.gain;
    gp.cancelScheduledValues(t);
    gp.setValueAtTime(gp.value, t);
    gp.linearRampToValueAtTime(0, t + fade);
    try { cur.src.stop(t + fade + 0.05); } catch { /* already stopped */ }
  }

  /** Fetch + decode tracks ahead of time (e.g. victory / defeat while a match loads). @param {string[]} names */
  preloadMusic(names) {
    if (!this.enabled) return;
    this.unlock();
    for (const n of names) if (MUSIC_TRACKS[n]) this._loadMusic(n);
  }

  /** @returns {Promise<AudioBuffer|null>} the decoded track (null when it is missing or cannot be decoded) */
  _loadMusic(name) {
    const m = this._music;
    let p = m.loading.get(name);
    if (!p) {
      p = fetch(MUSIC_TRACKS[name])
        .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then(data => this.ctx.decodeAudioData(data))
        .catch(err => { console.warn(`[audio] music '${name}' unavailable:`, err && err.message); return null; });
      m.loading.set(name, p);
    }
    return p;
  }

  _warnUnknown(name) {
    if (this._warned.has(name)) return;
    this._warned.add(name);
    console.warn(`[audio] unknown sound '${name}'`);
  }

  _pickBuffer(def, list) {
    const n = list.length;
    let i = Math.floor(Math.random() * n);
    if (n > 1) {
      const last = this._lastVar.get(def.name);
      if (i === last) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
      this._lastVar.set(def.name, i);
    }
    return list[i];
  }

  _setPannerPos(pn, p) {
    if (pn.positionX) {
      pn.positionX.value = p.x;
      pn.positionY.value = p.y;
      pn.positionZ.value = p.z;
    } else {
      pn.setPosition(p.x, p.y, p.z);
    }
  }

  _makePanner(def, position, dist) {
    const ctx = this.ctx;
    const pn = ctx.createPanner();
    const hrtf = this._hrtf < 10;
    pn.panningModel = hrtf ? 'HRTF' : 'equalpower';
    pn.distanceModel = 'inverse';
    pn.refDistance = def.ref;
    pn.rolloffFactor = def.roll;
    pn.maxDistance = 100000;
    this._setPannerPos(pn, position);
    pn._hrtf = hrtf;
    return pn;
  }

  /**
   * Play a one-shot. With `position` (Vector3-like) it is spatialised (distance attenuation, panning,
   * air-absorption low-pass). Returns a voice handle ({stop()}) or null when nothing was played.
   */
  play(name, { position = null, volume = 1, rate = 1 } = {}) {
    const def = SOUNDS[name];
    if (!def) { this._warnUnknown(name); return null; }
    const ctx = this.ctx;
    if (!ctx || !this.ready || ctx.state !== 'running') return null;
    const list = this.buffers.get(name);
    if (!list) return null;
    const now = ctx.currentTime;
    if (def.cd > 0) {
      const last = this._last.get(name);
      if (last !== undefined && now - last < def.cd) return null;
    }
    let dist = 0;
    if (position) {
      const cp = this.game.camera.position;
      const dx = position.x - cp.x, dy = position.y - cp.y, dz = position.z - cp.z;
      dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > def.max) return null;
      // inaudible after distance attenuation
      const att = def.ref / (def.ref + def.roll * Math.max(0, dist - def.ref));
      if (att * volume * def.vol < 0.006) return null;
    }
    // per-name instance cap + global voice limit (steal the lowest priority / oldest)
    let inst = 0;
    for (let i = 0; i < this.voices.length; i++) if (this.voices[i].name === name) inst++;
    if (inst >= def.maxInst) return null;
    if (this.voices.length >= MAX_VOICES) {
      let victim = null;
      for (const v of this.voices) {
        if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.start < victim.start)) victim = v;
      }
      if (victim.prio > def.prio) return null;
      this._stopVoice(victim, 0.008);
    }
    this._last.set(name, now);

    const buf = this._pickBuffer(def, list);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * def.pitchVar);
    const gain = ctx.createGain();
    gain.gain.value = volume * def.vol * (0.9 + Math.random() * 0.2);
    src.connect(gain);
    let node = gain;
    let panner = null;
    let lp = null;
    if (position) {
      if (dist > 25) {
        lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = Math.max(2200, 18000 / (1 + (dist - 25) / 45));
        lp.Q.value = 0.4;
        node.connect(lp);
        node = lp;
      }
      panner = this._makePanner(def, position, dist);
      if (panner._hrtf) this._hrtf++;
      node.connect(panner);
      node = panner;
    }
    node.connect(this.sfx);
    const voice = { name, src, gain, panner, lp, prio: def.prio, start: now, stopped: false };
    src.onended = () => this._releaseVoice(voice);
    this.voices.push(voice);
    src.start(now);
    return voice;
  }

  _stopVoice(v, fade = 0.02) {
    if (v.stopped) return;
    v.stopped = true;
    // leave the active list immediately (the source node is released when it actually ends)
    const i = this.voices.indexOf(v);
    if (i >= 0) {
      this.voices[i] = this.voices[this.voices.length - 1];
      this.voices.pop();
    }
    const t = this.ctx.currentTime;
    try {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setTargetAtTime(0, t, fade * 0.4);
      v.src.stop(t + fade * 2);
    } catch { /* already ended */ }
  }

  _releaseVoice(v) {
    const i = this.voices.indexOf(v);
    if (i >= 0) {
      this.voices[i] = this.voices[this.voices.length - 1];
      this.voices.pop();
    }
    if (v.panner && v.panner._hrtf) this._hrtf = Math.max(0, this._hrtf - 1);
    v.src.onended = null;
    try {
      v.src.disconnect();
      v.gain.disconnect();
      if (v.lp) v.lp.disconnect();
      if (v.panner) v.panner.disconnect();
    } catch { /* ignore */ }
  }

  /**
   * Start a looping sound (slide, wallrun, grapple_reel, rocket_loop). Returns a handle with
   * setVolume(v), setRate(r), setPosition(v3), stop().
   */
  playLoop(name, { volume = 1, rate = 1, position = null } = {}) {
    const def = SOUNDS[name];
    if (!def) { this._warnUnknown(name); return NO_LOOP; }
    const ctx = this.ctx;
    if (!ctx || !this.ready) return NO_LOOP;
    const list = this.buffers.get(name);
    if (!list || !def.loop) {
      if (!def.loop && !this._warned.has(name + ':loop')) {
        this._warned.add(name + ':loop');
        console.warn(`[audio] '${name}' is not a loop sound`);
      }
      return NO_LOOP;
    }
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = src.buffer.duration;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(volume * def.vol, now, 0.04);
    src.connect(gain);
    let panner = null;
    if (position) {
      panner = this._makePanner(def, position, 0);
      gain.connect(panner);
      panner.connect(this.loopBus);
    } else {
      gain.connect(this.loopBus);
    }
    src.start(now, Math.random() * src.buffer.duration * 0.9);
    let stopped = false;
    let lastVol = volume, lastRate = rate;
    const loop = {
      setVolume: (v) => {
        if (stopped || Math.abs(v - lastVol) < 0.004) return;
        lastVol = v;
        gain.gain.setTargetAtTime(v * def.vol, ctx.currentTime, 0.05);
      },
      setRate: (r) => {
        if (stopped || Math.abs(r - lastRate) < 0.004) return;
        lastRate = r;
        src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.06);
      },
      setPosition: (p) => {
        if (stopped || !panner || !p) return;
        this._setPannerPos(panner, p);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        this.loops.delete(loop);
        const t = ctx.currentTime;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setTargetAtTime(0, t, 0.03);
          src.stop(t + 0.15);
        } catch { /* ignore */ }
        src.onended = () => {
          try { src.disconnect(); gain.disconnect(); if (panner) panner.disconnect(); } catch { /* ignore */ }
        };
      },
    };
    this.loops.add(loop);
    return loop;
  }

  /** Stop every loop (match end / quit). */
  stopAllLoops() {
    for (const l of Array.from(this.loops)) l.stop();
  }

  /** Update the listener from game.camera; muffles the mix while paused and mutes loops outside play. */
  update(dt) {
    const ctx = this.ctx;
    if (!ctx) return;
    const cam = this.game.camera;
    const L = ctx.listener;
    const p = cam.position;
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) {
      L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
      L.forwardX.value = _f.x; L.forwardY.value = _f.y; L.forwardZ.value = _f.z;
      L.upX.value = _u.x; L.upY.value = _u.y; L.upZ.value = _u.z;
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(_f.x, _f.y, _f.z, _u.x, _u.y, _u.z);
    }
    if (!this.muffle) return;
    const st = this.game.state;
    const wantMuffle = st === 'paused' ? 1 : 0;
    // 'ended' keeps loops only for the slow-mo tail (game._endTimer > 0); the results screen is silent.
    const wantLoops = st === 'playing' || (st === 'ended' && this.game._endTimer > 0) ? 1 : 0;
    const k = 1 - Math.exp(-8 * Math.min(dt, 0.1));
    this._pauseMuffle += (wantMuffle - this._pauseMuffle) * k;
    this._loopGain += (wantLoops - this._loopGain) * k;
    this.muffle.frequency.value = 20000 * Math.pow(650 / 20000, this._pauseMuffle);
    this.loopBus.gain.value = this._loopGain;
  }

  /** Test / tooling access to the decoded buffers. */
  getBuffers(name) {
    return this.buffers.get(name) || [];
  }
}

/** Names of every sound (for tools/tests). */
export const SOUND_LIST = SOUND_NAMES.slice();
export const LOOP_SOUNDS = SOUND_NAMES.filter(n => SOUNDS[n].loop);

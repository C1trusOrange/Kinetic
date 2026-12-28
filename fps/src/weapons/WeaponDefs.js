/**
 * Weapon definitions for KINETIC (shared by the player's WeaponSystem, bots, HUD and pickups).
 *
 * Field reference (see ARCHITECTURE.md 6.5):
 *   spread {hip, ads, moving, air, perShot, max, recovery}
 *       half-angle cone in radians. hip = standing still, moving = at full walk speed, air = airborne,
 *       ads = fully aimed. perShot is added to the "bloom" after each shot (capped so the total never
 *       exceeds `max`) and bloom decays by `recovery` radians per second.
 *   recoil {pitch, yaw, adsScale}  radians of aim kick per shot (yaw is randomised +-), adsScale multiplies it while aiming.
 *   falloff {start, end, min}      damage multiplier falls linearly from 1 to `min` between start..end meters.
 *   bot {minRange, maxRange, preferredRange, burst, burstPause, aimTime}  hints for the AI.
 *
 * Extra (optional) tuning fields used by the player's viewmodel: `flash`, `view` {kick, eject, shake}, plus timing fields
 * `cycleDelay` / `cycleTime` (pump & bolt), `reloadStart` / `shellTime` / `reloadEnd` (shell reloads),
 * `reloadEmptyExtra` (extra seconds when the magazine is empty), `scoped` (full scope overlay), `loadout: false` (weapon
 * pads only: the weapon is never part of a spawn loadout, the loadout pool or the bot spawn arsenal; LOADOUT_IDS).
 * `burst {count, rate, cooldown, ads}` (P-9 Hornet: aiming down sights turns a trigger pull into a burst).
 * `melee {reach, halfAngle, hitAt, time}` + `lunge {range, angle, speed, maxTime, damage, cooldown, carry}` + `noAds` (Ion Blade:
 * kind 'melee', see weapons/special/sword.js). `arrow {speed, minSpeed, gravity, stick}` + `ammoName` (Kestrel: kind 'arrow', a drawn projectile with drop; HUD label of a
 * battery weapon's ammo). `ramp {at, damage, grace, colors}` + `battery` + `heat {overheat, coolDelay, coolRate, lockout, ventTime}` (Tempest:
 * damage ramps up on one target, no magazine - heat and a vent instead of reloads, see weapons/special/arc.js).
 * Special mechanics: `speedBonus {from, to, damage, spread, rate, tracerHot}` (Slipstream: horizontal speed scales damage,
 * spread and fire rate, see weapons/special/smg.js) and `charge {time, minFrac, minDamage, auto, holdLimit, fovSqueeze}` +
 * `pierce {entities, entityFalloff, wall}` (Javelin: hold to charge, release for a piercing beam, see weapons/special/rail.js).
 */

import { WEAPON_IDS } from '../core/constants.js';

/** Weapon ids in ascending slot order (single source of truth: constants.WEAPON_IDS). Key = `weapon${WEAPONS[id].slot}`. */
export const WEAPON_ORDER = WEAPON_IDS.slice();

export const WEAPONS = {
  // ---- Viper .50: hand cannon (id stays 'pistol': saved loadouts, the online protocol and Escalation's tier 0 use it)
  pistol: {
    id: 'pistol',
    name: 'Viper .50',
    slot: 1,
    kind: 'hitscan',
    auto: false,
    damage: 48,                // 3 body shots; a headshot (96) + any body hit kills
    headshotMult: 2,
    pellets: 1,
    fireRate: 2.6,
    magSize: 7,
    reserveMax: 42,            // finite: an endless hand cannon on every spawn would outclass the other sidearms
    reserveStart: 28,
    reloadTime: 1.55,
    reloadEmptyExtra: 0.25,
    reloadMode: 'mag',
    spread: { hip: 0.011, ads: 0.0014, moving: 0.024, air: 0.042, perShot: 0.022, max: 0.075, recovery: 0.06 },
    recoil: { pitch: 0.048, yaw: 0.011, adsScale: 0.75 },
    falloff: { start: 18, end: 50, min: 0.5 },
    range: 250,
    adsZoom: 0.82,
    adsSensitivity: 0.84,
    adsTime: 0.14,
    equipTime: 0.3,
    tracerColor: 0xffe9a8,
    sound: 'pistol_fire',
    projectile: null,
    bot: { minRange: 0, maxRange: 50, preferredRange: 18, burst: 1, burstPause: 0.42, aimTime: 0.34 },
    flash: { size: 0.24, light: 3.4, color: 0xffc27a, time: 0.06 },
    view: { kick: 1.6, eject: 'brass', shake: 0.12 },
  },

  rifle: {
    id: 'rifle',
    name: 'AR-7 Pulse',
    slot: 2,
    kind: 'hitscan',
    auto: true,
    damage: 20,                // 5 body shots up close; ~17.8 at 20 m, ~8.8 (the old floor) at 60 m+
    headshotMult: 2,
    pellets: 1,
    fireRate: 11,
    magSize: 32,
    reserveMax: 224,
    reserveStart: 96,
    reloadTime: 1.9,
    reloadEmptyExtra: 0.3,
    reloadMode: 'mag',
    spread: { hip: 0.0125, ads: 0.0022, moving: 0.022, air: 0.038, perShot: 0.0034, max: 0.055, recovery: 0.02 },
    recoil: { pitch: 0.0095, yaw: 0.0034, adsScale: 0.62 },
    falloff: { start: 10, end: 60, min: 0.44 },
    range: 250,
    adsZoom: 0.78,
    adsSensitivity: 0.78,
    adsTime: 0.16,
    equipTime: 0.34,
    tracerColor: 0x8feaff,
    sound: 'rifle_fire',
    projectile: null,
    bot: { minRange: 0, maxRange: 60, preferredRange: 24, burst: 6, burstPause: 0.4, aimTime: 0.32 },
    flash: { size: 0.22, light: 3.0, color: 0x9fe8ff, time: 0.045 },
    view: { kick: 0.8, eject: 'brass', shake: 0.05 },
  },

  shotgun: {
    id: 'shotgun',
    name: 'Breacher 12',
    slot: 3,
    kind: 'hitscan',
    auto: false,
    damage: 12.5,              // 9 pellets: 112 at most, a point-blank one-shot needs 8 of 9 (50 armour survives it)
    headshotMult: 1.5,
    pellets: 9,
    fireRate: 0.85,            // pump: 1.18 s shot to shot (cycleDelay + cycleTime = 0.86 s of pump animation)
    magSize: 6,
    reserveMax: 36,
    reserveStart: 18,
    reloadTime: 3.4,
    reloadMode: 'shell',
    reloadStart: 0.42,
    shellTime: 0.46,
    reloadEnd: 0.34,
    cycleDelay: 0.16,
    cycleTime: 0.7,
    spread: { hip: 0.048, ads: 0.034, moving: 0.06, air: 0.08, perShot: 0.0, max: 0.085, recovery: 0.2 },
    recoil: { pitch: 0.075, yaw: 0.012, adsScale: 0.75 },
    falloff: { start: 7, end: 27, min: 0.12 },
    range: 60,
    adsZoom: 0.9,
    adsSensitivity: 0.9,
    adsTime: 0.18,
    equipTime: 0.42,
    tracerColor: 0xffc890,
    sound: 'shotgun_fire',
    projectile: null,
    bot: { minRange: 0, maxRange: 20, preferredRange: 7, burst: 1, burstPause: 0.45, aimTime: 0.36 },
    flash: { size: 0.36, light: 4.2, color: 0xffb060, time: 0.06 },
    view: { kick: 1.5, eject: 'shell', shake: 0.45, fovPunch: 1.4 },
  },

  sniper: {
    id: 'sniper',
    name: 'Longbow',
    slot: 4,
    kind: 'hitscan',
    auto: false,
    loadout: false,            // weapon pads only: never in a spawn loadout or the bot spawn arsenal (weapons/Loadout.js)
    damage: 100,
    headshotMult: 2.5,
    pellets: 1,
    fireRate: 0.8,             // bolt: 1.25 s shot to shot
    magSize: 5,
    reserveMax: 10,            // one spare magazine at pickup (10 rounds in all), up to two after pad top-ups
    reserveStart: 5,
    reloadTime: 2.8,
    reloadEmptyExtra: 0.0,
    reloadMode: 'mag',
    cycleDelay: 0.32,
    cycleTime: 0.72,           // scope comes back ~0.1 s before the next shot is allowed (lock 0.32 + 0.8 x 0.72, ADS 0.24)
    scoped: true,
    spread: { hip: 0.045, ads: 0.0002, moving: 0.07, air: 0.11, perShot: 0.02, max: 0.12, recovery: 0.12 },
    recoil: { pitch: 0.055, yaw: 0.008, adsScale: 0.5 },
    falloff: null,
    range: 600,
    adsZoom: 0.27,
    adsSensitivity: 0.3,
    adsTime: 0.24,
    equipTime: 0.5,
    tracerColor: 0xb8f0ff,
    sound: 'sniper_fire',
    projectile: null,
    bot: { minRange: 20, maxRange: 130, preferredRange: 55, burst: 1, burstPause: 0.9, aimTime: 0.65 },
    flash: { size: 0.3, light: 3.8, color: 0xb8e8ff, time: 0.06 },
    view: { kick: 1.6, eject: 'brass', shake: 0.5, fovPunch: 1.2 },
  },

  rocket: {
    id: 'rocket',
    name: 'Hammer',
    slot: 5,
    kind: 'projectile',
    auto: false,
    damage: 105,
    headshotMult: 1,
    pellets: 1,
    fireRate: 1.1,
    magSize: 4,
    reserveMax: 16,
    reserveStart: 8,
    reloadTime: 2.9,
    reloadEmptyExtra: 0.0,
    reloadMode: 'mag',
    spread: { hip: 0.004, ads: 0.0015, moving: 0.008, air: 0.012, perShot: 0.0, max: 0.02, recovery: 0.1 },
    recoil: { pitch: 0.05, yaw: 0.008, adsScale: 0.7 },
    falloff: null,
    range: 300,
    adsZoom: 0.88,
    adsSensitivity: 0.85,
    adsTime: 0.2,
    equipTime: 0.5,
    tracerColor: 0xffb060,
    sound: 'rocket_fire',
    projectile: { speed: 42, splashRadius: 4.8, splashDamage: 95, knockback: 15, selfScale: 0.35 },
    bot: { minRange: 6, maxRange: 65, preferredRange: 22, burst: 1, burstPause: 0.55, aimTime: 0.42 },
    flash: { size: 0.46, light: 5.0, color: 0xff9a4a, time: 0.07 },
    view: { kick: 1.9, eject: null, shake: 0.55, fovPunch: 1.8 },
  },

  smg: {
    id: 'smg',
    name: 'VX-3 Slipstream',
    slot: 6,
    kind: 'hitscan',
    auto: true,
    damage: 10,
    headshotMult: 1.75,
    pellets: 1,
    fireRate: 16,
    magSize: 36,
    reserveMax: 216,
    reserveStart: 108,
    reloadTime: 1.5,
    reloadEmptyExtra: 0.25,
    reloadMode: 'mag',
    spread: { hip: 0.014, ads: 0.006, moving: 0.016, air: 0.016, perShot: 0.0026, max: 0.05, recovery: 0.03 },
    recoil: { pitch: 0.0045, yaw: 0.003, adsScale: 0.85 },
    falloff: { start: 11, end: 34, min: 0.5 },
    range: 120,
    adsZoom: 0.92,
    adsSensitivity: 0.92,
    adsTime: 0.1,
    equipTime: 0.22,
    tracerColor: 0xffcf3a,
    sound: 'smg_fire',
    projectile: null,
    // momentum: b = clamp((speed - from) / (to - from), 0, 1); damage x(1 + damage*b), spread x(1 - spread*b), rate x(1 + rate*b)
    speedBonus: { from: 7, to: 12, damage: 0.4, spread: 0.55, rate: 0.15, tracerHot: 0xffffff },
    bot: { minRange: 0, maxRange: 32, preferredRange: 14, burst: 9, burstPause: 0.28, aimTime: 0.26 },
    flash: { size: 0.18, light: 2.8, color: 0xffc060, time: 0.04 },
    view: { kick: 0.55, eject: 'brass', shake: 0.03 },
  },

  rail: {
    id: 'rail',
    name: 'Javelin',
    slot: 8,
    kind: 'hitscan',
    auto: false,
    damage: 130,                // at full charge
    headshotMult: 1.6,
    pellets: 1,
    fireRate: 0.8,              // post-shot cooldown 1.25 s
    magSize: 4,
    reserveMax: 16,
    reserveStart: 8,
    reloadTime: 2.7,
    reloadEmptyExtra: 0.2,
    reloadMode: 'mag',
    // hold fire to charge (`time` s to 100%), release to shoot; below `minFrac` the release cancels (no ammo spent).
    // dmg = minDamage + (damage - minDamage) * power^1.2; `auto` = fires by itself at 100%; `holdLimit` seconds max hold at 100%
    charge: { time: 0.7, minFrac: 0.4, minDamage: 34, auto: true, holdLimit: 1.2, fovSqueeze: 0.06 },
    // the beam continues through up to `entities` targets (each x entityFalloff) and `wall` metres of thin cover (full charge only)
    pierce: { entities: 3, entityFalloff: 0.8, wall: 0.9 },
    spread: { hip: 0.012, ads: 0.0005, moving: 0.03, air: 0.05, perShot: 0.03, max: 0.06, recovery: 0.15 },
    recoil: { pitch: 0.085, yaw: 0.01, adsScale: 0.6 },
    falloff: null,
    range: 400,
    adsZoom: 0.6,
    adsSensitivity: 0.55,
    adsTime: 0.2,
    equipTime: 0.55,
    tracerColor: 0xc8f4ff,
    sound: 'rail_fire',
    chargeSound: 'rail_charge',
    projectile: null,
    bot: { minRange: 10, maxRange: 120, preferredRange: 42, burst: 1, burstPause: 0.9, aimTime: 0.55, charge: 0.95 },
    flash: { size: 0.55, light: 6.0, color: 0xbfeaff, time: 0.09 },
    view: { kick: 2.0, eject: null, shake: 0.5 },
  },

  // ---- Tempest: continuous chain-lightning beam (kind 'beam': one tick per 1/fireRate while the trigger is held).
  // Inferno-Dragon ramp: the longer the beam stays on ONE target, the harder it hits; heat instead of a magazine.
  arc: {
    id: 'arc',
    name: 'Tempest',
    slot: 7,
    kind: 'beam',
    auto: true,
    damage: 7.5,               // per tick at the top ramp stage (180 dps); `ramp` holds every stage
    headshotMult: 1,
    pellets: 1,
    fireRate: 24,
    // damage per tick by seconds on the same target: stage i from ramp.at[i] (60 / 105 / 180 dps). The ramp starts over on
    // a new target, after `grace` s off target, or when the trigger is released. Chain arcs always use stage 0.
    ramp: { at: [0, 0.6, 1.2], damage: [2.5, 4.4, 7.5], grace: 0.2, colors: [0x7fe3ff, 0xa98bff, 0xff7ae0] },
    // no magazine: the cells feed the beam directly (`battery`; magSize is only the internal feed chunk, the HUD shows
    // ammo + reserve as one number). Heat: `overheat` s of continuous fire fills it; it cools at `coolRate` per second
    // `coolDelay` s after the trigger is released; full heat = `lockout` s without firing; R vents in `ventTime` s.
    battery: true,
    heat: { overheat: 3.0, coolDelay: 0.3, coolRate: 0.5, lockout: 2.0, ventTime: 0.9 },
    magSize: 60,
    reserveMax: 300,
    reserveStart: 180,
    reloadTime: 0.9,
    reloadEmptyExtra: 0,
    reloadMode: 'mag',
    spread: { hip: 0.006, ads: 0.003, moving: 0.012, air: 0.02, perShot: 0, max: 0.03, recovery: 0.1 },
    recoil: { pitch: 0.0006, yaw: 0.0016, adsScale: 0.8 },     // a beam must not climb off its target: tiny pitch, jitter in yaw
    falloff: { start: 14, end: 24, min: 0.55 },
    range: 26,
    beam: { chainRadius: 6.5, chainMax: 2, chainScale: 0.55, color: 0x7fe3ff, core: 0xffffff, width: 0.085, jitter: 0.2, eventInterval: 0.5 },
    adsZoom: 0.92,
    adsSensitivity: 0.9,
    adsTime: 0.12,
    equipTime: 0.4,
    tracerColor: 0x9fe8ff,
    sound: 'arc_start',
    loop: 'arc_loop',
    projectile: null,
    // bots hold the beam long enough to reach the top stage (55 ticks = 2.3 s) and let go before it overheats
    bot: { minRange: 0, maxRange: 20, preferredRange: 9, burst: 55, burstPause: 0.7, aimTime: 0.26 },
    flash: { size: 0.16, light: 2.2, color: 0x8fe8ff, time: 0.04 },
    view: { kick: 0.25, eject: null, shake: 0.06 },
  },

  // ---- Gale: repulsor cone (kind 'blast'): shoves enemies, reflects rockets / grenades, pushes the shooter off surfaces
  gale: {
    id: 'gale',
    name: 'Gale',
    slot: 9,
    kind: 'blast',
    auto: false,
    damage: 42,
    headshotMult: 1,
    pellets: 1,
    fireRate: 1.15,
    magSize: 5,
    reserveMax: 20,
    reserveStart: 10,
    reloadTime: 2.3,
    reloadEmptyExtra: 0.3,
    reloadMode: 'mag',
    spread: { hip: 0, ads: 0, moving: 0, air: 0, perShot: 0, max: 0, recovery: 1 },
    recoil: { pitch: 0.06, yaw: 0.006, adsScale: 0.7 },
    falloff: null,
    range: 12,
    adsZoom: 0.95,
    adsSensitivity: 0.95,
    adsTime: 0.14,
    equipTime: 0.4,
    tracerColor: 0xbfeaff,
    sound: 'gale_fire',
    projectile: null,
    blast: {
      range: 12, halfAngle: 0.60, adsHalfAngle: 0.28, adsRange: 16, damage: 42, damageMin: 10, push: 21, pushMin: 0.45, lift: 4.5,
      reflect: true, reflectRadius: 1.2, reflectSpeedMul: 1.1, selfRange: 6.5, selfPush: 11, selfLift: 0.35, noSurfacePush: 2,
      splat: true, splatDrop: 8, splatPerMs: 3.2, splatMax: 40,
    },
    bot: { minRange: 0, maxRange: 10, preferredRange: 5, burst: 1, burstPause: 0.7, aimTime: 0.3 },
    flash: { size: 0.5, light: 4.2, color: 0xbfeaff, time: 0.06 },
    view: { kick: 1.7, eject: null, shake: 0.32 },
  },

  // ---- P-9 Hornet: light Glock-style sidearm, endless reserve; aiming down sights fires 3-round bursts (CS2 Glock)
  glock: {
    id: 'glock',
    name: 'P-9 Hornet',
    slot: 10,
    kind: 'hitscan',
    auto: false,
    damage: 15,
    headshotMult: 2,
    pellets: 1,
    fireRate: 7.5,             // semi-auto: the fastest click it takes
    // ADS (adsAmount >= ads): a trigger pull fires `count` rounds at `rate` per second, then waits `cooldown` seconds
    burst: { count: 3, rate: 20, cooldown: 0.36, ads: 0.6 },
    magSize: 18,
    reserveMax: Infinity,
    reserveStart: Infinity,
    reloadTime: 1.15,
    reloadEmptyExtra: 0.2,
    reloadMode: 'mag',
    spread: { hip: 0.011, ads: 0.004, moving: 0.02, air: 0.032, perShot: 0.006, max: 0.05, recovery: 0.09 },
    recoil: { pitch: 0.011, yaw: 0.005, adsScale: 0.75 },
    falloff: { start: 14, end: 45, min: 0.5 },
    range: 200,
    adsZoom: 0.86,
    adsSensitivity: 0.88,
    adsTime: 0.11,
    equipTime: 0.22,
    tracerColor: 0xffe08a,
    sound: 'glock_fire',
    projectile: null,
    bot: { minRange: 0, maxRange: 40, preferredRange: 14, burst: 3, burstPause: 0.3, aimTime: 0.24 },
    flash: { size: 0.15, light: 2.4, color: 0xffcf7a, time: 0.04 },
    view: { kick: 0.8, eject: 'brass', shake: 0.025 },
  },

  // ---- Thresher: automatic drum shotgun - less per shot than the Breacher, much faster, steep falloff past ~4 m
  drum: {
    id: 'drum',
    name: 'Thresher',
    slot: 11,
    kind: 'hitscan',
    auto: true,
    damage: 6,                 // 8 pellets: 48 up close (3 shots ~0.6 s), 32 at 8 m, almost nothing past 14 m
    headshotMult: 1.25,
    pellets: 8,
    fireRate: 3.3,             // kept at <= 3.5: a faster spray shotgun with the grapple would be miserable to face
    magSize: 8,
    reserveMax: 48,
    reserveStart: 24,
    reloadTime: 2.6,
    reloadEmptyExtra: 0.3,
    reloadMode: 'mag',
    spread: { hip: 0.062, ads: 0.048, moving: 0.072, air: 0.09, perShot: 0.008, max: 0.1, recovery: 0.25 },
    recoil: { pitch: 0.032, yaw: 0.012, adsScale: 0.8 },
    falloff: { start: 4, end: 14, min: 0.15 },
    range: 40,
    adsZoom: 0.9,
    adsSensitivity: 0.9,
    adsTime: 0.17,
    equipTime: 0.45,
    tracerColor: 0xff8a6a,
    sound: 'drum_fire',
    projectile: null,
    bot: { minRange: 0, maxRange: 13, preferredRange: 5, burst: 3, burstPause: 0.5, aimTime: 0.3 },
    flash: { size: 0.32, light: 3.8, color: 0xffa060, time: 0.05 },
    view: { kick: 1.1, eject: 'shell', shake: 0.14 },
  },

  // ---- Kestrel: recurve bow (kind 'arrow'). Hold to draw, release to loose an arrow that flies dead straight to the
  // crosshair (no spread, no drop, also on the move and in the air): the skill is the lead and the draw. A full
  // draw is a one-shot headshot. The long-range pick that loadouts may hold (the Longbow is pad-only).
  bow: {
    id: 'bow',
    name: 'Kestrel',
    slot: 12,
    kind: 'arrow',
    auto: false,
    damage: 85,                // full draw, body; x2 on the head
    headshotMult: 2,
    pellets: 1,
    fireRate: 1.6,             // nock time: 0.63 s after a shot before the next draw can start
    // draw (special/rail.js charge state machine): `time` s to a full draw; an early release still looses a weak arrow
    // (no cancel, no auto-fire); arrow damage minDamage..damage, speed arrow.minSpeed..arrow.speed (special/bow.js)
    charge: { time: 0.75, minFrac: 0.12, minDamage: 22, auto: false, holdLimit: Infinity, fovSqueeze: 0.05, readySound: 'bow_ready' },
    // gravity = fraction of GRAVITY; radius = how close (m) a passing arrow still hits an enemy
    arrow: { speed: 130, minSpeed: 70, gravity: 0, radius: 0.12, stick: 6 },
    battery: true,             // one quiver: arrows nock straight from it, no reload
    ammoName: 'ARROWS',
    magSize: 12,
    reserveMax: 24,
    reserveStart: 12,
    reloadTime: 0.6,
    reloadEmptyExtra: 0,
    reloadMode: 'mag',
    spread: { hip: 0, ads: 0, moving: 0, air: 0, perShot: 0, max: 0, recovery: 0.2 },
    recoil: { pitch: 0.012, yaw: 0.004, adsScale: 0.6 },
    falloff: null,
    range: 200,
    adsZoom: 0.78,
    adsSensitivity: 0.8,
    adsTime: 0.2,
    equipTime: 0.4,
    tracerColor: 0xffe2a0,
    sound: 'bow_fire',
    chargeSound: 'bow_draw',
    projectile: null,
    bot: { minRange: 6, maxRange: 70, preferredRange: 30, burst: 1, burstPause: 0.7, aimTime: 0.4, charge: 0.8 },
    flash: { size: 0.05, light: 0, color: 0xffe2a0, time: 0.02 },
    view: { kick: 0.5, eject: null, shake: 0.03 },
  },

  // ---- Ion Blade: energy sword (kind 'melee'), blade in the wielder's colour. A swing = `damage` in a short cone; with
  // an enemy under the crosshair within lunge.range the swing becomes a LUNGE (dash + lunge.damage), then lunge.cooldown.
  // No target = no lunge, so it never doubles as a movement tool. A Gale shove cancels a lunge mid-dash.
  sword: {
    id: 'sword',
    name: 'Ion Blade',
    slot: 13,
    kind: 'melee',
    auto: true,                // hold to keep swinging
    damage: 60,                // a swing: two kill
    headshotMult: 1,
    pellets: 1,
    fireRate: 1.8,             // one swing per 0.55 s
    melee: { reach: 2.6, halfAngle: 0.38, hitAt: 0.14, time: 0.5 },
    lunge: { range: 6.5, angle: 0.13, speed: 22, maxTime: 0.36, damage: 100, cooldown: 4, carry: 4 },
    noAds: true,
    magSize: 1,                // no ammo: the blade never runs dry
    reserveMax: Infinity,
    reserveStart: Infinity,
    reloadTime: 0,
    reloadMode: 'mag',
    spread: { hip: 0, ads: 0, moving: 0, air: 0, perShot: 0, max: 0, recovery: 1 },
    recoil: { pitch: 0.02, yaw: 0.01, adsScale: 1 },
    falloff: null,
    range: 3,
    adsZoom: 1,
    adsSensitivity: 1,
    adsTime: 0.1,
    equipTime: 0.35,
    tracerColor: 0xffffff,
    sound: 'sword_swing',
    projectile: null,
    bot: { minRange: 0, maxRange: 7, preferredRange: 1.3, burst: 1, burstPause: 0.35, aimTime: 0.1 },
    flash: { size: 0.05, light: 0, color: 0xffffff, time: 0.02 },
    view: { kick: 0.4, eject: null, shake: 0.08 },
  },
};

/**
 * Weapons a spawn loadout, the loadout pool and the bot spawn arsenal may contain (slot order): every weapon except the
 * pad-only ones (`loadout: false`, the Longbow). Weapon pads and Escalation still hand out every weapon.
 */
export const LOADOUT_IDS = WEAPON_ORDER.filter(id => WEAPONS[id] && WEAPONS[id].loadout !== false);

/** Frag grenade tuning (`selfScale` = fraction of damage the thrower takes). */
export const GRENADE = { damage: 120, radius: 6.5, fuse: 2.6, throwSpeed: 19, knockback: 14, maxCarry: 4, start: 2, cookable: true, selfScale: 0.5 };

/**
 * Grenade types (frag stays `GRENADE`). `key` in the type table is not an input action: G throws the selected type,
 * X cycles (see WeaponSystem). `start` is the guaranteed spawn count; specials are dealt by GrenadeTypes.spawnLoadout.
 */
export const GRENADE_TYPES = {
  frag: Object.assign(GRENADE, { id: 'frag', name: 'Frag Grenade', short: 'FRAG', color: 0xff9a3c, danger: GRENADE.radius + 1 }),
  vortex: {
    id: 'vortex', name: 'Vortex Grenade', short: 'VORTEX', color: 0xb26bff,
    fuse: 2.5, cookable: false, throwSpeed: 18, maxCarry: 2, start: 0, stick: true, deploy: 0.22, duration: 3.4,
    radius: 9.5, pull: 26, maxPullSpeed: 14, lift: { radius: 5.7, impulseY: 1.6, every: 0.3 },
    crush: { radius: 2.4, dps: 30 }, collapse: { radius: 6.5, damage: 90, knockback: 20 }, selfScale: 0.6, danger: 11,
  },
  static: {
    id: 'static', name: 'Static Grenade', short: 'STATIC', color: 0x5cf2ff,
    fuse: 1.7, cookable: true, throwSpeed: 20, maxCarry: 3, start: 0, radius: 11, arcs: 8, arcDamage: 34,
    shock: 1.1, knockback: 4, selfScale: 0.5, selfShock: 0.5, danger: 8,
  },
  kinetic: {
    id: 'kinetic', name: 'Kinetic Charge', short: 'KINETIC', color: 0x62ff9a,
    fuse: 2.0, cookable: true, throwSpeed: 19, maxCarry: 2, start: 0, radius: 7.5, damage: 14, knockback: 28,
    selfKnock: 0.7, selfScale: 0.2, splat: true, splatMax: 40, danger: 5, pinSound: 'charge_arm',
  },
  smoke: {
    id: 'smoke', name: 'Smoke Screen', short: 'SMOKE', color: 0xd0d8e0,
    fuse: 3.0, cookable: false, throwSpeed: 17, maxCarry: 2, start: 1, radius: 4.6, duration: 9, popDelay: 0.6,
    damage: 0, knockback: 0, danger: 0,
  },
};

/** Grenade type ids in HUD / cycling order. */
export const GRENADE_ORDER = ['frag', 'vortex', 'static', 'kinetic', 'smoke'];
/** Types dealt out at random by crates and spawn loadouts. */
export const GRENADE_SPECIALS = ['vortex', 'static', 'kinetic', 'smoke'];

/** Melee bash tuning. */
export const MELEE = { damage: 55, range: 2.2, cooldown: 0.65 };

const EXTRA_NAMES = {
  grenade: 'Frag Grenade', melee: 'Melee', slam: 'Ground Slam', fall: 'Gravity', explosion: 'Explosion', splat: 'Splat', ringout: 'Ring-out',
  vortex: 'Vortex Grenade', static: 'Static Grenade', kinetic: 'Kinetic Charge', smoke: 'Smoke Screen',
};

/**
 * Display name for any weapon id (including 'grenade', 'melee', 'fall', 'explosion').
 * @param {string} id
 * @returns {string}
 */
export function weaponName(id) {
  return (WEAPONS[id] && WEAPONS[id].name) || EXTRA_NAMES[id] || String(id);
}

/** Stratos storm strikes (attacker-less lightning damage). */
EXTRA_NAMES.lightning = 'Storm Strike';

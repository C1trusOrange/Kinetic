// Shared tuning constants and identifiers. Keep this file dependency-free except for three.

/** World gravity (m/s^2). Deliberately higher than Earth for a snappy movement shooter. */
export const GRAVITY = 24;

/** Player / humanoid collision capsule dimensions (meters). */
export const HUMANOID = {
  radius: 0.4,
  height: 1.8,        // standing capsule height (feet to top of head)
  crouchHeight: 1.15, // crouched / sliding capsule height
  eyeFromTop: 0.14,   // eye is this far below the top of the capsule
};

/**
 * Near plane of the world camera (m). Depth precision scales with it: a 24-bit buffer resolves about
 * distance^2 / (near * 2^24), so 0.1 tells apart surfaces 2 cm apart out to ~130 m, where 0.05 managed ~90 m and
 * trims, stripes and panels a few cm proud of a wall shimmered at range. Its ceiling is the eye's clearance: the eye
 * is HUMANOID.eyeFromTop (0.14) under the capsule top and HUMANOID.radius (0.4) from any wall, so a ceiling or wall
 * is always further away than this. The viewmodel has its own camera and near plane and is unaffected.
 */
export const CAMERA_NEAR = 0.1;

/** Team ids used in team deathmatch. In FFA every entity's team equals its entity id. */
export const TEAM_BLUE = 1;
export const TEAM_RED = 2;
export const TEAM_COLORS = { 1: 0x3d9bff, 2: 0xff4a3d };
export const TEAM_NAMES = { 1: 'Blue', 2: 'Red' };

/** Accent colors for bots in FFA (one per bot, cycled). */
export const BOT_COLORS = [
  0xff4a3d, 0xffb020, 0x6ee05a, 0xb45cff, 0xff5fb0, 0x2ee6d6,
  0xf2f2f2, 0xff7a1a, 0x5a7dff, 0xd4ff3a, 0xc9895f, 0x7affc4,
];

export const PLAYER_COLOR = 0x9fe8ff;

export const BOT_NAMES = [
  'Sprocket', 'Voltage', 'Glitch', 'Rivet', 'Cog', 'Nimbus', 'Axle', 'Piston',
  'Relay', 'Tesla', 'Byte', 'Servo', 'Gasket', 'Diode', 'Flux', 'Torque',
];

/**
 * Weapon ids in ascending slot order (single source of truth for WEAPON_ORDER / HUD / pickups). New weapons are APPENDED:
 * the online protocol sends a weapon as its index in this list (GameProtocol.WEAPON_INDEX), so the order of the existing
 * ids never changes. The number keys select by inventory position (WeaponSystem), not by `slot`.
 */
export const WEAPON_IDS = ['pistol', 'rifle', 'shotgun', 'sniper', 'rocket', 'smg', 'arc', 'rail', 'gale', 'glock', 'drum', 'bow', 'sword'];

/** Bot difficulty ids. */
export const DIFFICULTIES = ['easy', 'normal', 'hard', 'insane'];

/** Game modes: free-for-all, team deathmatch, Escalation (gun-game ladder, FFA), King of the Hill (teams). */
export const MODES = ['ffa', 'tdm', 'escalation', 'koth'];

/** Modes played as Blue vs Red (team ids, team colours, team score UI). */
export const isTeamMode = m => m === 'tdm' || m === 'koth';

/**
 * Escalation weapon ladder (tier 0 first). Filtered at runtime to ids that exist in WEAPONS
 * (src/core/Modes.js), so it works before / after the extra weapons are merged in.
 */
export const ESCALATION_LADDER = ['pistol', 'smg', 'shotgun', 'rifle', 'arc', 'sniper', 'rocket', 'rail'];

/** Escalation: kills needed on each weapon to move up the ladder (on the last weapon: to win). */
export const ESCALATION_KILLS = 2;

/** King of the Hill tuning (seconds / metres). */
export const HILL = {
  firstDelay: 8,     // match start -> first zone goes live
  duration: 45,      // a zone stays live this long
  gap: 5,            // 'relocating' pause between two zones
  warn: 8,           // the next zone is previewed this long before the live one expires
  tick: 3.0,         // seconds of uncontested holding per team point
  killBonus: 1,      // extra team point for a kill whose victim stood in the live zone
  radius: 7, halfUp: 3.2, halfDown: 1.2,
};

/** Respawn delay in seconds. */
export const RESPAWN_DELAY = { player: 3.0, bot: 2.5 };

/** Seconds of damage immunity after spawning (broken early by firing, throwing a grenade or dealing damage). */
export const SPAWN_PROTECTION = 3.0;

/**
 * Siphon: a human player who damages an enemy up close gets part of it back as health. `share` of the damage within
 * `full` metres, fading to nothing at `none` metres. Decided where damage is (offline / the host).
 */
export const SIPHON = { share: 0.4, full: 4, none: 9 };

/** Melee parry: the first `window` s of a melee throw rockets and grenades back; heals and refills stamina. */
export const PARRY = { window: 0.2, range: 3.4, halfAngle: 0.7, radius: 1, speedMul: 1.5, heal: 40 };

/** Hit stop: seconds the match nearly freezes (offline only), and the time scale while it does. */
export const HIT_STOP = { kill: 0.045, parry: 0.13, scale: 0.04 };

/** Retro look: picture lines (shown with hard pixel edges) and brightness steps per colour channel (ordered dither). */
export const RETRO = { off: null, light: { lines: 720, steps: 40 }, medium: { lines: 480, steps: 26 }, heavy: { lines: 300, steps: 16 } };

/**
 * Graphics quality presets (selected by settings.quality; 'auto' picks one from the GPU, see core/GraphicsQuality.js).
 * Render resolution: pixel ratio min(devicePixelRatio, maxPixelRatio), lowered so the drawing buffer holds at most
 * maxMegapixels million pixels (0 = no budget), then scaled by the 'renderScale' setting. The 2.1 MP budget keeps
 * 1920x1080 native on DPR-1 screens and caps HiDPI laptops (2560x1440 buffer at 150 % scaling -> 1932x1086 on 'high').
 * The budget is a ceiling, not a target: core/AdaptiveRes.js lowers the resolution under it when the measured
 * frame rate says this GPU cannot carry it (settings.adaptiveRes).
 * msaa = samples of the composer's HDR target (the canvas itself is never multisampled); bloom = UnrealBloom pass.
 * ao = screen-space occlusion taps, volumetric = light-shaft steps (both half resolution, 0 = off; with either one the
 * frame has a readable depth buffer, which motion blur needs too); softShadows = contact-hardening sun shadows;
 * reflections = resolution of the planar reflection relative to the frame (0 = off); surfaceDetail = procedural
 * variation and detail normals on the world materials. All of these are uniforms or fullscreen passes: no material
 * program depends on them.
 * 'ultra' is the former 'high' (native resolution up to DPR 1.5, 4x MSAA) for strong GPUs.
 */
export const QUALITY_PRESETS = {
  low: { name: 'low', maxPixelRatio: 0.75, maxMegapixels: 1.2, shadows: false, shadowMapSize: 1024, bloom: false, msaa: 0, maxDecals: 40, particleScale: 0.5,
    ao: 0, volumetric: 0, softShadows: false, reflections: 0, surfaceDetail: false },
  medium: { name: 'medium', maxPixelRatio: 1, maxMegapixels: 2.1, shadows: true, shadowMapSize: 1024, bloom: true, msaa: 0, maxDecals: 80, particleScale: 0.8,
    ao: 6, volumetric: 8, softShadows: false, reflections: 0, surfaceDetail: true },
  high: { name: 'high', maxPixelRatio: 1.5, maxMegapixels: 2.1, shadows: true, shadowMapSize: 2048, bloom: true, msaa: 2, maxDecals: 150, particleScale: 1.0,
    ao: 10, volumetric: 14, softShadows: true, reflections: 0.5, surfaceDetail: true },
  ultra: { name: 'ultra', maxPixelRatio: 1.5, maxMegapixels: 0, shadows: true, shadowMapSize: 2048, bloom: true, msaa: 4, maxDecals: 150, particleScale: 1.0,
    ao: 14, volumetric: 24, softShadows: true, reflections: 0.75, surfaceDetail: true },
};

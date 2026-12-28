/**
 * Procedural PBR materials shared by every weapon model (view + world models, grenade, rocket).
 * The palette is a workshop, not a spaceship: satin nickel, blued steel, brass and copper, gloss enamel, glazed
 * porcelain, bakelite, plywood, walnut and stitched leather. Glow is reserved for things that report state (charge,
 * heat, momentum) and for sight dots.
 * Built lazily on first use with the procgen toolkit and cached for the whole session - consumers
 * must never dispose these materials or their textures.
 *
 * Tinted variants (enamel colours, metals, ...) share one texture set and differ only in `material.color`.
 */
import * as THREE from 'three';
import {
  Field, getNoise, noiseField, makeCanvas, buildTextureSet, mix, scale,
} from '../../core/procgen.js';
import { mulberry32 } from '../../core/utils.js';

/** Meters of geometry per texture repeat, per material key (used by the box-projection UVs). */
export const UV_SCALE = {
  steel: 0.12, steelDark: 0.12, steelBlack: 0.12, brass: 0.12, copper: 0.12, poly: 0.14, polyGrey: 0.14,
  paintGreen: 0.2, paintCyan: 0.2, paintOrange: 0.2, paintRed: 0.2, paintWhite: 0.2, paintViolet: 0.2, paintYellow: 0.2,
  paintBlue: 0.2, paintSky: 0.2, porcelain: 0.2,
  frag: 0.03, wood: 0.32, ply: 0.05, bakelite: 0.12, leather: 0.06, leatherDark: 0.06, armShell: 0.2, armHand: 0.12, armFrame: 0.12, armBand: 0.2,
};
export const DEFAULT_UV_SCALE = 0.2;

let cache = null;

// ------------------------------------------------------------------ texture sets

/** Satin machined metal: fine turning lines, soft tarnish, no scratches or flakes. */
function steelSet() {
  const S = 256;
  const n = getNoise(41);
  const tarnish = noiseField(256, 3, 4, 21);
  const lines = new Field(S).apply((u, v) => n.perlin(u * 96, v * 2, 96, 2) * 0.5 + 0.5);
  const cast = new Field(S).apply((u, v) => n.fbm(u, v, 48, 2) * 0.5 + 0.5);
  const height = new Field(S).apply((u, v, x, y) => 0.5 + (lines.data[y * S + x] - 0.5) * 0.05 + (cast.data[y * S + x] - 0.5) * 0.12);
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const i = y * S + x;
      const t = tarnish.data[i];
      const g = 0.8 + (lines.data[i] - 0.5) * 0.025 + (t - 0.5) * 0.16;
      return [g * (1.0 + (t - 0.5) * 0.06), g, g * (1.0 - (t - 0.5) * 0.06)];
    },
    height,
    roughness: (u, v, x, y) => 0.36 + (tarnish.data[y * S + x] - 0.5) * 0.3 + (lines.data[y * S + x] - 0.5) * 0.06,
    metalness: () => 0.72,
    normalStrength: 0.9,
  });
}

function polymerSet() {
  const S = 256;
  const n = getNoise(52);
  const blot = noiseField(256, 5, 4, 53);
  const grain = new Field(S).apply((u, v) => {
    const f1 = n.worley(u, v, 96);
    return 1 - Math.min(1, f1 * 1.35);
  });
  const fine = new Field(S).apply((u, v) => n.fbm(u, v, 64, 2) * 0.5 + 0.5);
  const height = new Field(S).apply((u, v, x, y) => grain.data[y * S + x] * 0.5 + fine.data[y * S + x] * 0.25 + blot.data[y * S + x] * 0.12);
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const i = y * S + x;
      const g = 0.74 + (blot.data[i] - 0.5) * 0.08 + (grain.data[i] - 0.5) * 0.16 + (fine.data[i] - 0.5) * 0.08;
      return [g, g, g];
    },
    height,
    roughness: (u, v, x, y) => 0.66 + (blot.data[y * S + x] - 0.5) * 0.22 + (grain.data[y * S + x] - 0.5) * 0.14,
    normalStrength: 1.1,
  });
}

/** Gloss enamel: thick, even, glossy, with a faint orange peel. */
function paintSet() {
  const S = 256;
  const n = getNoise(63);
  const blot = noiseField(256, 3, 3, 64);
  const peel = new Field(S).apply((u, v) => n.fbm(u, v, 20, 2) * 0.5 + 0.5);
  const height = new Field(S).apply((u, v, x, y) => 0.5 + (peel.data[y * S + x] - 0.5) * 0.1);
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => { const g = 0.95 + (blot.data[y * S + x] - 0.5) * 0.1; return [g, g, g]; },
    height,
    roughness: (u, v, x, y) => 0.27 + (blot.data[y * S + x] - 0.5) * 0.16,
    normalStrength: 0.8,
  });
}

/** Birch plywood seen edge-on: glued veneers stacked along V, alternating light face grain and dark end grain. */
function plySet() {
  const S = 128;
  const n = getNoise(151);
  const plies = 5;
  const height = new Field(S).apply((u, v) => {
    const f = (v * plies) % 1;
    return f < 0.06 || f > 0.94 ? 0.35 : 0.6 + n.perlin(u * 24, v * 40, 24, 40) * 0.08;
  });
  return buildTextureSet({
    size: S,
    albedo: (u, v) => {
      const k = Math.floor(v * plies) % 2, f = (v * plies) % 1;
      const g = 0.92 + n.perlin(u * 30, v * 50, 30, 50) * 0.16;
      const c = k ? [0.5, 0.31, 0.16] : [0.8, 0.61, 0.38];
      return f < 0.06 || f > 0.94 ? [0.24, 0.13, 0.06] : scale(c, g);
    },
    height,
    roughness: () => 0.5,
    normalStrength: 1.0,
  });
}

/** Bakelite / phenolic resin: deep, glossy, slowly marbled. */
function bakeliteSet() {
  const S = 128;
  const n = getNoise(163);
  const swirl = new Field(S).apply((u, v) => {
    const w = n.fbm(u, v, 3, 3) * 0.9;
    return Math.pow(Math.abs(Math.sin((u * 3 + w * 2.2) * Math.PI)), 2.2);
  });
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => mix([0.55, 0.55, 0.55], [1, 0.86, 0.7], swirl.data[y * S + x] * 0.7),
    height: new Field(S).apply(() => 0.5),
    roughness: (u, v, x, y) => 0.22 + swirl.data[y * S + x] * 0.08,
    normalStrength: 0.1,
  });
}

/** Vegetable-tanned leather: pebbled grain, creases and handling shine. */
function leatherSet() {
  const S = 256;
  const n = getNoise(85);
  const wear = noiseField(256, 4, 4, 86);
  const grain = new Field(S).apply((u, v) => Math.min(1, n.worley(u, v, 40) * 1.5));
  const crease = new Field(S).apply((u, v) => n.ridged(u, v, 5, 3));
  const height = new Field(S).apply((u, v, x, y) => grain.data[y * S + x] * -0.4 + 0.7 - Math.max(0, crease.data[y * S + x] - 0.7) * 0.5);
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const i = y * S + x;
      const g = 0.82 + (wear.data[i] - 0.5) * 0.18 - grain.data[i] * 0.08 - Math.max(0, crease.data[i] - 0.7) * 0.25;
      return [g, g * 0.98, g * 0.94];
    },
    height,
    roughness: (u, v, x, y) => 0.62 - (wear.data[y * S + x] - 0.5) * 0.35,
    normalStrength: 1.5,
  });
}

/** Walnut with grain running along U (the barrel axis). */
function woodSet() {
  const S = 256;
  const n = getNoise(74);
  const rng = mulberry32(777);
  const warp = new Field(S).apply((u, v) => n.fbm(u, v, 2, 3) * 0.7);
  const streak = new Field(S).apply((u, v) => n.perlin(u * 2, v * 72, 2, 72) * 0.5 + 0.5);
  const rings = new Field(S).apply((u, v, x, y) => {
    const w = warp.data[y * S + x];
    const r = (v * 9 + w * 2.6) % 1;
    return Math.pow(Math.abs(Math.sin(r * Math.PI)), 1.6);
  });
  const pores = new Field(S);
  for (let i = 0; i < 160; i++) {
    const x = rng() * S, y = rng() * S, len = 8 + rng() * 26;
    pores.line(x, y, x + len, y + (rng() - 0.5) * 1.2, 0.7, 1, { mode: 'max', soft: 0.6 });
  }
  const height = new Field(S).apply((u, v, x, y) => {
    const i = y * S + x;
    return 0.5 + streak.data[i] * 0.16 + rings.data[i] * 0.08 - pores.data[i] * 0.06;
  });
  const D = [0.16, 0.085, 0.05], M = [0.34, 0.19, 0.1], L = [0.5, 0.3, 0.16];
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const i = y * S + x;
      let t = rings.data[i] * 0.55 + streak.data[i] * 0.4 + warp.data[i] * 0.3;
      t = Math.min(1, Math.max(0, t));
      let c = t < 0.5 ? mix(D, M, t * 2) : mix(M, L, (t - 0.5) * 2);
      const p = pores.data[i];
      c = scale(c, 1 - p * 0.16);
      return c;
    },
    height,
    roughness: (u, v, x, y) => 0.42 + streak.data[y * S + x] * 0.16 + pores.data[y * S + x] * 0.25,
    normalStrength: 1.4,
  });
}

/** Heavy cotton canvas (jacket sleeves). */
function fabricSet() {
  const S = 256;
  const n = getNoise(96);
  const thr = 40;
  const height = new Field(S).apply((u, v) => {
    const over = (Math.floor(u * thr) + Math.floor(v * thr)) & 1;
    const h = over ? Math.sin(((v * thr) % 1) * Math.PI) : Math.sin(((u * thr) % 1) * Math.PI);
    return h * 0.6 + n.fbm(u, v, 12, 2) * 0.2;
  });
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const g = 0.74 + height.data[y * S + x] * 0.2 + n.fbm(u, v, 4, 3) * 0.14;
      return [g, g, g * 0.98];
    },
    height,
    roughness: () => 0.95,
    normalStrength: 2.0,
  });
}

/** Ribbed knit (the wristband in the player's colour). */
function woolSet() {
  const S = 128;
  const n = getNoise(171);
  const height = new Field(S).apply((u, v) => {
    const c = (u * 8) % 1, k = ((v * 12) + Math.abs(c - 0.5)) % 1;
    return Math.sin(c * Math.PI) * 0.6 + Math.sin(k * Math.PI) * 0.35 + n.fbm(u, v, 32, 2) * 0.08;
  });
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => { const g = 0.45 + height.data[y * S + x] * 0.55; return [g, g, g]; },
    height,
    roughness: () => 1,
    normalStrength: 2.4,
  });
}

/** Glazed porcelain: milky, very glossy, a hint of crazing. */
function porcelainSet() {
  const S = 128;
  const n = getNoise(91);
  return buildTextureSet({
    size: S,
    albedo: (u, v) => { const g = 0.94 + n.fbm(u, v, 3, 2) * 0.05; return [g, g * 0.985, g * 0.955]; },
    height: new Field(S).apply((u, v) => 0.5 + n.fbm(u, v, 6, 2) * 0.06),
    roughness: (u, v) => 0.14 + Math.max(0, n.fbm(u, v, 5, 2)) * 0.08,
    normalStrength: 0.4,
  });
}

/** Frag grenade body: raised square lugs separated by grooves. */
function fragSet() {
  const S = 128;
  const n = getNoise(139);
  const cells = 8, cs = S / cells;
  const height = new Field(S);
  for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) height.rect(cx * cs + 1, cy * cs + 1, cs - 2, cs - 2, 1, { bevel: 3, base: 0, mode: 'max' });
  return buildTextureSet({
    size: S,
    albedo: (u, v, x, y) => {
      const h = height.data[y * S + x];
      const g = 0.4 + h * 0.5 + n.fbm(u, v, 6, 3) * 0.08;
      return [g, g, g];
    },
    height,
    roughness: (u, v, x, y) => 0.7 - height.data[y * S + x] * 0.2,
    metalness: (u, v, x, y) => 0.15 + height.data[y * S + x] * 0.2,
    normalStrength: 3.4,
  });
}

// ------------------------------------------------------------------ small texture helpers

function reticleTexture(kind) {
  const S = 128;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  const c = S / 2;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 5;
  if (kind === 'ring') {
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(c, c, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(c, c, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 34, c + Math.sin(a) * 34);
      ctx.lineTo(c + Math.cos(a) * 46, c + Math.sin(a) * 46);
      ctx.stroke();
    }
  } else {
    ctx.beginPath(); ctx.arc(c, c, 6, 0, Math.PI * 2); ctx.fill();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function glowTexture() {
  const S = 64;
  const { canvas, ctx } = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ material factory

const _lblCache = new Map();

/**
 * Stencil / label decal material (transparent text on a plane). Cached by key.
 * @param {string} key cache key
 * @param {string} text label text
 * @param {{w?:number,h?:number,color?:string,font?:string,bg?:string|null,size?:number,spacing?:number,opacity?:number}} [o]
 */
export function labelMaterial(key, text, o = {}) {
  let m = _lblCache.get(key);
  if (m) return m;
  const w = o.w || 256, h = o.h || 64;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = o.color || '#e8edf2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = o.size || Math.round(h * 0.62);
  const font = px => `${o.weight || '700'} ${px}px ${o.font || '"Barlow Condensed", "Arial Narrow", sans-serif'}`;
  ctx.font = font(size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${o.spacing ?? 2}px`;
  const lines = String(text).split('\n');
  // whatever font the browser found, the text must fit its plate
  const widest = Math.max(...lines.map(ln => ctx.measureText(ln).width));
  if (widest > w * 0.94) {
    size = Math.floor(size * w * 0.94 / widest);
    ctx.font = font(size);
  }
  const lh = size * 1.05;
  lines.forEach((ln, i) => ctx.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  m = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, opacity: o.opacity ?? 0.92, roughness: 0.45, metalness: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  _lblCache.set(key, m);
  return m;
}

const SET_FNS = {
  steel: steelSet, poly: polymerSet, paint: paintSet, wood: woodSet, ply: plySet, bakelite: bakeliteSet, leather: leatherSet,
  fabric: fabricSet, wool: woolSet, porcelain: porcelainSet, frag: fragSet,
};
const SETS = {};
const TIMES = {};

/** Generates (once) the named procedural texture set. */
function textureSet(key) {
  if (!SETS[key]) {
    const t = performance.now();
    SETS[key] = SET_FNS[key]();
    TIMES[key] = Math.round(performance.now() - t);
    if (typeof window !== 'undefined') window.__WEAPON_TEX_MS__ = TIMES;
  }
  return SETS[key];
}

/**
 * Generates the texture sets one at a time, awaiting `yieldFn` in between (keeps a loading screen alive).
 * @param {() => Promise<void>} yieldFn
 */
export async function preloadMaterialSets(yieldFn) {
  for (const key of Object.keys(SET_FNS)) {
    textureSet(key);
    await yieldFn();
  }
}

function build() {
  const M = {};
  const T = {};
  for (const key of Object.keys(SET_FNS)) T[key] = textureSet(key);

  const withSet = (set, params) => new THREE.MeshStandardMaterial({
    map: set.map, normalMap: set.normalMap || null, roughnessMap: set.roughnessMap || null, metalnessMap: set.metalnessMap || null,
    vertexColors: true, roughness: 1, metalness: 0, ...params,
  });
  const metals = { steel: 0xf2ede2, steelDark: 0x7d8796, steelBlack: 0x3a4150, brass: 0xe0a63e, copper: 0xd9764a };
  for (const [k, c] of Object.entries(metals)) M[k] = withSet(T.steel, { color: c, metalness: 1, envMapIntensity: 1.35 });
  M.steelBlack.metalness = 0.85;
  M.poly = withSet(T.poly, { color: 0x555a63, metalness: 0.04 });
  M.polyGrey = withSet(T.poly, { color: 0x8b8f92, metalness: 0.04 });
  const enamels = {
    paintGreen: 0x12603a, paintCyan: 0x0f8a88, paintOrange: 0xe04a08, paintRed: 0xad0f0a, paintWhite: 0xf3e6c8,
    paintViolet: 0x5f2873, paintYellow: 0xe89a08, paintBlue: 0x123c70, paintSky: 0x4f9dbf,
  };
  for (const [k, c] of Object.entries(enamels)) M[k] = withSet(T.paint, { color: c });
  M.porcelain = withSet(T.porcelain, { color: 0xffffff });
  M.frag = withSet(T.frag, { color: 0x8c9a66, metalness: 1 });
  M.wood = withSet(T.wood, { color: 0xffe2c4 });
  M.ply = withSet(T.ply, { color: 0xffffff });
  M.bakelite = withSet(T.bakelite, { color: 0x6e2417 });
  M.leather = withSet(T.leather, { color: 0xb8703a });
  M.leatherDark = withSet(T.leather, { color: 0x4a2a1c });
  // first-person arms: the fighter's own (ai/BotBody.js), flat-shaded: player-colour plate, steel hand, dark frame
  const plate = params => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.2, ...params });
  M.armBand = plate({ color: 0x3de0ff, roughness: 0.5 });
  M.armShell = plate({ color: 0xcfc8b6 });
  M.armHand = plate({ color: 0x8b8f96, metalness: 0.45 });
  M.armFrame = plate({ color: 0x33363d, metalness: 0.35 });
  M.void = new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.85, metalness: 0.1, vertexColors: true });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x1d1b1a, roughness: 0.9, metalness: 0, vertexColors: true });

  const glow = (hex, i) => new THREE.MeshStandardMaterial({ color: 0x0b0d10, emissive: hex, emissiveIntensity: i, roughness: 0.4, metalness: 0, vertexColors: true });
  M.glowCyan = glow(0x3de0ff, 2.6);
  M.glowGreen = glow(0x7dff3a, 2.4);
  M.glowRed = glow(0xff2a1a, 3.0);
  M.glowOrange = glow(0xff8a1e, 2.6);
  M.glowAmber = glow(0xffb03a, 2.2);
  M.glowWhite = glow(0xffffff, 2.2);
  M.glowViolet = glow(0x9a55ff, 1.9);
  // view-model-only instances whose emissive is driven every frame (smg momentum lamps, Javelin filaments / channel / valve)
  M.glowGauge = glow(0xffc23a, 0.4);
  M.glowRing = glow(0xffa04a, 0.3);
  M.glowChannel = glow(0xbfeaff, 0.25);
  M.glowCell = glow(0xff9a3c, 1.0);

  M.lens = new THREE.MeshStandardMaterial({
    color: 0x9ad8ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 2.2, vertexColors: true,
  });
  M.lensDark = new THREE.MeshStandardMaterial({
    color: 0x14284a, roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.88, envMapIntensity: 2.4, vertexColors: true,
  });
  M.reticleRing = new THREE.MeshBasicMaterial({
    map: reticleTexture('ring'), color: 0xff3a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  });
  M.reticleDot = new THREE.MeshBasicMaterial({
    map: reticleTexture('dot'), color: 0xff4a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  });
  M.flameGlow = new THREE.MeshBasicMaterial({
    map: glowTexture(), color: 0xff8a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  });
  M.flame = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
  });
  return M;
}

/** Returns the shared material table (built on first call). */
export function getMaterials() {
  if (!cache) cache = build();
  return cache;
}

/**
 * Colour of the knitted wristbands on the first-person arms: the player's own colour.
 * @param {string|number|THREE.Color} color
 */
export function setArmAccent(color) {
  getMaterials().armBand.color.set(color);
}

/**
 * KINETIC - BotBody: what a fighter looks like (geometry, texture atlas, colours). BotModel.js poses it.
 *
 * A low-poly machine: flat-shaded plates over a dark frame, hard edges, hand-sized texels (a small atlas with nearest
 * filtering, no normal map). Its marks are the lens cluster (one big hexagonal eye off centre, two small ones beside
 * it), the two thruster fins on its back, the armoured shins and the unit number. Large solid blocks carry the
 * player's colour (head, chest, shoulders, shins, fins) so it reads at range; only the lenses, the fin edges and the
 * reactor slot glow.
 *
 * Proportions follow a 1.8 m adult (Drillis & Contini segment ratios): the upper arm is as long as the forearm to the
 * wrist, never shorter, and the forearms and shins are the thick ends, so the limbs never read as lanky.
 *
 * 13 parts share one atlas; limbs hang along -Y from their joint, -Z is the front.
 */
import * as THREE from 'three';
import { noiseField, makeCanvas, canvasTexture, hexToRgb } from '../core/procgen.js';
import { clamp, lerp } from '../core/utils.js';

// ====================================================================== dimensions (meters)

/** Joint positions and bone lengths, shared with the animation in BotModel. */
export const BODY = Object.freeze({
  HIP_Y: 0.95,                // hips origin height when standing
  HIP_X: 0.1,                 // hip joint half spacing
  HIP_DY: -0.03,              // hip joint below hips origin
  THIGH: 0.43,
  SHIN: 0.43,
  ANKLE: 0.085,               // ankle joint height above the sole
  WAIST_DY: 0.12,             // torso pivot above hips origin
  SHOULDER_X: 0.205,
  SHOULDER_Y: 0.37,           // in torso space
  ARM_U: 0.295,
  ARM_L: 0.315,               // forearm to the fist centre (the IK end effector)
  NECK_Y: 0.46,               // head pivot in torso space
});
const EMISSIVE_INTENSITY = 2.6;

// ====================================================================== texture atlas

/** Atlas and tile size in texels; a tile covers TILE_M metres of a plate, so a texel is about 9 mm everywhere. */
const ATLAS = 256, TILE = 64, TILE_M = 0.56;
/** Tile index in the 4 x 4 grid. */
const TILES = {
  accent: 0, accentDark: 1, frame: 2, steel: 3, cream: 4, black: 5, lens: 6, glow: 7, chest: 8, back: 9, vent: 10, joint: 11,
};

let _atlas = null;

/** Build (once) the shared atlas and return the per-colour albedo factory. */
function getAtlas() {
  if (_atlas) return _atlas;
  const t0 = performance.now();
  const N = ATLAS * ATLAS;
  const base = new Float32Array(N * 3), rough = new Float32Array(N).fill(0.7), metal = new Float32Array(N), glow = new Float32Array(N), accent = new Float32Array(N);
  const wear = noiseField(TILE, 7, 2, 74), stain = noiseField(TILE, 3, 3, 73), grain = noiseField(TILE, 32, 1, 71);
  /** Paint one tile: fn(x, y, q) in texels from the top left; q = { c: grey or rgb, k: accent 0..1, r, m, g }. */
  const q = { c: 0, k: 0, r: 0.7, m: 0, g: 0 };
  const paint = (name, fn) => {
    const id = TILES[name], ox = (id % 4) * TILE, oy = Math.floor(id / 4) * TILE;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const i = y * TILE + x, o = (oy + y) * ATLAS + ox + x;
        q.c = 0.5; q.k = 0; q.r = 0.7; q.m = 0; q.g = 0;
        fn(x, y, q, wear.data[i], stain.data[i], grain.data[i]);
        const c = q.c;
        for (let j = 0; j < 3; j++) base[o * 3 + j] = typeof c === 'number' ? c : c[j];
        rough[o] = q.r; metal[o] = q.m; glow[o] = q.g; accent[o] = q.k;
      }
    }
  };
  const CHIP = Float32Array.from(wear.data).sort()[Math.floor(TILE * TILE * 0.978)];      // about 2 % of the paint is gone
  /** Shade in a few flat steps: broad stains and a speckle, no gradients. */
  const steps = (st, gr) => 0.82 + 0.06 * Math.floor(st * 4) - (gr > 0.72 ? 0.04 : 0);
  const paintwork = (p, w, st, gr, k) => {
    p.k = 1; p.c = k * steps(st, gr); p.r = 0.5;
    if (w > CHIP) { p.k = 0; p.c = 0.5; p.m = 0.6; p.r = 0.45; } else if (w > CHIP - 0.02) p.c *= 0.6;     // chipped to the metal
  };
  paint('accent', (x, y, p, w, st, gr) => paintwork(p, w, st, gr, 1));
  paint('accentDark', (x, y, p, w, st, gr) => paintwork(p, w, st, gr, 0.55));
  paint('frame', (x, y, p, w, st, gr) => { const k = steps(st, gr); p.c = [0.25 * k, 0.265 * k, 0.3 * k]; p.r = 0.6; p.m = 0.35; if (w > CHIP) p.c = 0.42; });
  paint('steel', (x, y, p, w, st, gr) => { const k = steps(st, gr); p.c = [0.62 * k, 0.63 * k, 0.65 * k]; p.r = 0.42; p.m = 0.6; if (w > CHIP) p.c = 0.4; });
  paint('cream', (x, y, p, w, st, gr) => { const k = steps(st, gr); p.c = [0.86 * k, 0.83 * k, 0.75 * k]; p.r = 0.55; if (w > CHIP) p.c = 0.45; });
  paint('black', (x, y, p, w, st, gr) => { p.c = 0.075 * steps(st, gr); p.r = 0.8; });
  paint('joint', (x, y, p, w, st, gr) => { p.c = (y % 8 < 3 ? 0.06 : 0.15) * steps(st, gr); p.r = 0.75; p.m = 0.2; });
  paint('vent', (x, y, p) => { const slot = y % 10 < 5; p.c = slot ? 0.03 : 0.3; p.r = 0.7; p.m = 0.3; });
  paint('lens', (x, y, p) => { p.k = 0.35; p.c = 1; p.g = 1; p.r = 0.2; });
  paint('glow', (x, y, p) => { p.k = 1; p.c = 1; p.g = 0.75; p.r = 0.3; });
  // chest and back plates: paint with a cream number panel (the number is drawn per fighter) and hazard ticks
  const plate = (x, y, p, w, st, gr) => {
    paintwork(p, w, st, gr, 1);
    if (x > 13 && x < 50 && y > 15 && y < 45) { p.k = 0; p.m = 0; p.r = 0.6; p.c = x < 16 || x > 47 || y < 18 || y > 42 ? 0.08 : 0.86 * steps(st, gr); }
    if (y > 54 && y < 60) { p.k = 0; p.m = 0; p.c = (x + y) % 10 < 5 ? 0.08 : 0.86; }
  };
  paint('chest', plate);
  paint('back', plate);

  const tex = (canvas, srgb) => {
    const t = canvasTexture(canvas, { srgb, repeat: false, anisotropy: 4 });
    t.magFilter = THREE.NearestFilter;
    return t;
  };
  const gray = data => {
    const { canvas, ctx } = makeCanvas(ATLAS, ATLAS);
    const img = ctx.createImageData(ATLAS, ATLAS), px = img.data;
    for (let i = 0; i < N; i++) { const o = i * 4; px[o] = px[o + 1] = px[o + 2] = clamp(data[i], 0, 1) * 255; px[o + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return canvas;
  };
  const roughnessMap = tex(gray(rough), false), metalnessMap = tex(gray(metal), false), emissiveMap = tex(gray(glow), true);
  const white = makeCanvas(4, 4);
  white.ctx.fillStyle = '#fff';
  white.ctx.fillRect(0, 0, 4, 4);
  const whiteMap = canvasTexture(white.canvas, { srgb: true, repeat: false, anisotropy: 1 });

  /** Albedo for one accent colour, with the unit number on the chest and back plates. */
  const makeAlbedo = (rgb, number) => {
    const { canvas, ctx } = makeCanvas(ATLAS, ATLAS);
    const img = ctx.createImageData(ATLAS, ATLAS), d = img.data;
    for (let i = 0; i < N; i++) {
      const o = i * 4, k = accent[i];
      for (let j = 0; j < 3; j++) d[o + j] = clamp(base[i * 3 + j] * lerp(1, rgb[j], k), 0, 1) * 255;
      d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = '#121216';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 30px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    for (const name of ['chest', 'back']) ctx.fillText(String(number), (TILES[name] % 4 + 0.5) * TILE, (Math.floor(TILES[name] / 4) + 0.5) * TILE);
    return tex(canvas, true);
  };

  _atlas = { roughnessMap, metalnessMap, emissiveMap, whiteMap, makeAlbedo, buildMs: performance.now() - t0 };
  return _atlas;
}

// ====================================================================== per-colour material sets

const _sets = new Map();

/**
 * Shared { mat, flash1, flash2, number } for an accent colour (textures shared, albedo cached per colour and number).
 * @param {THREE.Color} color
 * @param {number|null} [number] unit number (default: derived from the colour)
 */
export function getMaterialSet(color, number) {
  const hex = color.getHex();
  const num = number != null ? number : 1 + ((Math.imul(hex, 2654435761) >>> 0) % 98);
  const key = hex + ':' + num;
  let set = _sets.get(key);
  if (set) return set;
  const at = getAtlas();
  const common = {
    map: at.makeAlbedo(hexToRgb(color), num), roughnessMap: at.roughnessMap, metalnessMap: at.metalnessMap,
    roughness: 1, metalness: 1, envMapIntensity: 1.0,
  };
  const mat = new THREE.MeshStandardMaterial({
    ...common, emissive: color.clone(), emissiveMap: at.emissiveMap, emissiveIntensity: EMISSIVE_INTENSITY,
  });
  const hot = color.clone().lerp(new THREE.Color(0xffffff), 0.7);
  const flash1 = new THREE.MeshStandardMaterial({ ...common, emissive: hot, emissiveMap: at.whiteMap, emissiveIntensity: 0.62 });
  const flash2 = new THREE.MeshStandardMaterial({ ...common, emissive: hot, emissiveMap: at.whiteMap, emissiveIntensity: 0.24 });
  mat.name = 'bot_' + hex.toString(16);
  flash1.name = mat.name + '_hit1';
  flash2.name = mat.name + '_hit2';
  set = { mat, flash1, flash2, number: num };
  _sets.set(key, set);
  return set;
}

// ====================================================================== geometry builder

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _nn = new THREE.Vector3(), _uu = new THREE.Vector3(), _vv = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0), _side = new THREE.Vector3(1, 0, 0);

/** Flat-shaded convex plates into one non-indexed geometry. */
class PlateBuilder {
  constructor() {
    this.pos = []; this.nor = []; this.uv = [];
    this.m = new THREE.Matrix4();
  }

  /** Transform of everything added until the next at() (no arguments: identity). */
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s);
    return this;
  }

  /** One flat convex face, corners counter-clockwise from outside. `fit` = the tile fills the face, else TILE_M metres a tile. */
  face(tile, pts, fit = false) {
    _nn.crossVectors(_ab.subVectors(pts[1], pts[0]), _ac.subVectors(pts[2], pts[0]));
    if (_nn.lengthSq() < 1e-14 && pts.length > 3) _nn.crossVectors(_ab.subVectors(pts[2], pts[0]), _ac.subVectors(pts[3], pts[0]));
    if (_nn.lengthSq() < 1e-14) return;
    _nn.normalize();
    _uu.crossVectors(Math.abs(_nn.y) > 0.9 ? _side : _up, _nn).normalize();
    _vv.crossVectors(_nn, _uu);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    const uv = pts.map(p => { const u = p.dot(_uu), v = p.dot(_vv); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); return [u, v]; });
    const id = TILES[tile], pad = 0.5 / TILE;
    const su = fit ? u1 - u0 : Math.max(TILE_M, u1 - u0), sv = fit ? v1 - v0 : Math.max(TILE_M, v1 - v0);
    // plates start at different places of the tile, so chips and stains do not line up
    const h = fit ? 0 : (Math.abs(Math.round((pts[0].x * 7 + pts[0].y * 13 + pts[0].z * 11) * 100)) % 17) / 16;
    const ou = h * (1 - (u1 - u0) / su), ov = (1 - h) * (fit ? 0 : 1 - (v1 - v0) / sv);
    const n = _nn.clone().transformDirection(this.m), P = pts.map(p => p.clone().applyMatrix4(this.m));
    for (let i = 1; i < pts.length - 1; i++) {
      for (const k of [0, i, i + 1]) {
        this.pos.push(P[k].x, P[k].y, P[k].z); this.nor.push(n.x, n.y, n.z);
        const u = clamp((uv[k][0] - u0) / su + ou, pad, 1 - pad), v = clamp((uv[k][1] - v0) / sv + ov, pad, 1 - pad);
        this.uv.push((id % 4 + u) / 4, 1 - (Math.floor(id / 4) + 1 - v) / 4);
      }
    }
  }

  /**
   * Plate stack over horizontal rings, listed bottom to top.
   * @param {string} tile
   * @param {number[][]} rings [y, half width, half depth, z = 0, x = 0]
   * @param {{cut?:number, n?:number, front?:string, back?:string, top?:string|false, bottom?:string|false}} [o]
   *   cut = corner chamfer as a share of the smaller half size (0 = a plain box); n = regular n-gon instead of a
   *   chamfered box; front / back = a tile fitted to those faces; top / bottom = the closing tile (false = open)
   */
  stack(tile, rings, o = {}) {
    const cut = o.cut ?? 0.35;
    const ring = ([y, w, d, z = 0, x = 0]) => {
      const out = [];
      if (o.n) {
        for (let k = 0; k < o.n; k++) { const a = Math.PI / 2 + (k + 0.5) / o.n * Math.PI * 2; out.push(new THREE.Vector3(x + Math.cos(a) * w, y, z - Math.sin(a) * d)); }
        return out;
      }
      const c = cut * Math.min(w, d);
      // from the front left corner of the front face, counter-clockwise from above
      const pts = c > 1e-4 ? [[w - c, -d], [-w + c, -d], [-w, -d + c], [-w, d - c], [-w + c, d], [w - c, d], [w, d - c], [w, -d + c]] : [[w, -d], [-w, -d], [-w, d], [w, d]];
      for (const [px, pz] of pts) out.push(new THREE.Vector3(x + px, y, z + pz));
      return out;
    };
    const R = rings.map(ring), n = R[0].length, backAt = n === 8 ? 4 : 2;
    for (let i = 0; i < R.length - 1; i++) {
      for (let k = 0; k < n; k++) {
        const t = !o.n && k === 0 && o.front ? o.front : !o.n && k === backAt && o.back ? o.back : tile;
        const j = (k + 1) % n;
        this.face(t, [R[i][k], R[i][j], R[i + 1][j], R[i + 1][k]], t !== tile);
      }
    }
    if (o.bottom !== false) this.face(o.bottom || tile, [...R[0]].reverse());
    if (o.top !== false) this.face(o.top || tile, R[R.length - 1]);
    return this;
  }

  /** Box centred on the current transform; the top is scaled by `taper`. */
  box(tile, w, h, d, taper = 1) { return this.stack(tile, [[-h / 2, w / 2, d / 2], [h / 2, w / 2 * taper, d / 2 * taper]], { cut: 0 }); }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const HALF_PI = Math.PI / 2;
let _geos = null;

/** Build (once) the shared part geometries: pelvis, torso, head, upperArm / foreArm / thigh / shin L + R, foot. */
export function getGeometries() {
  if (_geos) return _geos;
  const geos = {};
  const { ARM_U, ARM_L, THIGH, SHIN } = BODY;

  // ---------------------------------------------------------------- pelvis: a dark block with two hip plates
  {
    const g = new PlateBuilder();
    g.stack('frame', [[-0.1, 0.055, 0.058], [0.0, 0.135, 0.092], [0.1, 0.11, 0.085]], { cut: 0 });
    g.at(0, 0.01, -0.092, 0.12).stack('steel', [[-0.085, 0.022, 0.012], [0.045, 0.06, 0.016]], { cut: 0 });
    for (const s of [-1, 1]) g.at(s * 0.148, -0.012, 0, 0, 0, s * 0.2).stack('accent', [[-0.085, 0.016, 0.06], [0.06, 0.02, 0.086]], { cut: 0 });
    geos.pelvis = g.build();
  }

  // ---------------------------------------------------------------- torso: bellows waist, wedge chest, engine and fins
  {
    const g = new PlateBuilder();
    g.stack('joint', [[-0.05, 0.094, 0.076], [0.13, 0.1, 0.08]], { n: 6 });
    g.stack('accent', [[0.1, 0.112, 0.098, -0.006], [0.26, 0.19, 0.136, -0.014], [0.385, 0.176, 0.106, 0.002], [0.43, 0.1, 0.076, 0.006]],
      { cut: 0.3, bottom: 'frame', top: 'frame' });
    g.at(0, 0.292, -0.144, -0.12).stack('frame', [[-0.092, 0.092, 0.01], [0.082, 0.112, 0.014]], { cut: 0, front: 'chest' });
    g.at().stack('joint', [[0.42, 0.058, 0.058, 0.004], [0.5, 0.052, 0.052, 0]], { n: 6, top: false, bottom: false });
    // shoulder axle, engine block with its glowing slot, number plate
    g.at(0, 0.355, 0.002, 0, 0, HALF_PI).stack('frame', [[-0.215, 0.044, 0.044], [0.215, 0.044, 0.044]], { cut: 0 });
    g.at(0, 0.262, 0.148).stack('frame', [[-0.125, 0.07, 0.042], [0.0, 0.112, 0.056], [0.105, 0.09, 0.04]], { cut: 0 });
    g.at(0, 0.292, 0.206, 0.06).stack('steel', [[-0.062, 0.074, 0.008], [0.052, 0.066, 0.008]], { cut: 0, back: 'back' });
    g.at(0, 0.18, 0.199, 0.3).box('glow', 0.07, 0.018, 0.012);
    // thruster fins: swept up and out, a glowing trailing edge
    for (const s of [-1, 1]) {
      g.at(s * 0.108, 0.27, 0.185, 0.62, s * 0.5, -s * 0.34).stack('accentDark', [[-0.13, 0.013, 0.03], [0.02, 0.018, 0.058], [0.245, 0.007, 0.02, 0.026]], { cut: 0 });
      g.stack('glow', [[-0.115, 0.006, 0.006, 0.034], [0.02, 0.007, 0.006, 0.063], [0.225, 0.005, 0.005, 0.05]], { cut: 0 });
      g.at(s * 0.108, 0.19, 0.2, 0.5, 0, -s * 0.12).stack('vent', [[-0.075, 0.034, 0.034], [0.03, 0.026, 0.026]], { n: 6, bottom: 'black' });
    }
    geos.torso = g.build();
  }

  // ---------------------------------------------------------------- head: a wedge block with an off-centre lens cluster
  {
    const g = new PlateBuilder();
    g.stack('joint', [[-0.06, 0.05, 0.05], [0.05, 0.045, 0.045]], { n: 6, top: false });
    g.stack('accent', [[0.02, 0.07, 0.09, -0.012], [0.085, 0.108, 0.136, -0.006], [0.19, 0.102, 0.124, 0.004], [0.244, 0.07, 0.084, 0.02]], { cut: 0.2, bottom: 'frame' });
    // face plate, jaw, crest
    g.at(0, 0.128, -0.14, -0.05).stack('black', [[-0.05, 0.078, 0.012], [0.046, 0.082, 0.012]], { cut: 0 });
    g.at(0, 0.046, -0.112, -0.3).stack('steel', [[-0.03, 0.04, 0.016], [0.026, 0.058, 0.022]], { cut: 0 });
    g.at(0, 0.218, 0.0, 0.09).stack('cream', [[-0.03, 0.018, 0.122], [0.038, 0.012, 0.09, 0.016]], { cut: 0 });
    // lenses: the main one in a deep hexagonal barrel, two small ones stacked beside it
    g.at(0.026, 0.13, -0.15, -HALF_PI, 0, 0).stack('steel', [[-0.012, 0.055, 0.055], [0.038, 0.049, 0.049]], { n: 6, bottom: false, top: 'black' });
    g.stack('lens', [[0.036, 0.038, 0.038], [0.045, 0.031, 0.031]], { n: 6, bottom: false });
    for (const y of [0.152, 0.108]) g.at(-0.055, y, -0.156, -HALF_PI).stack('lens', [[-0.006, 0.0155, 0.0155], [0.012, 0.012, 0.012]], { n: 4, bottom: false });
    // ear drums and the antenna on the light side
    for (const s of [-1, 1]) g.at(s * 0.106, 0.12, 0.02, 0, 0, -s * HALF_PI).stack('frame', [[-0.004, 0.046, 0.046], [0.026, 0.036, 0.036]], { n: 6, bottom: false });
    g.at(-0.128, 0.2, 0.045, 0.28).stack('steel', [[-0.08, 0.009, 0.013], [0.13, 0.004, 0.006]], { cut: 0 });
    geos.head = g.build();
  }

  // ---------------------------------------------------------------- arms: ball, short strut, heavy forearm, block hand
  const arm = s => {
    const u = new PlateBuilder();
    u.stack('frame', [[-ARM_U - 0.02, 0.033, 0.036], [0.02, 0.042, 0.046]], { cut: 0 });
    u.at(0, -ARM_U, 0, 0, 0, HALF_PI).stack('joint', [[-0.05, 0.042, 0.042], [0.05, 0.042, 0.042]], { n: 6, top: 'steel', bottom: 'steel' });
    // shoulder plate, wider at the outside
    u.at(s * 0.022, 0.0, 0, 0, 0, s * 0.16).stack('accent', [[-0.125, 0.052, 0.06], [0.012, 0.072, 0.086], [0.07, 0.044, 0.056]], { cut: 0.22 });
    u.at(s * 0.093, -0.03, 0, 0, 0, s * 0.1).box('cream', 0.01, 0.024, 0.09);
    const f = new PlateBuilder();
    f.stack('frame', [[-0.245, 0.034, 0.036], [0.03, 0.043, 0.046]], { cut: 0 });
    f.at(s * 0.014, -0.112, 0.006).stack('accent', [[-0.108, 0.043, 0.047], [0.04, 0.053, 0.064], [0.09, 0.036, 0.046]], { cut: 0.22 });
    f.at(0, -0.236, 0).stack('steel', [[-0.016, 0.041, 0.044], [0.014, 0.044, 0.047]], { cut: 0 });
    // hand: palm block, a slab of fingers with one gap, thumb
    f.at(0, -ARM_L + 0.028, 0.004).stack('black', [[-0.034, 0.03, 0.042], [0.06, 0.03, 0.034]], { cut: 0 });
    for (const z of [-0.022, 0.022]) f.at(s * 0.004, -ARM_L - 0.024, z).stack('steel', [[-0.03, 0.022, 0.0165], [0.028, 0.034, 0.0195]], { cut: 0 });
    f.at(-s * 0.034, -ARM_L + 0.006, -0.036, 0.35, 0, s * 0.25).stack('steel', [[-0.036, 0.01, 0.011], [0.034, 0.014, 0.015]], { cut: 0 });
    return [u.build(), f.build()];
  };
  [geos.upperArmL, geos.foreArmL] = arm(-1);
  [geos.upperArmR, geos.foreArmR] = arm(1);

  // ---------------------------------------------------------------- legs: strut thigh with a plate, armoured shin
  const leg = s => {
    const t = new PlateBuilder();
    t.stack('frame', [[-THIGH - 0.01, 0.04, 0.045], [0.0, 0.06, 0.068], [0.05, 0.042, 0.048]], { cut: 0 });
    t.at(s * 0.014, -0.16, -0.012).stack('steel', [[-0.13, 0.05, 0.058], [0.06, 0.07, 0.082], [0.13, 0.05, 0.06]], { cut: 0.2 });
    t.at(0, -THIGH, 0, 0, 0, HALF_PI).stack('joint', [[-0.066, 0.052, 0.052], [0.066, 0.052, 0.052]], { n: 6, top: 'steel', bottom: 'steel' });
    const c = new PlateBuilder();
    c.stack('frame', [[-SHIN, 0.036, 0.04], [0.02, 0.044, 0.048]], { cut: 0 });
    c.at(0, -0.23, 0.004).stack('accent', [[-0.165, 0.063, 0.078], [-0.02, 0.071, 0.088, 0.004], [0.16, 0.046, 0.054, -0.004]], { cut: 0.22, bottom: 'black' });
    c.at(0, -0.36, 0.004).stack('cream', [[-0.02, 0.068, 0.083], [0.008, 0.07, 0.085]], { cut: 0.22, top: false, bottom: false });
    // knee wedge
    c.at(0, 0.004, -0.062, -0.1).stack('accentDark', [[-0.075, 0.03, 0.016], [0.0, 0.05, 0.03], [0.062, 0.034, 0.012]], { cut: 0 });
    return [t.build(), c.build()];
  };
  [geos.thighL, geos.shinL] = leg(-1);
  [geos.thighR, geos.shinR] = leg(1);

  // ---------------------------------------------------------------- foot (symmetric, shared): wedge toe, heel block
  {
    const g = new PlateBuilder(), S = -BODY.ANKLE;
    g.stack('black', [[S, 0.054, 0.142, -0.05], [S + 0.026, 0.054, 0.142, -0.05]], { cut: 0, top: false });
    g.stack('frame', [[S + 0.026, 0.05, 0.132, -0.046], [S + 0.062, 0.046, 0.085, -0.012], [S + 0.12, 0.036, 0.046, 0.008]], { cut: 0 });
    g.at(0, S + 0.05, -0.12, -0.42).stack('steel', [[-0.022, 0.05, 0.05], [0.014, 0.038, 0.042]], { cut: 0 });
    geos.foot = g.build();
  }

  _geos = geos;
  return geos;
}

/** Atlas build time (ms, 0 before it exists) and the shared maps, for tools. */
export function debugAtlas() {
  const at = getAtlas();
  return { buildMs: at.buildMs, roughnessMap: at.roughnessMap, metalnessMap: at.metalnessMap, emissiveMap: at.emissiveMap, sets: _sets };
}

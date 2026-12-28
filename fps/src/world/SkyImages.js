/**
 * The photographed skies (CC0 HDRIs from Poly Haven, skies/CREDITS.md), packed by tools/skies/build_skies.py: the upper
 * half of the sphere, sun in the middle column, high dynamic range folded into 8 bits. Sky.js draws and unfolds them.
 */
import * as THREE from 'three';

/** theme.sky.hdri.image -> file. tools/package_usb.js inlines each of these strings: keep them literal. */
export const SKY_FILES = {
  foundry: 'skies/foundry.webp',
  skyline: 'skies/skyline.webp',
  ruins: 'skies/ruins.webp',
  aerie: 'skies/aerie.webp',
  spillway: 'skies/spillway.webp',
  sandbox: 'skies/sandbox.webp',
};

/** Degrees below the horizon the pictures reach, and the knee of their brightness curve (build_skies.py). */
export const SKY_BELOW = 6;
export const SKY_KNEE = 4;

let base = '';
/** Folder the files are relative to, for pages that do not live next to index.html (tools/viewer.html). */
export function setSkyBase(url) {
  base = url;
}

const cache = new Map();

/**
 * Load a sky picture (cached; only the last one stays on the GPU). Resolves to null when it is missing or broken: the
 * map then keeps its procedural sky.
 * @param {string} name key of SKY_FILES
 * @returns {Promise<THREE.Texture|null>}
 */
export async function loadSkyImage(name) {
  const file = SKY_FILES[name];
  if (!file) {
    console.warn(`[sky] unknown picture '${name}'`);
    return null;
  }
  for (const [key, old] of cache) if (key !== name) old.dispose();   // frees the GPU copy; it uploads again when used again
  if (cache.has(name)) return cache.get(name);
  try {
    const tex = await new THREE.TextureLoader().loadAsync(file.startsWith('data:') ? file : base + file);
    tex.name = `sky:${name}`;
    tex.colorSpace = THREE.NoColorSpace;    // the shader unfolds the values itself
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;            // always magnified; mips would leave a seam where the angle wraps round
    tex.minFilter = THREE.LinearFilter;
    cache.set(name, tex);
    return tex;
  } catch (err) {
    console.warn(`[sky] could not load ${name}, using the procedural sky`, err);
    return null;
  }
}

/**
 * Which files of the project the game itself needs, shared by the two builders:
 *
 *   desktop/package.js    the Windows copy (Electron)      -> dist/KINETIC-win32-x64[.zip]
 *   tools/package_web.js  the browser copy (itch.io, ...)  -> dist/KINETIC-web[.zip]
 *
 * vendor/ holds all of three.js (~12 MB of examples the game never loads), so both builds take only the files
 * reachable through the imports of src/.
 */
const fs = require('node:fs');
const path = require('node:path');

const THREE_MAIN = 'vendor/three/build/three.module.js';
const THREE_ADDONS = 'vendor/three/examples/jsm/';

const IMPORT_RE = /(?:\bimport|\bexport)\s*(?:[\w*{}\s,$]*\s*from\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

/** Every .js file under `dir`. */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

/**
 * vendor/ files (root-relative, forward slashes) reachable through the imports of src/ (+ vendor/three/LICENSE).
 * @param {string} root the fps/ directory
 * @returns {Set<string>}
 */
function usedVendorFiles(root) {
  const used = new Set(['vendor/three/LICENSE']);
  const queue = [];
  const rel = abs => path.relative(root, abs).split(path.sep).join('/');
  const add = r => {
    if (used.has(r) || !fs.existsSync(path.join(root, r))) return;
    used.add(r);
    queue.push(r);
  };
  const resolve = (spec, fromRel) => {
    if (spec === 'three') return THREE_MAIN;
    if (spec.startsWith('three/addons/')) return THREE_ADDONS + spec.slice('three/addons/'.length);
    if (spec.startsWith('.') && fromRel.startsWith('vendor/')) return rel(path.resolve(root, path.dirname(fromRel), spec));
    return null;   // src/ -> src/ imports (all of src/ ships anyway) or absolute test paths
  };
  const scan = r => {
    const text = fs.readFileSync(path.join(root, r), 'utf8');
    for (const m of text.matchAll(IMPORT_RE)) {
      const target = resolve(m[1] || m[2], r);
      if (target && target.startsWith('vendor/')) add(target);
    }
  };
  for (const f of walk(path.join(root, 'src'))) scan(rel(f));
  add(THREE_MAIN);   // index.html's import map
  while (queue.length) scan(queue.shift());
  return used;
}

/** The directories every file in `files` lives in ('vendor/three/build' for 'vendor/three/build/three.module.js'). */
function parentDirs(files) {
  const dirs = new Set();
  for (const f of files) for (let d = path.posix.dirname(f); d !== '.'; d = path.posix.dirname(d)) dirs.add(d);
  return dirs;
}

module.exports = { usedVendorFiles, parentDirs, walk, THREE_MAIN, THREE_ADDONS, IMPORT_RE };

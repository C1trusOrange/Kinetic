/**
 * Builds the Steam addon (this folder, Rust over steamworks-rs) into desktop/native/, where desktop/steam.js loads it:
 *
 *   desktop/native/kinetic_steam.node   the addon (cargo's kinetic_steam.dll, renamed)
 *   desktop/native/steam_api64.dll      the Steamworks redistributable bundled with the steamworks-sys crate
 *
 *   npm run build:steam              (needs Rust: https://rustup.rs, with the MSVC build tools on Windows)
 *   node native/steam/build.js --optional
 *                                     what `npm run package` runs: without cargo it prints a note and exits 0, and the
 *                                     build has no Steam (the game runs as before)
 *
 * The Steamworks SDK itself is not needed: steamworks-sys ships its headers and redistributables.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const CRATE = __dirname;
const ROOT = path.resolve(CRATE, '..', '..');
const OUT = path.join(ROOT, 'desktop', 'native');

/** Per platform: cargo's output file, the Steam redistributable (inside steamworks-sys) and its file name. */
const PLATFORMS = {
  win32: { lib: 'kinetic_steam.dll', redist: ['win64', 'steam_api64.dll'] },
  linux: { lib: 'libkinetic_steam.so', redist: ['linux64', 'libsteam_api.so'] },
};

function hasCargo() {
  return spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status === 0;
}

/** Folder of the steamworks-sys crate cargo resolved for this crate (its lib/steam holds the SDK files). */
function steamworksSysDir() {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--manifest-path', path.join(CRATE, 'Cargo.toml')],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  const pkg = meta.packages.find(p => p.name === 'steamworks-sys');
  if (!pkg) throw new Error('steamworks-sys is not among the resolved crates');
  return path.dirname(pkg.manifest_path);
}

function main() {
  const optional = process.argv.includes('--optional');
  const plat = PLATFORMS[process.platform];
  if (!plat) throw new Error(`no Steam addon build for ${process.platform}`);
  if (!hasCargo()) {
    const text = 'cargo (Rust) is not installed: building without Steam. Install it from https://rustup.rs to include Steam.';
    if (optional) {
      console.warn(`[steam] ${text}`);
      return;
    }
    throw new Error(text);
  }

  execFileSync('cargo', ['build', '--release', '--manifest-path', path.join(CRATE, 'Cargo.toml')],
    { stdio: 'inherit' });

  fs.mkdirSync(OUT, { recursive: true });
  fs.copyFileSync(path.join(CRATE, 'target', 'release', plat.lib), path.join(OUT, 'kinetic_steam.node'));
  const redist = path.join(steamworksSysDir(), 'lib', 'steam', 'redistributable_bin', ...plat.redist);
  fs.copyFileSync(redist, path.join(OUT, path.basename(redist)));
  console.log(`[steam] addon built: ${path.relative(ROOT, OUT)}${path.sep}kinetic_steam.node + ${path.basename(redist)}`);
}

try {
  main();
} catch (err) {
  console.error(`[steam] ${err.message || err}`);
  process.exit(1);
}

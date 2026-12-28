/**
 * Builds the shareable Windows copy of KINETIC:
 *
 *   npm run package    ->  dist/KINETIC-win32-x64/KINETIC.exe  +  dist/KINETIC-win32-x64.zip
 *
 * Friends unzip it anywhere and run KINETIC.exe (no install, no Python). Windows SmartScreen warns the first time
 * because the exe is not code-signed: "More info" > "Run anyway".
 *
 * Only the game itself goes into the build, trimmed to what it uses:
 *   - index.html, style.css, src/, fonts/, sounds/, skies/, music/*.ogg (the .wav masters stay behind) and the desktop shell (main.js,
 *     preload.js and relay.js, the built-in multiplayer server; not selftest.js),
 *   - from vendor/three only the files the game imports (three.module.js + the addons reached from src/) + LICENSE,
 *   - of Chromium's ~55 UI locales only en-US (the game has no browser UI that would use them).
 *
 * An online server (server/README.md) can be built in, so friends only type the room code in Join:
 *
 *   npm run package -- --server play.example.com      (or set KINETIC_SERVER; or keep a desktop/server.json)
 *
 * It lands in the build as desktop/server.json ({"server": "..."}), which main.js reads. Without --server a
 * desktop/server.json next to this file goes in as it is (git ignores that file); without either, none.
 *
 * Steam: the addon (native/steam, Rust) is rebuilt into desktop/native/ first when cargo is installed, and ships
 * unpacked next to app.asar (a .node file and its DLL cannot load from inside the archive). Without cargo the build
 * has no Steam and the game runs as before (docs/STEAM.md).
 *
 *   npm run package -- --no-steam
 *
 * leaves it out on a PC that has cargo. Use it for any copy that goes somewhere other than Steam (the itch.io
 * download, docs/ITCH.md): until KINETIC has its own App ID the addon runs as App 480 (Spacewar), so a player with
 * Steam open would be shown playing Spacewar, with the Steam overlay hooked into the game.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { packager } = require('@electron/packager');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const NAME = 'KINETIC';

/** Top-level entries copied into the app (everything else is left out). */
const APP_FILES = new Set(['package.json', 'desktop', 'index.html', 'style.css', 'src', 'vendor', 'music', 'sounds', 'skies', 'fonts']);
/** Files of desktop/ that stay out of the build: development tools (main.js only loads selftest.js when unpackaged). */
const DEV_ONLY = new Set(['desktop/selftest.js']);
const KEEP_LOCALES = new Set(['en-US.pak']);

const { SERVER_RE, readDefaultServer } = require('./serverConfig');
const { usedVendorFiles, parentDirs } = require('../tools/appfiles');

/** The --server ADDR / --server=ADDR argument, else KINETIC_SERVER; null when neither is given. Exits on a bad value. */
function serverOption(argv = process.argv.slice(2), env = process.env) {
  let value = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--server') value = argv[i + 1] ?? '';
    else if (argv[i].startsWith('--server=')) value = argv[i].slice('--server='.length);
  }
  if (value === null && env.KINETIC_SERVER) value = env.KINETIC_SERVER;
  if (value === null) return null;
  value = value.trim();
  if (!SERVER_RE.test(value)) {
    console.error(`--server: "${value}" is not a server address (example: --server play.example.com or --server 203.0.113.7:27500)`);
    process.exit(2);
  }
  return value;
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const server = serverOption();
  const noSteam = process.argv.slice(2).includes('--no-steam');
  if (!noSteam) execFileSync(process.execPath, [path.join(ROOT, 'native', 'steam', 'build.js'), '--optional'], { stdio: 'inherit' });
  const steam = !noSteam && fs.existsSync(path.join(ROOT, 'desktop', 'native', 'kinetic_steam.node'));
  const vendor = usedVendorFiles(ROOT);
  const vendorDirs = parentDirs(vendor);

  // `p` is relative to ROOT with a leading slash ('' for the root itself); true = leave it out
  const ignore = p => {
    if (p === '') return false;
    const r = p.slice(1);
    const top = r.split('/')[0];
    if (!APP_FILES.has(top) || DEV_ONLY.has(r)) return true;
    if (noSteam && (r === 'desktop/native' || r.startsWith('desktop/native/'))) return true;   // --no-steam
    if (top === 'vendor') return !(vendor.has(r) || vendorDirs.has(r));
    if (top === 'music') return r !== 'music' && !r.endsWith('.ogg');
    return false;
  };

  const [appDir] = await packager({
    dir: ROOT,
    out: OUT,
    name: NAME,
    executableName: NAME,
    platform: 'win32',
    arch: 'x64',
    overwrite: true,
    asar: { unpackDir: 'desktop/native' },
    prune: true,
    appVersion: pkg.version,
    win32metadata: { ProductName: NAME, FileDescription: NAME, CompanyName: NAME },
    ignore,
    // the app folder before it is packed into app.asar: --server writes (or replaces) desktop/server.json there
    afterCopy: server === null ? [] : [({ buildPath }) => {
      fs.writeFileSync(path.join(buildPath, 'desktop', 'server.json'), JSON.stringify({ server }, null, 2) + '\n');
    }],
  });

  const locales = path.join(appDir, 'locales');
  for (const f of fs.readdirSync(locales)) if (!KEEP_LOCALES.has(f)) fs.rmSync(path.join(locales, f));

  const zip = `${appDir}.zip`;
  fs.rmSync(zip, { force: true });
  // Windows' own bsdtar writes zip archives (-a picks the format from the extension)
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-a', '-c', '-f', zip, '-C', path.dirname(appDir), path.basename(appDir)], { stdio: 'inherit' });

  const mb = n => `${(n / 1048576).toFixed(1)} MB`;
  console.log(`\nBuilt ${path.relative(ROOT, appDir)}\\${NAME}.exe (${vendor.size} vendor files)`);
  console.log(`Zip for friends: ${path.relative(ROOT, zip)} (${mb(fs.statSync(zip).size)})`);
  const builtIn = server !== null ? server : readDefaultServer(path.join(ROOT, 'desktop'));
  console.log(builtIn ? `Online server built in: ${builtIn} (friends only type the room code)` : 'No online server built in (see --server).');
  console.log(steam ? `Steam included (App ID ${require('./steam').STEAM_APP_ID}).`
    : noSteam ? 'No Steam in this build (--no-steam).' : 'No Steam in this build (Rust is not installed).');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

/**
 * Uploads the two builds to an itch.io page with butler, Valve-style: only the changed blocks go over the wire,
 * and every push is a new version players get automatically.
 *
 *   node tools/package_web.js            ->  dist/KINETIC-web
 *   npm run package                      ->  dist/KINETIC-win32-x64
 *   node tools/publish_itch.js           ->  pushes both  (docs/ITCH.md)
 *
 * Needs butler on PATH (https://itch.io/docs/butler/) and `butler login` done once. The page is named by
 * --target USER/GAME, else the ITCH_TARGET environment variable, else {"target": "..."} in itch.json next to
 * package.json.
 *
 * Channels: `html` (itch.io plays a channel whose name contains "html" in the page itself) and `windows`.
 * Both are pushed as folders, not zips: butler then uploads only what changed since the last push, and the
 * itch app can patch an installed copy instead of downloading it again.
 *
 *   --dry-run     print the butler commands and stop
 *   --channel X   push only that channel (html | windows)
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

/** The builds, in upload order: the browser one first, since that is what the page's Play button runs. */
const CHANNELS = [
  { channel: 'html', dir: 'KINETIC-web', built: 'node tools/package_web.js' },
  { channel: 'windows', dir: 'KINETIC-win32-x64', built: 'npm run package' },
];

/** USER/GAME as itch.io writes it: the page's URL is https://USER.itch.io/GAME. */
const TARGET_RE = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/i;

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** --target USER/GAME, else ITCH_TARGET, else itch.json. Exits with what to do when there is none. */
function target(argv, env) {
  let value = '';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target') value = argv[i + 1] ?? '';
    else if (argv[i].startsWith('--target=')) value = argv[i].slice('--target='.length);
  }
  if (!value) value = env.ITCH_TARGET || '';
  if (!value) {
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'itch.json'), 'utf8'));
      value = typeof cfg.target === 'string' ? cfg.target : '';
    } catch { /* no itch.json */ }
  }
  value = value.trim();
  if (!value) {
    fail('Which itch.io page? Pass --target USER/GAME, set ITCH_TARGET, or put {"target": "USER/GAME"} in fps/itch.json.');
  }
  if (!TARGET_RE.test(value)) fail(`--target: "${value}" is not an itch.io page (example: --target c1trusorange/kinetic)`);
  return value.toLowerCase();
}

function flag(argv, name) {
  return argv.includes(`--${name}`);
}

function main() {
  const argv = process.argv.slice(2);
  const to = target(argv, process.env);
  const dryRun = flag(argv, 'dry-run');
  const only = argv.includes('--channel') ? argv[argv.indexOf('--channel') + 1] : '';
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

  const todo = CHANNELS.filter(c => !only || c.channel === only);
  if (!todo.length) fail(`--channel: no such channel (have ${CHANNELS.map(c => c.channel).join(', ')})`);

  const missing = todo.filter(c => !fs.existsSync(path.join(DIST, c.dir)));
  if (missing.length) {
    fail(`Nothing to upload for ${missing.map(c => c.channel).join(' and ')}: build first with ${missing.map(c => `\`${c.built}\``).join(' and ')}.`);
  }

  for (const c of todo) {
    const args = ['push', path.join('dist', c.dir), `${to}:${c.channel}`, '--userversion', version];
    console.log(`\n> butler ${args.join(' ')}`);
    if (dryRun) continue;
    const r = spawnSync('butler', args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.error && r.error.code === 'ENOENT') {
      fail('butler is not on PATH. Install it from https://itch.io/docs/butler/ and run `butler login` once.');
    }
    if (r.status !== 0) fail(`butler failed for the ${c.channel} channel (exit ${r.status}).`);
  }

  console.log(dryRun ? '\nDry run: nothing was uploaded.' : `\nUploaded KINETIC ${version} to https://${to.split('/')[0]}.itch.io/${to.split('/')[1]}`);
}

main();

/**
 * Builds the browser copy of KINETIC, the one that plays inside the page on itch.io:
 *
 *   node tools/package_web.js      ->  dist/KINETIC-web/index.html  +  dist/KINETIC-web.zip
 *
 * The zip has index.html at its top level, which is what itch.io's "This file will be played in the browser"
 * upload needs (docs/ITCH.md). Any other static host works the same way: unzip it and serve the folder.
 *
 * What goes in: index.html, style.css, src/, fonts/, sounds/ and skies/ (with their credits), music/*.ogg (the .wav masters stay behind) and, of
 * three.js, only the files the game imports (tools/appfiles.js). The desktop shell (desktop/), the Steam addon,
 * the servers and the tools stay out: a browser tab loads none of them.
 *
 * Multiplayer. In development the page's own server is the relay (tools/serve.py), but itch.io serves the files
 * from static hosting that answers nothing: so the build states its relay in `<meta name="kinetic-relay">`
 * (src/net/NetSession.js reads it) and the menu then says online play is in the Windows download.
 *
 *   node tools/package_web.js --server play.example.com
 *
 * puts that server in the tag instead (server/README.md; it needs HTTPS, because itch.io serves the page over
 * HTTPS and a browser refuses a plain ws:// socket from it). Then browser players host and join rooms there.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const NAME = 'KINETIC-web';

const { usedVendorFiles } = require('./appfiles');
const { SERVER_RE } = require('../desktop/serverConfig');

/** Top-level entries of the build, in the order the zip lists them. */
const TOP = ['index.html', 'style.css', 'src', 'vendor', 'fonts', 'sounds', 'skies', 'music'];

/** The --server ADDR / --server=ADDR argument, else KINETIC_SERVER; '' when neither is given. Exits on a bad value. */
function serverOption(argv = process.argv.slice(2), env = process.env) {
  let value = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--server') value = argv[i + 1] ?? '';
    else if (argv[i].startsWith('--server=')) value = argv[i].slice('--server='.length);
  }
  if (value === null && env.KINETIC_SERVER) value = env.KINETIC_SERVER;
  if (value === null) return '';
  value = value.trim();
  if (value && !SERVER_RE.test(value)) {
    console.error(`--server: "${value}" is not a server address (example: --server play.example.com)`);
    process.exit(2);
  }
  return value;
}

/** Replace `find` in `text` exactly once, or exit: the build must never ship an index.html it failed to adjust. */
function replaceOnce(text, find, replacement, what) {
  const parts = text.split(find);
  if (parts.length !== 2) {
    console.error(`index.html: expected exactly one ${what} to replace, found ${parts.length - 1}.`);
    process.exit(2);
  }
  return parts.join(replacement);
}

/** The page as the web build ships it: the relay tag, and a file:// hint that fits a downloaded zip. */
function webIndexHtml(server) {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = replaceOnce(html, '<meta charset="utf-8">',
    `<meta charset="utf-8">\n<!-- Written by tools/package_web.js: the relay this copy uses ('' = single player only). -->\n<meta name="kinetic-relay" content="${server}">`,
    'charset meta tag');
  html = replaceOnce(html,
    "box.innerHTML = 'KINETIC must be served over HTTP.<br>Run <b>play.bat</b> (or <code>python tools/serve.py</code>) and open <b>http://localhost:8000</b>.';",
    "box.innerHTML = 'KINETIC must be served over HTTP.<br>Play it on its itch.io page, or serve this folder with any static web server.';",
    'file:// hint');
  return html;
}

/** Copy `rel` (root-relative, forward slashes) into the build. */
function copy(rel, dest) {
  const to = path.join(dest, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), to);
}

/** Every file under `rel` that `keep` accepts (root-relative paths, forward slashes). */
function filesUnder(rel, keep = () => true, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    const r = `${rel}/${e.name}`;
    if (e.isDirectory()) filesUnder(r, keep, out);
    else if (keep(r)) out.push(r);
  }
  return out;
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const server = serverOption();
  const dest = path.join(OUT, NAME);

  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });

  const vendor = [...usedVendorFiles(ROOT)];
  const files = [
    'style.css',
    ...filesUnder('src', r => r.endsWith('.js')),
    ...vendor,
    ...filesUnder('fonts'),
    ...filesUnder('sounds'),
    ...filesUnder('skies'),
    ...filesUnder('music', r => r.endsWith('.ogg')),
  ];
  for (const r of files) copy(r, dest);
  fs.writeFileSync(path.join(dest, 'index.html'), webIndexHtml(server));

  const zip = path.join(OUT, `${NAME}.zip`);
  fs.rmSync(zip, { force: true });
  // Windows' own bsdtar writes zip archives (-a picks the format from the extension). The entries are named
  // without a wrapping folder, so index.html sits at the root of the zip, where itch.io looks for it.
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-a', '-c', '-f', zip, '-C', dest, ...TOP], { stdio: 'inherit' });

  const mb = n => `${(n / 1048576).toFixed(1)} MB`;
  const bytes = files.reduce((n, r) => n + fs.statSync(path.join(dest, r)).size, 0);
  console.log(`\nBuilt ${path.relative(ROOT, dest)} (KINETIC ${pkg.version}, ${files.length + 1} files, ${mb(bytes)})`);
  console.log(`Zip for itch.io: ${path.relative(ROOT, zip)} (${mb(fs.statSync(zip).size)}) - tick "This file will be played in the browser".`);
  console.log(server ? `Multiplayer relay built in: ${server}` : 'No relay built in: single player only (see --server).');
}

main();

/**
 * Builds the copy of KINETIC that runs from a USB stick: one HTML file you double-click.
 *
 *   node tools/package_usb.js      ->  dist/KINETIC.html
 *
 * Why one file. The web build (tools/package_web.js) is a folder of ES modules, and a browser will not load modules
 * from file:// - so it needs a web server, which a school computer does not have and will not let you install. The
 * Windows build runs anywhere a ~330 MB unsigned .exe is allowed to run, which on a managed machine is often nowhere.
 * A single HTML page with everything inside it needs neither: Chrome, Edge or Firefox open it straight off the stick.
 *
 * What goes in, and how:
 *   - src/ and the three.js files it imports, bundled and minified into one inline module script by esbuild (a
 *     packaging-only dev dependency: the game itself still has no build step and no dependencies),
 *   - style.css inline, its Barlow fonts as data: URLs,
 *   - the music as data: URLs, re-encoded to MUSIC_KBPS Opus first (the tracks are most of the file; --music-kbps 0
 *     keeps the originals). src/core/Audio.js fetches its tracks by URL, and fetch() reads a data: URL fine from a
 *     file:// page where it cannot read a file next to it, so only the three URLs change, at bundle time,
 *   - the sound effects (sounds/sfx.ogg) and the skies (skies/*.webp) as data: URLs too, untouched.
 *
 * It plays against bots only: there is no relay on a USB stick, so the page carries the same empty
 * <meta name="kinetic-relay"> as the web build and the Multiplayer screen says so (src/net/NetSession.js).
 * Settings and progress persist: Chromium keeps one localStorage for all file:// pages on a machine.
 *
 * The licence notices travel with the code: three.js keeps its @license header (esbuild legalComments), and the
 * Barlow fonts' OFL notice is written into the page.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'KINETIC.html');

/** Opus bitrate for the inlined music: 64 kbps stereo is transparent enough for menu and end-of-match tracks. */
const MUSIC_KBPS_DEFAULT = 64;
/** The music URLs src/core/Audio.js fetches (MUSIC_TRACKS); each must appear in it exactly once. */
const MUSIC_FILES = ['music/kinetic_menu.ogg', 'music/kinetic_victory.ogg', 'music/kinetic_defeat.ogg'];
/** The sound effects file, fetched by URL from src/core/SoundBank.js. */
const SOUND_FILE = 'sounds/sfx.ogg';
const THREE_MAIN = path.join(ROOT, 'vendor', 'three', 'build', 'three.module.js');
const THREE_ADDONS = path.join(ROOT, 'vendor', 'three', 'examples', 'jsm');

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** --music-kbps N (0 = keep the original files). */
function musicKbps(argv = process.argv.slice(2)) {
  const i = argv.indexOf('--music-kbps');
  if (i < 0) return MUSIC_KBPS_DEFAULT;
  const v = Number(argv[i + 1]);
  if (!Number.isInteger(v) || v < 0 || v > 256) fail(`--music-kbps: "${argv[i + 1]}" is not a bitrate (0 keeps the originals)`);
  return v;
}

/** Replace `find` in `text` exactly once, or exit: a page that silently kept the old value would fail on the stick. */
function replaceOnce(text, find, replacement, what) {
  const parts = text.split(find);
  if (parts.length !== 2) fail(`${what}: expected exactly one match, found ${parts.length - 1}.`);
  return parts.join(replacement);
}

/** The music tracks as data: URLs, re-encoded when kbps > 0. */
function musicDataUrls(kbps) {
  const tmp = kbps ? fs.mkdtempSync(path.join(os.tmpdir(), 'kinetic-usb-')) : null;
  const ffmpeg = kbps ? require('ffmpeg-static') : null;
  const urls = {};
  try {
    for (const rel of MUSIC_FILES) {
      let file = path.join(ROOT, rel);
      if (kbps) {
        const out = path.join(tmp, path.basename(rel));
        execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', file, '-c:a', 'libopus', '-b:a', `${kbps}k`, out]);
        file = out;
      }
      urls[rel] = 'data:audio/ogg;base64,' + fs.readFileSync(file).toString('base64');
    }
  } finally {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
  return urls;
}

/** style.css with every url(fonts/...) inlined. */
function inlineCss() {
  let css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').replace(/\r\n/g, '\n');
  let fonts = 0;
  css = css.replace(/url\((['"]?)(fonts\/[^)'"]+\.woff2)\1\)/g, (_, q, rel) => {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) fail(`style.css refers to ${rel}, which does not exist.`);
    fonts++;
    return `url(data:font/woff2;base64,${fs.readFileSync(file).toString('base64')})`;
  });
  if (!fonts) fail('style.css: found no url(fonts/*.woff2) to inline.');
  return css;
}

/** esbuild plugin: 'three' and 'three/addons/...' as index.html's import map resolves them. */
const threeResolver = {
  name: 'three',
  setup(build) {
    build.onResolve({ filter: /^three$/ }, () => ({ path: THREE_MAIN }));
    build.onResolve({ filter: /^three\/addons\// }, args => ({ path: path.join(THREE_ADDONS, args.path.slice('three/addons/'.length)) }));
  },
};

/** The sky pictures src/world/SkyImages.js loads. */
const skyFiles = () => fs.readdirSync(path.join(ROOT, 'skies')).filter(f => f.endsWith('.webp')).map(f => `skies/${f}`);

/** esbuild plugin: the music URLs in Audio.js, the sound effects URL in SoundBank.js and the skies in SkyImages.js become data: URLs. */
function audioInliner(urls, soundUrl) {
  return {
    name: 'audio',
    setup(build) {
      build.onLoad({ filter: /[\\/]src[\\/]core[\\/]Audio\.js$/ }, args => {
        let src = fs.readFileSync(args.path, 'utf8');
        for (const [rel, url] of Object.entries(urls)) src = replaceOnce(src, `'${rel}'`, JSON.stringify(url), `Audio.js music URL ${rel}`);
        return { contents: src, loader: 'js' };
      });
      build.onLoad({ filter: /[\\/]src[\\/]core[\\/]SoundBank\.js$/ }, args => ({
        contents: replaceOnce(fs.readFileSync(args.path, 'utf8'), `'${SOUND_FILE}'`, JSON.stringify(soundUrl), 'SoundBank.js sound URL'),
        loader: 'js',
      }));
      build.onLoad({ filter: /[\\/]src[\\/]world[\\/]SkyImages\.js$/ }, args => {
        let src = fs.readFileSync(args.path, 'utf8');
        for (const rel of skyFiles()) {
          const url = 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, rel)).toString('base64');
          src = replaceOnce(src, `'${rel}'`, JSON.stringify(url), `SkyImages.js file ${rel}`);
        }
        return { contents: src, loader: 'js' };
      });
    },
  };
}

async function bundle(urls, soundUrl) {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'main.js')],
    bundle: true,
    format: 'esm',
    splitting: false,          // one file: main.js's import('./core/Game.js') is folded into the bundle
    minify: true,
    target: 'es2022',
    write: false,
    legalComments: 'eof',      // three.js's @license header stays in the page
    plugins: [threeResolver, audioInliner(urls, soundUrl)],
    // AutoTest's import('/' + param) only runs under the test harness, which never loads this file
    logOverride: { 'unsupported-dynamic-import': 'silent' },
    logLevel: 'warning',
  });
  let js = result.outputFiles[0].text;
  // the bundle sits inside <script>: a literal "</script" in it would end the element early
  js = js.replace(/<\/(script)/gi, '<\\/$1');
  if (/<!--/.test(js)) fail('The bundle contains "<!--", which changes how an inline <script> is parsed. Escape it at its source.');
  return js;
}

/** index.html with the CSS and the bundle inside it. */
function page(css, js) {
  // a Windows checkout has CRLF (.gitattributes normalises only the repository copy): match on LF
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
  html = replaceOnce(html, '<meta charset="utf-8">',
    '<meta charset="utf-8">\n'
    + '<!-- KINETIC, single-file build (tools/package_usb.js). Open this file in Chrome, Edge or Firefox. -->\n'
    + '<!-- Barlow typeface: Copyright 2017 The Barlow Project Authors, SIL Open Font License 1.1 (fonts/OFL.txt). -->\n'
    + '<meta name="kinetic-relay" content="">',
    'charset meta tag');
  html = replaceOnce(html, '<link rel="stylesheet" href="style.css">', `<style>\n${css}\n</style>`, 'stylesheet link');
  const importMap = /<script type="importmap">[\s\S]*?<\/script>\n?/;
  if (!importMap.test(html)) fail('index.html: no import map to remove.');
  html = html.replace(importMap, '');   // the bundle has resolved 'three' already
  // the file:// warning is for the folder builds; this one is meant to be opened from disk
  html = replaceOnce(html,
    "    if (location.protocol === 'file:') {\n      box.innerHTML = 'KINETIC must be served over HTTP.<br>Run <b>play.bat</b> (or <code>python tools/serve.py</code>) and open <b>http://localhost:8000</b>.';\n      return;\n    }\n",
    '', 'file:// warning');
  html = replaceOnce(html, '<script type="module" src="./src/main.js"></script>', `<script type="module">${js}</script>`, 'entry script');
  return html;
}

async function main() {
  const kbps = musicKbps();
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const urls = musicDataUrls(kbps);
  const soundUrl = 'data:audio/ogg;base64,' + fs.readFileSync(path.join(ROOT, SOUND_FILE)).toString('base64');
  const css = inlineCss();
  const js = await bundle(urls, soundUrl);
  const html = page(css, js);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html);

  const mb = n => `${(n / 1048576).toFixed(2)} MB`;
  const musicBytes = Object.values(urls).reduce((n, u) => n + u.length, 0);
  console.log(`\nBuilt ${path.relative(ROOT, OUT)} (KINETIC ${pkg.version}): ${mb(Buffer.byteLength(html))}`);
  console.log(`  code ${mb(Buffer.byteLength(js) - musicBytes - soundUrl.length)} · sounds ${mb(soundUrl.length)} · music ${mb(musicBytes)} (${kbps ? kbps + ' kbps' : 'original'}) · style + fonts ${mb(Buffer.byteLength(css))}`);
  console.log('Copy it to a USB stick and double-click it. Plays against bots (no relay on a stick).');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

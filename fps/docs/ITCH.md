# KINETIC on itch.io

Goal: one page that people can **play in the browser** in a click, with the Windows build next to it as a
download. The page is the portfolio piece — not the money — so it ships free, with donations on.

Two uploads, two builds:

| Upload | Built by | What it is | Online play |
| --- | --- | --- | --- |
| `KINETIC-web` (channel `html`) | `npm run package:web` | the game as a web page, played in the itch.io frame | no (see §7) |
| `KINETIC-win32-x64` (channel `windows`) | `npm run package -- --no-steam` | the Electron copy, no install, no Python | yes: LAN, port-forwarded or an online server |

---

## 1. Build both

```
cd fps
npm run package:web               # -> dist/KINETIC-web/  + dist/KINETIC-web.zip   (~3 MB zipped)
npm run package -- --no-steam     # -> dist/KINETIC-win32-x64/ + .zip             (~141 MB zipped)
```

**`--no-steam` matters here.** On a PC with Rust installed, a plain `npm run package` builds the Steam
addon into the copy, and until KINETIC has its own App ID that addon runs as App 480 (Spacewar): a player
with Steam open would be shown playing Spacewar, with the Steam overlay hooked into the game. The flag
leaves it out; the build prints `No Steam in this build (--no-steam).` so you can check.

`package:web` (tools/package_web.js) copies only what a browser loads: `index.html`, `style.css`, `src/`,
`fonts/`, the `.ogg` music and the three.js files the game actually imports. It writes
`<meta name="kinetic-relay" content="">` into the page, which is how the build tells the game it has no
multiplayer relay (§7); the menu then says online play is in the Windows download.

Check the web build before uploading it — it must be served over HTTP, `file://` will not do:

```
npx --yes http-server dist/KINETIC-web -p 8080 -c-1
```

Then open `http://localhost:8080/`, play one round, and open **Multiplayer** to see the browser notice.

## 2. Create the page

itch.io > **Dashboard** > *Create new project*.

| Field | Value |
| --- | --- |
| Title | `KINETIC` |
| Project URL | `kinetic` |
| Short description / tagline | *Fast, clean arena FPS — slide, wall-run and grapple through six hand-built arenas.* |
| Classification | Game |
| Kind of project | **HTML** (this is what puts the Play button on the page) |
| Release status | Released |
| Pricing | **No payments**, with *donations* on — the point is reach, not revenue |
| Genre | Shooter |
| Tags | `fps`, `arena-shooter`, `first-person`, `movement-shooter`, `singleplayer`, `multiplayer`, `fast-paced`, `low-poly`, `webgl`, `threejs` |
| Platforms (for the download) | Windows |
| Community | Comments on |

Then set the theme (§5): a new page is white, and next to the game that reads as unfinished.

**Embed options** (under the uploads, once the `html` file is marked playable):

* Viewport: **960 x 540**, *Manually set size*. Not 1280 x 720: the embed's width fixes the width of the
  whole page column, so a 1280 embed makes every browser narrower than about 1300 CSS px scroll sideways
  with the right-hand edge cut off — which is most laptops once a sidebar or a little zoom is in play.
  960 fits a 1024 screen, the game scales itself to whatever frame it is given, and the fullscreen button
  is there for anyone who wants it full size.
* **Fullscreen button: on.** Important — in itch.io's frame the browser may refuse pointer lock, and
  fullscreen is how a player gets a proper mouse-captured game. The game detects this and falls back to
  "mouse look while the cursor is over the game", but fullscreen is the good path.
* **Click to launch: on** (mobile friendly: off). The click gives the page the user gesture that audio and
  pointer lock need.

## 3. Upload

Either drag the two files into the dashboard, or use butler, which uploads only what changed:

```
# once: https://itch.io/docs/butler/   then
butler login

# every release (reads the version from package.json)
node tools/publish_itch.js --target YOURNAME/kinetic
```

Keep the target out of the command line by putting `{"target": "YOURNAME/kinetic"}` in `fps/itch.json`, or
set `ITCH_TARGET`. `--dry-run` prints the butler commands without uploading; `--channel html` pushes one.

The first time, in the dashboard, tick **"This file will be played in the browser"** on the `html` upload
(butler sets it for you when the channel name contains `html`, but check it), and label the Windows one
*Windows (no install — unzip and run KINETIC.exe)*.

> Windows SmartScreen warns about `KINETIC.exe` the first time, because the build is not code-signed:
> *More info* > *Run anyway*. Say so in the page text so nobody thinks it is malware.

## 4. Page text

Paste this into the description and adjust as the game changes.

---

**KINETIC** is a fast first-person arena shooter that runs in your browser. No account, no install, no
engine — it is WebGL and about 3 MB.

**Move like you mean it.** Sprint, slide, double jump, wall-run, wall-jump, mantle, grapple and rocket
jump. Speed is the whole game: the arenas are built to be read at a run and the weapons are built to be
fired mid-air.

**Thirteen weapons**, each with its own job — the Viper .50 hand cannon, the AR-7 Pulse rifle, the
Breacher 12, the Longbow one-shot sniper, the Hammer, the VX-3 Slipstream, the Javelin, the Tempest beam,
the Gale, the P-9 Hornet, the Thresher, the Kestrel and the Ion Blade. Plus frag, vortex, static, smoke
and kinetic-charge grenades.

**Six arenas** — Foundry, Skyline, Ruins, Stratos, Aerie and Spillway — plus the Proving Grounds to warm up in.

**Four modes**: Free-for-all, Team Deathmatch, King of the Hill, and Escalation, where every kill hands you
the next weapon and the last one wins it.

**Bots that play the game**, not the player — easy, normal, hard and insane, the last of which punishes a
bad landing.

**Play with friends** in the Windows download: host on your PC for people on your network, forward a port,
or point everyone at an online server so nobody has to. Up to eight players, map ban votes between
matches, teams the host sets in the lobby.

### Controls

WASD move · Shift sprint · C crouch, or slide when you are already moving · Space jump (twice) · Mouse
look and fire · Right mouse aim · R reload · E grapple · G grenade · V melee · 1-9 weapons · Q last
weapon · Tab scoreboard · Esc menu. All rebindable under Controls.

> **Tip:** click the fullscreen button for mouse capture — the browser frame will not always give it up.

### Downloads

**Windows:** unzip anywhere and run `KINETIC.exe`. Nothing is installed. Windows SmartScreen warns on the
first run because the build is not signed — *More info* > *Run anyway*.

### Made with

Hand-written JavaScript and three.js, no engine and no build step. Every model and texture is
generated in code at load time. The sound effects are edited from public-domain (CC0) recordings of real guns,
metal, wood and footsteps, listed in `sounds/CREDITS.md`. Source: <https://github.com/C1trusOrange/Kinetic>

---

## 5. Page theme

A new page is white, which next to the game looks like a mistake. **Edit theme** at the top of the page
opens the editor; these values are the game's own palette (`style.css` `:root`), so the page and the
thing running inside it agree.

| Field | Value | What it is |
| --- | --- | --- |
| BG | `#060b13` | the whole page behind everything |
| BG2 | `#0b1623` | the column the content sits in |
| BG2 Alpha (under *More options*) | `0.92` | lets the background image through a little |
| Text | `#cfe3f1` | body text |
| Link | `#3de0ff` | the game's cyan, on links |
| Buttons | `#c2661f` | the Download / Run game buttons. itch.io writes the label in **white** whatever colour you pick (`--itchio_button_fg_color` is `#ffffff`), so the button has to be dark enough to carry white text: this darker orange gives about 4:1, where the bright `#ff9a3c` gives 2.1 and the cyan `#3de0ff` only 1.6 |
| Headers | `#ff9a3c` | the game's second accent, the colour of the rule under the logo. Headers in the same cyan as links works too, but then a link inside a paragraph reads as a heading |
| Font | **Barlow** | the game's own typeface, and on Google Fonts, which the editor can pull from |
| Header font | **Barlow Condensed** | what the logo and every heading in the game use |

Images, both in `docs/itch/`:

* **Banner** — `page-banner.jpg` (1920 x 600). It replaces the page title above the description, so the
  page opens on the logo instead of the words "KINETIC".
* **Background** — `page-background.jpg` (1920 x 1080), the Stratos sunset darkened with a vignette, with
  `page-background-foundry.jpg` (the night yard) as an alternate. Set it to *fixed*, no repeat. Do not blur
  it into mush: the content column covers the middle at 92 % opacity, so all anyone sees is the left and
  right thirds, and those read better sharp and dark than smeared. Optional: the flat `#060b13` on its own
  is already clean, and a background is the first thing to drop if the page starts to feel busy.

**Layout.** Leave *Screenshots* on **Auto**. For a page with a game embed that means the single column,
which is what you want — the embed needs the width. The screenshots then go inside the description, and
`arenas/*.jpg` is what the "Six arenas" paragraph wants under it.

Custom CSS is not on by default: itch.io enables it per account, by request, if you tell them what you
intend to change. The fields above need none of it.

## 6. Assets the page needs

`docs/itch/` already holds everything but the GIF, built from the game itself (§8):

| Asset | File | Notes |
| --- | --- | --- |
| Cover image | `cover-title.jpg`, with `cover-foundry.jpg` / `cover-skyline.jpg` as alternates | the card in every list. The game's own title card — logo and tagline over the live arena, menu buttons hidden — rendered at 1260 x 1000, twice the 630 x 500 itch.io asks for, so it stays sharp on a high-DPI screen (the ratio is the one itch.io wants, so nothing is cropped) |
| Screenshots, 1920 x 1080 | `01-stratos.jpg` … `07-menu.jpg` | upload the first five; they cover a different arena, mode and time of day each |
| Arena overviews, 1920 x 1080 | `arenas/*.jpg` | the six arenas from the menu's own preview camera — good inside the description, under "Six arenas" |
| Banner | `page-banner.jpg` | 1920 x 600, the title card wide; replaces the page title (§5) |
| Page background | `page-background.jpg` | 1920 x 1080, blurred and darkened; set it *fixed*, no repeat (§5) |
| Animated GIF | *not made yet* | optional, and the one thing that sells a movement shooter better than any still: 4-6 s of sliding, wall-running and a grapple swing, ~800 px wide, under 3 MB |

## 7. Multiplayer in the browser build

The browser build ships single player on purpose: a room needs a relay, and itch.io serves static files
only. Join-by-address still works, so a friend running the Windows build can host and browser players can
type the address and room code.

To turn full online play on later, set up a server (`server/README.md`, it wants HTTPS because itch.io
serves the page over HTTPS and a browser refuses a plain `ws://` socket from an HTTPS page) and build the
web copy against it:

```
npm run package:web -- --server play.example.com
```

That address goes into `<meta name="kinetic-relay">`, the notice in the Multiplayer screen disappears, and
browser players host and join rooms like the desktop ones.

## 8. Screenshots

`tools/run.py` drives a real headless Chrome, so every image in `docs/itch/` is the actual game at
1920x1080. Gameplay, waiting for the match to be running before the shot (absolute `--shots` seconds are
unreliable — loading a map headless at 1080p can take the best part of a minute):

```
python tools/run.py "index.html?autotest=1&map=skyline&mode=tdm&bots=7&duration=90"   --size 1920x1080 --timeout 150 --wait "window.__GAME__ && window.__GAME__.state === 'playing'"   --after 34 --shot shot.png --quiet
```

`--after` is seconds of play before the shot: vary it, take several, keep the frames that look like a
fight. The bot driving the camera is not posing for you, so expect to throw most of them away.

An arena overview, from the same camera the menu's map art uses (`markers=0` drops the pickup markers,
and the `--wait` expression hides the viewer's debug readout):

```
python tools/run.py "tools/viewer.html?kind=map&id=stratos&preview=1&markers=0" --size 1920x1080   --wait "window.__VIEWER_READY__ && (document.getElementById('info').style.display = 'none', true)"   --after 1 --shot arena.png --quiet
```

The main menu:

```
python tools/run.py "index.html" --size 1920x1080 --timeout 150   --wait "window.__GAME__ && window.__GAME__.state === 'menu'" --after 4 --shot menu.png --quiet
```

The cover image is the same menu with its buttons, key hints and "now showing" corner hidden and the logo
block scaled up, rendered at the cover's own 1260 x 1000. The backdrop map comes from saved settings
rather than the URL, so the expression sets it and reloads once; the CSS goes in as a stylesheet so a
re-render cannot undo it:

```
python tools/run.py "index.html" --size 1260x1000 --timeout 180 --after 11 --shot cover.png --quiet   --wait "$(cat <<'JS'
(() => {
  const g = window.__GAME__;
  if (!g || g.state !== 'menu') return false;
  if (g.settings.get('map') !== 'stratos') { g.settings.set('map', 'stratos'); location.reload(); return false; }
  if (!document.getElementById('covercss')) {
    const st = document.createElement('style');
    st.id = 'covercss';
    st.textContent = '.main-nav,.main-foot,.main-right{display:none!important}'
      + '.main-left{transform:scale(1.9);transform-origin:0 50%}';
    document.head.appendChild(st);
  }
  return true;
})()
JS
)"
```

`--after` lands the slow orbit somewhere good, and the scale is per map: 1.9 suits Stratos, 1.6 the
busier ones. Shoot a few and look at them at 630 x 500, which is the size that actually matters.

The page banner is the same command at `--size 1920x600` with the scale down at 1.5, and the page
background is an arena overview put through the bundled ffmpeg until it cannot compete with the text:

```
node_modules/ffmpeg-static/ffmpeg.exe -i docs/itch/arenas/stratos.jpg \n  -vf "scale=1920:1080,eq=brightness=-0.22:saturation=0.85:contrast=1.05,vignette=PI/4" \n  -q:v 4 docs/itch/page-background.jpg
```

PNG straight out of Chrome is ~2 MB a frame, so the ones kept here are JPEG, re-encoded with the bundled
ffmpeg: `node_modules/ffmpeg-static/ffmpeg.exe -i shot.png -q:v 3 docs/itch/01-stratos.jpg`.

## 9. Before you publish

- [ ] Both builds made from the same commit, version bumped in `package.json`.
- [ ] Web build played through: one match, pause, settings, end screen.
- [ ] Windows zip unpacked somewhere else on the PC and run from there (not from `dist/`).
- [ ] The Windows build printed `No Steam in this build (--no-steam).`
- [ ] The Multiplayer screen in the web build shows the browser notice and the Host button is off.
- [ ] Cover image, 3+ screenshots, tags, description.
- [ ] Theme set (§5) — a page left at its default is white.
- [ ] Page set to **Public** (it starts as a draft, and a draft's Play button only works for you).
- [ ] Post the link somewhere that plays browser games: r/WebGames, r/itchio, the three.js showcase.

## 10. Later: Steam

The Steam work is on the `feature/steam` branch and `docs/STEAM.md`; none of it is in the way here. The
Electron build simply has no Steam in it when Rust is not installed, and the web build never had any.

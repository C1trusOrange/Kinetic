# KINETIC

A fast first-person arena shooter that runs in a browser tab. Thirteen weapons, six hand-built arenas,
four modes, bots that fight back, and online play with friends.

No engine, no framework, no build step: hand-written ES modules and three.js, and every model
and texture is generated in code at load time. The whole game is ~5 MB.

![KINETIC](fps/docs/itch/07-menu.jpg)

> **Play it:** the itch.io page is not up yet — [`fps/docs/ITCH.md`](fps/docs/ITCH.md) is the release
> guide. Until then, [run it locally](#run-it) (one command) or build the Windows copy.

---

## What's in it

**Movement is the game.** Dash, ground slam, slide, double jump, wall-run, wall-jump, mantle, grapple and rocket
jump. The arenas are laid out to be read at a run, and the weapons are built to be fired mid-air.

**Thirteen weapons** — the Viper .50 hand cannon, the AR-7 Pulse rifle, the Breacher 12, the Longbow
one-shot sniper, the Hammer, the VX-3 Slipstream, the Javelin, the Tempest beam, the Gale, the P-9 Hornet,
the Thresher, the Kestrel and the Ion Blade. Plus frag, vortex, static, smoke and kinetic-charge grenades.

**Six arenas** — Foundry, Skyline, Ruins, Stratos, Aerie and Spillway — plus the Proving Grounds to warm
up in. Each one is a module under [`fps/src/world/maps/`](fps/src/world/maps): geometry, lighting,
pickups and a nav graph, all in code.

**Four modes** — free-for-all, team deathmatch, King of the Hill, and Escalation, where every kill hands
you the next weapon and the last one wins it.

**Bots** that navigate the map, take cover, lead their shots and throw grenades, and move like you do: they dash,
slam, slide, wall-run, grapple and parry. The four difficulty
steps change how the bots play — reaction time, field of view, aim error, how well they track and lead a
moving target, how often they use cover and those moves — rather than handicapping you.

**Online play** for up to eight players: host on your PC for people on your network, forward a port, or
point everyone at a small relay server so nobody has to. Room codes, map ban votes between matches,
rejoin after a disconnect.

| | |
| --- | --- |
| ![Stratos](fps/docs/itch/01-stratos.jpg) | ![Skyline](fps/docs/itch/02-skyline.jpg) |
| ![Foundry](fps/docs/itch/03-foundry.jpg) | ![Spillway, King of the Hill](fps/docs/itch/05-spillway-koth.jpg) |

## Run it

The game is a static web page, but it has to be served over HTTP — ES modules will not load from
`file://`. Python 3 is all you need:

```bash
cd fps
python tools/serve.py 8000 --open      # Windows: just run play.bat
```

That serves the project at <http://localhost:8000> and runs the multiplayer relay on the same port, so
you can host a room straight from the browser.

The desktop shell (Electron) wraps the same files and adds a built-in server, so friends can join without
anything else running:

```bash
cd fps
npm install
npm start
```

## Builds

```bash
npm run package:usb               # dist/KINETIC.html           the whole game in one file, ~6 MB
npm run package:web               # dist/KINETIC-web.zip        the browser copy, ~5 MB
npm run package -- --no-steam     # dist/KINETIC-win32-x64.zip  Windows, no install, ~143 MB
```

`KINETIC.html` is the one to put on a USB stick: double-click it and it opens in Chrome, Edge or Firefox,
with no install, no server and no `.exe` for a school or library computer to block. It plays against bots,
since there is no relay on a stick. It is built by esbuild at packaging time; nothing in the game needs it.

All three take only the files the game actually loads — including, of three.js, just the modules reached
through the imports of `src/` ([`fps/tools/appfiles.js`](fps/tools/appfiles.js)).

`--no-steam` leaves the Steam addon out of the Windows copy. Keep it on for anything that is not going to
Steam: until KINETIC has its own App ID the addon runs as App 480 (Spacewar), so a player with Steam open
would be shown playing Spacewar.

## How it is built

* **three.js r169**, vendored. Nothing else — no bundler, no transpiler, no `node_modules` at runtime.
  Edit a file, reload the tab.
* **Everything is procedural.** Weapon models, bot models, world geometry, albedo/normal/roughness
  textures — all generated at load time. The only assets in the repository are three music tracks, the
  Barlow typeface, the sound effects, which are edited from public-domain recordings
  ([`fps/sounds/CREDITS.md`](fps/sounds/CREDITS.md)), and six public-domain sky photographs
  ([`fps/skies/CREDITS.md`](fps/skies/CREDITS.md)).
* **Rendering:** sRGB output with AgX tone mapping, sun shadows, hemisphere light, environment
  reflections, emissive + bloom, and a fixed light count so no shader ever recompiles mid-match.
* **Networking** is host-authoritative: one player's game runs the match and a relay only passes packets.
  Binary snapshots at 60 Hz (dropping to 30 for a client on a jittery link) carry the world; reliable JSON
  batches carry everything discrete. The contract is written down in
  [`fps/docs/multiplayer/MULTIPLAYER_CONTRACT.md`](fps/docs/multiplayer/MULTIPLAYER_CONTRACT.md).
* **Tested headless**, through a real Chrome over the DevTools protocol — scripted matches, multi-client
  multiplayer scenarios, and screenshots of models and maps rendered on the GPU.

## Layout

```
fps/
  index.html  style.css      the whole page
  src/
    core/                    game loop, input, audio, settings, combat, achievements
    player/                  movement, camera, grapple
    weapons/                 definitions, models, projectiles, loadouts
    world/                   maps, collision, textures, pickups, nav graph
    ai/                      bots: brain, navigation, model
    net/                     host/client sessions, protocol, transports, map vote
    ui/                      menus, HUD, loadout and controls screens
    fx/                      particles, beams, grenade effects
  desktop/                   Electron shell + the built-in relay server
  server/                    the online relay, for a Linux VPS
  native/steam/              Steam addon (Rust), optional
  tools/                     headless harness, builders, test suites
  docs/                      architecture, multiplayer contract, release guides
  vendor/three/              three.js r169
```

## Testing

```bash
cd fps
python tools/lint_imports.py                                   # static import/export check
python tools/run.py "index.html?autotest=1&map=foundry&bots=5&duration=20" --report
bash tools/mp/run_all.sh                                       # every multiplayer suite (~10 min)
```

`tools/run.py` also drives the asset viewer, which renders one model or map on its own — useful for
looking at a change without playing to it.

## Docs

| | |
| --- | --- |
| [`fps/ARCHITECTURE.md`](fps/ARCHITECTURE.md) | the module contract: what every file owns, and the conventions |
| [`fps/docs/multiplayer/`](fps/docs/multiplayer) | the networking design and its protocol |
| [`fps/docs/ITCH.md`](fps/docs/ITCH.md) | releasing on itch.io: builds, uploads, store page |
| [`fps/docs/STEAM.md`](fps/docs/STEAM.md) | the Steam plan (P2P, achievements, dedicated servers) |
| [`fps/BACKLOG.md`](fps/BACKLOG.md) | what is next |

## License

There is no license file yet, so the default applies: all rights reserved. Read the code, learn from it,
but ask before reusing it. The vendored three.js is MIT and the Barlow typeface is OFL; both keep their
own licenses in `fps/vendor/` and `fps/fonts/`.

# CLAUDE.md — KINETIC (project-specific)

Extends the general game-dev `CLAUDE.md` in the repo root. Where they differ, this file wins. All game code lives in `fps/`; run commands from there.

KINETIC is a fast first-person arena shooter that runs in a browser tab (and an Electron shell): hand-written ES modules + vendored three.js r169. **No engine, no framework, no bundler, no build step.** Everything except sound (models, textures) is generated in code at load time. Edit a file, reload the tab.

**Source of truth:** `ARCHITECTURE.md` (module contract, conventions, budgets), `docs/multiplayer/MULTIPLAYER_CONTRACT.md` (wire design), `BACKLOG.md` (known bugs and ideas).

## Commands
```bash
python tools/serve.py 8000 --open          # play at http://localhost:8000 (also runs the MP relay). Windows: play.bat
python tools/lint_imports.py [paths]       # static import/export/THREE-member check — run on every file you touch
python tools/run.py --check src/world/World.js,src/world/Textures.js   # headless import check
python tools/run.py "index.html?autotest=1&map=foundry&bots=5&duration=20" --report   # gameplay smoke test
bash tools/mp/run_all.sh                   # all multiplayer suites (~10 min; run when touching src/net, relay, or protocol)
npm start                                  # Electron desktop shell
npm run package:web                        # dist/KINETIC-web.zip
npm run package:usb                        # dist/KINETIC.html: the whole game in one file, runs from a USB stick
npm run package -- --no-steam              # dist/KINETIC-win32-x64.zip (keep --no-steam for non-Steam builds)
```
- Must be served over HTTP; ES modules do not load from `file://`. The exception is `dist/KINETIC.html` (`package:usb`): esbuild bundles
  it into one file at packaging time only. esbuild is a packaging dev dependency; the game itself still has no build step.
- Autotest params: `map, bots, mode=ffa|tdm, diff, duration, god=1, script=full|idle, spectate=1, cam=x,y,z,yaw,pitch, quality`, plus `mapfile=` / `scenario=` for custom tests.
- Asset viewer: `tools/viewer.html?kind=weapons|viewmodel|bots|materials|map&id=...`, driven via `tools/run.py ... --shot out.png`.
- Scratch output goes in `tools/out/` (git-ignored).

## Conventions
- Plain ES2022 modules and classes. **2-space indent, single quotes, semicolons.** JSDoc on public APIs. **No TypeScript.**
- Relative imports with explicit `.js` extensions. `import * as THREE from 'three'`; addons via `three/addons/...`. **No other libraries, no network, no external assets** except `music/`, `sounds/` (CC0 recordings), `skies/` (CC0 HDRIs) and `fonts/` (Barlow).
- **Units:** meters, seconds, radians, m/s. **Y up; camera looks down -Z.** Yaw 0 looks toward -Z, positive yaw turns left. Euler order `'YXZ'`. Helpers in `src/core/utils.js`.
- **Entity positions are FEET positions** (bottom of the collision capsule).
- Tunables live in `constants.js`, `WeaponDefs.js`, `MoveConfig.js`, `BotConfig.js`, `AchievementDefs.js`, or a map definition.
- The test harness **fails on console errors**. `console.error` for real problems, `console.warn` once for recoverable ones.
- Shared/cached materials and geometries are never disposed by consumers.

## Architecture
- Every subsystem receives the `game` object (`src/core/Game.js`). Constructors must not call other subsystems; cross-system work goes in `init()`. Init order: audio, effects, world, projectiles, player, weapons, bots, hud, menu.
- Respect the `Game.update` frame order (autotest, player, weapons, bots, projectiles, world, effects, match/respawns, camera, viewmodel, audio, hud). Only `Player.updateCamera` and `Game` write the world camera; parent viewmodels to `game.viewCamera`.
- Communicate through the event bus (`src/core/Events.js`; catalog in ARCHITECTURE.md §5).
- File ownership (ARCHITECTURE.md §3): core files (`Game`, `Input`, `Events`, `Settings`, `Entity`, `Combat`, `AutoTest`, `constants`, `utils`, `procgen`, `Collision`, `index.html`, `main.js`) change only when the task requires it, minimally, and flagged in the summary.
- Maps are modules in `src/world/maps/<id>.js` (default export), registered in `src/world/maps/index.js`. Every map needs KOTH zones and new-weapon pads.
- **Everything is procedural.** Textures in `Textures.js`, models in `WeaponModels.js` / `BotModel.js` / `models/`. Don't add image or model files. **Sound effects are the exception: CC0 recordings, never synthesised**, built by `tools/sounds/build_sounds.py` (ARCHITECTURE.md §6.10).
- **Multiplayer is host-authoritative.** Host runs bots, combat, health, scores, pickups, projectiles; clients simulate their own movement and stream it. Binary snapshots for world state, reliable JSON batches for discrete events. Gate authoritative logic on `net.authority`. New networked state needs `src/net/protocol.js` / `NetCodec.js` changes, a contract update, and an MP test.
- No runtime dependencies in the browser game. `node_modules` is for Electron/packaging only.

## Performance
- **Budget:** 60 fps with 8 bots on a mid GPU at 1080p high. Map ≤ ~40 draw calls (merge static geometry by material), ≤ 60k render tris, ≤ 20k collision tris; bots ≤ 3k tris; viewmodels ≤ 4k tris.
- **Lights are fixed:** ≤ 4 map point lights + 4 pooled effect lights + 1 viewmodel flash light. Never change the light count at runtime (shader recompiles stutter); pool and set intensity 0 when idle.
- No per-frame allocations: module-level scratch `Vector3`/`Quaternion`s and pools.
- Respect `AdaptiveRes` and `constants.QUALITY_PRESETS`.
- dt ≤ 0.05 s offline (online ≤ 0.25 s with sub-stepping).

## Feel & Quality
- Quality bar: low-poly but high-fidelity — clean silhouettes, bevelled edges, PBR materials (procedural albedo + normal + roughness), emissive + bloom.
- **Movement is the game** (sprint, slide, double jump, wall-run, wall-jump, mantle, grapple, rocket jump). Treat movement changes as high risk and verify with an autotest scenario, not by eye.
- Bot difficulty changes how bots play (reaction, FOV, aim error, tracking, cover), never handicaps the player.

## Verification & Release
- Done = contract implemented; `lint_imports.py` passes; `run.py --check` loads without errors; autotest has no console errors; visuals checked via screenshot (Read the PNG); JSDoc present.
- Networking changes: run the relevant `tools/mp/` scenarios, all of `run_all.sh` for protocol changes.
- Builds share `tools/appfiles.js`; add new runtime files/folders there or they won't ship.
- Steam addon (`native/steam/`) runs as App 480 until KINETIC has its own App ID: never ship it in non-Steam builds.
- Ignored: `node_modules/`, `dist/`, `desktop/server.json`, `desktop/native/`, `native/steam/target/`, `tools/out/`, `__pycache__/`. Never commit relay host keys (`KINETIC_HOST_KEY`) or server addresses.
- No license file yet (all rights reserved). Check licenses before adding outside code.

# CLAUDE.md — KINETIC

KINETIC is a fast first-person arena shooter that runs in a browser tab (and in an Electron shell). Hand-written ES modules + vendored three.js r169. **No engine, no framework, no bundler, no build step.** Everything except sound (models, textures) is generated in code at load time. Edit a file, reload the tab.

All game code lives in `fps/`. Run every command below from `fps/`.

**Source of truth:** `fps/ARCHITECTURE.md` is the module contract (what each file owns, APIs, conventions, budgets). Read the relevant section before changing a subsystem, and update it when you change a contract. Multiplayer wire design: `fps/docs/multiplayer/MULTIPLAYER_CONTRACT.md`. Known bugs and ideas: `fps/BACKLOG.md`.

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
- The game must be served over HTTP; ES modules do not load from `file://`. The exception is `dist/KINETIC.html` (`package:usb`): esbuild bundles
  it into one file at packaging time only. esbuild is a packaging dev dependency; the game itself still has no build step.
- Autotest params: `map, bots, mode=ffa|tdm, diff, duration, god=1, script=full|idle, spectate=1, cam=x,y,z,yaw,pitch, quality`, plus `mapfile=` / `scenario=` for custom tests.
- Asset viewer for one model/map in isolation: `tools/viewer.html?kind=weapons|viewmodel|bots|materials|map&id=...`, driven through `tools/run.py ... --shot out.png`.
- Scratch output goes in `tools/out/` (git-ignored scratch space). Never put deliverables there.

## Code Conventions
- Plain ES2022 modules and classes. **2-space indent, single quotes, semicolons.** JSDoc on public APIs. **No TypeScript.**
- Relative imports with explicit `.js` extensions. Three.js is imported as `import * as THREE from 'three'`; addons as `three/addons/...`. **No other libraries, no network, no external assets.** Only exceptions: the music tracks in `music/`, the sound effects in `sounds/` (CC0 recordings), the skies in `skies/` (CC0 HDRIs) and the Barlow fonts in `fonts/`.
- **Units:** meters, seconds, radians, m/s. **Y is up; the camera looks down -Z.** Yaw 0 looks toward -Z, positive yaw turns left. Euler order `'YXZ'`. Use helpers in `src/core/utils.js`.
- **Entity positions are FEET positions** (bottom of the collision capsule).
- Colors: albedo in sRGB hex; lights are physically based (point light candela, decay 2; directional 1.5–3.5).
- Tunable numbers belong in `src/core/constants.js`, `WeaponDefs.js`, `MoveConfig.js`, `BotConfig.js`, `AchievementDefs.js`, or a map definition — not inline in logic.
- Errors must surface. Use `console.error` for real problems and `console.warn` once for recoverable ones. The test harness **fails on console errors**, so never swallow exceptions or log noise.
- Shared/cached materials and geometries must never be disposed by consumers.

## Architecture Rules
- **Everything receives the `game` object** (`src/core/Game.js`). Constructors must **not** call other subsystems (they may not exist yet); do cross-system work in `init()` or later. Init order: audio, effects, world, projectiles, player, weapons, bots, hud, menu.
- **Respect the frame order** in `Game.update` (autotest, player, weapons, bots, projectiles, world, effects, match/respawns, camera, viewmodel, audio, hud). Don't add hidden ordering dependencies. Only `Player.updateCamera` and `Game` may write the world camera. Parent viewmodels to `game.viewCamera`.
- **Communicate through the event bus** (`src/core/Events.js`; see the events catalog in ARCHITECTURE.md §5). Don't reach across modules to mutate another module's state.
- **Respect file ownership** (ARCHITECTURE.md §3). Core files (`Game`, `Input`, `Events`, `Settings`, `Entity`, `Combat`, `AutoTest`, `constants`, `utils`, `procgen`, `Collision`, `index.html`, `main.js`) are read-mostly: change them only when the task requires it, keep edits minimal, and say so in the summary. If a contract looks wrong elsewhere, code defensively and report it.
- **Maps** are modules under `src/world/maps/<id>.js` (default export: geometry, lighting, pickups, nav graph, zones) registered in `src/world/maps/index.js`. Every map needs KOTH zones and new-weapon pads.
- **Everything is procedural.** Do not add image or model files. Generate textures in `Textures.js`, models in `WeaponModels.js` / `BotModel.js` / `models/`. **Sound effects are the exception: CC0 recordings, never synthesised**, built by `python tools/sounds/build_sounds.py` from the recipes in `tools/sounds/recipes.py` (ARCHITECTURE.md §6.10).
- **Multiplayer is host-authoritative.** The host's game runs bots, combat, health, scores, pickups, and projectiles; clients simulate their own movement and stream it. Binary snapshots carry world state; reliable JSON batches carry discrete events. Any new networked state needs: a protocol/codec change (`src/net/protocol.js`, `NetCodec.js`), a contract update, and a multiplayer test. Gate authoritative logic on `net.authority` (true offline and on host).
- Never add a runtime dependency to the browser game. `node_modules` is for the Electron/packaging toolchain only.

## Performance Rules
- **Budget:** 60 fps with 8 bots on a mid-range GPU at 1080p, high quality. Map: ≤ ~40 draw calls (merge static geometry by material), ≤ 60k render triangles, ≤ 20k collision triangles. Bots ≤ 3k tris; viewmodels ≤ 4k tris.
- **No per-frame allocations in hot paths.** Reuse module-level scratch `Vector3`/`Quaternion`s and pools; no `new`, closures, spreads, or array churn in `update` loops.
- **Never change the number of lights at runtime** (it recompiles every shader and causes stutter). Max 4 map point lights + 4 pooled effect lights + 1 viewmodel flash light. Use fixed pools and set intensity to 0 when idle.
- Pre-warm and pool particles, projectiles, beams, and decals; build geometry/textures at load, not mid-match.
- Respect `AdaptiveRes` and the quality presets in `constants.QUALITY_PRESETS`; new effects must degrade on low presets.
- Clamp dt. Gameplay uses dt ≤ 0.05 s (online ≤ 0.25 s with sub-stepping); never assume a fixed frame rate.
- Measure before optimizing (`--report` output, viewer screenshots) and report before/after numbers.

## Game Feel
- Every player action gets feedback: recoil, shake, particles, sound, HUD response. Keep it tunable.
- Quality bar: low-poly but high-fidelity — clean silhouettes, bevelled edges, PBR materials (procedural albedo + normal + roughness), emissive + bloom. New weapons, maps, and models must match the existing look.
- **Movement is the game** (sprint, slide, double jump, wall-run, wall-jump, mantle, grapple, rocket jump). Treat movement-code changes as high risk: test them with an autotest scenario, not by eye.
- Bot difficulty changes how bots play (reaction time, FOV, aim error, tracking, cover use), never handicaps the player.

## Testing & Verification
- "Done" means: the owned files implement the contract; `lint_imports.py` passes on touched files; `run.py --check` loads them with no errors; the autotest smoke run has no console errors; visual work is reviewed via screenshots and iterated; JSDoc is present on public methods.
- Visual changes: render with the viewer or an autotest screenshot and **look at the PNG** (use the Read tool) before claiming it looks right.
- Networking changes: run the relevant `tools/mp/` scenarios, or all of `run_all.sh` for protocol changes. Unit tests: `tools/mp/unit.html`, `tools/test_*.{py,js,mjs}`.
- Reproduce a bug with a scenario or minimal repro before fixing it when practical. Add a custom `scenario=` script for regressions in movement, combat, or bots.
- If you can't run a check (e.g. no Chrome/GPU available), say so explicitly instead of implying it passed.

## Git, Builds & Release
- Commit small, focused changes with descriptive messages. Don't commit `node_modules/`, `dist/`, `desktop/server.json`, `desktop/native/`, `native/steam/target/`, `tools/out/`, `__pycache__/`, or screenshots.
- `.gitattributes` normalizes text to LF; don't introduce CRLF churn.
- Web and desktop builds share the file list in `tools/appfiles.js`. If you add a new top-level runtime file or folder, add it there or it won't ship.
- Steam addon (`native/steam/`, Rust) runs as App 480 until KINETIC has its own App ID. Never ship it in a non-Steam build.
- Don't commit secrets: relay host keys (`KINETIC_HOST_KEY`), VPS credentials, server addresses in `desktop/server.json`.
- There's no license file yet (all rights reserved); don't copy outside code or assets in without checking its license.

## Working Style
- Smallest change that solves the problem; no drive-by refactors. Match the surrounding code.
- Ask before adding dependencies, changing the budgets, renaming public APIs, or editing the multiplayer protocol.
- Check `BACKLOG.md` before starting related work (the bug may be known) and update it when you fix or discover something notable.
- Docs: update `ARCHITECTURE.md` when a module's contract changes, and the multiplayer docs when the protocol changes.
- Finish with a short summary: what changed, how it was verified (commands and results), known limitations, and any contract deviations.

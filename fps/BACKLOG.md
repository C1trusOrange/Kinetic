# KINETIC backlog

Generated 2026-09-30 from a multi-agent code audit (each bug below was confirmed by independent verifiers) plus feel/balance reviews and content-design proposals.
Already fixed in the same session: the stacked-geometry no-clip, glare/bloom (+ Glow / Brightness settings), bot weapon arsenal, and every high/medium audit bug (three only partially — see below). What remains is below.

## Content drop (Stormfront + Aerie) — built, known gaps

Built 2026-09-30: maps Stratos + Aerie; weapons Slipstream (smg, 6), Tempest (arc, 7), Javelin (rail, 8), Gale (gale, 9);
grenade types Vortex / Static / Kinetic / Smoke (G throws, X cycles); modes Escalation + King of the Hill (zones on every map).
Both design documents are summarised further down.

- **KOTH bots under-commit to the hill**: 13-17% of alive bot time inside the live zone (design target ~40%) — tune retreat/health rules near the zone.
- **Stratos lightning**: bots do not avoid the telegraphed strike zones.
- **Vortex**: the optional screen-space gravitational-lens warp was not built (violet vignette + shake instead).
- **Bots rarely throw special grenades** (static / kinetic especially); rates untuned.
- **Javelin in bot hands** is inaccurate (~2 hits per 11 shots in a 15 s sample); the first-person beam was widened after its last visual check.
- **Menu at 1280x720**: the time-limit row in Match Setup sits partly under the Back/Deploy footer.
- **Map pads**: new-weapon pads exist on every map; crates on Aerie pin kinetic/smoke specials.

## Graphics pass (2026-12-27): follow-ups

- **Not measured on an integrated GPU.** Timings were taken on an RTX 4070 Ti SUPER. Medium gained occlusion, light shafts and motion blur; if an iGPU cannot hold 60 fps, lower `ao` / `volumetric` of `medium` in `constants.QUALITY_PRESETS` first (adaptive resolution covers the gap meanwhile).
- **Occlusion and light shafts ignore transparent sprites** (smoke, pickup beams): they are applied to the finished frame by the depth of what is behind.
- **Motion blur is camera motion only**; bots and projectiles do not blur on their own (that needs a velocity buffer).
- **One reflection plane per map**: other water levels and upper floors reflect the sky map only.
- **Damage desaturation** (from the old grade-pass idea) is not built; `KineticOutputPass.uniforms.saturation` is the hook.

## Arena feel: dash, slam, siphon, parry, style (2026-12-27): follow-ups

- **DONE 2026-12-27:** dash immunity, slam and parry online (protocol 5, MP suite `dash`); bots dash, slam, slide, double jump,
  wall-run, mantle, grapple, melee, parry and heal (`src/ai/BotMoves.js`, `BotTactics.js`).
- **Bots do not rocket-jump** or use a jump pad on purpose for a slam.
- **A client's slam is not lag-compensated**: at high ping a running enemy at the rim of the shock wave may be missed.
- **Hit stop stays offline** (a match with several people cannot freeze); online it is a small FOV punch.
- **The style rank is not kept**: nothing on the results screen or in the achievements uses it yet.

## Bow and player model (2026-12-27): follow-ups

- **Third-person bow is still held upright** and its string does not move: only the first-person view draws sideways.
- **No mantle pose** on the player model (it shows as a jump).
- **`duel` MP suite** missed one damage event (11 of 12) once while five other browsers ran; two runs on its own passed. Watch for it.

## Map architecture pass + HDRI skies (2026-12-27): follow-ups

- **Facade doors are closed props**: Skyline's buildings have no interiors.
- **Stratos keeps the procedural sky** (planet, aurora and cloud deck); an HDRI could replace only its upper gradient.
- **Skies have no clouds in motion**: the photographed clouds stand still, the procedural ones drifted.

## Gun and sound redesign (2026-12-27): follow-ups

- **Store images are out of date**: `docs/itch/*.jpg` still show the old guns and the old graphics; retake them (docs/ITCH.md, section 8).
- **Sounds were checked by measurement only** (levels, spectra, clipping): the mix needs a listen in play. Tone and loudness are per sound in `tools/sounds/recipes.py`, playback volume is `vol` in `src/core/Audio.js`.
- **Hammer reload** dips the launcher almost out of view (`RELOAD_POSE.rocket`); it did before the redesign too.

## Follow-ups from the fix pass

- **Esc-resume pointer lock** (`ui-menu-escape-resume-not-a-user-gesture`, partial): Input no longer burns the lock attempt without a user gesture and a click on the canvas re-locks, but Esc-resume itself still needs that extra click.
- **Bot start node across a wall** (`aibrain-nearest-node-across-wall-start`, partial): NavGraph now prefers a visible nearest node and BotBrain rescues `startBlocked` bots; a bot that reaches a jump-pad node outside the 1.1 m trigger can still walk onto the pad by direct steering.
- **Dynamic draw calls** (`perf-bot-and-projectile-models-unbatched`, partial): bot weapons 8-18 -> 3 meshes, rockets 18 -> 5; bot bodies are still ~13 meshes each.
- **Startup hitch**: shader compiles are gone from play (first frame 592 ms -> 18 ms, program count constant), but the autotest still reports fps.min 4 from 200-700 ms gaps in the first ~0.3 s outside JS update/render (HUD/DOM first paint).
- **Glare polish**: close explosions still show bright white spark streaks (could be tinted orange); foundry furnace core saturates (intended).
- **Collision**: `CollisionWorld` inside-test has a ~10 cm false-positive sliver flush against one foundry box face (unreachable by the capsule centre in practice); NavGraph build is ~100-200 ms slower on ruins (inside-solid filtering).
- **Map data**: over the ~700 solids guideline: skyline 1046, foundry 810, ruins 762, spillway 726. Foundry (71k) and Aerie (62k) are over the 60k triangle budget in the viewer count, which includes pickups and pads. Spawns inside solids are fixed (2026-12-27).

## Low-severity bugs (58)

### aibody
- **Bots report onGround=false for ~0.25 s after every spawn/teleport, so the model plays an air-tuck + landing dip** (`aibody-spawn-airborne-pose`) — src/ai/Bot.js:141,313,413,437; src/ai/BotModel.js:1126-1135,1277-1282
  - Fix: Do not gate ground detection with _noSnapUntil on spawn/teleport (only after jump/launch/knock-up), or set onGround=true once the first move step reports floor contact. Reset _airT, _wasGround and _land in BotModel.reset().
- **Bot shots use the previous frame's model pose for muzzle position (tracer, flash, rocket origin, sound)** (`aibody-muzzle-pose-stale`) — src/ai/Bot.js:349-350,591-602,609,633-641,655,662-664
  - Fix: Update the model pose (or at least call model.update with this frame's aim/state) before _handleWeaponIntent(), or compute the muzzle for tracer/flash/rocket origin after _updateModel. Also stop overwriting root.rotation.y with the stale bodyYaw inside _muzzl…
- **Bot jump height depends on frame rate (1.32 m at 240 fps down to 1.14 m at 20 fps)** (`aibody-jump-apex-framerate`) — src/ai/Bot.js:397-410
  - Fix: Integrate vertical motion with the average velocity (position uses v.y + 0.5*g*dt) or run the capsule move in fixed 1/120 s sub-steps.
- **FFA with more than 12 bots gives bots 13-15 the same color (and unit number) as bots 1-3** (`aibody-ffa-duplicate-colors`) — src/ai/BotManager.js:140; src/core/constants.js:21-24; src/core/Game.js:257; src/ai/BotModel.js:537
  - Fix: Extend BOT_COLORS to 15 distinct colors, or synthesize extra hues for indices >= BOT_COLORS.length (and pass an explicit unit number to BotModel).
- **Bot._updateModel allocates a fresh state object every animated bot-frame (contract forbids per-frame allocations)** (`aibody-updatemodel-state-alloc`) — src/ai/Bot.js:739-751; src/ai/BotModel.js:1249,933
  - Fix: Keep one reusable state object per bot (or module scratch) and mutate its fields; replace Math.hypot(a,b) with Math.sqrt(a*a+b*b) in Bot._move/_updateModel and BotModel.update.

### aibrain
- **NavGraph creates walk links under overhangs with 1.55-1.8 m clearance that the 1.8 m capsule cannot pass; bots wedge and stay stuck** (`aibrain-walk-link-ignores-overhang-above-1-55m`) — src/world/NavGraph.js:21,465-478,857-878
  - Fix: In _pair/_clearLine verify head clearance along the link (e.g. floorsAt(mid) headroom >= HEADROOM, or add a probe ray at hi+1.75 and a capsule-height sweep), and drop such links. (The ruins wall base y0 should also be fixed in the map.)
- **A bot entering 'roam' while >3 m above the floor cannot pick a goal and is teleported to a spawn by rescue()** (`aibrain-roam-rescue-teleports-airborne-bot`) — src/ai/BotBrain.js:575-594,978-1007; src/world/NavGraph.js:651-668
  - Fix: Do not count roam-goal failures (or call rescue) while `!bot.onGround`/when the bot's own node cannot be resolved; resolve the start node from the ground below instead.
- **A bot in the 'searching' phase of chase ignores incoming fire and then discards the fresh contact** (`aibrain-searching-bot-ignores-hits`) — src/ai/BotBrain.js:171-186,501-503,1213-1228
  - Fix: In onDamaged/onSound set `searching=false` and re-target the chase goal to the new rec.pos; when giving up, keep hurtAt/lastHeard if they are newer than the search start.
- **Grenade dodge tries the same side twice and never the mirrored side** (`aibrain-dodge-search-one-sided`) — src/ai/BotBrain.js:1285-1292
  - Fix: Use `const a = angles[i] * first;` (as evaluateLedgeGuard does) so the sides alternate.
- **Sniper roam goals and retreat cover spots are not checked for reachability** (`aibrain-unreachable-tactical-spots`) — src/ai/BotBrain.js:571-574,708-715,735-759; src/ai/BotManager.js:66-112
  - Fix: Filter spots to `node.main` in prepare (or check isConnected before setGoal) and treat `nav.unreachable` in roam/cover retreat like the collect state does.

### assets
- **Weapon materials are shared between the fogged world scene and the viewScene, so every shared material re-selects its shader program twice per frame** (`assets-shared-materials-flip-scenes`) — src/weapons/models/WeaponMaterials.js:507-511 (single cache), src/weapons/models/ModelKit.js:503-529 (instantiate uses …
  - Fix: Give the view models their own material set: e.g. getMaterials(view) returning per-context clones that share the same textures (material.clone() keeps the texture references), and have instantiate(tpl,{view}) pick M = getMaterials(view). Also use it for the t…
- **cyl()/limb()/lathe() build angular UVs with atan2, so one facet of every cylinder shows the texture squeezed 5-50x** (`assets-cylinder-uv-seam-stretch`) — src/weapons/models/ModelKit.js:307, 359, 378 (cyl 297-315, _limbFinish 352-367, lathe 370-384)
  - Fix: Use the primitive's own continuous angular coordinate instead of atan2: for CylinderGeometry/LatheGeometry take v = uv.getX(i)*rep from the original uv (seam vertices are duplicated so it is continuous), keeping the planar mapping only for cap normals (|ny|>0…
- **envMapIntensity on the sight lenses and gold has no effect because the scenes use scene.environment** (`assets-envmapintensity-ignored`) — src/weapons/models/WeaponMaterials.js:484,487,490 (lens/lensDark/lensRuby envMapIntensity 2.2/2.4/2.4); src/world/Textu…
  - Fix: Either assign material.envMap = scene.environment (per scene) for these materials, or drop the dead property and compensate with colour/roughness/emissive; do not rely on per-material envMapIntensity with scene.environment.
- **UV_SCALE has a 'cell' entry but the material is named 'cellBody', so the energy-cell texture is mapped at 0.2 m instead of 0.1 m per repeat** (`assets-uvscale-cell-key-mismatch`) — src/weapons/models/WeaponMaterials.js:18 (cell: 0.1), 468 (M.cellBody)
  - Fix: Rename the key to cellBody (or add cellBody: 0.1).

### core
- **An exception in any subsystem update aborts render(), freezing the picture while the simulation keeps running** (`core-frame-error-skips-render`) — src/core/Game.js:588-610 (update() and render() share one try block), 618-634 (12 subsystem calls in one function)
  - Fix: Use separate try/catch blocks for update() and render() in _loop (and ideally guard each subsystem call in update() so one failing late subsystem such as hud/audio cannot abort the rest of the frame).
- **Each failed pointer-lock request fires two pointerlockerror events, so two failed resumes permanently flag lockUnavailable and disable click-to-lock** (`core-pointerlock-error-double-count`) — src/core/Input.js:159-177 (requestLock issues {unadjustedMovement} request and, on rejection, a second plain request), …
  - Fix: Count one failure per requestLock() attempt (ignore the error from the internal retry, or attach the retry to the first request's rejection and only count when both fail), require the failure to happen with active user activation before declaring lockUnavaila…
- **endMatch() runs inside the first 'death' listener, so the final kill's announcement overwrites the VICTORY banner** (`core-match-end-banner-overwritten`) — src/core/Game.js:173,468-484 (_onDeath -> _checkScoreLimit -> endMatch emits 'match:end' synchronously), 340-360; src/u…
  - Fix: Do not end the match synchronously from the death listener: set a pending-end flag in _checkScoreLimit and call endMatch from _updateMatch (or emit match:end after the 'death' emit finishes), so all death listeners run before the end banner is shown.
- **Changing quality rebuilds the EffectComposer but only disposes two render targets, leaking the bloom/output pass targets** (`core-composer-rebuild-leaks-render-targets`) — src/core/Game.js:129-156 (_setupComposer), 537-550 (setQuality)
  - Fix: Call this.composer.dispose() (and dispose each pass that defines dispose(), incl. bloomPass and the OutputPass) before creating the replacement composer, instead of disposing only the two targets.
- **CollisionWorld.build() silently drops triangles lying on the +x/+z maximum faces of the octree bounds** (`core-octree-drops-max-face-triangles`) — src/world/Collision.js:80-86 (triangleCount++), 109-117 (build); vendor/three/examples/jsm/math/Octree.js calcBox pads …
  - Fix: In build(), pad the bounds on the max side before building (e.g. this.octree.bounds.max.addScalar(0.01) prior to octree.build()), and warn if the number of triangles in the tree differs from triangleCount.
- **Void-fall kill credit uses lastDamageTime, which self-damage refreshes, so a stale attacker can be credited long after their last hit** (`core-stale-attacker-fall-credit`) — src/core/Game.js:517-522; src/core/Entity.js:96-105 (takeDamage updates lastDamageTime for every damage, lastAttacker o…
  - Fix: Store a separate lastAttackerTime (set only when info.attacker && info.attacker !== this) and use that for kill-plane credit; or clear lastAttacker when the window lapses.
- **quitToMenu()/pause do not reset player ability state: grapple stays 'attached' with rope visible and loops keep running in the menu** (`core-quit-to-menu-stale-player-state`) — src/core/Game.js:390-411 (quitToMenu / _clearMatch only set player.alive = false)
  - Fix: In quitToMenu() (and _clearMatch) call this.player.reset() (which resets grapple and stops loops) after setting alive=false, and hide grapple visuals.

### fxaudio
- **Scorch (and bullet) decals are flat unclipped quads, so most of a 6-8 m scorch hangs in the air on pillars, railings and edges** (`fxaudio-large-decals-not-clipped-to-geometry`) — src/fx/Particles.js:584-626; src/fx/Effects.js:648-655
  - Fix: Cap the scorch size to the local surface (sample the surface with several raycasts around the center and shrink or skip when coverage is low), or generate a clipped decal mesh from the collision triangles. At minimum raise the floor scorch to the real floor h…
- **Effects.trail merges projectiles closer than 6 m into one trail head, tripling smoke and drawing a bridge between them** (`fxaudio-trail-head-merges-nearby-projectiles`) — src/fx/Effects.js:676-725
  - Fix: Have callers pass a stable id (trail(position,{type,id: projectile}) keyed on the projectile object), or store the head reference on the projectile, instead of proximity matching.
- **Bullet decals above the new maxDecals are not retired when quality is lowered** (`fxaudio-decal-cap-not-retired-on-quality-drop`) — src/fx/Particles.js:589-596
  - Fix: When cap < previous cap, clear live[] / zero the matrices for bullet indices >= cap (e.g. in Effects on the 'quality' event, or inside add() when detecting a lowered cap).

### lifecycle
- **quitToMenu() does not reset player/weapon/grapple state: rope, claw and grenade-arc preview stay rendered in the menu backdrop** (`lifecycle-quit-to-menu-keeps-player-fx-in-backdrop`) — src/core/Game.js:390-411 (quitToMenu/_clearMatch only clear bots/projectiles/effects/entities and set player.alive=fals…
  - Fix: In quitToMenu (and _clearMatch) call this.player.reset(), the weapon system's state reset (e.g. weapons.onMatchStart()/_resetState()), audio.stopAllLoops(), and world.reset() so the backdrop is clean.
- **Changing the quality preset leaks ~11 render-target textures (UnrealBloomPass targets) per change** (`lifecycle-quality-change-leaks-bloom-render-targets`) — src/core/Game.js:129-156 (_setupComposer disposes only renderTarget1/2 at 130-136), 537-550 (setQuality)
  - Fix: Before replacing: this.bloomPass.dispose(); outputPass.dispose(); worldPass/viewPass.dispose(); this.composer.dispose() (keep a reference to the OutputPass).
- **Winning kill's announcement (HEADSHOT / DOUBLE KILL / streak) replaces the VICTORY/DEFEAT banner** (`lifecycle-victory-banner-overwritten-by-kill-announcement`) — src/core/Game.js:173, 340-360, 468-484 (endMatch emits 'match:end' from inside the 'death' emit, before later listeners…
  - Fix: In HUD._onDeath skip announce() (and kill text) when game.match.over is true, or emit 'match:end' after the death emit finishes (e.g. set a flag and emit at the end of _updateMatch/next tick).
- **FFA ties (equal kills and deaths) always resolve to the player as winner; a 0-0 match reports 'Victory'** (`lifecycle-ffa-tie-resolves-to-player-win`) — src/core/Game.js:346-353 (winner = stable sort of entities by kills desc, deaths asc; player is entities[0]); playerWon…
  - Fix: After sorting, if the top two rows tie on kills and deaths set m.winner=null, playerWon=false (draw) or add a deterministic tiebreak, and let Menu/HUD show a draw like TDM.
- **AutoTest calls scenario.drive()/finish() and marks the report done while an async scenario.setup() is still running** (`lifecycle-autotest-drive-and-finish-run-during-async-setup`) — src/core/AutoTest.js:78-91 (await g.startMatch then await scenario.setup, r.started set afterwards), 94-127 (update() r…
  - Fix: Gate AutoTest.update (drive/finish/t accumulation) on r.started (set a this._setupDone flag after the awaited setup) or start the clock only after setup resolves.
- **Measured ~500 KB/frame of JS garbage in a 15-bot match; game-code hot paths allocate per call (Collision.raycast stack array, NavGraph._clearLine, Octree capsule tests, BotModel.update)** (`lifecycle-hotpath-garbage-per-frame`) — src/world/Collision.js:130-149 (const stack = [this.octree] per raycast, origin.clone() on hit); src/world/NavGraph.js:…
  - Fix: Use a module-level reusable stack (Array with length reset) in Collision.raycast, hoist the [0.4,1.0,1.6] constant in _clearLine, reuse result objects in the capsule/path helpers; keep the cross-scene material/light-state churn (world vs viewmodel scene) in m…

### perf
- **Sun shadow pass re-draws 238-248 calls / ~61k triangles every frame (60% of all calls, 46% of triangles); bots and 70 possible gibs cast with every part** (`perf-shadow-pass-duplicates-scene`) — src/world/World.js:274-282,349-369; src/ai/BotModel.js:1049-1052,1149,1208-1225; src/core/constants.js:QUALITY_PRESETS
  - Fix: Set castShadow=false on bot parts smaller than ~0.15 m and on weapon meshes (or bake one low-poly shadow proxy per bot), disable shadow casting for bots/gibs beyond ~40 m or outside the player's view, drop small map details from the shadow pass (shadow:false …
- **Bot path requests spike to 16-31 ms; the 2.5 ms/frame path budget cannot cap a request, A* heuristic uses Math.hypot and string-pulling allocates** (`perf-path-request-spikes-and-astar-cost`) — src/world/NavGraph.js:738-777,799-850,857-880; src/ai/BotNav.js:84-118,233-276; src/ai/BotManager.js:9,163-175
  - Fix: Make A* incremental (expand N nodes per frame and resume) so the budget is real, replace Math.hypot with Math.sqrt of squared terms and hoist H out of findPath, hoist the height array, cap string-pulling look-ahead, throttle chase repaths (currently every 0.1…
- **Cold start to a usable menu takes ~9 s on a quiet machine (17 s here): procedural textures average 145 ms/material and block the loading screen in 130-550 ms tasks** (`perf-boot-and-map-load-time`) — src/world/Textures.js:2025-2050,2108-2122; src/world/World.js:148-236; src/core/Game.js:204-232
  - Fix: Yield inside the generators (per pass/row-block) or move the pure procgen code to a Worker/OffscreenCanvas, generate at 256 px for small/simple surfaces and 512 only for large ones, cache generated bitmaps in IndexedDB, render audio buffers lazily/incremental…
- **Changing quality leaks the previous UnrealBloomPass render targets (~11 GPU textures per switch) and recompiles every program (7.5 s freeze when switching to low)** (`perf-quality-switch-leaks-composer-and-recompiles`) — src/core/Game.js:129-156,537-550
  - Fix: Call composer.passes.forEach(p => p.dispose && p.dispose()) plus composer.dispose() before rebuilding (or reuse the composer and only resize/enable passes and change samples), re-run the render-target warm-up only for programs whose key changed, and avoid the…
- **~0.6-0.9 s frame gap with almost no JS right after match start that disappears when #ui is hidden** (`perf-hud-first-paint-gap`) — src/core/Game.js:324-328; style.css:125-140,206-221,313-364
  - Fix: Show the HUD (opacity/visibility toggle) once during loading so its layers are rasterised before play; reduce full-screen masked/filtered layers (mask-image, drop-shadow) or promote them once with will-change; bisect the .k-hud subtree with the flow.html harn…
- **Per-frame allocations in hot paths (raycast results, probeGround literals, canSee, A* closures) contradict the no-allocation contract; ~35% of allocation is project code** (`perf-hot-path-allocations`) — src/world/Collision.js:130-165,261-285; src/core/Combat.js:71-77,117-123; src/world/NavGraph.js:747,857-880
  - Fix: Add allocation-free variants: CollisionWorld.raycastInto(origin, dir, maxDist, outHit) with a reusable stack array, occluded(a, b) for canSee, hoist the probe offsets and the height array to module constants, replace Math.hypot in per-frame code with sqrt, an…
- **31 materials shared between game.scene and game.viewScene re-derive their program key twice per frame** (`perf-shared-viewmodel-materials-rekey-every-frame`) — src/weapons/WeaponSystem.js:317-345; src/core/Game.js:115-124,713-728; vendor/three/build/three.module.js:30354-30430,3…
  - Fix: Give the viewmodel its own material instances (material.clone() shares textures and compiled programs) so each material only ever sees one scene's light state, or render the viewmodel with the same lights state.

### player
- **_canStand()/_capsuleClear() report clear when the capsule is wedged between floor and ceiling (order-dependent); uncrouch and mantle can put the head inside a low ceiling** (`player-canstand-wedge-false-positive`) — src/player/PlayerController.js:268-297 (_updateCrouch, _canStand, _capsuleClear); src/world/Collision.js:172-198 (resol…
  - Fix: Do not infer clearance from start displacement. Use coll.capsuleIntersect(standingCapsule) and treat depth > ~0.02 as blocked, or sum resolveCapsule contacts and refuse if any contact with normal.y < -0.5 has depth > eps, or additionally raycast upward from t…
- **Grapple stays attached with its reel loop audible on the results screen, and the rope/claw stay drawn over the menu backdrop after quit** (`player-grapple-loop-rope-stale-after-match-end-or-quit`) — src/player/Player.js:84-87 (init only subscribes to 'damage'); src/core/Game.js:340-360 (endMatch), 390-400 (quitToMenu…
  - Fix: In Player.init also subscribe to 'match:end' and 'game:menu' (or have Game.endMatch/quitToMenu call player.grapple.reset(), player._stopLoops() and hide the rope group); alternatively call audio.stopAllLoops() from those Game paths.
- **Death camera follows the 60 Hz corpse position without interpolation (stutters on high-refresh displays)** (`player-deathcam-no-interpolation`) — src/player/CameraRig.js:185-233 (updateDead uses P.position directly); src/player/Player.js:197-213 (_updateDead comput…
  - Fix: In updateDead lerp prevPosition->position by player._alpha (as in update()), or step corpse physics at M.STEP like the living path.
- **Grapple hook attaches to collision-only (visible:false) boundary volumes: claw and rope end in empty sky** (`player-grapple-anchors-on-invisible-collision`) — src/player/Grapple.js:221-237 (fire raycast against all collision)
  - Fix: Give collision-only pieces a distinct surface tag in MapBuilder/CollisionWorld and have Grapple.fire treat those hits as a miss (or clamp the target to the nearest visible surface).

### ui
- **VICTORY / MATCH OVER banner is immediately replaced by the winning kill's own callout** (`ui-victory-banner-overwritten-by-kill-callout`) — src/ui/HUD.js:300-324,375-387,408-415; src/core/Game.js:468-494,340-360
  - Fix: Ignore kill callouts and kill text in _onDeath when match.over is true, or give announce() a priority so win/lose banners cannot be replaced. Emit the banner from update() after events are processed.
- **Kill callouts are overwritten in the same frame by MATCH POINT / YOU TOOK THE LEAD / LEAD LOST** (`ui-kill-callout-overwritten-by-matchpoint-lead`) — src/ui/HUD.js:321,408-415,784-805
  - Fix: Queue announcements with a minimum duration, or merge match-point/lead text into the sub-line of an active kill callout. At minimum, do not cancel an announcement younger than about 0.8 s unless the new one has higher priority.
- **HUD rank/LEAD logic ignores the deaths tie-break used by the scoreboard and match winner, and treats ties as leading** (`ui-hud-rank-ignores-scoreboard-tiebreak`) — src/ui/HUD.js:767-775,784-792; src/core/Game.js:351,497-504
  - Fix: Compute rank with the same comparator as Game.getScoreboard (kills desc, deaths asc) and only announce a lead change when the player is strictly ahead under that ordering.
- **Pointer-lock hint and SPAWN SHIELD label paint on top of the Tab scoreboard** (`ui-hint-and-shield-drawn-over-scoreboard`) — src/ui/HUD.js:131-134; style.css:422-454
  - Fix: Move .hud-board after .hud-hint/.hud-shield in the template, or give the board a higher z-index, or hide hint and shield while the board is open.
- **Player name setting is not applied until the next match despite 'Changes apply instantly'** (`ui-playername-setting-not-applied-live`) — src/ui/Menu.js:211,363-365; src/core/Game.js:303
  - Fix: Update game.player.name in a settings.onChange('playerName') handler, or change the subtitle for the name field to say it applies on the next match.
- **HUD update allocates strings every frame (mode key, scope zoom text, --gap/--ring values)** (`ui-hud-per-frame-string-allocations`) — src/ui/HUD.js:527-531,692,740
  - Fix: Compare the underlying numbers first (mode, team, scoreLimit, quantised zoom, integer px) and only then build the strings. Quantise the gap to integer pixels.

### weapons
- **Fire rate is frame-rate dependent: nextFireAt = now + interval drops the overshoot and allows one shot per frame** (`weapons-fire-rate-quantized-to-frame-time`) — src/weapons/WeaponSystem.js:864-871, 895
  - Fix: Carry the remainder: when firing, `this.nextFireAt = (now - this.nextFireAt < dt && this.nextFireAt > 0) ? this.nextFireAt + interval : now + interval;` (clamped so it never falls behind by more than one frame), and loop `while (now >= nextFireAt && ammo > 0)…
- **player.fovMultiplier / lookScale are not restored when the match ends while ADS/scoped** (`weapons-zoom-and-lookscale-stuck-after-match-end`) — src/weapons/WeaponSystem.js:684-689, 762-769; src/core/Game.js:340-357, 594-600
  - Fix: In `_idle`, always ease p.fovMultiplier and p.lookScale toward 1 (or derive them from the decaying adsAmount exactly as update() does) regardless of p.alive, and/or set them to 1 in a 'match:end' listener.
- **giveWeapon() during a melee bash consumes the pickup but never auto-switches or queues the switch** (`weapons-pickup-during-melee-skips-autoswitch`) — src/weapons/WeaponSystem.js:627-637, 800-806, 704-708
  - Fix: In `_requestSwitch`, treat `meleeT >= 0` like `gState !== G_IDLE` (set `_queuedSwitch = id`), and only consume the queue at line 704 when `meleeT < 0`.
- **Grenade cooking state and arc-preview objects are not reset by quitToMenu / _clearMatch** (`weapons-cook-preview-state-survives-quit-to-menu`) — src/weapons/WeaponSystem.js:492-495, 1786-1797; src/core/Game.js:390-411
  - Fix: Subscribe WeaponSystem to 'game:menu' (and 'match:start') and call _resetState() (or at least hide the preview objects and clear cooking / gState).
- **Projectiles allocate option objects and raycast results every frame (contract forbids per-frame allocation)** (`weapons-projectile-per-frame-allocations`) — src/weapons/Projectiles.js:268, 292, 356
  - Fix: Hoist `const TRAIL_ROCKET = { type: 'rocket' }, TRAIL_GRENADE = { type: 'grenade' }` to module scope. For resting grenades, skip the raycast (or use world.raycast with scratch vectors) when g.resting and speed is near zero.

### world
- **FIXED 2026-11-11: pickups embedded in solids** (`world-pickup-embedded-in-solid-undetected`). The validator already
  reported buried pickups; the map data is now fixed (Ruins' shotgun out of the fallen column, its ammo out of the
  dune, eleven more pads sunk into layers or cut into pillars, rims and rails across five maps), maps may rest a pad
  on a visual layer (World `REST_ON_MAX`), and `tools/placement.js` checks every pickup and jump pad
  (viewer `?placement=1`). Left as they are: Spillway's armor in the river and Ruins' pool jump pad (both in water
  by design), Aerie's corner pads 3 cm into their tile plates, Foundry's east trench pad over the rails.
- **Every railing post is missing one side face (skip:[F_BOTTOM] is applied in the beam's local frame)** (`world-railing-post-missing-face`) — src/world/MapBuilder.js:749 (post beam skip), :389-399 (_beam basis), :48 (F_BOTTOM)
  - Fix: Skip face index 1 (local -X = physical bottom of a vertical post) instead of F_BOTTOM, or drop the skip entirely (saves 2 triangles per post).
- **Railing collision box ignores slope: sloped railings/catwalk rails get a horizontal wall at mid-rise height** (`world-sloped-railing-collision-flat`) — src/world/MapBuilder.js:755-761 (_railingAt collision), :764-811 (_sCatwalk rails)
  - Fix: Build the collision wall with the full 3D basis (as _beam does: dir/up/side) or one box per post span, and/or warn when a railing/catwalk is sloped and collide is true.
- **A failed World.load leaves mapId/def/group set, so the next startMatch on that map skips loading and runs on a half-built world** (`world-load-failure-leaves-stale-mapid`) — src/world/World.js:144-235 (mapId/def assigned at :152-153, group added :156-157); src/core/Game.js:273-286
  - Fix: Assign this.def/this.mapId only after the build succeeds, or wrap the body in try/catch that calls this.unload() (mapId=null) before re-throwing.
- **'bots cannot reach: spawn ... (isolated area)' warns for spawns that bots can leave (uses nav `main` instead of `toMain`)** (`world-validator-spawn-isolated-false-positive`) — src/world/World.js:557-568 (_validate nav reachability)
  - Fix: For spawns test nav.nearestNode(...).toMain (warn only when false); for pickups test fromMain (or nav.isConnected(mainNode, node)). Keep the 'isolated' wording for the specific failing direction.
- **Sun shadow-camera fit uses a different up vector than the real shadow camera when the sun is within ~11 deg of the zenith** (`world-shadow-fit-near-zenith-sun`) — src/world/World.js:319-322 (upRef), :323-343
  - Fix: Use the same up vector as the shadow camera ((0,1,0), only substituting when exactly parallel like Matrix4.lookAt) or set sun.shadow.camera.up explicitly to the vector used for the fit.

## Gameplay & feel proposals

### movement
- **DONE 2026-11-11 (slide-hop chain 12.1 -> 8.0 -> 5.3 m/s became 12.6 -> 9.8 -> 10.5):** **Momentum-preserving ground friction (keep speed after landing)** — impact high, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - In _groundStep friction block, when !sliding && !crouched && inp.wishLen>0 && v.dot(wish)>0 && speed > SPRINT_SPEED+0.2, decay only the EXCESS: newSpeed = SPRINT_SPEED + (speed-SPRINT_SPEED)*exp(-OVERSPEED_FRICTION*dt) with OVERSPEED_FRICTION=2.0 (instead of Quake friction 7*speed) and clamp ground…
- **DONE 2026-11-11 (pop 3.2 m/s (gentler than the proposed 4.2: an arc, not a climb), 2.0 s, ~21 m from a ground jump):** **Make a normal jump into a wall a real wall-run (entry pop, lighter start gravity, 2.0 s)** — impact high, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - In _startWallRun replace 'if (v.y > 2.5) v.y = 2.5' with an entry pop: v.y = Math.max(v.y, WALLRUN_ENTRY_POP) (4.2, scaled by 0.6 per extra wall-run this airtime so WALLRUN_MAX_PER_AIR=3 cannot become a ladder). MoveConfig: WALLRUN_GRAV_START 0.2 -> 0.06, WALLRUN_SINK_START 0.35 -> 0.25, WALLRUN_TI…
- **DONE 2026-11-11 (as proposed: 1.37 -> 1.98 s, 9.5 -> 14.7 m, above sprint 0.25 -> 0.49 s):** **Slide that is faster than running for its first half-second (boost + friction + constant decel)** — impact high, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - MoveConfig: SLIDE_BOOST 2.5 -> 3.0, SLIDE_FRICTION 0.9 -> 0.4, new SLIDE_DECEL 1.6 (m/s^2). In _groundStep the slide drop becomes speed*SLIDE_FRICTION*dt + SLIDE_DECEL*dt. Measured (chain.js exp=slide_v2): start 12.6, above sprint speed 0.49 s (was 0.25), duration 1.99 s (was 1.37), distance 14.8 m…
- **Step-up must not eat sprint speed (restore pre-contact velocity)** — impact medium, effort small (src/player/PlayerController.js)
  - In _groundStep remember the last unclipped horizontal velocity (update freeVx/freeVz at step start whenever speed >= 0.9*previous speed, keep an age stamp <= 0.1 s). When _tryStepUp succeeds (stepped=true) set v.x=freeVx, v.z=freeVz (re-run the existing speedPre rescale). Also keep the same treatme…
- **DONE 2026-11-11 (speed-driven kick (sprint still +5, grapple +2 extra); no separate slide punch):** **Speed-driven FOV kick (and a slide-entry punch) instead of flat state kicks** — impact medium, effort small (src/player/CameraRig.js, src/player/Player.js)
  - Replace the state kicks with kick = min(14, 5*smoothstep(6.2,9.6,s) + 8*smoothstep(9.6,16,s) + 3*smoothstep(16,26,s)) where s = hypot(hs, 0.4*vy) (jumps do not spam FOV), plus small state extras (slide boost +2 punch through punchFov(2) in _onSlideStart when boosted, grapple +2). Targets: walk 0, s…
- **DONE 2026-11-11 (as proposed (LAND_KICK 6.2, pitch coupling 0.9, take-off lift 0.35)):** **Landing weight and take-off cue** — impact medium, effort small (src/player/CameraRig.js, src/player/Player.js)
  - kickLand: landV -= impact01 * 2.6 * 2.4 (about 3.7 / 8.3 / 11.6 cm measured with exp=land2.5), raise the landY->pitch coupling from 0.35 to ~0.9, keep the clamp at -0.4. Add a tiny take-off cue in Player._onJump: rig.landV += 0.35 for ground/slide jumps (a 1-2 cm lift + brief pitch) and stronger fo…
- **Jump pads: commit the flight (temporary air-control reduction)** — impact medium, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - launch(v) sets this.padLockUntil = this.t + PAD_AIR_LOCK (1.4 s). In _airControl multiply the scale by PAD_AIR_SCALE (0.3) while t < padLockUntil, ramping back to 1 over the last 0.3 s. MoveConfig: PAD_AIR_LOCK 1.4, PAD_AIR_SCALE 0.3. Only launch() (jump pads) is affected; rocket knockback goes thr…
- **Grapple rope should leave the viewmodel's left hand** — impact medium, effort small (src/player/Grapple.js)
  - In _handWorld, read game.weapons.vm[game.weapons.currentId].parts.leftHand.obj world position, convert to view-camera space (viewCamera.worldToLocal), scale x/y by tan(worldFov/2)/tan(viewCamFov/2) so it lands on the same screen pixel under the world camera, then transform by camera.quaternion + po…
- **DONE 2026-11-11 (1.2 s + 0.8 s/s attached (max 3.5), 8-ray 2.5 deg cone; verified hooking 1.7 deg over an edge, missing 6 deg over):** **Grapple cooldown that scales with use, and a forgiving aim cone** — impact medium, effort small (src/player/Grapple.js, src/player/MoveConfig.js)
  - (a) release(): cooldown = clamp(GRAPPLE_COOLDOWN_MIN + GRAPPLE_COOLDOWN_PER_S * attachedTime, MIN, 3.5) with MIN 1.2 and PER_S 0.8 (0.46 s -> 1.6 s, 2 s full pull -> 2.8 s, 3 s timeout -> 3.5 s), keep the 0.8 s miss cooldown. (b) fire(): if the centre ray misses, cast a ring of 8 rays at 2.5 deg ar…
- **Look-directed wall-jump** — impact low, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - In _wallJump after computing v: if the camera forward has forward.dot(wallNormal) > -0.2, rotate the horizontal velocity direction 60% toward the camera forward (WALLJUMP_LOOK_BLEND 0.6, keep speed), then enforce a minimum outward speed of 4 m/s along the wall normal so the same-wall lock still let…
- **Mantle keeps some momentum and a shorter lock at speed** — impact low, effort small (src/player/PlayerController.js, src/player/MoveConfig.js)
  - Record entry horizontal speed in _tryMantle; MANTLE_EXIT_SPEED becomes max(4, 0.65*entrySpeed) capped at 8, and mantleDur *= lerp(1, 0.8, saturate((entrySpeed-4)/6)). Runtime prototype exp=mantle_keep: exit 6.24 -> 9.28 -> 9.6 (from 4 -> 7.81 -> 9.6). Gain is only ~0.4 m because ground acceleration…

### gunfeel
- **DONE 2026-11-11 (rifle at 33 fps: 9 -> 11 shots/s (165 fps unchanged at 11)):** **Make fire rate frame-independent (steady 11/s rifle)** — impact high, effort small (src/weapons/WeaponSystem.js)
  - In _fire replace the nextFireAt assignment with a phase-preserving schedule: const iv = 1 / def.fireRate; const late = now - this.nextFireAt; this.nextFireAt = (late >= 0 && late < iv * 0.5 ? this.nextFireAt : now) + iv; (keeps phase while the trigger is held or the 0.14 s buffer fires, restarts fr…
- **Give every gun a clear TTK role and clean shot breakpoints** — impact high, effort small (src/weapons/WeaponDefs.js)
  - rifle.damage 16 -> 17 (6-shot kill: body 0.45 s, head 3 shots 0.18 s, armor50 9 shots 0.73 s; at 45 m 0.73 s). pistol.damage 30 -> 24 (5-shot body kill 0.77 s, head 3 shots 0.38 s, armor50 7 shots 1.15 s; optionally fireRate 5.4). shotgun.damage 11 -> 12 (9x12 = 108 max) and falloff {start:5, end:2…
- **Make ADS and hip-fire actually different (spread, bloom, sniper hip)** — impact high, effort small (src/weapons/WeaponDefs.js)
  - spread blocks (radians): rifle {hip:0.03, moving:0.048, air:0.075, ads:0.003, perShot:0.0055, max:0.07, recovery:0.045}; pistol {hip:0.02, moving:0.035, air:0.06, ads:0.0015, perShot:0.009, max:0.06, recovery:0.09}; sniper {hip:0.09, moving:0.14, air:0.2, max:0.2, ads/perShot/recovery unchanged}; s…
- **Make impacts, tracers and hit flashes readable at range** — impact high, effort medium (src/fx/Effects.js)
  - (1) impact(): k = clamp(distToCamera/14, 1, 3.2); scale spark size by k^0.8, dust/chip size by k^0.7, decal size by 1+(k-1)*0.5, and add for every surface a short additive glow this._flash(x,y,z, 0.3*k, 0.05, tinted hot color, 2.2) so each hit pops >= 12 px at 40 m (counts unchanged, still via _cnt…
- **Muzzle flash: consistent on-screen size, weapon color, visible at ADS** — impact medium, effort small (src/weapons/WeaponSystem.js, src/weapons/WeaponDefs.js)
  - (1) Add flash.viewSize used only by the viewmodel (bots keep flash.size): pistol 0.125, rifle 0.32, shotgun 0.41, sniper 0.60, rocket 0.48 (targets ~260/300/380/420/440 px). (2) makeStarTexture/makeJetTexture: neutral white -> soft white -> transparent (tint comes from def.flash.color, HDR multipli…
- **Cut reload and weapon-swap dead time (fire-cancel after the mag is in)** — impact medium, effort small (src/weapons/WeaponSystem.js, src/weapons/WeaponDefs.js)
  - (a) In _updateFire (and in the adsWanted test) treat a mag reload as interruptible once _reloadCommitted && reloadT/reloadTotal >= 0.84: call _cancelReload() after firing the pending reload_end sound and clearing _slideLock (parts settle through the existing channel damping). Shell reloads already …
- **DONE 2026-11-11 (shake shotgun 0.45, sniper 0.5, rocket 0.55 (a little under the proposal) + view.fovPunch 1.4 / 1.2 / 1.8, off while aiming):** **Add perceptible per-shot punch (shake + FOV kick) for heavy weapons** — impact medium, effort small (src/weapons/WeaponDefs.js, src/weapons/WeaponSystem.js)
  - view.shake shotgun 0.24 -> 0.55, sniper 0.30 -> 0.60, rocket 0.38 -> 0.70, pistol 0.03 -> 0.10 (rifle stays 0.05: sustained equilibrium already ~0.37). Add a small FOV punch spring in WeaponSystem (like _sp): p.fovMultiplier = lerp(1, def.adsZoom, e) * (1 - fovKick.x) with kick 0.004 rifle, 0.010 p…
- **DONE 2026-11-11 (hit/headshot cues only: hitmarker 0.85 + a 3.4 kHz tick, headshot 0.95; gunshot crack layers not done):** **Sharper gunshots and louder hit/headshot/dry-fire cues** — impact medium, effort small (src/core/Audio.js)
  - pistol/rifle/sniper_fire: add a mid crack layer s.voice({src:'white', t:0.0005, a:0.0004, d:0.02, g:0.55, filt:[{type:'bandpass', f0:1800*j, q:0.8}], drive:2}) and raise rifle_fire vol 0.75 -> 0.9. hitmarker vol 0.65 -> 0.95 plus a 3.4 kHz 8 ms bandpass tick; headshot vol 0.75 -> 1.0 plus a 2.8 kHz…
- **DONE 2026-11-11 (spawn protection and god show the 'energy' ping (offline / host); friendly fire not covered):** **Distinct feedback when a hit does no damage (spawn protection / god / friendly)** — impact medium, effort small (src/core/Combat.js, src/fx/Effects.js)
  - In fireBullet: const dealt = this.applyDamage(...); if (dealt > 0 || !hit.entity.alive) effects.hitSpark(...) else effects.impact(hit.point, hit.normal, 'energy') (existing cyan zap + ring + impact_energy reads as a shield ping) and skip flashHit. Keep the spark order so killing blows still spark (…
- **Shrink ejected casings at ADS (100 px gold slab per shot)** — impact medium, effort small (src/weapons/WeaponSystem.js)
  - In _ejectCasing store c.base = lerp(1, 0.35, sm(adsAmount)) and multiply it into the scale update in _updateCasings (min(1, life/0.15) * base); at ADS also kick the casing harder to the right/down (vel.x x1.4) and shorten life to ~0.35 s so it leaves the frame; hip behaviour unchanged.
- **Keep the fetch hand visible during reloads and cap the gun roll** — impact medium, effort medium (src/weapons/WeaponSystem.js)
  - Retune RELOAD_POSE and RELOAD_CFG.fetch so the left hand stays inside the lower-centre of the frame: e.g. rifle pose [-0.02,-0.03,0.02, 0.06,0.05,0.16], shotgun [-0.02,0.02,0.0, 0.18,0.06,0.42] (was rz 0.72), pistol [-0.02,-0.02,0.01, 0.10,0.06,0.20], sniper [-0.03,-0.03,0.03, 0.08,0.08,0.22]; fetc…
- **HUD/feedback honesty: kill numbers, melee headshot flag, target-acquired crosshair** — impact low, effort small (src/ui/HUD.js, src/core/Combat.js, src/weapons/WeaponSystem.js)
  - (a) Combat.applyDamage adds raw: info.amount to the damage payload; HUD._onDamage accumulates a.raw and _flushHits shows a.raw when a.kill (dealt otherwise). (b) melee: pass headshot:false (or apply a real multiplier if intended). (c) HUD ~20 Hz: one game.combat.raycast(camera.position, forward, 12…

### bots
- **Retreat that actually survives: disengage early, break line of sight first, keep shooting** — impact high, effort medium (src/ai/BotBrain.js, src/ai/BotManager.js, src/ai/BotConfig.js)
  - (1) Make BotManager._onDamage pass e.amount to brain.onDamaged(attacker, amount); keep a 1.5 s rolling damage-taken window and derive incoming dps. Effective hp = health + 0.6*armor. Time-to-die = ehp / max(dps, 40). Start disengaging when ttd < 2.2 s (scale by cfg.retreatHealth / 30) AND a hidden …
- **Weapon selection by expected damage at range, with real hysteresis and a sane no-target default** — impact high, effort small (src/ai/BotBrain.js, src/ai/BotConfig.js)
  - Replace the fit heuristic with expected dps: eff(w,d) = damage*pellets*fireRate * falloff(d) * hitP(w,d) * ammoOK. falloff comes from WEAPONS[w].falloff. Use measured decay lengths for hitP (rifle 86 % <6 m, 68 % at 6-12 m, 38 % at 12-20 m, 21 % at 35-60 m): hitP = 0.9*exp(-d/L) with L = pistol 30,…
- **Cover-based combat: threat-aware cover spots, hide / peek / hold cycle, tactical reload** — impact high, effort large (src/ai/BotBrain.js, src/ai/BotManager.js, src/ai/BotCover.js (new helper))
  - In prepare, extend each cover spot with: wallNormal (direction of the nearest blocker at 1.0 m and 1.6 m height, i.e. low vs high cover) and two peek offsets (+-1.2 m lateral, ground-checked with ledgeAhead). BotCover.pick(threatPos): candidates = cover spots within 14 m and >= 7 m from the threat …
- **Flanking and route diversity: threat-aware, per-bot-jittered A* plus a flank behaviour** — impact high, effort large (src/world/NavGraph.js, src/ai/BotNav.js, src/ai/BotBrain.js)
  - NavGraph.findPath(from, to, opts): opts = {avoid: Vector3|null, avoidRadius: 30, avoidCost: 2.5, seed: 0}. Link cost += avoidCost * len when the destination node is within avoidRadius of `avoid` and has LOS to it (grid.segBlocked from avoid+1.6 to node+1.0, lazily cached in a stamped Int8Array per …
- **Hold the angle when LOS breaks (pre-aim ambush) and add state dwell to kill engage/chase flicker** — impact medium, effort small (src/ai/BotBrain.js)
  - Add a HOLD_ANGLE substate of engage: when LOS to a target seen < 1 s ago is lost, hp > 45 % and the target was hurt or firing, stop or crouch, aim at the last-seen head height, and hold for 0.8-1.6 s (cfg-scaled: easy 1.5-2.5, normal 1.0-1.8, hard 0.7-1.3, insane 0.5-0.9). On re-acquire inside the …
- **Fire discipline: shoot only along a clear real aim ray and inside a weapon's effective range** — impact medium, effort small (src/ai/BotBrain.js, src/ai/BotConfig.js)
  - In updateFire, raycast along bot.getAimDirection() to min(dist, 60): if a world hit occurs before dist - 1.2, hold fire (keep the 60 ms cadence, one extra ray) so the bot lets aim settle or repositions instead of clipping edges. Add effRange to botWeaponDef where hit probability >= 0.3: pistol 30, …
- **Pickup logistics: claim, commit, time, and value ammo/armor/weapon properly** — impact medium, effort medium (src/ai/BotBrain.js, src/ai/BotManager.js, src/ai/BotConfig.js)
  - (a) Claims: BotManager keeps claims: Map<pickup, bot>; value x0.3 when another bot that is closer already claims it. (b) Commit: a collect trip is not abandoned for 'chase' unless the target is visible or hurt me; start trips only for pickups <= 25 m, or whose path detour is < 8 m, or when the bot …
- **TDM teamwork: shared enemy intel, goal spacing and a simple push/flank split** — impact medium, effort medium (src/ai/BotManager.js, src/ai/BotBrain.js)
  - BotManager keeps per-team intel: whenever a bot sees, hurts or hears an enemy it posts {ent, pos, vel, time}. Teammates within 45 m (or idle) ingest it after a 0.4-0.8 s callout delay into their Memory (known=true, lastHeard) so a team converges on a fight. Add teamGoals: roam / collect / chase goa…
- **Human-looking strafing: stop-and-shoot bursts, gamma-distributed flips, counter-strafe** — impact medium, effort small (src/ai/BotBrain.js, src/ai/BotConfig.js)
  - Couple strafe to the burst machine: while burstLeft > 0 slow to 25 % speed (counter-strafe, crouch at d > 12 m) and tighten spread; during burstPause strafe at full speed. Draw flip intervals from Gamma(k=2, mean = cfg.flip midpoint) with 12 % chance of a 0.15-0.3 s stutter-stop instead of 78 % coi…
- **Grenade tactics: flush campers, clusters and hidden targets (needs the owner-null fix)** — impact medium, effort small (src/ai/BotBrain.js)
  - Prerequisite (outside these files): capture `const owner = g.owner` before _releaseGrenade in Projectiles.update. AI part: (a) flush throw when a target dropped LOS within 3 s at 6-18 m and the last position is behind an obstacle (world.raycast/segment test) with rate = cfg.grenadeRate * 1.5; (b) c…
- **Search and anticipation instead of stand-and-scan; drop the roam wallhack** — impact medium, effort medium (src/ai/BotBrain.js, src/ai/BotNav.js)
  - On target loss compute predicted = last + vel * min(1.5 s, lostAge) snapped to the nearest node; build a 2-3 node search queue: predicted exit, the nearest spots.cover with a view of the last known position, and the corridor mouth nearest along the velocity direction. At each node sweep yaw +-70 de…
- **Sniper role: hold a lane from a snipe spot and relocate instead of fighting like a rifleman** — impact low, effort medium (src/ai/BotBrain.js, src/ai/BotManager.js)
  - In prepare, add for each snipe spot a lane score (raycast fan of 16 rays, 40-90 m clear length) and its best lane direction. For sniper holders (and only when the bot owns sniper ammo): during roam/chase pick the highest-scoring unoccupied spot within 40 m, go there, crouch and sweep the lane (+-30…
- **Faster perception inside the cone plus rear awareness (remove the ~0.3 s detection floor)** — impact low, effort small (src/ai/BotBrain.js)
  - In perceive, run the LOS test every scan (0.06-0.1 s) for up to 3 enemies inside the cone within 35 m (ordered by angle), keep the 0.26 s cadence for everything else. On damage or a close sound from behind (< 12 m), snap the aim yaw toward the source within ~0.25 s (raise maxTurn for one think) and…

### presentation
- **HUD target and ally markers (TDM nameplates, distance-scaled pips, hit-tag)** — impact high, effort medium (src/ui/HUD.js, style.css, src/ui/Menu.js)
  - In HUD.js add a pool of 16 absolutely positioned .mk elements built in _build(); each frame in update() (skip when scoped, dead, or state!=='playing') iterate game.entities, for every alive non-player entity project (position.y + height + 0.35) with one module-level scratch Vector3 via .project(gam…
- **Dynamic combat mix: explosion shock (duck + ear ring), low-HP heartbeat/muffle, spawn cue, rocket whoosh, retuned levels** — impact high, effort medium (src/core/Audio.js, src/fx/Effects.js)
  - In AudioSystem.init() subscribe to game.events (no new modules): (a) 'explosion' payload: k=(1-clamp(dist/14,0,1))^2; if k>0.05: dip a new sfx-bus gain node to 0.45 with setTargetAtTime(0.02) then recover over 0.9 s, sweep the master lowpass from 20 kHz to 1200 Hz for 0.15 s then back over 1.2 s (c…
- **Procedural ambience beds per map plus menu bed (end the dead air)** — impact high, effort medium (src/core/Audio.js)
  - Add four mono 8 s loop defs via def(..., {loop:true, xf:0.5, vol:0.22}) built with the existing Synth helpers: amb_industrial (Foundry: brown-noise rumble lowpass 90-160 Hz with 0.15 Hz AM, 50/100 Hz hum with detune beating, sparse Synth.ring metallic clanks with reverb send, faint pink-noise steam…
- **Ruins atmosphere pass: aerial perspective, sun/ambient rebalance, fix black boulders** — impact high, effort small (src/world/maps/ruins.js)
  - theme.fog {color '#e8c99a', near 30, far 210} (linear Fog, no recompile); hemi.intensity 0.9->0.6; envIntensity 0.55->0.40; sun.intensity 3.5->4.2 (stronger shadow contrast); optionally sky.horizon '#dbe7f2'->'#e9d9bf' so haze meets the sky. In boulder() and the other mat 'rock' decorative boxes (l…
- **Bloom retune for Skyline and Foundry (keep neon, remove the veil)** — impact medium, effort small (src/world/maps/skyline.js, src/world/maps/foundry.js)
  - Set theme.bloom to {strength 0.55, radius 0.35, threshold 1.0} for both maps (emissive materials use emissiveIntensity 2-5, so true emitters still exceed 1.0 in HDR). Prototype numbers (x10_bloomtune.py): Skyline sp1 changed-pixels 43.9%->30.5% (mean +20.7->+11.1), sp2 69.6%->54.9% (+38.2->+21.9). …
- **HUD legibility and layering fixes (death bars vs HUD, min text size, ammo panel footprint, scrims, crosshair outline)** — impact medium, effort small (style.css, src/ui/HUD.js)
  - HUD.js: toggle a 'dead' class on root when deathOn and in CSS fade .hud-top/.hud-vitals/.hud-ammo/.hud-move/.hud-feed to opacity 0 over 0.2 s (or drop .d-bar z-order below them). CSS: floor small text with max(11px, Nem) for .t-sub, .slot kbd, .t-lab small, .tl-map, .spd small. Ammo panel: collapse…
- **Map-aware reverb bus and cheap occlusion low-pass for positional sounds** — impact medium, effort medium (src/core/Audio.js, src/world/maps/foundry.js, src/world/maps/skyline.js, src/world/maps/ruins.js, src/world/maps/sandbox.js)
  - One ConvolverNode on the sfx bus with a send (wet 0.10-0.20) whose IR is chosen from theme.audio.reverb ('hall' 1.1 s, 'canyon' 0.9 s pre-delay 0.05, 'city' 0.7 s, 'yard' 0.6 s; default by mapId) using the existing getIR() generator, IR at most 1.2 s. In play(): for positional sounds with dist>4 an…
- **Low-health and hit feedback upgrade (HUD side)** — impact medium, effort small (src/ui/HUD.js, style.css)
  - style.css: rework .hud-lowhp i to a two-layer gradient (inner start 22% instead of 36%, edge alpha 0.85) plus a thin inner box-shadow ring; pulse period 1.1 s at hp<25% (match the P3 heartbeat), 0.85 s -> 0.6 s as hp falls under 12%; expose --lowhp on the HUD root so P1's pass can read the same val…
- **Cap the near-camera explosion white-out (rocket jumps and point-blank blasts)** — impact low, effort small (src/fx/Effects.js)
  - In explosion(): compute d = distance camera->centre; nearK = smoothstep(0.3*R, 1.2*R, d). Scale the two _flash() sizes and the FIRE0 core glow gain by mix(0.35,1,nearK), keep a 60 ms full-brightness first frame for punch, and reduce the central FIRE0/fireball c0 gains from 1.2-1.9 to 0.9-1.4 when n…
- **End-of-match summary stats and medals** — impact low, effort small (src/ui/HUD.js, src/ui/Menu.js, src/ui/Scoreboard.js, style.css)
  - HUD.js accumulates per-match stats from existing events (reset in onMatchStart): shots ('weapon:fire' with shooter===player), hits and headshots ('damage' attacker===player), damage dealt, best streak/multi (existing _streak/_multi), longest kill distance (attacker/victim positions in 'death'), wea…
- **Sniper scope visibility and lens polish** — impact low, effort small (src/ui/HUD.js, style.css)
  - style.css: .sc-thick gets a 1.6 px rgba(215,245,255,0.35) halo via paint-order:stroke on a duplicate path (or drop-shadow filter) so arms read on dark and bright scenes; add a subtle animated lens glare (a second radial-gradient shifting by 2% with player yaw delta) and a 0.18 s iris scale-in (tran…

## New content designs

### spectacle package
Content drop 'STORMFRONT' (spectacle lens). One coherent 'storm physics' package: MAP Stratos (open-air relay station floating above a thunderstorm cloud deck, twilight, ringed gas giant + aurora, lightning that actually strikes the map), WEAPONS Tempest (continuous chain-lightning beam, slot 6) and Javelin (charged, wall/entity-piercing railgun, slot 7), GRENADES Vortex (gravity well that drags players, bots, frags and rockets into it, bends the screen with a gravitational-lens post pass, then implodes and flings everyone outward) and Static (chain-shock EMP: 8 lightning arcs + stun), MODE Escalation (7-tier gun game whose ladder is pistol > shotgun > rifle > TEMPEST > sniper > rocket > JAVELIN, so a single 5-minute match showcases every weapon incl. both new ones).\n\nWhy it impresses in 10 minutes: (1) first frame of the menu backdrop is unlike the 3 existing square boxed maps (all a…

- **Map — Stratos** (Storm-deck relay · Twilight): Palette and mood: the only map that is not a walled box and the only one with teal/violet/coral. Twilight above a permanent thunderstorm. Sky (theme values validated in proto_sky.html): top #050a26, horizon #ff8a6a, bottom #20124d, sunColor #ffb27a sunSize 1.6 stars 1 clouds 0 (deck replaces clouds…
- **Weapon — Tempest** (`arc`): Close/mid-range sustained beam (0-26 m): the crowd-control and 'holy' weapon. 105 dps on one target that never misses inside 20 m, plus jumping to up to 2 extra enemies within 6.5 m of the hit point at 55% damage. Short mag and short range keep it from replacing the rifle. Slot 6, key 6.
- **Weapon — Javelin** (`rail`): Long-range precision + spectacle: hold to charge (0.7 s), release for a piercing beam that goes through up to 3 enemies and up to 0.9 m of thin cover; full charge one-shots (130, headshot 208). Skill weapon (telegraphed for the victim by a glowing muzzle and rising whine). Complements the sniper by…
- **Grenade — Vortex Grenade** (`vortex`): Thrown like a frag (G to pull, release to throw, not cookable) but it STICKS to the first surface it touches (or deploys in mid-air after 2.5 s of flight, so a throw into the void over a bridge still works) and after a 0.22 s deploy delay becomes a gravity well for 3.4 s. GRENADE_TYPES.vortex = {id…
- **Grenade — Static Grenade** (`static`): A cookable chain-shock EMP: 1.7 s fuse (cook up to 1.7 s), normal bouncing physics. GRENADE_TYPES.static = {id:'static', name:'Static Grenade', color:0x5cf2ff, fuse:1.7, cookable:true, throwSpeed:20, maxCarry:3, start:1, radius:11, arcs:8, arcDamage:34, shock:1.1, knockback:4, selfScale:0.5, selfSh…
- **Mode — Escalation** (`esc`): 7-tier gun game, free-for-all (bots and player each have their own ladder; treated as FFA by BotManager.spawnBots since only mode==='tdm' is special-cased). Ladder = ESCALATION_LADDER = ['pistol','shotgun','rifle','arc','sniper','rocket','rail'] (constants.js). Everyone spawns on tier 0 (pistol). A…
- Build plan: CONTRACT-FIRST, THEN 6 PARALLEL PACKAGES, THEN INTEGRATION. Ownership exceptions: ARCHITECTURE.md marks core files read-only, but this drop must edit constants.js, Input.js, Entity.js and Game.js; give them to exactly one package each as listed. PACKAGE 0 - CONTRACTS (sequential, must land first, about 1-2 h, one agent, small): edits src/core/constants.js (WEAPON_IDS 7 entries, MODES, ESCALATION_LADDER), src/core/Input.js (weapon6/7, grenadeType KeyX, CAPTURED_CODES), src/core/Entity.js (tier, shockedUntil/shock()/isShocked(), addGrenades(n,type)), src/weapons/WeaponDefs.js (WEAPONS.arc/rail data blocks from this plan, WEAPON_ORDER, GRENADE_TYPES, EXTRA_NAMES), src/ai/BotConfig.js (weights,…

### depth package
PACKAGE 'MOMENTUM DROP': 1 map (Aerie), 2 weapons (VX-3 Slipstream SMG, Gale repulsor), 2 grenades (Kinetic Charge, Smoke Screen), 1 mode (King of the Hill). THESIS. KINETIC's identity is its movement kit (grapple, wall-run, slide, double jump, rocket jump) but combat barely reads it: no weapon rewards speed, nothing moves other players, and every map is fully walled so world.killY is dead code (Game._updateMatch kill plane). The drop is built around ONE system, momentum as a combat resource, so every item creates a tactic that only exists because of the movement kit: 1. Slipstream SMG converts movement into damage: horizontal speed 7 -> 12 m/s ramps +40% damage, -55% spread, +15% fire rate and there is no move/air spread penalty. Measured in this engine: firing cancels sprint (9.6 -> 6.2 m/s within ~0.3 s) but NOT a slide (slide starts ~11 m/s, decays to 6.4 by 0.6 s, ends ~1.3 s), wal…

- **Map — Aerie** (Sky station - High noon): Bright, open, cold-white and sky-blue: a research station of five floating glacier-rock plateaus joined by grated bridges, hanging over a sea of cloud with distant snow peaks. Visually distinct from the three existing maps (Foundry = night blue/orange industrial, Ruins = tan desert, Skyline = purpl…
- **Weapon — VX-3 Slipstream** (`smg`): Movement-scaled close/mid range automatic (slot 6). Baseline DPS ~ rifle at shorter range; the faster you move (slide, wall-run, grapple, launch) the harder it hits. The 'aggressive mover' weapon and the natural partner of the grapple and rim wall-runs.
- **Weapon — Gale** (`gale`): Repulsor / control weapon (slot 7). Short-range cone that shoves enemies away (ring-outs, wall splats, breaking rocket-jump routes), REFLECTS incoming rockets and grenades, and blasts the shooter off the nearest surface (air-dash, wall-jump chain extension, +1.4 m boost off the floor). Low sustaine…
- **Grenade — Kinetic Charge** (`kinetic`): Thrown/cookable displacement grenade with its own key (X). Bounces and rolls exactly like the frag (same Projectiles physics), detonates on its fuse only (no contact fuse). Blast: 'weapon' id 'kinetic', radius 7.5 m, knockback 20 (Combat.radialDamage formula: 20*(0.35+0.65*falloff) along the chest …
- **Grenade — Smoke Screen** (`smoke`): Thrown, non-lethal vision-denial grenade, key Z. Not cookable (cookable:false): pull-and-throw with a shorter throw animation. Flight = same bounce physics as the frag (throwSpeed 17); it pops 0.6 s after its FIRST bounce (or at 3.0 s max fuse), deploying a smoke sphere of radius 4.6 m that inflate…
- **Mode — King of the Hill** (`hill`): Team mode, Blue (player) vs Red, same team assignment as TDM. ONE active control zone at a time (a cylinder: radius 7-8 m, counts entities whose feet are within dy in [-1.2, +3.2] of the zone floor, so multi-storey spots are not contestable from other levels). Zones come from def.zones (ordered lis…
- Build plan: WORK PACKAGES (disjoint file ownership; sizes S<=1 h, M ~3-5 h, L ~1 day, XL ~1.5-2 days of one agent). WP0 - CONTRACT / CORE (SEQUENTIAL, MUST MERGE FIRST; size M-L; owner: core). Files: src/core/constants.js, src/weapons/WeaponDefs.js, src/core/Input.js, src/core/Entity.js, src/core/Combat.js, src/core/Game.js, src/core/AutoTest.js, src/core/HillMode.js (NO-OP STUB with the final interface so Game imports work), src/world/Pickups.js lines 17-23 only (import WEAPON_IDS from constants + WEAPON_COLOR/WEAPON_LENGTH entries so map pads validate), tools/viewer.js (default weapon list), ARCHITECTURE.md (contract text: sections 4/5/6.5/6.8 updates, events 'shove','splat','reflect','hill:*'). Deli…


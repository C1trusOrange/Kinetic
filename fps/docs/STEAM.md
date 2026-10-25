# KINETIC on Steam

Goal: ship on Steam with Steam P2P (no port forwarding), Steam achievements and stats, and community dedicated
servers listed in an in-game server browser (CS2 style), all working on day one. Everything is built and tested
against App ID 480 (Spacewar, Valve's public test app) before the Steam Direct fee is paid; launch day only swaps
the App ID and enters the definitions in Steamworks (section 5).

## 1. What was proven (2026-10-25, App 480, this PC)

A throwaway Rust program on steamworks-rs 0.13.1:

* A game server logged on **anonymously** (no Steam account, no Steam client needed on a server box) in 0.6 s,
  requested a **FakeIP** before logon, and advertised itself: name, map, max players, bot count, tags.
* The client's **internet server list** query (`gamedir` filter) returned it with every field and a ping, listed by
  its FakeIP (`169.254.x.x`): a server behind NAT is listed without any port forwarding.
* The client opened a **P2P connection to the server's SteamID** (`ConnectP2P`, virtual port 0) in 0.5 s and a
  reliable message went there and back.

Not proven yet: the same between two networks (needs a second PC on another connection). Steam's relay network
(SDR) is designed for exactly that; test it before launch (section 6).

## 2. Architecture

* **`native/steam/`**: our own Node addon (Rust, napi-rs) over steamworks-rs, built to
  `desktop/native/kinetic_steam.node` next to `steam_api64.dll` (`npm run build:steam`; `npm run package` builds
  it). Why our own: steamworks.js / steamworks-ffi-node expose neither the game server API nor FakeIP / the server
  browser, and steamworks.js only has the deprecated ISteamNetworking. steamworks-rs bundles the Steamworks SDK
  headers and redistributables, so no SDK download is needed.
* **`desktop/steam.js`** (Electron main process) owns Steam: init, callbacks, achievements, stats, later the
  connections. The page reaches it only through `window.kineticDesktop.steam` (preload.js). The browser build and a
  desktop copy without Steam keep working: every Steam feature is optional.
* **Game side**: `src/core/Achievements.js` (+ `AchievementDefs.js`) turns game events into stats and unlocks;
  backend = Steam when present, else localStorage.
* **Networking (phase 2+)**: a `SteamTransport` beside `WsRelayTransport` (`src/net/Transport.js` interface), so
  NetHost / NetClient / NetSession stay as they are. Packets cross main process <-> page over IPC in per-tick batches.
* **Dedicated server (phase 3+)**: the same KINETIC.exe with `--dedicated`: hidden window, host role, no local
  player, Steam game server (anonymous logon + FakeIP + P2P listen socket), match rotation, per-SteamID save file.

## 3. Phases

1. **Steam foundation** (branch `feature/steam`): addon, main-process service, preload bridge, achievements and
   stats with a draft list, Steam overlay switches, packaging (asar unpack, DLL), App ID in one place.
2. **Steam P2P for player-hosted games**: `SteamTransport` (host keeps the relay's bookkeeping: peer ids by
   SteamID, rejoin = same SteamID, kick, lock, version check), Steam lobbies for friends (invite, "Join game" from the
   friends list, rich presence). Latest-wins packet types unreliable, JSON batches reliable.
3. **Dedicated server mode**: `--dedicated`, host without a player (today `game.spectate` keeps the host out of the
   world but team planning still gives it the first human slot), continuous match rotation (map / mode list, map
   vote between matches), Steam game server logon, persistence (stats, bans, admins) in a save folder.
4. **Server browser + server tool**: in-game browser (ISteamMatchmakingServers: internet / favorites / history /
   friends / LAN lists, filters by mode, map, players, password, ping), password join, server tool screen that writes
   `server.json` and starts / stops / watches a server, command line for Linux boxes.
5. **Capture the Flag** mode (new: flags + bases per arena, bot behaviour, net replication).
6. **Launch kit**: SteamPipe scripts (`app_build` / `depot_build` .vdf, upload script), dedicated server tool app
   depots (Windows + Linux), store asset checklist, Electron fuses for the release build (`@electron/fuses`: the
   packaged exe still honours `ELECTRON_RUN_AS_NODE`, which turns KINETIC.exe into a plain Node runtime).

Status: phase 1 is built (2026-10-25). To check on a real window: the Steam overlay (Shift+Tab in a match) and that
`in-process-gpu` costs no frame rate; `--no-steam-overlay` turns those switches off.

## 4. Achievements

Draft list in `src/core/AchievementDefs.js` (ids are the Steam API names; edit freely before launch). The Steam
stats they need are listed there too. On App 480 none of these ids exist, so unlocks are recorded locally and the
plumbing is checked with Spacewar's own `ACH_WIN_ONE_GAME`.

## 5. Launch-day checklist (needs the fee)

1. Pay the Steam Direct fee ($100, recouped after $1,000 revenue); the release is possible 30 days later.
2. Set the App ID in `desktop/steam.js` (`STEAM_APP_ID`). Packaged builds then relaunch through Steam when started
   outside it (`restartAppIfNecessary`).
3. Steamworks > Stats & Achievements: enter every stat and achievement from `AchievementDefs.js` (API name, display
   name, description, hidden flag, progress stat) with 64x64 achieved / unachieved icons; publish.
4. Create the Windows depot, upload with SteamPipe (phase 6 scripts), set the build live on a private branch first.
5. Create the Dedicated Server tool app (Associated Packages & DLC > Create new Tool), enable Dedicated Server
   Redistributables, tick "Include this tool in Dedicated Server package" (anonymous SteamCMD), upload its depots.
6. Store page (capsules, screenshots, trailer, description, content survey) live as Coming Soon for >= 2 weeks.
7. Store review, then build review, then release.

## 6. Tests that need more than this PC

* Two networks: P2P to a player host and to a dedicated server across two different internet connections.
* Two Steam accounts: lobbies, invites and "Join game" (an account cannot invite itself).
* A Linux box: the dedicated server under Xvfb.

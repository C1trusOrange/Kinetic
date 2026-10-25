/**
 * Steam in the desktop shell (Electron main process). Loads the addon built from native/steam
 * (desktop/native/kinetic_steam.node + steam_api64.dll, `npm run build:steam`) and connects to the running Steam
 * client as STEAM_APP_ID. Everything is optional: without the addon (a build made without cargo), without Steam
 * running or logged in, or with KINETIC_NO_STEAM=1, the game runs as before and status().reason says why.
 *
 * STEAM_APP_ID is 480 (Spacewar, Valve's public test app) until KINETIC has its own App ID (docs/STEAM.md, launch-day
 * checklist); KINETIC_STEAM_APPID overrides it for development. With a real App ID a packaged build started outside
 * Steam relaunches through Steam (restartAppIfNecessary).
 *
 * The page reaches this module only through IPC (main.js registerIpc -> preload.js kineticDesktop.steam):
 *   status()                     {available, appId, steamId, name, language, overlay, reason}
 *   achievements(ids)            {id: true | false | null}   null = the app does not define that achievement
 *   stats(names)                 {name: int | null}           null = the app does not define that stat
 *   progress({unlock, stats})    unlocks achievements / sets INT stats, then stores them (coalesced, see STORE_MS)
 *                                -> {unlocked: [...], missing: [...]} (missing = ids / stat names the app lacks)
 *   overlay(dialog)              opens a Steam overlay dialog ('achievements', 'friends', ...)
 */
const path = require('node:path');

/** KINETIC's Steam App ID: 480 = Spacewar until launch day. */
const STEAM_APP_ID = 480;
const TEST_APP_ID = 480;
/** How often Steam callbacks run (stats stored, overlay state). */
const CALLBACK_MS = 33;
/** StoreStats is rate-limited by Steam: stores closer together than this are merged into one. */
const STORE_MS = 2000;
const OVERLAY_DIALOGS = new Set(['friends', 'community', 'players', 'settings', 'officialgamegroup', 'stats', 'achievements']);
const NAME_RE = /^[A-Za-z0-9_]{1,64}$/;

let addon = null;
let info = null;
let reason = 'not started';
let callbackTimer = null;
let storeTimer = null;
let lastStore = 0;

/** The App ID to run as: KINETIC_STEAM_APPID when it is a positive integer, else STEAM_APP_ID. */
function appIdFrom(env = process.env) {
  const v = Number(env.KINETIC_STEAM_APPID);
  return Number.isInteger(v) && v > 0 ? v : STEAM_APP_ID;
}

/**
 * Connect to Steam. Call once, before app ready (the overlay hooks the graphics device, which Chromium creates at
 * ready). Returns {restarting: true} when Steam is relaunching the game: quit right away.
 * @param {{packaged: boolean}} opts
 */
function start({ packaged }) {
  if (process.env.KINETIC_NO_STEAM === '1') {
    reason = 'disabled (KINETIC_NO_STEAM=1)';
    return { restarting: false };
  }
  try {
    addon = require(path.join(__dirname, 'native', 'kinetic_steam.node'));
  } catch (err) {
    reason = `no Steam addon in this build (${err.code || err.message})`;
    return { restarting: false };
  }
  const appId = appIdFrom();
  if (packaged && appId !== TEST_APP_ID && addon.restartAppIfNecessary(appId)) return { restarting: true };
  try {
    info = addon.init(appId);
    reason = '';
    callbackTimer = setInterval(() => addon.runCallbacks(), CALLBACK_MS);
  } catch (err) {
    reason = String((err && err.message) || err);   // Steam not running / not logged in / no license ...
  }
  return { restarting: false };
}

function available() {
  return !!info;
}

function status() {
  if (!info) return { available: false, appId: appIdFrom(), steamId: '', name: '', language: '', overlay: false, reason };
  return { available: true, ...info, overlay: addon.overlayEnabled(), reason: '' };
}

function names(list) {
  return Array.isArray(list) ? list.filter(n => typeof n === 'string' && NAME_RE.test(n)) : [];
}

function achievements(ids) {
  const out = {};
  for (const id of names(ids)) out[id] = info ? addon.achievementState(id) : null;
  return out;
}

function stats(list) {
  const out = {};
  for (const n of names(list)) out[n] = info ? addon.getStatInt(n) : null;
  return out;
}

/** Store now, or once STORE_MS after the last store (one pending store at most). */
function requestStore() {
  if (!info || storeTimer) return;
  const wait = Math.max(0, lastStore + STORE_MS - Date.now());
  storeTimer = setTimeout(() => {
    storeTimer = null;
    lastStore = Date.now();
    if (info) addon.storeStats();
  }, wait);
}

function progress({ unlock = [], stats: values = {} } = {}) {
  const result = { unlocked: [], missing: [] };
  if (!info) return result;
  let changed = false;
  for (const id of names(unlock)) {
    if (addon.unlockAchievement(id)) { result.unlocked.push(id); changed = true; } else result.missing.push(id);
  }
  if (values && typeof values === 'object') {
    for (const n of names(Object.keys(values))) {
      const v = values[n];
      if (!Number.isInteger(v) || v < 0 || v > 0x7fffffff) continue;
      if (addon.setStatInt(n, v)) changed = true; else result.missing.push(n);
    }
  }
  if (changed) requestStore();
  return result;
}

function overlay(dialog) {
  if (!info || !OVERLAY_DIALOGS.has(dialog)) return false;
  addon.activateOverlay(dialog);
  return true;
}

/** Store what is pending and disconnect (app quit). */
function stop() {
  if (callbackTimer) clearInterval(callbackTimer);
  if (storeTimer) clearTimeout(storeTimer);
  callbackTimer = storeTimer = null;
  if (!info) return;
  try { addon.storeStats(); } catch { /* quitting anyway */ }
  addon.shutdown();
  info = null;
  reason = 'stopped';
}

module.exports = { STEAM_APP_ID, appIdFrom, start, available, status, achievements, stats, progress, overlay, stop };

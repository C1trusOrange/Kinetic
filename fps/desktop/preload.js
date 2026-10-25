/**
 * Preload of the game window: exposes `window.kineticDesktop` to the page (contextBridge; the page itself has no
 * Node and no ipcRenderer). It is the only way the game reaches the built-in multiplayer server that desktop/main.js
 * runs when a player hosts (desktop/relay.js):
 *
 *   kineticDesktop.isDesktop                  true
 *   kineticDesktop.version                    the app version (package.json)
 *   kineticDesktop.startServer({port})        -> Promise<{running, port, ips, urls}>; starts the server on every network
 *                                                interface (default port 27500), or returns the one already running (its
 *                                                `port` is the truth, whatever port was asked for). Rejects with an Error
 *                                                whose message is written for players and can be shown as it is, e.g. "Port
 *                                                27500 is already in use. Close the other program, or use another port."
 *                                                (match /in use/i). contextBridge hands the page only an Error's message and
 *                                                stack: a `code` property set here would not arrive, so there is none.
 *   kineticDesktop.stopServer()               -> Promise<void>
 *   kineticDesktop.serverStatus()             -> Promise<{running, port, ips, urls}>
 *   kineticDesktop.defaultServer              the online server built into this copy (desktop/server.json), or ''
 *   kineticDesktop.quit()                     -> Promise<void>; closes KINETIC (the main process stops a running server
 *                                                first, see before-quit in main.js)
 *   kineticDesktop.steam                      Steam (desktop/steam.js; every call works without Steam too):
 *     .status()                               -> Promise<{available, appId, steamId, name, language, overlay, reason}>
 *     .achievements(ids)                      -> Promise<{id: true|false|null}>  (null: the app does not define it)
 *     .stats(names)                           -> Promise<{name: int|null}>
 *     .progress({unlock: [ids], stats: {name: int}})
 *                                             -> Promise<{unlocked, missing}>; stored to Steam right away (coalesced)
 *     .overlay(dialog)                        -> Promise<boolean>; opens a Steam overlay dialog ('achievements', ...)
 *
 * The window is sandboxed, so this file may require 'electron' only (contextBridge, ipcRenderer): it stays
 * self-contained, and the version and server arrive as command-line arguments added by main.js (additionalArguments).
 */
const { contextBridge, ipcRenderer } = require('electron');

/** The value of a `--name=value` argument main.js added, or ''. */
function arg(name) {
  const prefix = `--${name}=`;
  const found = process.argv.find(a => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
}

const STEAM_FAIL = 'Steam did not answer.';
const version = arg('kinetic-version');
const defaultServer = arg('kinetic-server');

/**
 * Invoke a main-process handler. Handlers answer {ok: true, ...data} or {ok: false, code, message}: a failure
 * becomes a rejected promise with an Error carrying just the message (ipcRenderer.invoke would wrap it in "Error
 * invoking remote method ...").
 */
async function call(channel, arg, failText = 'The KINETIC server could not be started.') {
  const reply = await ipcRenderer.invoke(channel, arg);
  if (!reply || reply.ok !== true) {
    throw new Error((reply && reply.message) || failText);
  }
  const { ok, ...data } = reply;
  return data;
}

contextBridge.exposeInMainWorld('kineticDesktop', {
  isDesktop: true,
  version,
  defaultServer,
  startServer(opts) {
    const port = opts && opts.port !== undefined && opts.port !== null ? Number(opts.port) : undefined;
    return call('relay:start', { port });
  },
  async stopServer() {
    await call('relay:stop');
  },
  serverStatus() {
    return call('relay:status');
  },
  async quit() {
    await call('app:quit');
  },
  steam: {
    status() {
      return call('steam:status', undefined, STEAM_FAIL);
    },
    async achievements(ids) {
      return (await call('steam:achievements', { ids: Array.isArray(ids) ? ids.map(String) : [] }, STEAM_FAIL)).states;
    },
    async stats(names) {
      return (await call('steam:stats', { names: Array.isArray(names) ? names.map(String) : [] }, STEAM_FAIL)).values;
    },
    progress(p) {
      const unlock = p && Array.isArray(p.unlock) ? p.unlock.map(String) : [];
      const stats = {};
      if (p && p.stats && typeof p.stats === 'object') for (const [k, v] of Object.entries(p.stats)) stats[String(k)] = Number(v);
      return call('steam:progress', { unlock, stats }, STEAM_FAIL);
    },
    async overlay(dialog) {
      return (await call('steam:overlay', { dialog: String(dialog) }, STEAM_FAIL)).opened;
    },
  },
});

/**
 * Multiplayer screens: the hub (name, host, join by address + room code, open rooms), the lobby (room code, address
 * for friends, players, ready / start) and the online variants of the pause and end screens. Menu.js delegates to it
 * (mp-* actions, Esc, setup in host mode).
 *
 * In the desktop app hosting starts the built-in server (desktop/relay.js, via window.kineticDesktop) and friends
 * connect to this PC's address, or (Host on: Online server) the room opens on an online server set up with
 * server/install.sh: everyone connects out to it, so nobody forwards ports, and opening a room there takes its host
 * key. A copy of the game can carry that server's address (desktop/server.json, `npm run package -- --server ...`):
 * then friends only type the room code. In a browser the page's own server (tools/serve.py) is used.
 */
import { esc, hexOf } from './dom.js';
import { ICON, mapArt, mapPalette } from './Icons.js';
import { modeName } from './ModeHUD.js';
import { normalizeCode, isValidCode, CODE_ALPHABET } from '../net/protocol.js';
import { normalizeServer, displayServer, DEFAULT_PORT } from '../net/ServerAddress.js';
import { sanitizeName } from '../net/Teams.js';
import { TEAM_COLORS, TEAM_NAMES, isTeamMode } from '../core/constants.js';
import { MAX_BANS } from '../net/MapVote.js';

const JOIN_ERRORS = {
  'no-such-room': 'No room with that code on this server.',
  'room-full': 'That room is full.',
  'room-locked': 'The host has locked the room.',
  'version-mismatch': 'You and the host run different versions of KINETIC.',
  build: 'The host has a different version of KINETIC. Update so you both run the same one.',
  kicked: 'The host removed you from this room.',
  'cannot-connect': "Can't reach that address. Check the IP and port, that the host is hosting, and the host's firewall.",
  timeout: "The host didn't answer.",
  'bad-code': 'Room codes are 4 letters.',
  'no-server': "Enter the host's address first.",
  busy: 'Already connecting.',
  'rate-limited': 'Too many attempts. Wait a minute and try again.',
  'server-full': 'That server is full.',
};
const CLOSED_MESSAGES = {
  'host-left': 'The host ended the game.',
  kicked: 'The host removed you from the room.',
  replaced: 'This game was opened in another window.',
  build: 'The host has a different version of KINETIC.',
  'reconnect-failed': 'Lost the connection to the host.',
  failed: 'The connection was lost.',
};
const ROOMS_REFRESH_MS = 2000;

export class NetMenu {
  /** @param {import('./Menu.js').Menu} menu */
  constructor(menu) {
    this.menu = menu;
    this.game = menu.game;
    /** 'solo' (Play) | 'host' (setup creates a room) | 'edit' (setup changes the room's rules) */
    this.setupMode = 'solo';
    this._busy = false;
    this._roomsTimer = 0;
    /** What friends type to reach the room ('' when the page's own server hosts it). */
    this._hostAddr = '';
    /** This session's room lives on the built-in server of this PC (stopped when the session ends). */
    this._localServer = false;
    /** This session's room lives on an online server. */
    this._hostedOnline = false;
    this._lastRooms = '';
  }

  /** The online server built into this copy of the game (desktop/server.json), or ''. */
  get defaultServer() {
    const api = this._desktopApi();
    return api && typeof api.defaultServer === 'string' ? api.defaultServer : '';
  }

  /** Host on: the online server (desktop app only: a browser page hosts on its own server). */
  _hostOnline() {
    return !!this._desktopApi() && this.game.settings.get('mpHostOn') === 'online';
  }

  /** The online server's address as typed in the host card (or the built-in one). */
  _onlineServerText() {
    const typed = this.el && this.el.osrv ? this.el.osrv.value.trim() : this.game.settings.get('mpServer');
    return typed || this.defaultServer;
  }

  get net() {
    return this.game.net;
  }

  /** Markup of the multiplayer screens (appended to the menu root). */
  html() {
    const dflt = displayServer(normalizeServer(this.defaultServer));
    return `
    <section class="k-screen s-mp" data-screen="mp">
      <header class="k-head"><button class="k-back" data-act="mp-back">${ICON.back}<span>Back</span></button><div><h2>Multiplayer</h2><small>Play with friends on your network or online</small></div></header>
      <div class="mp-body">
        <div class="mp-web" data-r="mpweb" style="display:none">The browser version plays against bots. Online games with friends are in the Windows download on this page &mdash; or join one here with its address and room code.</div>
        <div class="mp-name"><div class="opt-h">Your name</div><input class="k-text" type="text" data-mp="name" maxlength="16" spellcheck="false" autocomplete="off"></div>
        <div class="mp-cards">
          <div class="mp-card k-cut">
            <div class="k-sec">Host a game</div>
            <div class="seg mp-where" data-r="mpwhere" style="display:none">
              <button data-act="mp-hoston" data-on="pc">This PC</button><button data-act="mp-hoston" data-on="online">Online server</button></div>
            <p class="mp-p" data-r="mphostp"></p>
            <div class="mp-online" data-r="mponline" style="display:none">
              <div class="mp-field"><div class="opt-h">Server address</div><input class="k-text" type="text" data-mp="osrv" placeholder="${esc(dflt || 'play.example.com')}" maxlength="200" spellcheck="false" autocomplete="off"></div>
              <div class="mp-field"><div class="opt-h">Host key</div><input class="k-text" type="password" data-mp="okey" placeholder="From the server's setup" maxlength="256" spellcheck="false" autocomplete="off"></div>
            </div>
            <div class="mp-note" data-r="mphostnote"></div>
            <div class="mp-err" data-r="mphosterr"></div>
            <button class="k-btn primary" data-act="mp-host" data-r="mphostbtn"><span class="lbl">Host a game</span><b>${ICON.arrow}</b></button>
          </div>
          <div class="mp-card k-cut">
            <div class="k-sec">Join a game</div>
            <div class="mp-field" data-r="mpsrvrow"><div class="opt-h">Address</div><input class="k-text" type="text" data-mp="server" placeholder="${esc(dflt || `192.168.1.23:${DEFAULT_PORT}`)}" spellcheck="false" autocomplete="off"></div>
            <div class="mp-join"><div class="mp-field"><div class="opt-h">Room code</div><input class="k-text mp-code" type="text" data-mp="code" maxlength="4" placeholder="ABCD" spellcheck="false" autocomplete="off"></div>
              <button class="k-btn primary" data-act="mp-join"><span class="lbl">Join</span><b>${ICON.arrow}</b></button></div>
            <div class="mp-err" data-r="mperr"></div>
            <div class="k-sec mp-rooms-h">Open rooms</div>
            <div class="mp-rooms" data-r="mprooms"><div class="mp-empty">No open rooms found yet.</div></div>
          </div>
        </div>
        <div class="mp-msg" data-r="mpmsg"></div>
      </div>
    </section>
    <section class="k-screen s-lobby" data-screen="lobby">
      <header class="k-head"><button class="k-back" data-act="mp-leave">${ICON.back}<span>Leave</span></button><div><h2>Lobby</h2><small data-r="lbsub"></small></div></header>
      <div class="lb-body">
        <div class="lb-left k-cut">
          <div class="k-sec">Room code</div>
          <div class="lb-code" data-r="lbcode">····</div>
          <div class="lb-addr" data-r="lbaddr"></div>
          <div class="k-sec">Match</div>
          <div class="lb-rules" data-r="lbrules"></div>
          <button class="k-btn ghost" data-act="mp-edit" data-r="lbedit"><span class="lbl">Edit rules</span></button>
        </div>
        <div class="lb-right k-cut"><div class="k-sec">Players <output data-r="lbcount"></output></div><div class="lb-rows" data-r="lbrows"></div></div>
      </div>
      <footer class="k-foot"><div class="summary" data-r="lbstatus"></div>
        <button class="k-btn ghost" data-act="mp-leave"><span class="lbl" data-r="lbleave">Leave room</span></button>
        <button class="k-btn ghost" data-act="mp-lock" data-r="lblock" style="display:none"><span class="lbl">Lock room</span></button>
        <button class="k-btn" data-act="mp-ready" data-r="lbready"><span class="lbl">Ready</span></button>
        <button class="k-btn primary big" data-act="mp-start" data-r="lbstart"><span class="lbl">Start match</span><b>${ICON.arrow}</b></button>
      </footer>
    </section>
    <section class="k-screen s-vote" data-screen="vote">
      <header class="k-head"><button class="k-back" data-act="mp-leave">${ICON.back}<span>Leave</span></button><div><h2>Map vote</h2><small data-r="vsub"></small></div>
        <div class="vote-clock" data-r="vclock"><b data-r="vsecs">20</b><small>sec</small></div></header>
      <div class="vote-grid" data-r="vgrid"></div>
      <footer class="k-foot"><div class="summary" data-r="vstatus"></div>
        <button class="k-btn ghost" data-act="mp-leave"><span class="lbl" data-r="vleave">Leave room</span></button>
        <button class="k-btn ghost" data-act="mp-votecancel" data-r="vcancel"><span class="lbl">Call off the vote</span></button>
        <button class="k-btn" data-act="mp-voteend" data-r="vend"><span class="lbl">End vote now</span></button>
      </footer>
    </section>`;
  }

  /** After the menu DOM exists: element refs and listeners. */
  bind() {
    const root = this.menu.root;
    this.el = {};
    for (const n of root.querySelectorAll('[data-mp]')) this.el[n.dataset.mp] = n;
    const s = this.game.settings;
    this.el.name.value = s.get('playerName') || '';
    // the built-in online server (if this copy has one) is where friends find a room by its code alone
    this.el.server.value = s.get('mpLastServer') || displayServer(normalizeServer(this.defaultServer));
    this.el.osrv.value = s.get('mpServer') || '';
    this.el.okey.value = s.get('mpHostKey') || '';
    this.el.name.addEventListener('change', () => s.set('playerName', sanitizeName(this.el.name.value)));
    this.el.osrv.addEventListener('change', () => s.set('mpServer', this.el.osrv.value.trim()));
    this.el.okey.addEventListener('change', () => s.set('mpHostKey', this.el.okey.value.trim()));
    this.el.code.addEventListener('input', () => {
      const v = normalizeCode(this.el.code.value).split('').filter(c => CODE_ALPHABET.includes(c)).join('').slice(0, 4);
      if (v !== this.el.code.value) this.el.code.value = v;
    });
    this.el.server.addEventListener('change', () => this._refreshRooms(true));
    for (const inp of [this.el.code, this.el.server]) {
      inp.addEventListener('keydown', e => {
        if (e.code === 'Enter') { e.preventDefault(); this._join(); }
      });
    }
    const ev = this.game.events;
    ev.on('net:lobby', () => this._onLobby());
    ev.on('net:phase', () => { this._onLobby(); this._onVote(); });
    ev.on('net:vote', () => this._onVote());
    this._syncHubMode();
  }

  _desktopApi() {
    return typeof window !== 'undefined' && window.kineticDesktop && window.kineticDesktop.isDesktop ? window.kineticDesktop : null;
  }

  /**
   * The browser version joins on the page's own server; the desktop app needs the host's address. The host card
   * shows where the room will live (desktop app: This PC | Online server). A web build without a relay
   * (tools/package_web.js, the itch.io copy) can only join a server whose address the player types, so it says so.
   */
  _syncHubMode() {
    const r = this.menu.r;
    const pageServer = this.net.pageServer;
    const desktop = !!this._desktopApi();
    const online = this._hostOnline();
    const webOnly = !desktop && !pageServer && this.net.webBuild;
    if (r.mpweb) r.mpweb.style.display = webOnly ? '' : 'none';
    if (r.mphostbtn) r.mphostbtn.disabled = webOnly;   // a browser tab has no server to open the room on
    if (r.mpsrvrow) r.mpsrvrow.style.display = pageServer ? 'none' : '';
    if (r.mpwhere) {
      r.mpwhere.style.display = desktop ? '' : 'none';
      for (const b of r.mpwhere.querySelectorAll('button')) b.classList.toggle('on', (b.dataset.on === 'online') === online);
    }
    if (r.mponline) r.mponline.style.display = online ? '' : 'none';
    if (r.mphostp) {
      r.mphostp.textContent = online
        ? 'Your PC runs the match and the online server connects everyone: nobody forwards a port. Friends join with the server address and the room code.'
        : webOnly
          ? 'A browser tab cannot run the server a room needs. The Windows download hosts on your PC or on an online server.'
          : `Your PC runs the match. Friends on the same network join with your address and the room code${desktop ? ' (over the internet: forward the port on your router, or use an online server)' : ''}.`;
    }
    if (r.mphostnote) {
      r.mphostnote.textContent = online ? "The host key comes from the server's setup (server/install.sh prints it)."
        : desktop ? 'Starts the KINETIC server on this PC (Windows may ask to allow it on your network).'
        : pageServer ? ''
        : webOnly ? 'Hosting needs the Windows download.' : 'Hosting needs the desktop app or host-lan.bat.';
    }
  }

  _setHostError(text) {
    const el = this.menu.r.mphosterr;
    if (el) el.textContent = text;
  }

  /** Remember the online server fields as they are now (a click can come before their change event). */
  _saveOnlineFields() {
    if (!this.el || !this.el.osrv) return;
    const s = this.game.settings;
    s.set('mpServer', this.el.osrv.value.trim());
    s.set('mpHostKey', this.el.okey.value.trim());
  }

  // ------------------------------------------------------------------ Menu hooks

  /** mp-* buttons. @returns {boolean} handled */
  onClick(act, el) {
    const net = this.net, g = this.game;
    switch (act) {
      case 'mp-hub': this.showHub(); return true;
      case 'mp-back': this.menu.showMain(); return true;
      case 'mp-hoston':
        g.settings.set('mpHostOn', el && el.dataset.on === 'online' ? 'online' : 'pc');
        this._setHostError('');
        this._syncHubMode();
        return true;
      case 'mp-host':
        this._saveName();
        this._setHostError('');
        if (this._hostOnline()) {
          this._saveOnlineFields();
          // a wrong address is found here, not after the match setup
          if (!normalizeServer(this._onlineServerText())) { this._setHostError("Enter the online server's address."); return true; }
        }
        this.setupMode = 'host';
        this.menu._go('setup');
        return true;
      case 'mp-join': this._join(); return true;
      case 'mp-room': return true;
      case 'mp-leave': net.leave('left'); return true;
      case 'mp-lock':
        // no new players (rejoins still work): for a room on a public server once everyone is in
        if (net.isHost && net.room) { net.lock(!net.room.locked); this._fillLobby(); }
        return true;
      case 'mp-ready': {
        const me = net.room && net.room.players ? net.room.players.find(p => p.peer === net.me.peer) : null;
        net.setReady(!(me && me.ready));
        return true;
      }
      case 'mp-start':
        if (net.isHost) net.start();   // synchronous inside the click: the host requests pointer lock
        return true;
      case 'mp-edit':
        if (net.isHost) { this.setupMode = 'edit'; this.menu._go('setup'); }
        return true;
      case 'mp-tolobby': if (net.isHost) net.toLobby(); return true;
      case 'mp-ban': {
        // one ban per player: clicking another map moves it, clicking your ban again takes it back
        const v = net.vote, id = el && el.dataset.ban;
        if (v && !v.result && id) net.ban(v.mine === id ? '' : id);
        return true;
      }
      case 'mp-voteend': if (net.isHost) net.closeVote(); return true;
      case 'mp-team': {
        // host: move a player to the other team (the lobby shows every player's team as START would make it)
        const peer = el ? Number(el.dataset.peer) : NaN;
        const row = net.room && net.room.players ? net.room.players.find(p => p.peer === peer) : null;
        if (net.isHost && row) net.assignTeam(peer, row.team === 2 ? 1 : 2);
        return true;
      }
      case 'mp-votecancel': if (net.isHost) net.cancelVote(); return true;
      case 'mp-endall': if (net.isHost) net.endMatchForAll(); return true;
      default: return false;
    }
  }

  /** A room row's JOIN button (carries data-code). */
  onRoomClick(el) {
    const code = el && el.dataset.code;
    if (!code) return;
    this.el.code.value = code;
    this._join();
  }

  /** Esc on the multiplayer screens. @returns {boolean} handled */
  onKey(e) {
    if (e.code !== 'Escape') return false;
    const sc = this.menu.screen;
    if (sc === 'mp') { this.menu.showMain(); return true; }
    if (sc === 'setup' && this.setupMode !== 'solo') { this._backFromSetup(); return true; }
    return false;
  }

  /** Back from the setup screen in host / edit mode. @returns {boolean} handled */
  backFromSetup() {
    if (this.setupMode === 'solo') return false;
    this._backFromSetup();
    return true;
  }

  _backFromSetup() {
    if (this.setupMode === 'edit' && this.net.isHost) this.showLobby();
    else this.showHub();
  }

  /** Menu._go: per-screen setup. */
  onShow(name) {
    if (name === 'mp') this._startRooms();
    else this._stopRooms();
    const r = this.menu.r;
    if (name === 'setup' && r.deploylbl) {
      r.deploylbl.textContent = this.setupMode === 'host' ? 'Create room' : this.setupMode === 'edit' ? 'Apply' : 'Deploy';
    }
    if (name === 'lobby') this._fillLobby();
    if (name === 'main') this.setupMode = 'solo';
    if (name === 'vote') this._fillVote();
    else this._stopVoteClock();
  }

  /** The setup screen's Deploy button in host / edit mode. */
  async createOrApply(cfg) {
    const net = this.net;
    if (this.setupMode === 'edit') {
      if (net.isHost) net.setConfig(cfg);
      this.showLobby();
      return;
    }
    if (this._busy) return;
    this._busy = true;
    this._setError('');
    const s = this.game.settings;
    const online = this._hostOnline();
    let server = '';
    try {
      const api = this._desktopApi();
      this._hostAddr = '';
      if (online) {
        // the room opens on the online server: nothing starts on this PC
        server = normalizeServer(this._onlineServerText());
        if (!server) throw Object.assign(new Error('no server'), { code: 'no-server' });
        this._hostAddr = displayServer(server);
      } else {
        server = net.pageServer;
        if (api && !server) {
          const info = await api.startServer({ port: s.get('mpPort') || DEFAULT_PORT });
          this._localServer = true;
          server = `http://127.0.0.1:${info.port}`;
          this._hostAddr = info.ips && info.ips.length ? `${info.ips[0]}:${info.port}` : `127.0.0.1:${info.port}`;
        }
      }
      if (!server) throw Object.assign(new Error('no server'), { code: 'no-server' });
      this._hostedOnline = online;
      await net.hostRoom(cfg, {
        name: s.get('playerName'), public: s.get('mpPublic') !== false, maxPlayers: s.get('mpMaxPlayers'),
        code: s.get('mpLastCode') || null, server, online, hostKey: online ? s.get('mpHostKey') : '',
      });
      this.setupMode = 'solo';
      this.showLobby();
    } catch (err) {
      // a refused room ends the session quietly (no onSessionEnded): tidy up here
      this.setupMode = 'solo';
      this._hostedOnline = false;
      this._hostAddr = '';
      if (this._localServer) {
        this._localServer = false;
        this._desktopApi().stopServer().catch(() => {});
      }
      this.showHub({ message: this._hostError(err, online ? displayServer(server) || this._onlineServerText() : '') });
    } finally {
      this._busy = false;
    }
  }

  /** What to tell the player when hosting failed; `onlineAddr` is set when the room was to open on an online server. */
  _hostError(err, onlineAddr = '') {
    const code = err && (err.code || err.reason);
    if (onlineAddr || this._hostOnline()) {
      if (code === 'host-key') {
        return this.game.settings.get('mpHostKey')
          ? 'The online server did not accept your host key. Check it under Host a game > Online server.'
          : 'This online server needs a host key: enter it under Host a game > Online server.';
      }
      if (code === 'no-server') return "Enter the online server's address under Host a game > Online server.";
      if (code === 'cannot-connect') return `Can't reach the online server at ${onlineAddr}. Check the address, your internet connection and that the server is running.`;
      if (code === 'server-full') return 'The online server has no room for another game right now.';
      if (code === 'rate-limited') return 'Too many attempts. Wait a minute and try again.';
    }
    if (code === 'EADDRINUSE' || /in use/i.test(String(err && err.message))) return 'That port is already in use on this PC. Close the other program or pick another port.';
    if (code === 'no-server') {
      return this.net.webBuild && !this.net.pageServer ? 'Hosting needs the Windows download of KINETIC.'
        : 'Hosting needs the desktop app (or host-lan.bat for the browser version).';
    }
    if (code === 'cannot-connect') return "Couldn't start the server on this PC.";
    return `Couldn't create the room (${String(code || (err && err.message) || 'error')}).`;
  }

  async _join() {
    if (this._busy) return;
    const net = this.net, s = this.game.settings;
    this._saveName();
    const code = normalizeCode(this.el.code.value);
    if (!isValidCode(code)) { this._setError(JOIN_ERRORS['bad-code']); return; }
    let server = net.pageServer;
    if (!server) {
      server = normalizeServer(this.el.server.value);
      if (!server) { this._setError(JOIN_ERRORS['no-server']); return; }
      s.set('mpLastServer', this.el.server.value.trim());
    }
    this._busy = true;
    this._setError('Connecting…', true);
    try {
      await net.joinRoom(code, { name: s.get('playerName'), server });
      this._setError('');
      this.showLobby();
    } catch (err) {
      this._setError(JOIN_ERRORS[err && err.code] || `Couldn't join (${esc(String((err && err.code) || 'error'))}).`);
    } finally {
      this._busy = false;
    }
  }

  _saveName() {
    const s = this.game.settings;
    const name = sanitizeName(this.el.name.value || s.get('playerName'));
    this.el.name.value = name;
    s.set('playerName', name);
  }

  _setError(text, info = false) {
    const el = this.menu.r.mperr;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('info', !!info);
  }

  // ------------------------------------------------------------------ screens

  /** The hub; `join` pre-fills a room code, `message` explains why we are here. */
  showHub({ join, message } = {}) {
    const m = this.menu;
    if (!m.built) m.init();
    m._origin = 'main';
    m._go('mp');
    this.el.name.value = this.game.settings.get('playerName') || '';
    if (join) this.el.code.value = join;
    m.r.mpmsg.textContent = message || '';
    m.r.mpmsg.style.display = message ? '' : 'none';
    this._setError('');
    this._syncHubMode();
  }

  showLobby() {
    const m = this.menu;
    if (!m.built) m.init();
    m._origin = 'lobby';
    m._go('lobby');
  }

  /** NetSession ended (Game.netSessionEnded): back to the hub with the reason. */
  onSessionEnded(reason, quiet) {
    this._stopRooms();
    const wasOnlineHost = this._hostedOnline && reason === 'failed';
    this._hostAddr = '';
    this._hostedOnline = false;
    if (this._localServer) {
      this._localServer = false;
      if (this._desktopApi()) this._desktopApi().stopServer().catch(() => {});
    }
    if (quiet) return;
    // the host's own link to an online server dropped: the server closed the room for everyone
    this.showHub({ message: wasOnlineHost ? 'Lost the connection to the online server, so the room closed.' : CLOSED_MESSAGES[reason] || '' });
  }

  _onLobby() {
    const g = this.game, net = this.net;
    if (this.menu.screen === 'lobby') this._fillLobby();
    // the host's loading overlay: who is still loading
    if (net.isHost && net.phase === 'loading' && g.state === 'loading' && net.host && net.host.hostLoaded && net.room) {
      const rows = (net.room.players || []).filter(p => !p.host && p.connected);
      const waiting = rows.filter(p => !p.loaded);
      const label = waiting.length
        ? `Waiting for players ${rows.length - waiting.length}/${rows.length} · ${waiting.map(p => `${p.name} ${Math.round(p.progress * 100)}%${p.vis === 'hidden' ? ' (in background)' : ''}`).join(', ')}`
        : 'Starting';
      this.menu.showLoading(label, 1);
    }
  }

  _fillLobby() {
    const net = this.net, r = this.menu.r, room = net.room;
    if (!room) return;
    const cfg = room.cfg || {};
    const def = (this.game.maps || []).find(d => d.id === cfg.mapId);
    const mapLabel = cfg.mapVote === 'ban' ? 'Map vote' : def ? def.name : cfg.mapId || '';
    r.lbcode.textContent = room.code || '····';
    r.lbsub.textContent = `Room ${room.code || ''} · ${mapLabel} · ${cfg.mode ? modeName(cfg.mode) : ''}`;
    // where friends connect
    let addr = '';
    if (net.isHost) {
      if (this._hostAddr) addr = `Friends: Multiplayer → Join, address <b>${esc(this._hostAddr)}</b>, code <b>${esc(room.code)}</b>`;
      else if (room.urls && room.urls.length) addr = `Friends: open <b>${esc(room.urls[0])}</b> and enter the code`;
      else addr = 'Friends join with this code.';
      if (room.online) addr += '<br>On the online server: no port forwarding needed.';
      if (room.locked) addr += '<br><b>Locked:</b> nobody new can join (players who drop can still come back).';
    } else {
      addr = `Connected to <b>${esc(displayServer(net.server || ''))}</b>`;
    }
    r.lbaddr.innerHTML = addr;
    const lim = cfg.mode === 'escalation' ? 'Finish the ladder' : cfg.scoreLimit ? `${cfg.scoreLimit} ${cfg.mode === 'koth' ? 'points' : 'kills'}` : 'No score limit';
    r.lbrules.innerHTML = [
      cfg.mapVote === 'ban' ? 'Map: ban vote before each match' : esc(mapLabel), cfg.mode ? esc(modeName(cfg.mode)) : '', esc(lim),
      cfg.timeLimit ? `${cfg.timeLimit} min` : 'No time limit', `${cfg.botCount | 0} bot${(cfg.botCount | 0) === 1 ? '' : 's'} · ${esc(cfg.difficulty || '')}`,
    ].filter(Boolean).map(t => `<div>${t}</div>`).join('');
    const players = room.players || [];
    r.lbcount.textContent = `${players.length}/${room.max || 8}`;
    const team = isTeamMode(cfg.mode);
    // team modes: the host moves players between the teams (click), everybody sees where they will play
    const canMove = net.isHost && (room.phase === 'lobby' || room.phase === 'vote' || room.phase === 'ended');
    const teamCell = p => {
      const name = esc(TEAM_NAMES[p.team] || '');
      if (!canMove) return `<span class="lb-team t${p.team}">${name}</span>`;
      return `<button class="lb-team t${p.team}${p.assigned ? ' set' : ''}" data-act="mp-team" data-peer="${p.peer}"`
        + ` title="${p.assigned ? 'Placed by you' : 'Placed automatically'}: click to move to the other team">${name}</button>`;
    };
    r.lbrows.innerHTML = players.map(p => {
      const color = team && p.team ? TEAM_COLORS[p.team] : p.color;
      const status = room.phase === 'loading' ? (p.loaded ? 'Loaded' : `Loading ${Math.round((p.progress || 0) * 100)}%${p.vis === 'hidden' ? ' (in background)' : ''}`)
        : room.phase === 'playing' || room.phase === 'ended' ? 'In match' : room.phase === 'vote' ? 'Voting'
          : p.host ? 'Host' : p.ready ? 'Ready' : 'Not ready';
      const me = p.peer === net.me.peer;
      return `<div class="lb-row${me ? ' me' : ''}${p.connected === false ? ' off' : ''}">`
        + `<i class="lb-chip" style="background:${hexOf(color)}"></i><span class="lb-name">${esc(p.name)}${p.host ? ' <em>HOST</em>' : ''}${me ? ' <em>YOU</em>' : ''}</span>`
        + (team && p.team ? teamCell(p) : '')
        + `<span class="lb-st${p.ready || p.host ? ' ok' : ''}">${esc(status)}</span><span class="lb-ping">${p.host ? '' : `${p.ping | 0} ms`}</span></div>`;
    }).join('');
    const ready = players.filter(p => !p.host && p.ready).length;
    const clients = players.filter(p => !p.host).length;
    r.lbedit.style.display = net.isHost ? '' : 'none';
    r.lbstart.style.display = net.isHost ? '' : 'none';
    r.lblock.style.display = net.isHost ? '' : 'none';
    r.lblock.querySelector('.lbl').textContent = room.locked ? 'Unlock room' : 'Lock room';
    r.lbready.style.display = net.isClient ? '' : 'none';
    const mine = players.find(p => p.peer === net.me.peer);
    if (net.isClient) r.lbready.querySelector('.lbl').textContent = mine && mine.ready ? 'Not ready' : 'Ready';
    r.lbstatus.textContent = net.isHost
      ? (clients ? `${clients} friend${clients === 1 ? '' : 's'} in the room · ${ready} ready${team ? ' · click a team to move a player' : ''}` : 'Waiting for friends to join')
      : room.phase === 'playing' || room.phase === 'loading' ? 'A match is running: you join the next one'
        : room.phase === 'vote' ? 'The map vote is running' : 'Waiting for the host to start';
    r.lbleave.textContent = net.isHost ? 'Close room' : 'Leave room';
  }

  /** net:vote / net:phase: a vote pulls everyone in the menus onto the vote screen; back to the lobby when it is off. */
  _onVote() {
    const net = this.net, m = this.menu;
    if (!m.built) return;
    if (net.phase === 'vote' && net.vote) {
      if (m.screen !== 'vote' && this.game.state === 'menu') { m._origin = 'lobby'; m._go('vote'); }
      else if (m.screen === 'vote') this._fillVote();
    } else if (m.screen === 'vote' && net.online && net.phase === 'lobby') {
      this.showLobby();
    }
  }

  _fillVote() {
    const net = this.net, r = this.menu.r, v = net.vote;
    if (!v) return;
    const maps = this.game.maps || [];
    const nameOf = id => { const d = maps.find(x => x.id === id); return d ? d.name : id; };
    const key = v.pool.join(',');
    if (this._votePool !== key) {   // the cards: built once per pool
      this._votePool = key;
      r.vgrid.innerHTML = v.pool.map(id => {
        const def = maps.find(d => d.id === id) || { id, name: id };
        const pal = mapPalette(def);
        // the setup screen holds the same art: own gradient ids (a url(#id) would find the hidden copy first)
        const gid = String(id).replace(/[^a-z0-9]/gi, '');
        const art = mapArt(def).replaceAll(`ma-${gid}`, `mv-${gid}`);
        return `<button class="k-map vote-map" data-act="mp-ban" data-ban="${esc(id)}" style="--c0:${esc(pal.base)};--c1:${esc(pal.accent)}">`
          + `<div class="mp-art">${art}</div><div class="mp-fade"></div>`
          + `<div class="mp-info"><span class="mp-sub">${esc(def.subtitle || '')}</span><h3>${esc(def.name || id)}</h3></div>`
          + '<span class="vote-tag"></span></button>';
      }).join('');
    }
    const res = v.result;
    for (const card of r.vgrid.querySelectorAll('.vote-map')) {
      const id = card.dataset.ban;
      const out = !!res && res.banned.includes(id), next = !!res && res.map === id;
      card.classList.toggle('mine', !res && v.mine === id);
      card.classList.toggle('out', out);
      card.classList.toggle('next', next);
      card.classList.toggle('done', !!res);
      card.disabled = !!res;
      const n = res ? res.tally[id] | 0 : 0, bans = `${n} ban${n === 1 ? '' : 's'}`;
      card.querySelector('.vote-tag').textContent = res ? (next ? 'Next map' : out ? `Banned · ${bans}` : bans) : v.mine === id ? 'Your ban' : '';
    }
    const total = Math.max(v.n, v.voted.length);
    if (res) {
      r.vsub.textContent = res.banned.length ? `${res.banned.map(nameOf).join(' and ')} ${res.banned.length === 1 ? 'is' : 'are'} out` : 'Nobody banned a map';
      r.vstatus.textContent = `Next map: ${nameOf(res.map)}`;
    } else {
      r.vsub.textContent = `Ban one map. The ${MAX_BANS} most-banned are out; the next map is drawn from the rest.`;
      r.vstatus.textContent = `${v.voted.length} of ${total} player${total === 1 ? '' : 's'} banned`
        + (v.mine ? ` · your ban: ${nameOf(v.mine)} (click it again to take it back)` : ' · click a map to ban it');
    }
    r.vend.style.display = net.isHost && !res ? '' : 'none';
    r.vcancel.style.display = net.isHost && !res ? '' : 'none';
    r.vleave.textContent = net.isHost ? 'Close room' : 'Leave room';
    if (!this._voteTimer) this._voteTimer = setInterval(() => this._tickVote(), 200);
    this._tickVote();
  }

  /** The vote clock (host-time deadline; 5 Hz while a vote is on screen, stops by itself when it is over). */
  _tickVote() {
    const net = this.net, r = this.menu.r, v = net.vote;
    if (!v || !r.vsecs) { this._stopVoteClock(); return; }
    const left = v.result ? 0 : Math.max(0, Math.ceil((v.until - net.clock.hostNowMs()) / 1000));
    r.vsecs.textContent = String(left);
    r.vclock.classList.toggle('low', !v.result && left <= 5);
    r.vclock.classList.toggle('off', !!v.result);
  }

  _stopVoteClock() {
    if (!this._voteTimer) return;
    clearInterval(this._voteTimer);
    this._voteTimer = 0;
  }

  _startRooms() {
    this._stopRooms();
    this._refreshRooms(true);
    this._roomsTimer = setInterval(() => this._refreshRooms(false), ROOMS_REFRESH_MS);
  }

  _stopRooms() {
    if (this._roomsTimer) clearInterval(this._roomsTimer);
    this._roomsTimer = 0;
  }

  async _refreshRooms(force) {
    const net = this.net, r = this.menu.r;
    const server = net.pageServer || normalizeServer(this.el && this.el.server ? this.el.server.value : '');
    if (!server) {
      r.mprooms.innerHTML = '<div class="mp-empty">Enter the host\'s address to see its rooms.</div>';
      this._lastRooms = '';
      return;
    }
    let rooms, listed;
    try {
      ({ rooms, listed } = await net.listRooms(server));
    } catch {
      if (force) r.mprooms.innerHTML = '<div class="mp-empty">No KINETIC server answers at that address.</div>';
      this._lastRooms = '';
      return;
    }
    const html = !listed ? '<div class="mp-empty">This server keeps its rooms private: enter the room code from your host.</div>'
      : rooms.length ? rooms.map(room => {
      const meta = room.meta || {};
      const def = (this.game.maps || []).find(d => d.id === meta.map);
      return `<div class="mp-room"><span><b>${esc(room.name || meta.host || 'Game')}</b> · ${esc(meta.vote ? 'Map vote' : def ? def.name : meta.map || '?')} · ${esc(meta.mode ? modeName(meta.mode) : '')} · ${room.players | 0}/${room.max | 0}${room.locked ? ' · locked' : ''}</span>`
        + `<button class="k-btn ghost mp-room-join" data-act="mp-room" data-code="${esc(room.code)}"${room.locked ? ' disabled' : ''}><span class="lbl">Join</span></button></div>`;
    }).join('') : '<div class="mp-empty">No open rooms on that server.</div>';
    if (html !== this._lastRooms) {
      this._lastRooms = html;
      r.mprooms.innerHTML = html;
    }
  }

  // ------------------------------------------------------------------ pause / end variants

  /** The pause screen as the online match menu (the match keeps running). */
  fillPause() {
    const r = this.menu.r, net = this.net;
    const online = net.online;
    if (r.pztitle) r.pztitle.textContent = online ? 'Match menu' : 'Paused';
    if (r.pzkicker) r.pzkicker.textContent = online ? 'The match keeps running' : 'Match in progress';
    if (r.pzrestart) r.pzrestart.style.display = online ? 'none' : '';
    if (r.pztolobby) r.pztolobby.style.display = online && net.isHost ? '' : 'none';
    if (r.pzendall) r.pzendall.style.display = online && net.isHost ? '' : 'none';
    if (r.quitlbl && !this.menu._quitArmed) r.quitlbl.textContent = online ? (net.isHost ? 'End the game for everyone' : 'Leave match') : 'Quit to menu';
    if (online && r.pzinfo && net.room) {
      const row = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
      r.pzinfo.innerHTML += row('Room', esc(net.room.code || '')) + (net.isClient ? row('Ping', `${Math.round(net.ping)} ms`) : '');
    }
  }

  /** The end screen online: the host picks what happens next, clients follow. */
  fillEnd() {
    const r = this.menu.r, net = this.net;
    const online = net.online;
    if (r.endagain) {
      r.endagain.style.display = online && !net.isHost ? 'none' : '';
      const l = r.endagain.querySelector('.lbl');
      if (l) l.textContent = online ? 'Rematch' : 'Play again';
    }
    if (r.endtolobby) r.endtolobby.style.display = online && net.isHost ? '' : 'none';
    if (r.endwait) r.endwait.style.display = online && net.isClient ? '' : 'none';
    if (r.endmenu) {
      const l = r.endmenu.querySelector('.lbl');
      if (l) l.textContent = online ? (net.isHost ? 'Close room' : 'Leave room') : 'Main menu';
    }
  }
}

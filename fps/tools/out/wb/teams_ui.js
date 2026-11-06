// Lobby team assignment through the real menus: the host makes a TDM room, two friends join; the host clicks C1's team
// badge to move them; logs the badges every page shows. Screenshots via run_mp --shots.
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, what, ms = 15000) {
  const t0 = performance.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (performance.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await sleep(50);
  }
}
const badges = root => [...root.querySelectorAll('.lb-row')].map(r => [r.querySelector('.lb-name').textContent, (r.querySelector('.lb-team') || {}).textContent || '', r.querySelector('.lb-team') ? r.querySelector('.lb-team').tagName : '']);

export async function run() {
  const p = new URLSearchParams(location.search);
  const role = p.get('vrole'), code = p.get('code');
  const g = await until(() => window.__GAME__ && window.__GAME__.menu && window.__GAME__.menu.screen === 'main' && window.__GAME__, 'the main menu', 60000);
  const m = g.menu, nm = m.net, root = m.root;
  const click = sel => { const el = root.querySelector(sel); if (!el) throw new Error(`no ${sel}`); el.click(); };
  const out = { role };
  g.settings.set('playerName', role === 'host' ? 'Hosty' : role.toUpperCase());
  click('[data-act="mp-hub"]');
  nm.el.name.value = g.settings.get('playerName');
  if (role === 'host') {
    g.settings.set('mpLastCode', code);
    g.settings.set('mpHostOn', 'pc');
    click('[data-act="mp-host"]');
    click('.seg[data-opt="mode"] [data-v="tdm"]');
    click('.seg[data-opt="mapVote"] [data-v="host"]');
    click('[data-act="deploy"]');
    await until(() => m.screen === 'lobby' && g.net.room && (g.net.room.players || []).length >= 3, 'two friends', 60000);
    await sleep(800);
    out.before = badges(root);
    const c1 = g.net.room.players.find(x => x.name === 'C1');
    click(`[data-act="mp-team"][data-peer="${c1.peer}"]`);
    await sleep(800);
    out.after = badges(root);
    out.status = m.r.lbstatus.textContent;
    await sleep(6000);
  } else {
    await sleep(6000);
    for (let i = 0; i < 40 && m.screen !== 'lobby'; i++) {
      nm.el.code.value = code;
      click('[data-act="mp-join"]');
      await sleep(1000);
    }
    await until(() => m.screen === 'lobby', 'the lobby', 30000);
    await sleep(5000);
    out.seen = badges(root);
  }
  return out;
}

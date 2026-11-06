// Clicks through the real menus for a map vote (browser version, the page's own relay): the host picks "Ban vote" in
// Match Setup, creates the room with the code ?code=, starts once two friends are in; c1 and c2 join by code.
// The host bans Foundry, c1 Stratos after 1.5 s, c2 never votes (the vote runs its full time).
//   python tools/run_mp.py --shots 7,20,34 --size 1280x720 --wait "<see below>" --eval "window.__VRES__"
//     --page "index.html?vrole=host&code={room}" --page "index.html?vrole=c1&code={room}" --page "index.html?vrole=c2&code={room}"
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

export async function run() {
  const p = new URLSearchParams(location.search);
  const role = p.get('vrole'), code = p.get('code');
  const g = await until(() => window.__GAME__ && window.__GAME__.menu && window.__GAME__.menu.screen === 'main' && window.__GAME__, 'the main menu', 60000);
  const m = g.menu, nm = m.net, root = m.root;
  const click = sel => { const el = root.querySelector(sel); if (!el) throw new Error(`no ${sel}`); el.click(); };
  const steps = {};
  g.settings.set('playerName', role === 'host' ? 'Hosty' : role.toUpperCase());
  click('[data-act="mp-hub"]');
  nm.el.name.value = g.settings.get('playerName');
  if (role === 'host') {
    g.settings.set('mpLastCode', code);
    g.settings.set('mpHostOn', 'pc');
    click('[data-act="mp-host"]');
    click('.seg[data-opt="mapVote"] [data-v="ban"]');
    steps.setup = { screen: m.screen, toggle: m.r.mapvote.style.display !== 'none', voting: root.querySelector('.setup-maps').classList.contains('voting'), summary: m.r.summary.textContent };
    await sleep(4000);
    click('[data-act="deploy"]');
    await until(() => m.screen === 'lobby' && g.net.room && (g.net.room.players || []).length >= 3, 'two friends', 60000);
    steps.lobby = { rules: m.r.lbrules.textContent, sub: m.r.lbsub.textContent };
    await sleep(1500);
    click('[data-act="mp-start"]');
    await until(() => m.screen === 'vote', 'the vote screen');
    await sleep(600);
    click('.vote-map[data-ban="foundry"]');
  } else {
    await sleep(6000);
    for (let i = 0; i < 40 && m.screen !== 'lobby'; i++) {
      nm.el.code.value = code;
      click('[data-act="mp-join"]');
      await sleep(1000);
    }
    await until(() => m.screen === 'lobby', 'the lobby', 30000);
    click('[data-act="mp-ready"]');
    await until(() => m.screen === 'vote', 'the vote screen', 60000);
    if (role === 'c1') { await sleep(1500); click('.vote-map[data-ban="stratos"]'); }
  }
  steps.voting = { status: m.r.vstatus.textContent, secs: m.r.vsecs.textContent, end: m.r.vend.style.display !== 'none' };
  await until(() => g.net.vote && g.net.vote.result, 'the result', 40000);
  await sleep(500);
  steps.result = { sub: m.r.vsub.textContent, status: m.r.vstatus.textContent, tags: [...root.querySelectorAll('.vote-map .vote-tag')].map(t => t.textContent) };
  await until(() => g.state === 'playing' || (g.match && g.world && g.world.mapId), 'the match', 40000);
  return { ok: true, role, map: g.world && g.world.mapId, steps };
}

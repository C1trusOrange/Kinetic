// Unit test of src/core/Achievements.js against a stand-in game, localStorage and Steam bridge (no browser):
//   node tools/test_achievements.mjs
import { Events } from '../src/core/Events.js';
import { Achievements } from '../src/core/Achievements.js';
import { ACHIEVEMENTS, ARENAS } from '../src/core/AchievementDefs.js';
import { WEAPON_IDS } from '../src/core/constants.js';

let failed = 0;
function check(ok, label, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? '  ' + detail : ''}`);
  if (!ok) failed++;
}

const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};

const vec = (x, y, z) => ({ x, y, z, distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } });

function makeGame({ role = 'offline' } = {}) {
  const player = { id: 1, isLocal: true, isHuman: true, alive: true, onGround: true, isGrappling: false, speed: 0, kills: 0, position: vec(0, 0, 0) };
  const bot = { id: 2, isBot: true, alive: true, kills: 0, position: vec(10, 0, 0) };
  return { events: new Events(), player, bot, entities: [player, bot], time: 0, spectate: false, match: null, net: { role } };
}

function startMatch(g, cfg) {
  g.match = { mapId: 'foundry', mode: 'ffa', difficulty: 'normal', botCount: 3, online: false, over: false, ...cfg };
  g.events.emit('match:start', g.match);
}

function kill(g, opts = {}) {
  g.time += opts.dt ?? 10;
  g.events.emit('death', { victim: opts.victim || g.bot, attacker: opts.attacker || g.player, weapon: opts.weapon || 'rifle', headshot: !!opts.headshot });
}

function endMatch(g, { won = true, kills = 0, deaths = 0, humans = 1 } = {}) {
  const m = g.match;
  m.over = true;
  m.playerWon = won;
  m.results = [{ id: 1, isLocal: true, isHuman: true, kills, deaths }, { id: 2, isBot: true, kills: 0, deaths: kills }];
  for (let i = 1; i < humans; i++) m.results.push({ id: 10 + i, isHuman: true, kills: 0, deaths: 0 });
  g.events.emit('match:end', m);
  g.match = null;
}

console.log('Achievements');

// --- offline match, local backend
{
  const g = makeGame();
  const a = new Achievements(g);
  await a.ready;
  const fired = [];
  g.events.on('achievement', e => fired.push(e.id));
  startMatch(g);
  kill(g, { dt: 1 });                                    // first blood
  kill(g, { dt: 1 });
  kill(g, { dt: 1 });                                    // 3 within 4.2 s: multi kill
  kill(g, { dt: 10 });
  g.bot.position = vec(70, 0, 0);
  kill(g, { dt: 10, headshot: true, weapon: 'sniper' }); // 5th: spree + long shot
  g.player.onGround = false;
  g.player.isGrappling = true;
  kill(g, { dt: 10, weapon: 'sword' });                  // air, grapple, blade
  g.player.speed = 30;
  a.update();
  check(a.backend === 'local', 'no Steam: local backend');
  check(a.stats.kills === 6 && a.stats.headshots === 1 && a.stats.air_kills === 1 && a.stats.blade_kills === 1, 'kill stats',
    JSON.stringify(a.stats));
  const want = ['FIRST_BLOOD', 'MULTI_KILL', 'KILLING_SPREE', 'LONG_SHOT', 'REEL_THEM_IN', 'REDLINE'];
  check(want.every(id => a.unlocked.has(id)) && !a.unlocked.has('UNSTOPPABLE'), 'rule unlocks during the match', [...a.unlocked].join(','));
  check(JSON.stringify(fired) === JSON.stringify(want), "'achievement' event once per unlock, in order", fired.join(','));
  g.events.emit('death', { victim: g.player, attacker: g.bot, weapon: 'rifle' });
  check(a.stats.deaths === 1, 'own death counts');
  endMatch(g, { won: true, kills: 6, deaths: 1 });
  check(a.stats.matches === 1 && a.stats.wins === 1 && a.unlocked.has('WIN_FFA') && !a.unlocked.has('FLAWLESS'), 'win at match end',
    JSON.stringify([a.stats.matches, a.stats.wins]));
  check(a.stats.maps_played_mask === 1 << ARENAS.indexOf('foundry') && a.stats.modes_won_mask === 1, 'arena and mode bits');
  check(a.stats.weapon_kills_mask === ((1 << WEAPON_IDS.indexOf('rifle')) | (1 << WEAPON_IDS.indexOf('sniper')) | (1 << WEAPON_IDS.indexOf('sword'))),
    'weapon bits');

  // the local copy survives a restart
  const b = new Achievements(makeGame());
  await b.ready;
  check(b.stats.kills === 6 && b.unlocked.has('WIN_FFA') && b.unlocked.size === a.unlocked.size, 'local copy reloads', `${b.unlocked.size} unlocked`);
}

// --- flawless, insane, tourist, full arsenal, training map
{
  store.clear();
  const g = makeGame();
  const a = new Achievements(g);
  startMatch(g, { mode: 'ffa', difficulty: 'insane', botCount: 3 });
  for (let i = 0; i < 12; i++) kill(g, { weapon: WEAPON_IDS[i % WEAPON_IDS.length] });
  check(a.unlocked.has('UNSTOPPABLE'), 'unstoppable at 12 without dying');
  kill(g, { weapon: WEAPON_IDS[12] });
  check(a.unlocked.has('FULL_ARSENAL'), 'full arsenal with every weapon');
  endMatch(g, { won: true, kills: 13, deaths: 0 });
  check(a.unlocked.has('FLAWLESS') && a.unlocked.has('INSANE'), 'flawless + insane');
  for (const mapId of ARENAS) { startMatch(g, { mapId }); endMatch(g, { won: false }); }
  check(a.unlocked.has('TOURIST'), 'tourist after every arena');
  const before = a.stats.kills;
  startMatch(g, { mapId: 'sandbox' });
  kill(g);
  endMatch(g, { won: true, kills: 1 });
  check(a.stats.kills === before && a.stats.matches === 1 + ARENAS.length, 'the training map counts for nothing');
  const s = makeGame();
  s.spectate = true;
  const sa = new Achievements(s);
  const spectatorBefore = sa.stats.kills;
  startMatch(s);
  kill(s);
  check(sa.stats.kills === spectatorBefore, 'spectator (dedicated host) counts nothing');
}

// --- online: win, host with 3 others, stat goal
{
  store.clear();
  const g = makeGame({ role: 'host' });
  const a = new Achievements(g);
  startMatch(g, { online: true, mode: 'koth' });
  endMatch(g, { won: true, kills: 3, humans: 4 });
  check(a.unlocked.has('ONLINE_WIN') && a.unlocked.has('WIN_KOTH') && a.unlocked.has('OPEN_HOUSE') && a.stats.online_matches === 1,
    'online host win with 3 others');
  for (let i = 0; i < 24; i++) { startMatch(g, { online: true }); endMatch(g, { won: false, humans: 2 }); }
  check(a.unlocked.has('ONLINE_25') && a.stats.online_matches === 25, 'stat goal (25 online matches)');
}

// --- Steam merge and sends
{
  store.clear();
  // progress made without Steam
  const g0 = makeGame();
  const local = new Achievements(g0);
  startMatch(g0);
  kill(g0, { weapon: 'sword' });
  endMatch(g0, { won: true, kills: 1 });

  const calls = [];
  const steamState = { stats: { kills: 150, headshots: 5, weapon_kills_mask: 1 << WEAPON_IDS.indexOf('rocket') }, ach: { KILLS_100: false, WIN_FFA: false, FIRST_BLOOD: true } };
  globalThis.window = {
    kineticDesktop: {
      steam: {
        status: async () => ({ available: true, appId: 999 }),
        stats: async names => Object.fromEntries(names.map(n => [n, n in steamState.stats ? steamState.stats[n] : null])),
        achievements: async ids => Object.fromEntries(ids.map(id => [id, id in steamState.ach ? steamState.ach[id] : null])),
        progress: async p => {
          calls.push(p);
          const missing = [...p.unlock.filter(id => !(id in steamState.ach)), ...Object.keys(p.stats).filter(n => !(n in steamState.stats))];
          return { unlocked: p.unlock.filter(id => id in steamState.ach), missing };
        },
      },
    },
  };
  const g = makeGame();
  const a = new Achievements(g);
  await a.ready;
  check(a.backend === 'steam', 'Steam backend');
  check(a.stats.kills === 150 && a.stats.blade_kills === 1, 'merge: larger counts win, local-only stats stay', JSON.stringify([a.stats.kills, a.stats.blade_kills]));
  check(a.stats.weapon_kills_mask === ((1 << WEAPON_IDS.indexOf('rocket')) | (1 << WEAPON_IDS.indexOf('sword'))), 'merge: masks are OR-ed');
  const first = calls[0];
  check(!!first && first.unlock.includes('KILLS_100') && first.unlock.includes('WIN_FFA') && !first.unlock.includes('FIRST_BLOOD'),
    'merge: goals reached by the merge and offline unlocks go to Steam', first && first.unlock.join(','));
  check(!!first && first.stats.kills === 150 && !('blade_kills' in first.stats), 'only stats Steam defines are sent', first && JSON.stringify(first.stats));
  calls.length = 0;
  startMatch(g);
  kill(g, { dt: 10 });
  await new Promise(r => setTimeout(r, 0));
  check(calls.length === 0, 'a kill alone sends nothing (stats go at match end)');
  endMatch(g, { won: false, kills: 1 });
  await new Promise(r => setTimeout(r, 0));
  check(calls.length === 1 && calls[0].stats.kills === 151 && calls[0].unlock.length === 0, 'match end sends the stats', JSON.stringify(calls[0]));
  delete globalThis.window;
}

const ids = new Set(ACHIEVEMENTS.map(a => a.id));
check(ids.size === ACHIEVEMENTS.length && ACHIEVEMENTS.every(a => /^[A-Z0-9_]{1,64}$/.test(a.id) && a.name && a.desc), 'definitions: unique, valid API names');

console.log(failed ? `FAILED (${failed})` : 'all passed');
process.exit(failed ? 1 : 0);

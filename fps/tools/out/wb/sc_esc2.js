// Escalation, 2 kills per weapon: every promotion must follow exactly one 'esc:kill' (1 of 2) on that tier by the same
// fighter, with no tier change in between; demotions reset the count.
// python tools/run.py "index.html?autotest=1&map=sandbox&bots=7&mode=escalation&duration=60&scenario=tools/out/wb/sc_esc2.js" --report
const log = [];
export function setup(game, report) {
  const st = new Map();   // entity -> {tier, kills}
  const bad = [];
  let promos = 0, counted = 0;
  const get = e => st.get(e) || { tier: 0, kills: 0 };
  game.events.on('esc:kill', e => {
    counted++;
    const s = get(e.entity);
    if (e.tier !== s.tier || e.kills !== s.kills + 1 || e.need !== 2) bad.push(`kill ${e.entity.name} tier ${e.tier}/${s.tier} kills ${e.kills}/${s.kills}`);
    st.set(e.entity, { tier: e.tier, kills: e.kills });
    log.push(`${game.time.toFixed(1)} ${e.entity.name} kill ${e.kills}/${e.need} t${e.tier}`);
  });
  game.events.on('esc:tier', e => {
    const s = get(e.entity);
    if (e.delta > 0) {
      promos++;
      if (s.kills !== 1 || e.tier !== s.tier + 1) bad.push(`promo ${e.entity.name} to ${e.tier} after ${s.kills} kills on ${s.tier}`);
    }
    st.set(e.entity, { tier: e.tier, kills: 0 });
    log.push(`${game.time.toFixed(1)} ${e.entity.name} tier ${e.delta > 0 ? 'up' : 'down'} -> ${e.tier} (${e.cause})`);
  });
  report.custom = { get promos() { return promos; }, get counted() { return counted; }, bad, log };
}
export function drive() {}
export function finish(game, report) {
  report.custom = { promos: report.custom.promos, counted: report.custom.counted, bad: report.custom.bad.slice(0, 20), log: log.slice(-25),
    tiers: game.entities.map(e => `${e.name}:${e.tier}/${e.tierKills}`) };
}

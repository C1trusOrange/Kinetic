// Runs the default autotest driver and traces the player: position every 0.25 s, plus deaths (with the last trail).
// python tools/run.py "index.html?autotest=1&map=spillway&bots=9&duration=60&scenario=tools/out/wb/sc_trace.js" --report
const trail = [];
let next = 0;

export function setup(game, report) {
  report.custom = { deaths: [], trail };
  game.events.on('death', e => {
    if (e && e.victim === game.player) {
      report.custom.deaths.push({ t: +game.time.toFixed(2), pos: game.player.position.toArray().map(v => +v.toFixed(1)), by: e.attacker ? e.attacker.name : null, weapon: e.weapon || null, last: trail.slice(-16) });
    }
  });
}

export function drive(t, dt, game) {
  game.autotest._drive(t, dt);
  if (t >= next) {
    next = t + 0.25;
    const p = game.player.position;
    trail.push([+t.toFixed(2), +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), game.player.alive ? 1 : 0]);
  }
}

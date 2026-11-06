// visual: rest -> drawing -> full draw (hip) -> release -> ADS full draw
export function setup(game, report) { report.custom = {}; }
export function drive(t, dt, game) {
  const i = game.input;
  const fire = (t > 3 && t < 6.5) || (t > 9 && t < 13);
  i.setVirtual('fire', fire);
  i.setVirtual('ads', t > 8);
  game.player.pitch = 0.02;
}

export function setup(game, report) { report.custom = {}; }
export function drive(t, dt, game) {
  game.player.pitch = 0.0;
  game.input.setVirtual('fire', t > 1 && t < 30);   // hold: swing after swing
}

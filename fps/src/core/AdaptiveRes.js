// Adaptive render resolution: holds a playable frame rate by shrinking the drawing buffer when the GPU cannot keep
// up, and growing it back when it can.
//
// Why. The quality presets pick a resolution from the window size and a megapixel budget (constants.js
// QUALITY_PRESETS, GraphicsQuality.presetPixelRatio), which is a guess made once, from numbers that say nothing about
// how hard the scene actually is. It goes wrong most visibly on the itch.io build: the game runs in a 960x540 embed
// (0.52 MP) and the player hits the fullscreen button, at which point the same frame has to be shaded at the full
// 2.1 MP budget - four times the pixels, with 'high' putting 2x MSAA on top of them - and the frame rate falls off a
// cliff. The budget should be a ceiling the game is allowed to reach, not a target it must hit.
//
// The signal is the frame interval, smoothed (Game._rafIntervalEma, which also clamps single hitches to 100 ms so one
// stall cannot move the scale). What we cannot read from it is headroom: with vsync on, a GPU doing 300 fps of work
// and one doing exactly 60 both report 16.7 ms. So the two directions use different rules:
//
//   down  the smoothed interval is above SLOW_MS (~57 fps). The GPU is behind whatever the display asks for.
//   up    no down step for RAISE_AFTER_MS, and the interval is at least a little under SLOW_MS. A slow ratchet: if
//         the step was too greedy the next down step takes it back, which is the usual dynamic-resolution bargain.
//
// Both directions are rate-limited by COOLDOWN_MS, because every change resizes the renderer's targets and the
// composer's, which is not free and is visible as a hitch if it happens often.
//
// The scale multiplies the preset's pixel ratio, the same place the player's own Render scale setting applies, and
// never leaves [MIN_SCALE, 1]: it can only ever ask for fewer pixels than the preset already allowed.

/** Smoothed frame interval (ms) above which the GPU counts as behind: ~57 fps. */
const SLOW_MS = 17.5;
/** How far under SLOW_MS the interval must sit before the scale may grow again. */
const FAST_MS = SLOW_MS * 0.96;
/** Minimum ms between two changes (each one resizes render targets). */
const COOLDOWN_MS = 1000;
/** Quiet time (ms) with no down step before the scale ratchets back up. */
const RAISE_AFTER_MS = 4000;
/** Multipliers: down fast, up slowly. */
const DOWN = 0.85;
const UP = 1.07;
/** The scale never goes below this (the preset's own floor still applies on top). */
const MIN_SCALE = 0.5;
/** Frames ignored after reset(): a new window size, preset or match compiles shaders and uploads textures. */
const SETTLE_MS = 1500;

export class AdaptiveRes {
  constructor() {
    /** Multiplier on the preset's pixel ratio, 0.5..1. */
    this.scale = 1;
    this._lastChangeMs = 0;
    this._lastDownMs = 0;
    this._settleUntilMs = 0;
    /** Set by update() when the scale changed, for the HUD / graphics info. */
    this.changedAtMs = 0;
  }

  /**
   * Forget what was measured: call after anything that makes the next few frames unrepresentative (a resize, a
   * quality change, a match starting) or that invalidates the scale itself.
   * @param {number} nowMs performance.now()
   * @param {boolean} [toFull=false] also return to full resolution (a new preset deserves a fresh try at it)
   */
  reset(nowMs, toFull = false) {
    if (toFull) this.scale = 1;
    this._settleUntilMs = nowMs + SETTLE_MS;
    this._lastChangeMs = nowMs;
    this._lastDownMs = nowMs;
  }

  /**
   * One frame of evidence.
   * @param {number} frameMs smoothed frame interval (Game._rafIntervalEma)
   * @param {number} nowMs performance.now()
   * @returns {boolean} true when `scale` changed and the renderer has to be resized
   */
  update(frameMs, nowMs) {
    if (!(frameMs > 0) || nowMs < this._settleUntilMs) return false;
    if (nowMs - this._lastChangeMs < COOLDOWN_MS) return false;

    let next = this.scale;
    if (frameMs > SLOW_MS) {
      next = Math.max(MIN_SCALE, this.scale * DOWN);
      this._lastDownMs = nowMs;
    } else if (frameMs < FAST_MS && nowMs - this._lastDownMs > RAISE_AFTER_MS && this.scale < 1) {
      next = Math.min(1, this.scale * UP);
    }
    // a step smaller than this is not worth a render-target resize
    if (Math.abs(next - this.scale) < 0.01) return false;
    this.scale = next;
    this._lastChangeMs = nowMs;
    this.changedAtMs = nowMs;
    return true;
  }
}

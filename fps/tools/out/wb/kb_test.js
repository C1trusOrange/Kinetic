// Controls screen key rebinding test (driven from tools/run.py --wait). Results in window.__KB__.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const key = code => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
const keyUp = code => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
const slot = (a, i) => document.querySelector(`[data-bind="${a}"][data-slot="${i}"]`);

export async function run() {
  const g = window.__GAME__;
  const out = { ok: true, fails: [], steps: [] };
  const check = (name, cond, info) => { out.steps.push(name); if (!cond) { out.ok = false; out.fails.push(name + (info !== undefined ? ' :: ' + JSON.stringify(info) : '')); } };
  try {
    document.querySelector('.s-main [data-act="controls"]').click();
    await sleep(100);
    check('controls open', g.menu.screen === 'controls');
    check('rows rendered', document.querySelectorAll('.ctl-keys .kb').length >= 2 * 24, document.querySelectorAll('.ctl-keys .kb').length);
    // plain rebind
    slot('reload', 0).click();
    await sleep(30);
    check('waiting', slot('reload', 0).classList.contains('wait'));
    key('KeyT'); keyUp('KeyT');
    await sleep(30);
    check('reload -> T', g.input.bindings.reload[0] === 'KeyT', g.input.bindings.reload);
    check('saved override', JSON.stringify(g.settings.get('keyBindings').reload) === '["KeyT"]', g.settings.get('keyBindings'));
    // conflict: E moves from grapple to jump (slot 2)
    slot('jump', 1).click();
    await sleep(30);
    key('KeyE'); keyUp('KeyE');
    await sleep(30);
    check('jump has Space + E', JSON.stringify(g.input.bindings.jump) === '["Space","KeyE"]', g.input.bindings.jump);
    check('grapple lost E', JSON.stringify(g.input.bindings.grapple) === '["Mouse4"]', g.input.bindings.grapple);
    // Esc cancels
    slot('fire', 0).click();
    await sleep(30);
    key('Escape'); keyUp('Escape');
    await sleep(30);
    check('esc cancels', g.input.bindings.fire[0] === 'Mouse0' && !g.menu._binding && g.menu.screen === 'controls', { fire: g.input.bindings.fire, screen: g.menu.screen });
    // web: Ctrl is refused
    slot('crouch', 1).click();
    await sleep(30);
    key('ControlLeft'); keyUp('ControlLeft');
    await sleep(30);
    check('ctrl refused on web', JSON.stringify(g.input.bindings.crouch) === '["KeyC"]', g.input.bindings.crouch);
    check('ctrl note', /desktop app/i.test(document.querySelector('[data-r="ctlnote"]').textContent));
    // mouse button
    slot('melee', 1).click();
    await sleep(200);
    window.dispatchEvent(new MouseEvent('mousedown', { button: 3, bubbles: true }));
    window.dispatchEvent(new MouseEvent('mouseup', { button: 3, bubbles: true }));
    await sleep(30);
    check('melee V + mouse4', JSON.stringify(g.input.bindings.melee) === '["KeyV","Mouse3"]', g.input.bindings.melee);
    // backspace clears
    slot('scoreboard', 0).click();
    await sleep(30);
    key('Backspace'); keyUp('Backspace');
    await sleep(30);
    check('scoreboard cleared', g.input.bindings.scoreboard.length === 0, g.input.bindings.scoreboard);
    // survives a reload of the settings
    const saved = JSON.parse(localStorage.getItem('kinetic.settings.v1')).keyBindings;
    check('persisted', saved && JSON.stringify(saved.reload) === '["KeyT"]' && Array.isArray(saved.scoreboard) && saved.scoreboard.length === 0, saved);
    // HUD hint follows the grapple key
    check('hud grapple label', document.querySelector('[data-r="kgrap"]').textContent === 'MOUSE 5', document.querySelector('[data-r="kgrap"]').textContent);
    // reset
    document.querySelector('[data-act="reset-keys"]').click();
    await sleep(30);
    check('reset', JSON.stringify(g.settings.get('keyBindings')) === '{}' && g.input.bindings.reload[0] === 'KeyR' && g.input.bindings.grapple[0] === 'KeyE');
    // leave a modified state + a waiting slot for the screenshot
    slot('reload', 0).click(); await sleep(30); key('KeyT'); keyUp('KeyT'); await sleep(30);
    slot('jump', 1).click(); await sleep(30); key('KeyE'); keyUp('KeyE'); await sleep(30);
    slot('fire', 1).click();
    await sleep(60);
  } catch (e) {
    out.ok = false;
    out.fails.push('threw ' + (e && e.stack));
  }
  window.__KB__ = out;
  window.__KB_DONE__ = true;
}

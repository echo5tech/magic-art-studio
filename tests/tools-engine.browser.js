/* Tool, sound and zoom regression checks for a DISPOSABLE localhost session.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
        npx agent-browser eval --stdin < tests/tools-engine.browser.js
   Studio mode only: Little Artist mode has no eyedropper and no pinch zoom. Works at any
   viewport size, with or without reduced motion. Puts back the brush, tool, shape, mirror,
   zoom and mute settings, but clears the paper and adds to the recent colors. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const until = async (ready, problem, ms = 3000) => {
    const deadline = performance.now() + ms;
    while (!ready()) {
      if (performance.now() > deadline) throw new Error('Timed out: ' + problem);
      await wait(5);
    }
  };
  const $ = (selector) => document.querySelector(selector);
  const click = (selector) => {
    const el = $(selector);
    if (!el) throw new Error('Missing control: ' + selector);
    el.click();
  };
  await until(() => window.CanvasManager?.getCanvas(), 'the drawing app did not initialize', 5000);
  if (!document.body.classList.contains('mode-studio')) throw new Error('Open the app with ?mode=studio to run these checks.');
  const cm = window.CanvasManager;
  const audio = window.AudioManager;
  const zoom = window.Zoom;
  const undoCount = () => cm.getHistoryStats().undoCount;

  // ── Pixels and pointers ──────────────────────────────────
  // One Uint32 per device pixel of the only layer.
  const pixels = () => {
    const { ctx, canvas } = cm.getActiveLayer();
    return new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  };
  const same = (a, b) => a.length === b.length && a.every((pixel, i) => pixel === b[i]);
  // Positions are fractions of the paper. Without one the event is at the window's
  // corner, which is where browsers put a pointercancel.
  const pointer = (type, at) => {
    const canvas = cm.getCanvas();
    const r = canvas.getBoundingClientRect();
    const over = type === 'pointerup' || type === 'pointercancel';
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch',
      pressure: over ? 0 : .7, button: 0, buttons: over ? 0 : 1,
      clientX: at ? r.left + r.width * at[0] : 0, clientY: at ? r.top + r.height * at[1] : 0
    });
    // Cancelling only drops young strokes, and reading pixels here takes a while
    Object.defineProperty(event, 'timeStamp', { value: 1000 });
    canvas.dispatchEvent(event);
  };
  const setColor = (color) => {
    $('#colorPicker').value = color;
    $('#colorPicker').dispatchEvent(new Event('input', { bubbles: true }));
  };
  const rootStyle = document.documentElement.style;
  const brushIs = (color) => [$('#colorPicker').value, rootStyle.getPropertyValue('--brush-color').trim()]
    .every(value => value.toLowerCase() === color);
  const activeTool = () => $('.tool-btn[data-tool].active')?.dataset.tool;
  const fresh = () => {
    cm.setSymmetry('off');
    cm.clearCanvas();
  };

  // ── Spies ────────────────────────────────────────────────
  // spy(owner, name, real => replacement) returns the function that undoes it.
  const spies = new Set();
  const spy = (owner, name, replace) => {
    const original = Object.getOwnPropertyDescriptor(owner, name);
    const restore = () => {
      if (original) Object.defineProperty(owner, name, original);
      else delete owner[name];
      spies.delete(restore);
    };
    const value = replace(owner[name]);
    Object.defineProperty(owner, name, { value, configurable: true, writable: true });
    spies.add(restore);
    return restore;
  };

  // ── What to put back ─────────────────────────────────────
  const MUTE_KEYS = ['magicart_sfx_muted', 'magicart_bgm_muted', 'magicart_master_muted'];
  const storedMutes = MUTE_KEYS.map(key => localStorage.getItem(key));
  audio.init(); // as the first tap would: this is what loads the stored mute settings
  const mutes = () => [audio.getSfxMuted(), audio.getBgmMuted(), audio.getMasterMuted()];
  const before = {
    mutes: mutes(),
    color: $('#colorPicker').value,
    brush: rootStyle.getPropertyValue('--brush-color'),
    tool: activeTool(),
    shape: $('.shape-btn[data-shape].active')?.dataset.shape,
    symmetry: cm.getSymmetry()
  };
  const putBack = [
    () => [...spies].forEach(restore => restore()),
    () => pointer('pointercancel'),
    () => {
      if (audio.getSfxMuted() !== before.mutes[0]) audio.toggleSfx();
      if (audio.getBgmMuted() !== before.mutes[1]) audio.toggleBgm();
      if (audio.getMasterMuted() !== before.mutes[2]) audio.toggleMute();
    },
    () => MUTE_KEYS.forEach((key, n) => {
      if (storedMutes[n] === null) localStorage.removeItem(key);
      else localStorage.setItem(key, storedMutes[n]);
    }),
    () => { touch('touchend', []); zoom.resetZoom(); },
    () => before.shape && click(`.shape-btn[data-shape="${before.shape}"]`),
    () => {
      setColor(before.color);
      if (before.brush) rootStyle.setProperty('--brush-color', before.brush);
      else rootStyle.removeProperty('--brush-color');
    },
    () => before.tool && click('#tool-' + before.tool),
    () => cm.clearCanvas(),
    () => cm.setSymmetry(before.symmetry.mode, before.symmetry.segments)
  ];

  // ── Two fingers ──────────────────────────────────────────
  // zoom.js reads only `touches`, so a plain event works where TouchEvent is missing.
  const container = $('#canvasContainer');
  const touch = (type, touches) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: touches });
    cm.getCanvas().dispatchEvent(event);
  };
  // Two fingers `gap` px apart, a little off centre so that zooming also pans.
  const fingers = (gap) => {
    const r = $('#canvasArea').getBoundingClientRect();
    const x = r.left + r.width / 2 + 20, y = r.top + r.height / 2 + 10;
    return [-gap / 2, gap / 2].map(dx => ({ target: cm.getCanvas(), clientX: x + dx, clientY: y }));
  };
  const view = () => `${container.style.transform} at ${zoom.getZoom()}`;
  const near = (a, b) => Math.abs(a - b) < .001;

  if ($('#confirmDialog').classList.contains('visible')) click('#confirmCancel');
  document.querySelectorAll('.modal-overlay.visible .modal__close').forEach(button => button.click());
  await wait(300); // initial layout resize

  let failure = null;
  try {
    // ── Eyedropper ──
    fresh();
    const W = cm.getWidth(), H = cm.getHeight();
    for (const [color, ...rect] of [
      ['#3d405b', 0, 0, 8, 8],                      // where a pointercancel seems to be
      ['#e07a5f', W * .2, H * .2, W * .2, H * .2],
      ['#81b29a', W * .6, H * .2, W * .2, H * .2]
    ]) {
      cm.getCtx().fillStyle = color;
      cm.getCtx().fillRect(...rect);
    }
    cm.saveState();
    cm.composite();
    setColor('#123456');
    click('#tool-marker');
    click('#tool-eyedropper');
    const recent = $('#colorHistoryRow').innerHTML;
    pointer('pointerdown', [.3, .3]);
    const firstPreview = brushIs('#e07a5f');
    pointer('pointermove', [.7, .3]);
    assert(firstPreview && brushIs('#81b29a'), 'Dragging the eyedropper previews the color under it');
    pointer('pointercancel');
    assert(brushIs('#123456'), 'A cancelled eyedropper drag gives the previous brush color back');
    assert(activeTool() === 'eyedropper', 'A cancelled eyedropper drag does not switch tools');
    assert($('#colorHistoryRow').innerHTML === recent, 'A cancelled eyedropper drag leaves the recent colors alone');
    pointer('pointerdown', [.3, .3]);
    pointer('pointermove', [.7, .3]);
    pointer('pointerup', [.7, .3]);
    assert(brushIs('#81b29a') && $('#colorHistoryRow').innerHTML !== recent, 'A finished eyedropper pick keeps the color');
    assert(activeTool() === 'marker', 'A finished eyedropper pick returns to the previous tool');

    // ── Shape ──
    fresh();
    setColor('#123456');
    click('#tool-shape');
    click('.shape-btn[data-shape="square"]');
    let blank = pixels();
    pointer('pointerdown', [.2, .2]);
    pointer('pointermove', [.4, .4]);
    pointer('pointermove', [.6, .5]);
    assert(!same(pixels(), blank), 'Dragging a shape previews it on the paper');
    pointer('pointercancel');
    assert(same(pixels(), blank) && !cm.canUndo(), 'A cancelled shape leaves blank paper and nothing to undo');
    pointer('pointermove', [.7, .7]);
    pointer('pointerup', [.7, .7]);
    assert(same(pixels(), blank) && !cm.canUndo(), 'Stray pointer events after the cancel draw nothing');
    pointer('pointerdown', [.3, .3]);
    pointer('pointermove', [.5, .5]);
    pointer('pointerup', [.5, .5]);
    assert(!same(pixels(), blank) && undoCount() === 1, 'The next shape draws and adds exactly one undo step');
    cm.undo();
    assert(same(pixels(), blank), 'Undoing that shape restores blank paper');

    // ── Spray ──
    fresh();
    setColor('#123456');
    click('#tool-spray');
    blank = pixels();
    const started = [], cleared = [];
    const stopWatchingStarts = spy(window, 'setInterval', real => (...args) => {
      const id = real.apply(window, args);
      started.push(id);
      return id;
    });
    pointer('pointerdown', [.5, .5]);
    stopWatchingStarts();
    const burst = pixels();
    await until(() => !same(pixels(), burst), 'a held spray can should keep spraying');
    assert(!same(burst, blank) && started.length === 1, 'A held spray can keeps spraying from one timer');
    const stopWatchingClears = spy(window, 'clearInterval', real => (id) => {
      cleared.push(id);
      real.call(window, id);
    });
    pointer('pointercancel');
    stopWatchingClears();
    const afterCancel = pixels();
    assert(cleared.includes(started[0]), 'Cancelling the spray stops its timer');
    await wait(80); // five spray intervals
    assert(same(afterCancel, blank) && same(pixels(), blank) && !cm.canUndo(), 'A cancelled spray leaves blank paper, and it stays blank');

    // ── Fill ──
    fresh();
    click('#tool-fill');
    const toolCtx = cm.getCtx();
    let writes = 0;
    const stopWatchingWrites = spy(CanvasRenderingContext2D.prototype, 'putImageData', real => function (...args) {
      if (this === toolCtx) writes++;
      return real.apply(this, args);
    });
    // [undo steps added, pixel writes]
    const fill = (color) => {
      const steps = undoCount();
      writes = 0;
      setColor(color);
      pointer('pointerdown', [.5, .5]);
      pointer('pointerup', [.5, .5]);
      return [undoCount() - steps, writes];
    };
    blank = pixels();
    const white = fill('#ffffff');
    assert(white[0] === 0 && same(pixels(), blank), 'Filling white paper with white adds no undo step');
    assert(white[1] === 0, 'Filling white paper with white writes no pixels');
    const orange = fill('#e07a5f');
    assert(orange[0] === 1 && orange[1] > 0 && !same(pixels(), blank), 'Filling with a new color paints and adds exactly one undo step');
    const again = fill('#e07a5f');
    assert(again[0] === 0 && again[1] === 0, 'Filling with the same color again adds no undo step and writes no pixels');
    stopWatchingWrites();

    // ── Sound ──
    assert(typeof audio.setBgmMuted === 'function', 'Music can be muted explicitly');
    const Context = window.AudioContext || window.webkitAudioContext;
    let gains = [];
    const stopWatchingGains = spy((window.BaseAudioContext || Context).prototype, 'createGain', real => function () {
      gains.push(this);
      return real.call(this);
    });
    const gainsFrom = (run) => { gains = []; run(); return gains.length; };
    if (audio.getMasterMuted()) audio.toggleMute();
    audio.setBgmMuted(true);
    assert(gainsFrom(() => audio.setBgmMuted(false)) > 0, 'Unmuting the music starts it');
    assert(gainsFrom(() => audio.setBgmMuted(false)) === 0 && !audio.getBgmMuted(), 'Unmuting it again does not start it twice');
    const muteTwice = () => [true, true].every(muted => audio.setBgmMuted(muted) === true && audio.getBgmMuted());
    const unmuteTwice = () => [false, false].every(muted => audio.setBgmMuted(muted) === false && !audio.getBgmMuted());
    assert(muteTwice() && localStorage.getItem('magicart_bgm_muted') === 'true' &&
      unmuteTwice() && localStorage.getItem('magicart_bgm_muted') === 'false', 'Muting the music is repeatable, reported and remembered');
    audio.setBgmMuted(true);
    assert(gainsFrom(() => { audio.toggleMute(); audio.toggleMute(); }) === 0, 'Turning all sound off and on does not start muted music');
    audio.toggleMute();
    assert(gainsFrom(() => audio.setBgmMuted(false)) === 0, 'Unmuting the music starts nothing while all sound is off');
    audio.toggleMute();

    // A second copy of the module shows what the next visit does with stored settings.
    const source = await (await fetch('js/audio.js')).text();
    const gainsAtStart = (muted) => gainsFrom(() => {
      localStorage.setItem('magicart_master_muted', 'false');
      localStorage.setItem('magicart_bgm_muted', String(muted));
      const page = { AudioContext: Context };
      new Function('window', source)(page);
      page.AudioManager.init();
      page.AudioManager.stopBackgroundMusic();
      gains[0]?.close();
    });
    assert(gainsAtStart(false) > 1, 'Music starts with the app when it is not muted');
    assert(gainsAtStart(true) === 1, 'Muted music creates nothing beyond the master volume when the app starts');
    stopWatchingGains();

    const unblockStorage = spy(Storage.prototype, 'setItem', () => () => { throw new DOMException('Storage is blocked', 'QuotaExceededError'); });
    const flips = (toggle, read) => {
      const was = read();
      return toggle() === !was && read() === !was && toggle() === was && read() === was;
    };
    let survived = false, problem = '';
    try {
      survived = muteTwice() && unmuteTwice() && flips(audio.toggleBgm, audio.getBgmMuted) &&
        flips(audio.toggleMute, audio.getMasterMuted) && flips(audio.toggleSfx, audio.getSfxMuted);
    } catch (error) { problem = ` (${error.message})`; }
    unblockStorage();
    assert(survived, 'Every mute control still works when storage is blocked' + problem);

    // ── Pinch zoom ──
    zoom.resetZoom();
    await until(() => !container.classList.contains('zoom-animated'), 'resetting the zoom should finish');
    const atRest = view();
    touch('touchstart', fingers(80));
    touch('touchmove', fingers(120));
    assert(near(zoom.getZoom(), 1.5) && view() !== atRest, 'Pinching zooms the paper');
    touch('touchcancel', []);
    const cancelled = view();
    touch('touchmove', fingers(200));
    assert(view() === cancelled, 'Fingers moving after a cancelled pinch do not zoom or pan');

    zoom.setZoom(1);
    touch('touchstart', fingers(0));
    const finite = () => Number.isFinite(zoom.getZoom()) && !/NaN|Infinity/.test(container.style.transform + $('#zoomLevel').textContent);
    // Still together, then apart: the first is 0/0 and the second is n/0.
    const stayedFinite = [0, 60, 120].every(gap => { touch('touchmove', fingers(gap)); return finite(); });
    touch('touchend', []);
    assert(stayedFinite && finite(), 'A pinch that starts with both fingers on one point keeps the zoom finite');
    zoom.setZoom(1);
    touch('touchstart', fingers(80));
    const pinchStart = view();
    touch('touchmove', fingers(160));
    touch('touchend', []);
    assert(near(zoom.getZoom(), 2) && view() !== pinchStart && near(new DOMMatrix(container.style.transform).a, new DOMMatrix(pinchStart.split(' at ')[0]).a * 2),
      'A normal pinch still works after that');

    // ── Zoom buttons ──
    const easing = () => container.classList.contains('zoom-animated');
    const shown = () => new DOMMatrix(getComputedStyle(container).transform).a;
    const target = () => new DOMMatrix(container.style.transform).a;
    zoom.resetZoom();
    await until(() => !easing(), 'resetting the zoom should finish');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const press of ['Zooming in', 'Zooming in again']) {
        const from = zoom.getZoom();
        click('#zoomIn');
        assert(!easing() && zoom.getZoom() > from, `${press} does not animate with reduced motion`);
      }
    } else {
      click('#zoomIn');
      const eased = easing();
      await until(() => !easing(), 'the zoom animation should end');
      assert(eased && near(shown(), target()), 'Zooming in animates, then cleans up');
      const from = shown();
      click('#zoomIn');
      await until(() => shown() > from + .001 && shown() < target() - .001, 'the zoom should be caught mid-flight');
      click('#zoomIn');
      const pressed = performance.now();
      const duration = parseFloat(getComputedStyle(container).transitionDuration) * 1000;
      await until(() => !easing(), 'the second zoom animation should end');
      const lasted = performance.now() - pressed;
      assert(duration > 0 && lasted >= duration * .8, 'Zooming in again mid-flight keeps animating to the end');
      assert(near(shown(), target()) && near(zoom.getZoom(), 1.75), 'The second zoom ends at the right size and cleans up');
    }
  } catch (error) {
    failure = error;
  } finally {
    // One step failing must not skip the rest or hide the original error.
    for (const step of putBack) {
      try { step(); } catch (error) { failure = failure || error; }
    }
  }
  if (failure) throw failure;
  return { passed: results.length, checks: results };
})();

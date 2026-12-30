/* Drawing safety and screen fit: nothing drawn is lost to a missed save, a reload, a fold or
   a second finger. MULTI-PHASE: while a run returns { next: 'reload' }, reload the same tab and
   run the file again. Needs fresh storage and the CI harness (tests/ci/browser.mjs), which gives
   the page two helpers and draws one early stroke when sessionStorage asks for it:
     testViewport(width, height)   resizes the real viewport
     testTouch(type, points)       sends real touches: [{ x, y, id }], type as in CDP
   Run: cd tests/ci && node build.mjs && node browser.mjs desk-safety
   ?mode=kids covers autosave timing, folding and touches; ?mode=studio covers recovery,
   interrupted tools, zoom and popups. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  if (!window.testViewport || !window.testTouch) throw new Error('Run through tests/ci/browser.mjs.');
  const KEY = 'magicart-test:desk-safety';
  const EARLY = 'magicart-test:draw-early';
  const OUTER = [466, 678], INNER = [669, 951];
  const checks = [];
  const assert = (condition, message, detail) => {
    if (!condition) throw new Error(detail === undefined ? message : `${message} (got ${JSON.stringify(detail)})`);
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const click = selector => {
    const control = $(selector);
    if (!control || control.disabled) throw new Error('Missing or disabled control: ' + selector);
    control.click();
  };
  const visible = selector => $(selector).classList.contains('visible');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frames = async n => { while (n--) await new Promise(resolve => requestAnimationFrame(resolve)); };
  const waitFor = async (probe, message, timeout = 6000) => {
    const deadline = performance.now() + timeout;
    for (;;) {
      const value = await probe();
      if (value) return value;
      if (performance.now() > deadline) throw new Error('Timed out: ' + message);
      await wait(30);
    }
  };

  await waitFor(() => window.CanvasManager?.getCanvas(), 'app initialization');
  await waitFor(() => Gallery.getAll().then(() => true, () => false), 'gallery storage');
  const cm = window.CanvasManager;
  // A tap in the tray also adds the sticker: take that one away again. On small
  // screens the tray stays open beside the paper until Done.
  const pickSticker = (button = '#stickerGrid .sticker-item') => {
    (typeof button === 'string' ? document.querySelector(button) : button).click();
    window.CanvasManager.undo();
    if (document.body.classList.contains('sticker-tray')) document.getElementById('trayDone').click();
  };
  const canvas = cm.getCanvas();
  const kids = document.body.classList.contains('mode-kids');

  // ── Pixels ───────────────────────────────────────────────
  const picture = () => cm.exportDataURL();
  const undoCount = () => cm.getHistoryStats().undoCount;
  // Bounds of everything that is not white, as fractions of the paper
  const inkBounds = () => {
    const { ctx, canvas: layer } = cm.getActiveLayer();
    const { width, height } = layer;
    const data = new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer);
    let left = width, right = -1, top = height, bottom = -1;
    data.forEach((pixel, i) => {
      if (pixel === 0xffffffff || pixel >>> 24 === 0) return;
      const x = i % width, y = Math.floor(i / width);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    });
    return right < 0 ? null : { left: left / width, right: right / width, top: top / height, bottom: bottom / height };
  };
  const fresh = () => {
    cm.setSymmetry('off');
    cm.clearCanvas();
  };

  // ── Pointers ─────────────────────────────────────────────
  // The app judges a stroke's age by event time, so tests set that clock themselves.
  // `at` is a fraction of the paper; without one the event is at the window's corner,
  // where browsers put a pointercancel.
  let clock = 1000;
  const pointer = (type, at, { id = 71, kind = 'touch', view } = {}) => {
    const r = view || canvas.getBoundingClientRect();
    const over = type === 'pointerup' || type === 'pointercancel';
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: kind,
      pressure: over ? 0 : .7, button: type === 'pointermove' ? -1 : 0, buttons: over ? 0 : 1,
      clientX: at ? r.left + r.width * at[0] : 0, clientY: at ? r.top + r.height * at[1] : 0
    });
    Object.defineProperty(event, 'timeStamp', { value: clock });
    canvas.dispatchEvent(event);
  };
  const LINE = [[.2, .3], [.25, .35], [.3, .35], [.35, .4], [.4, .4]];
  const begin = (options, points = LINE) => {
    pointer('pointerdown', points[0], options);
    points.slice(1).forEach(at => pointer('pointermove', at, options));
  };
  const stroke = (points = LINE, options) => {
    begin(options, points);
    pointer('pointerup', points[points.length - 1], options);
  };
  // Brushes scatter with Math.random; the same seed gives the same ink
  const seeded = async run => {
    const real = Math.random;
    let seed = 7;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    try { return await run(); } finally { Math.random = real; }
  };

  // ── The view ─────────────────────────────────────────────
  const scale = () => canvas.getBoundingClientRect().width / cm.getWidth();
  const resizeTo = async ([width, height]) => {
    await window.testViewport(width, height);
    await waitFor(() => innerWidth === width && innerHeight === height, `viewport ${width}x${height}`);
    await frames(3);
  };
  const hide = () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
  };
  const savedPicture = async () => (await Gallery.getAutosave())?.fullImage;

  const stored = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  const finish = next => {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
    return { passed: checks.length, checks, ...(next ? { next: 'reload' } : {}) };
  };
  if (!stored) {
    await wait(400);   // initial layout
    if (cm.isDirty() || visible('#confirmDialog') || await Gallery.getAutosave() || (await Gallery.getAll()).length) {
      throw new Error('Start with blank paper and fresh browser storage.');
    }
  }

  // ═════════════════════════════════════════════════════════
  // Little Artists: autosave timing, folding, touches
  // ═════════════════════════════════════════════════════════
  if (kids) {
    // ── A child who never pauses ──
    const snapshots = [];
    const realSnapshot = cm.snapshotProject;
    cm.snapshotProject = (...args) => {
      snapshots.push({ at: performance.now(), drawing: cm.isStrokeActive() });
      return realSnapshot(...args);
    };
    try {
      const start = performance.now();
      const elapsed = () => performance.now() - start;
      let savedAfter = 0, y = .1;
      while (elapsed() < 12000) {
        begin({}, [[.1, y], [.5, y]]);
        // One stroke spans the moment the save falls due: it has to wait
        const hold = elapsed() > 4500 && elapsed() < 6500 ? 2000 : 60;
        for (const until = elapsed() + hold; elapsed() < until;) {
          await wait(50);
          pointer('pointermove', [.5 + .3 * Math.random(), y]);
        }
        pointer('pointerup', [.6, y]);
        y += .04;
        for (const until = elapsed() + 1000; elapsed() < until; await wait(50)) {
          if (!savedAfter && await savedPicture()) savedAfter = elapsed();
        }
      }
      assert(savedAfter > 0 && savedAfter <= 8000, 'Strokes with 1 s gaps are autosaved within 8 s of the first one', Math.round(savedAfter));
      assert(snapshots.length >= 1 && snapshots.every(s => !s.drawing), 'Autosave never encodes the picture in the middle of a stroke');
      assert(snapshots.length <= 3, 'A busy child does not trigger a save after every stroke', snapshots.length);
    } finally {
      cm.snapshotProject = realSnapshot;
    }
    const newest = picture();
    await waitFor(async () => await savedPicture() === newest, 'the last strokes to be saved too');
    assert(true, 'A pause saves everything drawn so far');

    // ── Unfolding ──
    fresh();
    await wait(300);
    stroke();
    const drawn = picture();
    assert(Math.abs(scale() - 1) < .001, 'Fresh paper on the outer screen is shown at its own size', scale());
    await resizeTo(INNER);
    assert(scale() > 1.3 && scale() <= 2, 'Unfolding enlarges the picture to fit', scale());
    assert(picture() === drawn, 'Unfolding leaves the exported picture identical');
    await resizeTo([1366, 1024]);
    assert(scale() <= 2.001, 'A picture is never enlarged past 2x', scale());
    const area = $('#canvasArea');
    await resizeTo(INNER);
    const unfolded = scale();
    area.style.bottom = '500px';
    await frames(2);
    assert(scale() < unfolded - .1, 'The picture follows its space in the next frame, not after a delay', [unfolded, scale()]);
    area.style.bottom = '';
    await frames(2);
    assert(Math.abs(scale() - unfolded) < .001, 'and back again');

    // ── Many folds ──
    await resizeTo(OUTER);
    click('#family-make');
    pickSticker();
    stroke([[.7, .7]]);
    click('#dock-crayon');
    stroke([[.2, .6], [.6, .65]]);
    const busy = picture();
    const stickers = JSON.stringify(cm.snapshotProject().stickers);
    const steps = undoCount();
    for (const size of [INNER, [951, 669], [678, 466], [475, 669], OUTER]) {
      await resizeTo(size);
      if (picture() !== busy) throw new Error('Pixels changed at ' + size);
    }
    assert(picture() === busy && JSON.stringify(cm.snapshotProject().stickers) === stickers && undoCount() === steps,
      'Five size changes keep every pixel, sticker and undo step');
    while (cm.canUndo()) cm.undo();
    while (cm.canRedo()) cm.redo();
    assert(picture() === busy, 'Undo and redo still work all the way after folding');

    // ── Folding with a finger down ──
    click('#tool-paintbrush');
    fresh();
    await wait(300);
    stroke();
    const lifted = picture();
    fresh();
    const view = canvas.getBoundingClientRect();
    begin();
    await resizeTo(INNER);
    assert(!cm.isStrokeActive() && undoCount() === 1, 'Folding ends the stroke in progress and keeps it');
    pointer('pointermove', LINE[4], { view });   // the finger never moved, the paper did
    pointer('pointermove', [.9, .9], { view });
    pointer('pointerup', [.9, .9], { view });
    assert(picture() === lifted && undoCount() === 1, 'Folding adds no ink after the last true point');
    // An event can arrive after the paper moved and before the app has refitted it
    await resizeTo(OUTER);
    fresh();
    await wait(300);
    begin();
    area.style.transform = 'translate(60px, 40px)';
    pointer('pointermove', LINE[4], { view });
    pointer('pointerup', LINE[4], { view });
    area.style.transform = '';
    assert(picture() === lifted && undoCount() === 1, 'A move measured against paper that shifted draws nothing');

    // ── Touches ──
    fresh();
    begin();
    clock += 500;
    pointer('pointerdown', [.8, .8], { id: 72 });
    pointer('pointermove', [.9, .5], { id: 72 });
    pointer('pointerup', [.9, .5], { id: 72 });
    assert(cm.isStrokeActive(), 'A second touch does not cancel the stroke');
    pointer('pointerup', LINE[4]);
    assert(picture() === lifted && undoCount() === 1, 'A second touch does not join the stroke');

    fresh();
    begin({ kind: 'pen', id: 80 });
    pointer('pointerdown', [.8, .8], { id: 72 });
    pointer('pointermove', [.9, .5], { id: 72 });
    pointer('pointercancel', null, { id: 72 });
    pointer('pointerup', LINE[4], { kind: 'pen', id: 80 });
    assert(picture() === lifted && undoCount() === 1, 'A pen stroke ignores a resting hand');

    fresh();
    begin({ id: 72 }, [[.8, .8], [.7, .8], [.6, .9]]);
    clock += 900;
    begin({ kind: 'pen', id: 80 });
    pointer('pointermove', [.9, .9], { id: 72 });
    pointer('pointerup', [.9, .9], { id: 72 });
    pointer('pointerup', LINE[4], { kind: 'pen', id: 80 });
    assert(picture() === lifted && undoCount() === 1, 'A pen landing during a touch stroke replaces it');

    // Real touches, for the browser's own order of pointer and touch events
    fresh();
    const r = canvas.getBoundingClientRect();
    const spot = (x, y, id) => ({ x: r.left + r.width * x, y: r.top + r.height * y, id });
    await window.testTouch('touchStart', [spot(.2, .3, 0)]);
    for (let i = 1; i <= 6; i++) await window.testTouch('touchMove', [spot(.2 + i * .03, .3, 0)]);
    await window.testTouch('touchStart', [spot(.38, .3, 0), spot(.8, .8, 1)]);
    for (let i = 1; i <= 6; i++) await window.testTouch('touchMove', [spot(.38 + i * .03, .3, 0), spot(.8, .8 - i * .03, 1)]);
    await window.testTouch('touchEnd', []);
    await waitFor(() => !cm.isStrokeActive(), 'real touches to lift');
    const ink = inkBounds();
    assert(undoCount() === 1 && ink && ink.right > .5 && ink.right < .65 && ink.bottom < .4,
      'With real touches the first finger keeps drawing and the second adds nothing', ink);
    await window.testTouch('touchStart', [spot(.4, .6, 0)]);
    await window.testTouch('touchStart', [spot(.4, .6, 0), spot(.6, .6, 1)]);
    await window.testTouch('touchEnd', []);
    await waitFor(() => !cm.canUndo(), 'two-finger undo');
    assert(!inkBounds() && cm.getHistoryStats().redoCount === 1, 'A two-finger tap still undoes the last stroke and leaves no dot');

    // ── Three fingers rolled across the paper: the first lifts before the last lands ──
    /** Leaves the second and third finger down. The app gives the third 120 ms to land. A busy
        computer can miss that, and only then is it tried again. */
    const rollThree = async (prepare) => {
      for (let attempt = 1; ; attempt++) {
        fresh();
        $('#paperInvitation').hidden = true;
        prepare();
        const start = performance.now();
        await window.testTouch('touchStart', [spot(.3, .6, 0)]);
        await window.testTouch('touchStart', [spot(.3, .6, 0), spot(.5, .6, 1)]);
        await window.testTouch('touchEnd', [spot(.3, .6, 0)]);   // lifts this one only
        await window.testTouch('touchStart', [spot(.5, .6, 1), spot(.7, .6, 2)]);
        if (!cm.canUndo() || performance.now() - start < 120 || attempt === 20) return;
        await window.testTouch('touchEnd', []);
        await wait(400);
      }
    };
    let undone;
    await rollThree(() => { stroke(); undone = picture(); cm.undo(); });
    assert(!cm.canUndo() && cm.canRedo(), 'A third finger landing late neither draws nor keeps the first dot');
    await window.testTouch('touchEnd', []);
    await waitFor(() => !cm.isStrokeActive() && cm.canUndo(), 'the rolled tap');
    assert(picture() === undone && undoCount() === 1 && !cm.canRedo(), 'Three rolled fingers redo and leave no dots');

    // The same start, but the third finger draws, or lifts while the second one stays
    for (const name of ['draws a line', 'only makes a dot']) {
      fresh();
      stroke([[.3, .6]]);
      stroke(name === 'draws a line' ? [[.7, .6], [.7, .65], [.7, .7], [.7, .75], [.7, .8]] : [[.7, .6]]);
      const both = inkBounds();
      await rollThree(() => {});
      assert(!cm.canUndo(), 'Test setup: the third finger joined in time');
      if (name === 'draws a line') {
        for (const y of [.65, .7, .75, .8]) await window.testTouch('touchMove', [spot(.5, .6, 1), spot(.7, y, 2)]);
      }
      await window.testTouch('touchEnd', [spot(.7, name === 'draws a line' ? .8 : .6, 2)]);   // lifts this one only
      await waitFor(() => !cm.isStrokeActive() && undoCount() === 2, 'both strokes when the third finger ' + name);
      await window.testTouch('touchEnd', []);
      await wait(50);
      const ink = inkBounds();
      assert(undoCount() === 2 && Object.keys(both).every(side => Math.abs(both[side] - ink[side]) < .02),
        'A third finger that ' + name + ' keeps its ink and the first dot', { both, ink });
    }

    // ── Half a tap: the drawing finger lifts while the second one stays down ──
    const bare = () => { fresh(); $('#paperInvitation').hidden = true; };   // its cards would take the touch
    bare();
    await window.testTouch('touchStart', [spot(.4, .6, 0)]);
    await window.testTouch('touchEnd', []);
    await waitFor(() => cm.canUndo(), 'a dot from one finger');
    const dot = picture();
    for (const [name, rest] of [
      ['rests', () => wait(450)],
      ['moves away', () => window.testTouch('touchMove', [spot(.6, .8, 1)])],
      ['is cancelled', () => window.testTouch('touchCancel', [])]
    ]) {
      bare();
      await window.testTouch('touchStart', [spot(.4, .6, 0)]);
      await window.testTouch('touchStart', [spot(.4, .6, 0), spot(.6, .6, 1)]);
      await window.testTouch('touchEnd', [spot(.4, .6, 0)]);   // lifts this one only
      await rest();
      if (name !== 'is cancelled') await window.testTouch('touchEnd', []);
      await waitFor(() => !cm.isStrokeActive(), 'the half tap to end');
      assert(undoCount() === 1 && picture() === dot, `A dot is kept when the second finger only ${name}`);
    }

    // Sent as events from here on, so that no check depends on the 280 ms a tap may take
    const touch = (type, points) => {
      const touches = points.map(([x, y, identifier]) => ({ ...spot(x, y), target: canvas, identifier }))
        .map(({ x, y, ...rest }) => ({ ...rest, clientX: x, clientY: y }));
      canvas.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches }));
    };
    const SECOND = [.8, .8, 72];
    const halfTap = (points = LINE) => {
      const first = [...points[0], 71];
      pointer('pointerdown', first);
      touch('touchstart', [first]);
      pointer('pointerdown', SECOND, { id: 72 });
      touch('touchstart', [first, SECOND]);
      points.slice(1).forEach(at => pointer('pointermove', at));
      pointer('pointerup', points[points.length - 1]);
      touch('touchend', [SECOND]);
    };
    const secondLifts = () => {
      pointer('pointerup', SECOND, { id: 72 });
      touch('touchend', []);
    };
    const secondMoves = () => touch('touchmove', [[.8, .7, 72]]);

    // Kept ink must equal a normal lift at the same point, for each kind of tool
    const compareHeld = async (name, prepare, points = LINE) => {
      const results = [];
      for (const draw of [() => stroke(points), () => { halfTap(points); secondMoves(); }]) {
        await seeded(() => { fresh(); prepare(); draw(); });
        results.push([picture(), undoCount(), JSON.stringify(cm.snapshotProject().stickers)]);
        secondLifts();
      }
      assert(results[0][1] === 1 && results[0].every((value, i) => value === results[1][i]),
        name + ' waiting for a tap that never comes ends exactly as if lifted normally');
    };
    for (const tool of ['paintbrush', 'crayon', 'rainbow', 'sparkle', 'glow', 'kaleido', 'spray', 'shape', 'stamp', 'fill']) {
      await compareHeld(tool, () => click('#tool-' + tool));
    }
    await compareHeld('Mirrored paint', () => { click('#tool-paintbrush'); cm.setSymmetry('radial'); });

    fresh();
    click('#tool-spray');
    halfTap();
    const puff = picture();
    await wait(400);
    assert(undoCount() === 1 && picture() === puff, 'Spray stops when its finger lifts and is kept when the time for a tap runs out');
    secondLifts();
    assert(undoCount() === 1, 'A second finger lifting too late undoes nothing');
    for (const [tool, points] of [['shape', LINE], ['stamp', [[.5, .5]]]]) {
      fresh();
      click('#tool-' + tool);
      halfTap(points);
      secondLifts();
      assert(!inkBounds() && !cm.snapshotProject().stickers?.length && !cm.canUndo() && !cm.canRedo() && !cm.getSelectedSticker?.() &&
        !window.Tools.Shape.hasPendingShape(), `A tap that starts on the ${tool} tool leaves nothing behind`);
    }

    click('#tool-paintbrush');
    fresh();
    stroke();
    const one = picture();
    stroke([[.2, .6], [.6, .65]]);
    const both = picture();
    halfTap([[.5, .5]]);
    secondLifts();
    assert(picture() === one && cm.getHistoryStats().redoCount === 1, 'A finished tap still undoes, wherever the first finger lifted');
    const third = [.5, .8, 73];
    pointer('pointerdown', [.5, .5]);
    touch('touchstart', [[.5, .5, 71]]);
    pointer('pointerdown', SECOND, { id: 72 });
    pointer('pointerdown', third, { id: 73 });
    touch('touchstart', [[.5, .5, 71], SECOND, third]);
    pointer('pointerup', [.5, .5]);
    touch('touchend', [SECOND, third]);
    pointer('pointerup', third, { id: 73 });
    secondLifts();
    assert(picture() === both && undoCount() === 2 && !cm.canRedo(), 'and three fingers still redo it');

    fresh();
    begin({ kind: 'pen', id: 80 });
    touch('touchstart', [[...LINE[0], 80]]);
    pointer('pointerdown', SECOND, { id: 72 });
    touch('touchstart', [[...LINE[0], 80], SECOND]);
    pointer('pointerup', LINE[4], { kind: 'pen', id: 80 });
    assert(!cm.isStrokeActive() && picture() === lifted, 'A pen stroke never waits for the hand resting beside it');
    touch('touchend', [SECOND]);
    secondLifts();
    assert(undoCount() === 1, 'and that hand undoes nothing');

    // Whatever else happens first keeps the stroke, and the second finger then undoes nothing
    const keepsStroke = async (name, act, steps = 1) => {
      click('#tool-paintbrush');
      fresh();
      halfTap();
      assert(cm.isStrokeActive(), 'A stroke waits while its fingers may be a tap');
      await act();
      assert(!cm.isStrokeActive() && undoCount() === steps, name + ' keeps a waiting stroke', undoCount());
      if (steps === 1) assert(picture() === lifted, 'and its ink is exact');
      secondLifts();
      assert(undoCount() === steps, 'and the second finger no longer undoes it');
    };
    await resizeTo(OUTER);
    await keepsStroke('A new touch', async () => {
      await wait(130);   // sooner, it might be the third finger of a tap
      stroke([[.2, .7], [.5, .7]], { id: 74 });
    }, 2);
    await keepsStroke('A pen', () => stroke([[.2, .7], [.5, .7]], { id: 80, kind: 'pen' }), 2);
    await keepsStroke('Choosing a tool', () => click('#tool-shape'));
    const color = $('#colorPicker').value;
    await keepsStroke('Choosing a color', () => click('#colorGrid .color-swatch:not(.active)'));
    $(`#colorGrid [data-color="${color}" i]`).click();
    await keepsStroke('Hiding the page', hide);
    await waitFor(async () => await savedPicture() === lifted, 'the waiting stroke in the autosave');
    await keepsStroke('Refitting the paper', async () => {
      area.style.bottom = '500px';
      await waitFor(() => !cm.isStrokeActive(), 'the refit');
      area.style.bottom = '';
      await frames(2);
    });
    await keepsStroke('Save', async () => {
      click('#btn-save');
      await waitFor(async () => (await Gallery.getAll()).some(art => art.fullImage === lifted), 'the waiting stroke in My art');
    });
    await keepsStroke('New', () => click('#btn-new'));
    assert(visible('#paperModal') && !$('#paperKeepNote').hidden, 'and New says it will be kept');
    click('#paperClose');
    await keepsStroke('A popup', () => {
      $('#galleryModal').classList.add('visible');   // one that opened by itself
      secondLifts();
      $('#galleryModal').classList.remove('visible');
    });

    // ── Brush picker ──
    await resizeTo(INNER);
    if (!$('#family-magic').classList.contains('active')) click('#family-magic');
    click('#family-magic');
    assert(visible('#toolVariantPopover'), 'The brush picker opens');
    await resizeTo(OUTER);
    const pop = $('#toolVariantPopover').getBoundingClientRect();
    assert(!visible('#toolVariantPopover') || (pop.left >= 0 && pop.top >= 0 && pop.right <= innerWidth && pop.bottom <= innerHeight),
      'Folding never leaves an open brush picker off screen', pop);
    return finish();
  }

  // ═════════════════════════════════════════════════════════
  // Studio, first run: interrupted tools, zoom, popups, hiding
  // ═════════════════════════════════════════════════════════
  if (!stored) {
    click('#tool-paintbrush');
    // ── pointercancel ──
    const blank = picture();
    begin();
    clock += 100;
    pointer('pointercancel');
    assert(picture() === blank && !cm.canUndo(), 'A cancelled stroke younger than 150 ms is dropped');
    begin();
    clock += 200;
    pointer('pointercancel');
    assert(picture() !== blank && undoCount() === 1, 'A cancelled stroke older than 150 ms is kept');
    fresh();
    begin();
    clock += 200;
    pointer('pointerdown', [.8, .8], { id: 72 });
    pointer('pointerup', [.8, .8], { id: 72 });
    assert(!cm.isStrokeActive() && undoCount() === 1, 'In Studio a second finger ends an older stroke without erasing it');

    // Ending early must equal lifting at the last point, for each kind of tool
    const drag = [[.2, .3], [.3, .35], [.4, .5]];
    const compare = async (name, prepare) => {
      const results = [];
      for (const end of [() => pointer('pointerup', drag[2]), () => pointer('pointercancel')]) {
        await seeded(() => {
          fresh();
          prepare();
          begin({}, drag);
          clock += 200;
          end();
        });
        results.push([picture(), undoCount()]);
      }
      assert(results[0][0] !== blank && results[0][0] === results[1][0] && results[0][1] === results[1][1],
        name + ' interrupted ends exactly as if lifted at its last point');
    };
    for (const tool of ['paintbrush', 'pencil', 'marker', 'highlighter', 'crayon', 'watercolor', 'rainbow', 'sparkle', 'glow', 'kaleido', 'shape', 'stamp', 'fill']) {
      await compare(tool, () => click('#tool-' + tool));
    }
    for (const mode of ['vertical', 'radial']) {
      await compare('Mirrored ' + mode, () => { click('#tool-paintbrush'); cm.setSymmetry(mode); });
    }
    const square = document.createElement('canvas');
    square.width = square.height = 200;
    const lines = square.getContext('2d');
    lines.lineWidth = 6;
    lines.strokeRect(50, 50, 100, 100);
    await compare('Magic Lines', () => {
      click('#tool-paintbrush');
      cm.setOutlineLayer(square, { fit: 'stretch' });
      cm.setMagicLines(true);
    });
    const inside = inkBounds();
    assert(inside.right <= .27 && inside.left < .25, 'and its ink stays on its own side of the line', inside);

    fresh();
    click('#tool-spray');
    begin({}, drag);
    clock += 200;
    pointer('pointercancel');
    const sprayed = picture();
    await wait(80);
    assert(undoCount() === 1 && sprayed !== blank && picture() === sprayed, 'An interrupted spray is kept and stops spraying');

    fresh();
    click('#tool-shape');
    stroke([[.3, .3], [.5, .5]]);
    const { center } = window.Tools.Shape.getPendingHandles();
    const from = [center.x / cm.getWidth(), center.y / cm.getHeight()];
    begin({}, [from, [from[0] + .1, from[1]], [from[0] + .2, from[1]]]);
    clock += 200;
    pointer('pointercancel');
    const moved = window.Tools.Shape.getPendingHandles();
    assert(undoCount() === 1 && moved && Math.abs(moved.center.x / cm.getWidth() - from[0] - .2) < .01,
      'An interrupted shape move stays where it got to, as one undo step');

    fresh();
    click('#tool-marker');
    click('#tool-eyedropper');
    const color = $('#colorPicker').value;
    begin({}, drag);
    clock += 200;
    pointer('pointercancel');
    assert($('#colorPicker').value === color && $('#tool-eyedropper').classList.contains('active'),
      'An interrupted eyedropper drag picks nothing, however long it was');

    click('#tool-paintbrush');
    fresh();
    clock = performance.now() - 500;   // a click has no event time to compare with
    begin();
    click('#tool-marker');
    assert(undoCount() === 1, 'Choosing another tool with a finger down keeps the stroke');

    // ── Zoomed in ──
    click('#tool-paintbrush');
    await resizeTo(INNER);
    fresh();
    await wait(300);
    stroke();
    window.Zoom.setZoom(2);
    const area = $('#canvasArea');
    const middle = () => {
      const r = area.getBoundingClientRect();
      const p = cm.screenToCanvas(r.left + r.width / 2, r.top + r.height / 2);
      // From the middle of the paper, where the picture stays when paper is added
      return [p.x - cm.getWidth() / 2, p.y - cm.getHeight() / 2];
    };
    // Pan with two fingers; zoom.js only reads `touches`
    const two = (type, dx, dy) => {
      const r = area.getBoundingClientRect();
      const touches = type === 'touchend' ? [] : [-60, 60].map((x, identifier) => ({
        target: canvas, identifier, clientX: r.left + r.width / 2 + x + dx, clientY: r.top + r.height / 2 + dy
      }));
      canvas.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches }));
    };
    two('touchstart', 0, 0);
    two('touchmove', 90, -120);
    two('touchend');
    const centred = middle();
    assert(Math.abs(centred[0]) > 30 && Math.abs(centred[1]) > 30, 'The zoomed picture is panned', centred);
    for (const size of [OUTER, [951, 669], INNER]) {
      await resizeTo(size);
      await wait(300);   // for the paper to follow
      const now = middle();
      if (Math.hypot(now[0] - centred[0], now[1] - centred[1]) > 2) {
        throw new Error(`The centre moved from ${centred} to ${now} at ${size}`);
      }
    }
    assert(window.Zoom.getZoom() === 2, 'Folding keeps the same art point centred at the same zoom');
    window.Zoom.resetZoom();
    await wait(500);

    // ── Text popup ──
    click('#tool-text');
    pointer('pointerdown', [.9, .9]);
    pointer('pointerup', [.9, .9]);
    $('#textInput').value = 'My cat';
    assert(visible('#textPopup'), 'The text popup opens');
    await resizeTo(OUTER);
    const popup = $('#textPopup').getBoundingClientRect();
    assert(visible('#textPopup') && $('#textInput').value === 'My cat' && popup.left >= 0 && popup.top >= 0 &&
      popup.right <= innerWidth && popup.bottom <= innerHeight, 'Folding keeps the text popup on screen with its text', popup);
    click('#textSubmit');
    fresh();
    await wait(300);
    // Blank paper is rebuilt at the new size, so the chosen spot has to move with it
    pointer('pointerdown', [.5, .75]);
    assert(!visible('#textPopup'), 'A touch waits for a tap before opening the keyboard');
    pointer('pointerup', [.5, .75]);
    $('#textInput').value = 'I';
    await resizeTo(INNER);
    await wait(300);
    click('#textSubmit');
    const letter = inkBounds();
    assert(letter && Math.abs((letter.left + letter.right) / 2 - .5) < .03 && Math.abs((letter.top + letter.bottom) / 2 - .75) < .03,
      'Text lands where the child tapped, even when blank paper was resized', letter);

    // ── Leaving with a finger down ──
    click('#tool-paintbrush');
    fresh();
    await waitFor(async () => { stroke(); return true; }, 'a first stroke');
    const before = undoCount();
    begin({}, [[.5, .6], [.6, .65], [.7, .7]]);
    hide();
    assert(!cm.isStrokeActive() && undoCount() === before + 1, 'Hiding the page keeps the stroke in progress');
    const left = picture();
    await waitFor(async () => await savedPicture() === left, 'the interrupted stroke in the autosave');
    assert(true, 'and saves it at once');
    return finish({ phase: 'restore', left });
  }

  // ═════════════════════════════════════════════════════════
  // Studio, after reloads: the desk comes back
  // ═════════════════════════════════════════════════════════
  // Noticed from the start: a dialog that flashed up would count as well
  let asked = visible('#confirmDialog');
  new MutationObserver(() => { asked = asked || visible('#confirmDialog'); })
    .observe($('#confirmDialog'), { attributes: true, attributeFilter: ['class'] });

  if (stored.phase === 'restore') {
    await waitFor(() => cm.isDirty(), 'the last drawing to come back by itself');
    await wait(300);
    assert(!asked && picture() === stored.left, 'A reload brings the last drawing back without asking');
    assert((await Gallery.getAll()).length === 0, 'Bringing the drawing back leaves My art alone');
    sessionStorage.setItem(EARLY, 'yes');   // the harness draws as soon as the next page is ready
    return finish({ phase: 'early', left: stored.left });
  }

  if (stored.phase === 'early') {
    sessionStorage.removeItem(EARLY);
    if (!window.testDrewEarly) throw new Error('The harness did not draw before recovery');
    const mine = picture();
    const [kept] = await waitFor(async () => {
      const all = await Gallery.getAll();
      return all.length > 0 && all;
    }, 'the recovered drawing in My art');
    assert(kept.fullImage === stored.left && kept.project?.layers.length === 1 && kept.thumbnail.startsWith('data:image/'),
      'A drawing recovered after the child began is kept in My art, layers included');
    await waitFor(async () => await savedPicture() === mine, 'the new drawing in the autosave');
    assert(!asked && picture() === mine && mine !== stored.left && undoCount() === 1, 'and the new drawing stays on the paper');
    return finish({ phase: 'unreadable', mine });
  }

  if (stored.phase === 'unreadable') {
    await waitFor(() => cm.isDirty(), 'the new drawing to come back');
    assert(!asked && picture() === stored.mine && (await Gallery.getAll()).length === 1, 'The next reload brings back the newer drawing, with no more copies');
    // A desk that cannot be decoded right now may still be readable later
    const record = await Gallery.getAutosave();
    const broken = 'data:image/png;base64,AAAA';
    await Gallery.putAutosave({ ...record, fullImage: broken, project: undefined }, false);
    return finish({ phase: 'keep', broken });
  }

  // phase 'keep'
  await waitFor(() => /open/.test($('#toastContainer').textContent), 'word that the drawing did not open');
  assert(!asked && !cm.isDirty(), 'A desk that cannot be opened leaves blank paper');
  click('#btn-new');
  assert($('#paperKeepNote').hidden, 'New on blank paper has nothing to keep');
  click('#paperScreen');
  await wait(200);
  assert((await savedPicture()) === stored.broken, 'New does not throw that desk away');
  stroke();
  const mine = picture();
  await waitFor(async () => await savedPicture() === mine, 'the next drawing in the autosave');
  const all = await Gallery.getAll();
  assert(all.length === 2 && all.some(art => art.fullImage === stored.broken), 'Its data is kept in My art before the slot is used again', all.length);

  // A book that cannot be put away safely is not left
  stroke([[.5, .5], [.6, .6]]);
  begin({}, [[.7, .2], [.8, .3]]);
  const book = await Gallery.getActiveBookId();
  await Gallery.addBook({ name: 'Two' }).catch(() => {});
  const other = (await Gallery.getBooks()).find(b => b.id !== book).id;
  if (await Gallery.getActiveBookId() === book) await Gallery.switchBook(other);
  assert(!cm.isDirty(), 'The other book starts on blank paper');
  await Gallery.switchBook(book);
  const back = inkBounds();
  assert(cm.isDirty() && back.right > .75, 'Changing books with a finger down keeps that stroke', back);
  return finish();
})();

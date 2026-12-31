/* Undo-engine regression checks for a DISPOSABLE localhost session.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
        npx agent-browser eval --stdin < tests/history-perf.browser.js
   Works in both modes, at any paper size and pixel ratio. Undo and redo are compared
   on every layer's raw pixels with no tolerance. Clears the paper when it is done. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const $ = (selector) => document.querySelector(selector);
  const click = (selector) => {
    const el = $(selector);
    if (!el) throw new Error('Missing control: ' + selector);
    el.click();
  };
  for (let attempt = 0; attempt < 100 && !window.CanvasManager?.getCanvas(); attempt++) await wait(50);
  if (!window.CanvasManager?.getCanvas()) throw new Error('Drawing app did not initialize');
  const cm = window.CanvasManager;
  // A tap in the tray also adds the sticker: take that one away again. On small
  // screens the tray stays open beside the paper until Done.
  const pickSticker = (button = '#stickerGrid .sticker-item') => {
    (typeof button === 'string' ? document.querySelector(button) : button).click();
    window.CanvasManager.undo();
    if (document.body.classList.contains('sticker-tray')) document.getElementById('trayDone').click();
  };
  const stats = () => cm.getHistoryStats();

  // ── Pixels ───────────────────────────────────────────────
  // One Uint32 per device pixel, for every layer from bottom to top.
  const pixels = () => cm.getLayers().map(({ ctx, canvas }) =>
    new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer));
  const same = (a, b) => a.length === b.length && a.every((layer, n) => {
    const other = b[n];
    if (layer.length !== other.length) return false;
    for (let i = 0; i < layer.length; i++) if (layer[i] !== other[i]) return false;
    return true;
  });
  // Changed pixels of the bottom layer: [top left, top right, bottom left, bottom right].
  const changedByQuadrant = ([before], [after]) => {
    const { width, height } = cm.getLayers()[0].canvas;
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== after[i]) counts[(i >= width * Math.floor(height / 2) ? 2 : 0) + (i % width >= width / 2 ? 1 : 0)]++;
    }
    return counts;
  };

  // ── Drawing ──────────────────────────────────────────────
  // Pointer positions are fractions of the paper.
  const pointer = (type, [x, y], pointerId = 71) => {
    const canvas = cm.getCanvas();
    const r = canvas.getBoundingClientRect();
    const event = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId, pointerType: 'touch',
      pressure: .7, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: r.left + r.width * x, clientY: r.top + r.height * y
    });
    // Cancelling only drops young strokes, and reading pixels here takes a while
    Object.defineProperty(event, 'timeStamp', { value: 1000 });
    canvas.dispatchEvent(event);
  };
  const drag = (from, to, whileHeld) => {
    pointer('pointerdown', from);
    for (let step = 1; step <= 8; step++) {
      pointer('pointermove', [from[0] + (to[0] - from[0]) * step / 8, from[1] + (to[1] - from[1]) * step / 8]);
      if (step === 4 && whileHeld) whileHeld();
    }
    pointer('pointerup', to);
  };
  const stroke = (from, to, whileHeld) => {
    click('#tool-paintbrush');
    drag(from, to, whileHeld);
  };
  const setColor = (color) => {
    $('#colorPicker').value = color;
    $('#colorPicker').dispatchEvent(new Event('input', { bubbles: true }));
  };
  // Paint straight onto the tool context, in logical px. Saves nothing by itself.
  const paint = (x, y, w, h, hint = true) => {
    const ctx = cm.getCtx();
    ctx.fillStyle = '#2a6f97';
    ctx.fillRect(x, y, w, h);
    if (hint) cm.markDirtyRect(x, y, w, h);
  };
  const fresh = () => {
    cm.setSymmetry('off');
    cm.clearCanvas();
  };

  // ── The central check ────────────────────────────────────
  // Every action must add exactly one undo step. Then walk all the way back and
  // forward again: each stop must match what was on the paper at that moment, and
  // saving at either end must find nothing new.
  const replay = (label, actions, readMore = () => '') => {
    const states = [], more = [];
    const remember = () => { states.push(pixels()); more.push(readMore()); };
    const matches = (n) => same(pixels(), states[n]) && readMore() === more[n];
    const must = (condition, problem) => { if (!condition) throw new Error(`${label}: ${problem}`); };
    const { undoCount: start } = stats();
    remember();
    actions.forEach((action, n) => {
      const { undoCount } = stats();
      action();
      must(stats().undoCount === undoCount + 1, `action ${n + 1} should add exactly one undo step`);
      remember();
      must(!matches(n), `action ${n + 1} should change the picture`);
    });
    for (let n = actions.length - 1; n >= 0; n--) {
      must(cm.undo() && matches(n), `undoing action ${n + 1} should restore the exact picture before it`);
    }
    cm.saveState();
    must(stats().undoCount === start && stats().redoCount === actions.length, 'saving right after an undo should change nothing');
    for (let n = 1; n <= actions.length; n++) {
      must(cm.redo() && matches(n), `redoing action ${n} should restore the exact picture after it`);
    }
    cm.saveState();
    must(stats().undoCount === start + actions.length, 'saving right after a redo should add no undo step');
    assert(true, `${label}: undo and redo are pixel-exact at every step`);
    return states;
  };

  // Own property over the browser's getter, so deleting it restores the real value.
  const withDeviceMemory = (gigabytes, run) => {
    Object.defineProperty(navigator, 'deviceMemory', { value: gigabytes, configurable: true });
    try { return run(); } finally { delete navigator.deviceMemory; }
  };

  if ($('#confirmDialog').classList.contains('visible')) click('#confirmCancel');
  document.querySelectorAll('.modal-overlay.visible .modal__close').forEach(button => button.click());
  fresh();
  await wait(300); // initial layout resize
  // No waits from here on, so the paper cannot be resized between two steps.

  try {
    $('#sizeSlider').value = '8';
    $('#sizeSlider').dispatchEvent(new Event('input', { bubbles: true }));
    setColor('#123456');
    fresh();
    const W = cm.getWidth(), H = cm.getHeight();

    // ── Figures and budget ──
    const clean = stats();
    assert(clean.tileSize === 64 && clean.maxHistoryBytes > 0 && clean.fullFrameBytes > 0, 'History reports its tile size, budget and frame size');
    assert(['undoCount', 'redoCount', 'historyBytes', 'lastEntryTiles', 'lastEntryBytes'].every(key => clean[key] === 0),
      'Clean paper has no history');
    const expectedDefault = (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) ? 32 : 48;
    for (const [memory, megabytes] of [[2, 24], [4, 32], [8, 48], [undefined, expectedDefault]]) {
      assert(withDeviceMemory(memory, () => stats().maxHistoryBytes) === megabytes * 1024 * 1024,
        `Undo budget is ${megabytes} MiB when deviceMemory is ${memory}`);
    }

    // ── Real strokes ──
    const blank = pixels();
    stroke([.2, .3], [.4, .35]);
    const drawn = pixels();
    assert(!same(drawn, blank) && stats().undoCount === 1, 'A pointer stroke paints and adds one undo step');
    let heldUndoCount = -1;
    let heldRedoCount = -1;
    stroke([.2, .45], [.4, .5], () => {
      click('#btn-undo');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      heldUndoCount = stats().undoCount;
      click('#btn-redo');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true }));
      heldRedoCount = stats().redoCount;
    });
    assert(heldUndoCount === 1 && heldRedoCount === 0 && stats().undoCount === 2,
      'Undo and redo are ignored while a stroke is actively held');
    click('#btn-undo');
    assert(same(pixels(), drawn), 'Undo removes only the second stroke after release');
    click('#btn-undo');
    assert(same(pixels(), blank), 'Undo button removes every pixel of the stroke');
    click('#btn-redo');
    assert(same(pixels(), drawn), 'Redo button brings back every pixel of the stroke');

    fresh();
    replay('Long diagonal stroke', [() => stroke([.03, .03], [.97, .97])]);
    const boxBytes = .94 * .94 * clean.fullFrameBytes * 2; // before + after
    assert(stats().lastEntryBytes < boxBytes * .4, 'A diagonal stroke stores far less than its bounding box');

    fresh();
    const bottom = cm.getActiveLayerId();
    const top = cm.addLayer().id;
    const strokeOn = (layer, from, to) => () => { cm.setActiveLayer(layer); stroke(from, to); };
    replay('Strokes across two layers', [
      strokeOn(bottom, [.2, .2], [.6, .6]),
      strokeOn(top, [.2, .6], [.6, .2]),
      strokeOn(bottom, [.3, .2], [.3, .7])
    ]);

    fresh();
    replay('Flood fill', [
      () => stroke([.2, .5], [.8, .5]),
      () => { setColor('#e07a5f'); click('#tool-fill'); drag([.5, .2], [.5, .2]); },
      () => { setColor('#123456'); stroke([.4, .1], [.6, .9]); }
    ]);

    // ── Stickers between strokes ──
    fresh();
    const sticker = (from, to) => () => {
      click('#tool-stamp');
      drag(from, to);
      if (stats().lastEntryTiles !== 0 || stats().lastEntryBytes !== 0) throw new Error('A sticker step should store no pixels');
    };
    click('#tool-stamp');
    pickSticker();
    replay('Stickers and strokes interleaved', [
      () => stroke([.2, .3], [.7, .3]),
      sticker([.3, .4], [.3, .4]),   // place
      () => stroke([.2, .4], [.7, .5]),
      sticker([.3, .4], [.6, .7]),   // move
      sticker([.2, .8], [.2, .8]),   // place another
      () => stroke([.5, .2], [.5, .8])
    ], () => JSON.stringify(cm.snapshotProject().stickers));
    assert(cm.snapshotProject().stickers.length === 2, 'Dragging a sticker moves it instead of adding one');

    // ── Symmetry ──
    fresh();
    cm.setSymmetry('quad');
    let states = replay('Quad symmetry', [() => stroke([.05, .05], [.07, .06])]);
    assert(changedByQuadrant(...states).every(count => count > 0), 'Quad symmetry paints in all four quadrants');
    assert(stats().lastEntryBytes < clean.fullFrameBytes * .15, 'Four small mirrored strokes store under 15% of a frame');
    for (const mode of ['vertical', 'radial']) {
      fresh();
      cm.setSymmetry(mode, 6);
      replay(`${mode} symmetry`, [() => stroke([.2, .2], [.3, .4]), () => stroke([.25, .2], [.3, .3])]);
    }

    fresh();
    cm.setSymmetry('vertical');
    stroke([.1, .2], [.3, .2]);
    cm.setSymmetry('off');
    states = replay('Stroke after switching symmetry off', [() => stroke([.1, .3], [.3, .3])]);
    let changed = changedByQuadrant(...states);
    assert(changed[0] > 0 && changed[1] === 0, 'Switching symmetry off stops mirroring');

    fresh();
    states = replay('Symmetry switched off mid-stroke', [
      () => { cm.setSymmetry('vertical'); stroke([.1, .2], [.3, .2], () => cm.setSymmetry('off')); },
      () => stroke([.1, .3], [.3, .3])
    ]);
    changed = changedByQuadrant(states[1], states[2]);
    assert(changed[0] > 0 && changed[1] === 0, 'The stroke after a mid-stroke switch is not mirrored');

    fresh();
    cm.setSymmetry('quad');
    const mirrorBuffer = () => {
      cm.beginSymmetricStroke();
      const buffer = cm.getCtx().canvas;
      cm.endStroke();
      return buffer;
    };
    const buffer = mirrorBuffer();
    assert(buffer.width > 0 && mirrorBuffer() === buffer, 'Mirrored strokes share one buffer');
    cm.setSymmetry('off');
    assert(buffer.width === 0 && buffer.height === 0, 'Switching symmetry off frees the mirror buffer');

    // ── Dirty-rect hints ──
    // Ink a save fails to notice would survive the undo, so replay() catches it.
    const saved = (...rects) => () => {
      rects.forEach(rect => paint(...rect));
      cm.saveState();
    };
    fresh();
    replay('Hinted and unhinted painting', [
      saved([W * .4, H * .4, 30, 20]),
      saved([W * .8, H * .1, 25, 25, false]),                 // far from the hint above, which must be spent
      saved([W * .1, H * .1, 12, 12], [W * .9, H * .8, -12, -12])   // two hints add up
    ]);
    fresh();
    replay('Hints across the paper edges', [
      saved([-20, -20, 40, 40]),
      saved([W - 10, H * .5, 40, 20]),
      saved([W * .5, H - 10, 20, 40]),
      saved([W - 5, H - 5, 5, 5])   // the corner tile is usually cut short both ways
    ]);

    fresh();
    const { width: across, height: down } = cm.getActiveLayer().canvas;
    for (const [name, rect, length] of [['across', [0, H * .5, W, 4], across], ['down', [W * .5, 0, 4, H], down]]) {
      replay(`Thin line ${name} the paper`, [saved(rect)]);
      // before + after, with a pixel of soft edge on both sides
      assert(stats().lastEntryBytes <= length * (4 * cm.getDPR() + 2) * 8, `A thin line ${name} the paper stores only the pixels around it`);
    }

    fresh();
    cm.setSymmetry('quad');
    states = replay('Hinted stroke with symmetry on', [() => {
      cm.beginSymmetricStroke();
      cm.beginStroke();
      paint(W * .1, H * .1, 15, 15);
      cm.endStroke();
      cm.saveState();
    }]);
    assert(changedByQuadrant(...states).every(count => count > 0), 'A hinted stroke is still mirrored');

    fresh();
    replay('Unusable hint', [() => {
      paint(W * .1, H * .1, 10, 10);
      paint(W * .8, H * .8, 10, 10, false);
      cm.markDirtyRect(NaN, H * .8, 10, 10);
      cm.saveState();
    }]);

    fresh();
    const under = cm.getActiveLayerId();
    cm.addLayer();
    replay('Hint left behind on another layer', [() => {
      cm.markDirtyRect(W * .1, H * .1, 10, 10);
      cm.setActiveLayer(under);
      paint(W * .8, H * .8, 10, 10, false);
      cm.saveState();
    }]);

    fresh();
    const left = cm.getActiveLayerId(), other = cm.addLayer().id;
    cm.setActiveLayer(left);
    replay('Unsaved ink on a layer that was left and revisited', [() => {
      paint(W * .8, H * .8, 10, 10, false);
      cm.setActiveLayer(other);
      cm.setActiveLayer(left);
      paint(W * .1, H * .1, 10, 10);
      cm.saveState();
    }]);

    // ── Abandoned strokes ──
    const begin = () => {
      click('#tool-paintbrush');
      pointer('pointerdown', [.2, .5]);
      pointer('pointermove', [.35, .55]);
    };
    const beginDirect = () => {
      if (cm.symmetryEnabled()) cm.beginSymmetricStroke();
      cm.beginStroke();
      paint(W * .2, H * .5, 40, 20);
    };
    const abortDirect = () => { cm.abortStroke(); cm.endStroke(); };
    for (const [name, mode, start, abort] of [
      ['Cancelled pointer', 'off', begin, () => pointer('pointercancel', [.35, .55])],
      ['Second finger', 'off', begin, () => pointer('pointerdown', [.7, .7], 72)],
      ['abortStroke()', 'off', beginDirect, abortDirect],
      ['Cancelled pointer with symmetry', 'quad', begin, () => pointer('pointercancel', [.35, .55])],
      ['abortStroke() with symmetry', 'quad', beginDirect, abortDirect]
    ]) {
      fresh();
      stroke([.1, .5], [.6, .5]); // something underneath to restore
      cm.setSymmetry(mode);
      const before = pixels(), revision = cm.getRevision();
      start();
      // Mirrored ink waits in its own buffer, which starts out transparent.
      const { canvas } = cm.getCtx();
      const live = new Uint32Array(cm.getCtx().getImageData(0, 0, canvas.width, canvas.height).data.buffer);
      assert(mode === 'off' ? !same([live], before) : live.some(Boolean), `${name}: there is live ink to throw away`);
      abort();
      assert(same(pixels(), before), `${name}: leaves no pixels behind`);
      cm.saveState();
      assert(stats().undoCount === 1 && cm.getRevision() === revision, `${name}: adds no undo step, not even on the next save`);
      start(); // again, with no save between giving up and the next ink
      abort();
      replay(`${name}, then drawing on`, [saved([W * .8, H * .8, 10, 10, false])]);
    }

    fresh();
    stroke([.2, .3], [.4, .3]);
    const revision = cm.getRevision();
    cm.saveState();
    assert(stats().undoCount === 1 && cm.getRevision() === revision, 'Saving an unchanged picture adds no undo step and no revision');

    // ── Limits ──
    // One dot in each cell of a grid; cells are whole device pixels.
    fresh();
    const { canvas } = cm.getActiveLayer();
    const cellW = Math.floor(canvas.width / 11), cellH = Math.floor(canvas.height / 5);
    let afterFive;
    for (let n = 0; n < 55; n++) {
      paint(((n % 11) + .4) * cellW / cm.getDPR(), (Math.floor(n / 11) + .4) * cellH / cm.getDPR(), 4, 4);
      cm.saveState();
      if (n === 4) afterFive = pixels();
    }
    assert(stats().undoCount === 50 && stats().historyBytes <= stats().maxHistoryBytes, '55 small strokes keep the latest 50 undo steps within budget');
    const allDots = pixels();
    const expected = allDots[0].slice();
    for (let n = 54; n >= 5; n--) {
      const left = (n % 11) * cellW, firstRow = Math.floor(n / 11) * cellH;
      for (let y = firstRow; y < firstRow + cellH; y++) expected.fill(0xffffffff, y * canvas.width + left, y * canvas.width + left + cellW);
      if (!cm.undo() || !same(pixels(), [expected])) throw new Error(`Undoing small stroke ${n + 1} should remove exactly that stroke`);
    }
    assert(!cm.undo() && same(pixels(), afterFive), 'Undoing all 50 steps ends exactly at the fifth stroke');
    while (cm.redo());
    assert(stats().undoCount === 50 && same(pixels(), allDots), 'Redoing all 50 steps restores every stroke');

    // A big enough paper needs more than the whole budget for one fill. The
    // latest step is always kept, so a child can still undo it.
    withDeviceMemory(2, () => {
      fresh();
      const { ctx } = cm.getActiveLayer();
      const fillBytes = canvas.width * canvas.height * 8; // before + after
      const kept = Math.max(1, Math.floor(stats().maxHistoryBytes / fillBytes));
      const colors = [];
      for (let n = 0; n < kept + 3; n++) {
        ctx.fillStyle = `rgb(${n * 9}, 120, 200)`;
        ctx.fillRect(0, 0, W, H);
        cm.saveState();
        colors.push(pixels()[0][0]);
      }
      const { undoCount, historyBytes, maxHistoryBytes } = stats();
      assert(undoCount === kept && historyBytes === kept * fillBytes, 'Full-paper fills keep as many undo steps as the budget holds, and at least one');
      assert(historyBytes <= maxHistoryBytes || undoCount === 1, 'History stays within its byte budget');
      for (let n = colors.length - 2; n >= colors.length - 1 - kept; n--) {
        if (!cm.undo() || !pixels()[0].every(pixel => pixel === colors[n])) throw new Error(`Undoing back to fill ${n + 1} should restore it exactly`);
      }
      assert(!cm.canUndo(), 'The fills that are left undo exactly');
    });

    // ── Bytes are given back ──
    cm.clearCanvas();
    assert(stats().historyBytes === 0, 'Clearing the paper frees all undo memory');

    stroke([.2, .2], [.3, .2]);
    const first = stats().lastEntryBytes;
    stroke([.2, .4], [.8, .6]);
    cm.undo();
    const undone = pixels();
    stroke([.2, .7], [.3, .7]);
    assert(stats().redoCount === 0 && stats().historyBytes === first + stats().lastEntryBytes, 'Drawing after an undo frees the redo steps');
    assert(cm.undo() && same(pixels(), undone), 'A stroke drawn after an undo undoes exactly');

    fresh();
    stroke([.2, .2], [.3, .2]);
    const kept = stats().historyBytes, extra = cm.addLayer().id;
    stroke([.2, .4], [.8, .6]);
    stroke([.2, .6], [.8, .4]);
    cm.undo(); // leaves the layer with both an undo and a redo step
    cm.deleteLayer(extra);
    assert(stats().undoCount === 1 && stats().redoCount === 0 && stats().historyBytes === kept, 'Deleting a layer frees its undo and redo steps only');
    assert(cm.undo() && same(pixels(), blank), 'The remaining layer still undoes exactly');
  } finally {
    cm.abortStroke();
    cm.endStroke();
    click('#tool-paintbrush');
    fresh();
  }
  return { passed: results.length, checks: results };
})();

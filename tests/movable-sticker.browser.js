/* Movable-sticker regression checks for a DISPOSABLE localhost session with fresh storage.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
        npx agent-browser wait '#mainCanvas'
        npx agent-browser eval --stdin < tests/movable-sticker.browser.js
   Uses the real controls and pointer-event pipeline, and adds test art to IndexedDB.
   It never deletes or resets storage; it refuses to start over existing work instead.
   Contract failures are collected, so one run reports every broken expectation. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const passes = [];
  const failures = [];
  // check: product expectation, recorded and carried on. must: prerequisite, stops the run.
  const check = (condition, message, detail) => {
    if (condition) passes.push(message);
    else failures.push(detail === undefined ? message : `${message} (got ${JSON.stringify(detail)})`);
    return !!condition;
  };
  const must = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  // Bounded poll: the first truthy value, or null once time is up.
  const eventually = async (probe, timeout = 1500) => {
    const deadline = performance.now() + timeout;
    for (;;) {
      const value = await probe();
      if (value) return value;
      if (performance.now() > deadline) return null;
      await wait(50);
    }
  };
  const waitFor = async (probe, message, timeout = 6000) => {
    const value = await eventually(probe, timeout);
    must(value, 'Timed out: ' + message);
    return value;
  };
  const $ = (selector) => document.querySelector(selector);
  const click = (selector) => {
    const el = $(selector);
    must(el, 'Missing control: ' + selector);
    el.click();
  };
  const visible = (selector) => !!$(selector)?.classList.contains('visible');

  // ── Setup ────────────────────────────────────────────────
  await waitFor(() => window.CanvasManager?.getCanvas(), 'drawing app initialization');
  await waitFor(() => Gallery.getAll().then(() => true, () => false), 'gallery storage initialization');
  await wait(500); // initial layout resize and any recovery prompt
  const cm = window.CanvasManager;
  // A tap in the tray also adds the sticker: take that one away again. On small
  // screens the tray stays open beside the paper until Done.
  const pickSticker = (button = '#stickerGrid .sticker-item') => {
    (typeof button === 'string' ? document.querySelector(button) : button).click();
    window.CanvasManager.undo();
    if (document.body.classList.contains('sticker-tray')) document.getElementById('trayDone').click();
  };
  must(document.body.classList.contains('mode-kids'), 'Open the app with ?mode=kids');
  must(!cm.isDirty() && !visible('#confirmDialog') && !document.querySelector('.modal-overlay.visible'),
    'Needs a fresh session: blank paper, no recovery prompt, no open dialog');

  // ── Rendered pixels ──────────────────────────────────────
  const picture = () => cm.exportDataURL();
  const decode = async (dataURL) => {
    const img = new Image();
    img.src = dataURL;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };
  // Bounding box, in logical paper pixels, of everything that differs. Null when nothing does.
  const difference = async (before, after, tolerance = 8) => {
    const [a, b] = await Promise.all([decode(before), decode(after)]);
    must(a.width === b.width && a.height === b.height, 'Paper size changed during the test; keep the viewport still');
    let left = a.width, top = a.height, right = -1, bottom = -1;
    for (let y = 0; y < a.height; y++) {
      for (let x = 0; x < a.width; x++) {
        const i = (y * a.width + x) * 4;
        if (Math.abs(a.data[i] - b.data[i]) <= tolerance
          && Math.abs(a.data[i + 1] - b.data[i + 1]) <= tolerance
          && Math.abs(a.data[i + 2] - b.data[i + 2]) <= tolerance) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    if (right < 0) return null;
    const scale = cm.getWidth() / a.width;
    return {
      x: Math.round((left + right + 1) / 2 * scale), y: Math.round((top + bottom + 1) / 2 * scale),
      w: Math.round((right - left + 1) * scale), h: Math.round((bottom - top + 1) * scale)
    };
  };
  // Share of non-white pixels ON SCREEN in a small box, well inside any selection outline.
  const inkOnScreen = (centre, half) => {
    const source = cm.getCanvas();
    const scale = source.width / cm.getWidth();
    const size = Math.max(1, Math.round(half * 2 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, Math.round((centre.x - half) * scale), Math.round((centre.y - half) * scale), size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0 && Math.min(data[i], data[i + 1], data[i + 2]) < 245) ink++;
    }
    return ink / (size * size);
  };

  // ── Pointer gestures (positions are fractions of the paper) ──
  const pointer = (type, [x, y]) => {
    const canvas = cm.getCanvas();
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 71, pointerType: 'touch', isPrimary: true,
      pressure: type === 'pointerup' ? 0 : .7, button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: r.left + r.width * x, clientY: r.top + r.height * y
    }));
  };
  const tap = async (at) => {
    pointer('pointerdown', at);
    pointer('pointerup', at);
    await wait(60);
  };
  // whileHeld runs before the finger lifts; its result is returned.
  const drag = async (from, to, whileHeld) => {
    pointer('pointerdown', from);
    for (let step = 1; step <= 8; step++) {
      pointer('pointermove', [from[0] + (to[0] - from[0]) * step / 8, from[1] + (to[1] - from[1]) * step / 8]);
    }
    let result;
    try { result = whileHeld && await whileHeld(); }
    finally { pointer('pointerup', to); }
    await wait(60);
    return result;
  };
  const undo = async () => {
    click('#btn-undo');
    await wait(60);
  };

  // ── Sticker controls ─────────────────────────────────────
  const useStickers = async () => {
    click('#family-make');
    must($('#tool-stamp').classList.contains('active'), 'Stickers tool did not activate');
    pickSticker();
    await wait(60);
  };
  // A resize button counts only when a child could really press it right now.
  const resizeButton = (name) => [...document.querySelectorAll('button, [role="button"]')].find((el) => {
    if ((el.getAttribute('aria-label') || el.textContent).trim() !== name || el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility !== 'visible') return false;
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }) || null;
  const bothButtons = () => {
    const smaller = resizeButton('Smaller sticker'), bigger = resizeButton('Bigger sticker');
    return smaller && bigger && { smaller, bigger };
  };
  const noButtons = () => !resizeButton('Smaller sticker') && !resizeButton('Bigger sticker');

  // ── Gallery helpers ──────────────────────────────────────
  // Replacing the paper may or may not ask first, depending on unsaved work.
  const confirmUntil = async (done, message) => {
    await waitFor(() => visible('#confirmDialog') || done(), message);
    if (visible('#confirmDialog')) {
      click('#confirmOk');
      await waitFor(done, message);
    }
    await wait(100);
  };
  const saveNewArtwork = async () => {
    const known = new Set((await Gallery.getAll()).map((art) => art.id));
    click('#btn-save');
    const saved = await waitFor(async () => (await Gallery.getAll()).find((art) => !known.has(art.id)), 'Save did not add the picture to My art');
    await wait(100); // let the click handler finish
    return saved;
  };
  const openArtwork = async (art) => {
    click('#btn-gallery');
    const button = await waitFor(() => [...document.querySelectorAll('#galleryGrid .gallery-item__open')]
      .find((el) => el.querySelector('img')?.src === art.thumbnail), 'saved picture is not in My art');
    button.click();
    await confirmUntil(() => !visible('#galleryModal'), 'saved picture did not open');
  };

  const A = [.3, .35], B = [.65, .6], C = [.25, .8], E = [.35, .3];

  try {
    const blank = picture();
    check(noButtons(), 'Resize buttons stay away until a sticker is selected');

    // ── Tap empty paper: place ──
    await useStickers();
    click('[data-size="28"]');
    await tap(A);
    const placed = picture();
    const first = await difference(blank, placed);
    must(first, 'Tapping empty paper did not place a sticker');
    const paper = ([x, y]) => ({ x: x * cm.getWidth(), y: y * cm.getHeight() });
    check(Math.hypot(first.x - paper(A).x, first.y - paper(A).y) < first.w * .3, 'Tapping empty paper places the sticker under the finger', first);
    const core = first.w * .15;
    must(inkOnScreen(first, core) > .5, 'Sticker has no solid centre to measure; this browser needs an emoji font');

    // Where the sticker's painted centre belongs when it is held at a position.
    const centreAt = (at) => ({
      x: first.x - paper(A).x + paper(at).x, y: first.y - paper(A).y + paper(at).y
    });
    // The box covers ALL ink, so a copy left behind makes it too large.
    const onlyStickerIsAt = (bounds, at) => !!bounds
      && Math.abs(bounds.x - centreAt(at).x) <= 4 && Math.abs(bounds.y - centreAt(at).y) <= 4
      && Math.abs(bounds.w - first.w) <= 3 && Math.abs(bounds.h - first.h) <= 3;

    // ── Drag: move ──
    const followed = await drag(A, B, () => eventually(() =>
      inkOnScreen(centreAt(B), core) > .5 && inkOnScreen(centreAt(A), core) < .02));
    check(followed, 'Sticker visibly follows the finger while dragging');
    let bounds = await difference(blank, picture());
    check(onlyStickerIsAt(bounds, B), 'Dragging an existing sticker moves it without leaving a copy',
      { bounds, expected: centreAt(B) });

    // ── Undo the move ──
    await undo();
    check(picture() === placed, 'One undo restores the exact picture from before the move');
    await drag(A, B);
    bounds = await difference(blank, picture());
    check(onlyStickerIsAt(bounds, B), 'After undo the sticker can be picked up at its original position',
      { bounds, expected: centreAt(B) });

    // ── Select and resize ──
    const moved = picture();
    await tap(B);
    check(picture() === moved, 'Tapping an existing sticker selects it without changing the picture');
    if (check(await eventually(bothButtons), 'Selecting a sticker shows usable Smaller sticker and Bigger sticker buttons')) {
      const sizes = Object.values(bothButtons()).map((el) => el.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]);
      check(sizes.flat().every((side) => side >= 44), 'Resize buttons are at least 44px in both directions', sizes);

      const press = async (which) => {
        if (!bothButtons()) await tap(B); // undo is free to drop the selection
        const buttons = await waitFor(bothButtons, 'resize buttons for the selected sticker');
        buttons[which].click();
        await wait(60);
        return picture();
      };
      const normal = await difference(blank, moved);
      const steady = (b) => !!b && Math.abs(b.x - normal.x) <= 6 && Math.abs(b.y - normal.y) <= 6;

      const bigger = await press('bigger');
      const big = await difference(blank, bigger);
      check(steady(big) && big.w >= normal.w + 2 && big.h >= normal.h + 2, 'Bigger sticker enlarges it in place', { normal, big });
      const biggest = await press('bigger');
      check(biggest !== bigger, 'Bigger sticker can be pressed again');
      await undo();
      check(picture() === bigger, 'One undo reverts only the latest resize');
      await undo();
      check(picture() === moved, 'A second undo restores the exact original size');

      const small = await difference(blank, await press('smaller'));
      check(steady(small) && small.w <= normal.w - 2 && small.h <= normal.h - 2, 'Smaller sticker shrinks it in place', { normal, small });
      await undo();
      check(picture() === moved, 'One undo reverts Smaller sticker exactly');
    }

    // ── Empty paper still places while a sticker is selected ──
    let before = picture();
    await tap(C);
    bounds = await difference(before, picture());
    check(onlyStickerIsAt(bounds, C), 'Tapping empty paper adds another sticker and leaves the first alone', { bounds, expected: centreAt(C) });
    await undo();
    check(picture() === before, 'Undo removes only the second sticker');

    // ── A brush paints over stickers, never grabs them ──
    click('#family-draw');
    must($('#tool-paintbrush').classList.contains('active'), 'Brush did not activate');
    click('[data-size="4"]');
    check(await eventually(noButtons), 'Switching to the brush hides the resize buttons');
    before = picture();
    await drag(B, [B[0], .15]);
    bounds = await difference(before, picture());
    // A thin vertical line; a moved sticker would make the changed area sticker-wide.
    check(bounds && bounds.w <= 16 && bounds.h > cm.getHeight() * .2 && Math.abs(bounds.x - paper(B).x) <= 8,
      'A brush stroke starting on a sticker only draws a line', bounds);
    check(noButtons(), 'A brush stroke does not select the sticker');
    await undo();
    check(picture() === before, 'Undoing the brush stroke leaves the sticker picture exact');

    // ── Save, New, reopen, move again ──
    const saved = picture();
    const art = await saveNewArtwork();
    click('#btn-new');
    click('#paperScreen');
    await confirmUntil(() => !cm.isDirty(), 'New did not provide a blank sheet');
    check(picture() === blank, 'New gives completely blank paper');

    await openArtwork(art);
    check(await eventually(async () => !(await difference(saved, picture(), 2)), 3000), 'Reopening from My art shows the same picture');
    const reopened = picture();
    await useStickers();
    await drag(B, E);
    bounds = await difference(blank, picture());
    check(onlyStickerIsAt(bounds, E), 'A sticker in reopened art can be moved again', { bounds, expected: centreAt(E) });
    await undo();
    check(picture() === reopened, 'Undo after reopening restores the exact saved picture');

    // Raster erasers no longer remove an editable object. A reopened sticker
    // must have an explicit, undoable way to remove it.
    await tap(B);
    const remove = await eventually(() => resizeButton('Remove sticker'));
    if (check(remove, 'A selected sticker can be removed after reopening')) {
      remove.click();
      await wait(60);
      check(!(await difference(blank, picture(), 2)), 'Remove sticker clears it without leaving any pixels');
      await undo();
      check(picture() === reopened, 'Undo restores a removed sticker exactly');
    }
  } catch (error) {
    failures.push('Run stopped: ' + (error?.message || error));
  }

  if (failures.length) {
    throw new Error(`Movable sticker: ${failures.length} failed, ${passes.length} passed\n- ${failures.join('\n- ')}`);
  }
  return { passed: passes.length, checks: passes };
})();

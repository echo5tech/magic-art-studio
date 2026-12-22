/* Editable-project crash-recovery check. TWO-PHASE: run the same file twice in the same
   DISPOSABLE localhost tab with fresh storage, reloading the app in between.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
        npx agent-browser wait '#mainCanvas'
        npx agent-browser eval --stdin < tests/editable-recovery.browser.js   # phase 1 → { next: 'reload' }
        npx agent-browser reload
        npx agent-browser wait '#mainCanvas'
        npx agent-browser eval --stdin < tests/editable-recovery.browser.js   # phase 2 → { phase: 2, passed }
   Optional: repeat in a new fresh session with the browser network set offline before phase 1.
   Phase 1: layered drawing, one Save, more edits WITHOUT Save, waits until the recovery
            snapshot holding the last edit is committed in IndexedDB, stores expectations in
            sessionStorage and asks for a reload.
   Phase 2: accepts the real recovery prompt, checks the last edit, active layer and layer
            settings, then checks that Save updates the same gallery record.
   Never deletes or resets storage. Contract failures are collected, so one run reports all. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const KEY = 'magicart-test:editable-recovery';
  const passes = [];
  const failures = [];
  const check = (condition, message, detail) => {
    if (condition) passes.push(message);
    else failures.push(detail === undefined ? message : `${message} (got ${JSON.stringify(detail)})`);
  };
  const must = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (probe, message, timeout = 6000) => {
    const deadline = performance.now() + timeout;
    for (;;) {
      const value = await probe();
      if (value) return value;
      if (performance.now() > deadline) throw new Error('Timed out: ' + message);
      await wait(50);
    }
  };
  const $ = (selector) => document.querySelector(selector);
  const click = (selector) => {
    const el = $(selector);
    must(el, 'Missing control: ' + selector);
    el.click();
  };
  const visible = (selector) => !!$(selector)?.classList.contains('visible');

  await waitFor(() => window.CanvasManager?.getCanvas(), 'drawing app initialization');
  await waitFor(() => Gallery.getAll().then(() => true, () => false), 'gallery storage initialization');
  const cm = window.CanvasManager;
  must(document.body.classList.contains('mode-studio'), 'Open the app with ?mode=studio');

  // ── Pixel helpers ────────────────────────────────────────
  const snapshot = (layer) => layer.ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
  // Coarse premultiplied cell averages: tolerant of PNG round-trip nudges on
  // nearly transparent edge pixels, but any lost stroke or layer mix-up shows.
  const GRID_X = 24, GRID_Y = 16;
  const cells = (image) => {
    const sums = new Float64Array(GRID_X * GRID_Y * 4), counts = new Uint32Array(GRID_X * GRID_Y);
    const { width, height, data } = image;
    for (let y = 0; y < height; y++) {
      const row = Math.min(GRID_Y - 1, Math.floor(y * GRID_Y / height)) * GRID_X;
      for (let x = 0; x < width; x++) {
        const cell = row + Math.min(GRID_X - 1, Math.floor(x * GRID_X / width));
        const i = (y * width + x) * 4, a = data[i + 3];
        sums[cell * 4] += data[i] * a / 255;
        sums[cell * 4 + 1] += data[i + 1] * a / 255;
        sums[cell * 4 + 2] += data[i + 2] * a / 255;
        sums[cell * 4 + 3] += a;
        counts[cell] += 1;
      }
    }
    return Array.from(sums, (sum, i) => Math.round(sum / Math.max(1, counts[i >> 2]) * 10) / 10);
  };
  const sameCells = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 2);
  const describe = () => cm.getLayers().map((layer) => ({
    name: layer.name, visible: layer.visible, opacity: layer.opacity, cells: cells(snapshot(layer))
  }));
  const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const near = (data, i, rgb) => rgb.every((v, c) => Math.abs(data[i + c] - v) <= 6);
  // Share of stroke pixels that are present, opaque and the stroke's color.
  const strokeKept = (image, points, rgb) => points.filter(([x, y]) => {
    const i = (y * image.width + x) * 4;
    return image.data[i + 3] >= 200 && near(image.data, i, rgb);
  }).length / points.length;

  const draw = (color, points) => {
    const picker = $('#colorPicker');
    must(picker, 'Missing control: #colorPicker');
    picker.value = color;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    const layer = cm.getActiveLayer();
    const before = snapshot(layer);
    const canvas = cm.getCanvas();
    const r = canvas.getBoundingClientRect();
    points.forEach(([x, y], i) => {
      const last = i === points.length - 1;
      canvas.dispatchEvent(new PointerEvent(i === 0 ? 'pointerdown' : last ? 'pointerup' : 'pointermove', {
        bubbles: true, cancelable: true, pointerId: 72, pointerType: 'pen',
        pressure: .7, button: 0, buttons: last ? 0 : 1,
        clientX: r.left + r.width * x, clientY: r.top + r.height * y
      }));
    });
    const after = snapshot(layer);
    // Pixels this stroke newly painted, including strokes on opaque paper.
    const painted = [];
    const rgb = hex(color);
    for (let i = 3; i < after.data.length; i += 4) {
      if (after.data[i] === 255 && near(after.data, i - 3, rgb) &&
          (before.data[i] !== 255 || !near(before.data, i - 3, rgb))) {
        const p = (i - 3) / 4;
        painted.push([p % after.width, Math.floor(p / after.width)]);
      }
    }
    must(painted.length >= 20, `Stroke did not reach layer "${layer.name}"`);
    const step = Math.max(1, Math.floor(painted.length / 60));
    return painted.filter((_, i) => i % step === 0).slice(0, 60);
  };

  // ── Storage helpers (read-only access to the app's real database) ──
  const readStore = (storeName) => new Promise((resolve, reject) => {
    const request = indexedDB.open('MagicArtStudio'); // no version: never upgrades
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) { db.close(); resolve([]); return; }
      try {
        const tx = db.transaction([storeName], 'readonly');
        const all = tx.objectStore(storeName).getAll();
        tx.oncomplete = () => { db.close(); resolve(all.result || []); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      } catch (error) { db.close(); reject(error); }
    };
  });
  const savedAt = (record) => Date.parse(record?.savedAt ?? record?.date ?? '') || 0;
  const latestAutosave = async () => (await readStore('autosave'))
    .sort((a, b) => savedAt(b) - savedAt(a))[0] ?? null;
  const projectOf = (record) => [record?.project, record].find((p) => p && Array.isArray(p.layers)) ?? null;
  const decodeTo = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.onerror = () => reject(new Error('Stored layer could not be decoded'));
    img.src = src;
  });

  const signature = (art) => JSON.stringify(art);
  const changesSince = async (before) => {
    const old = new Map(before.map((art) => [art.id, signature(art)]));
    const now = await Gallery.getAll();
    return {
      count: now.length,
      added: now.filter((art) => !old.has(art.id)).map((art) => art.id),
      updated: now.filter((art) => old.has(art.id) && old.get(art.id) !== signature(art)).map((art) => art.id),
      removed: before.filter((art) => !now.some((other) => other.id === art.id)).map((art) => art.id)
    };
  };
  const save = async () => {
    const before = await Gallery.getAll();
    click('#btn-save');
    const changes = await waitFor(async () => {
      const result = await changesSince(before);
      return (result.added.length || result.updated.length) && result;
    }, 'Save did not write to the gallery');
    await wait(100); // let the click handler finish, it ignores overlapping saves
    return { ...changes, before: before.length };
  };

  const stored = JSON.parse(sessionStorage.getItem(KEY) || 'null');

  // ════════════════════════════════════════════════════════
  // Phase 1: draw, save once, keep editing, await the recovery snapshot
  // ════════════════════════════════════════════════════════
  if (!stored) {
    await wait(800); // initial layout resize and any recovery prompt
    must(!cm.isDirty() && cm.getLayers().length === 1 && !visible('#confirmDialog') && !$('.modal-overlay.visible'),
      'Needs a fresh session: blank paper, no recovery prompt, no open dialog');

    click('#tool-paintbrush');
    const slider = $('#sizeSlider');
    must(slider, 'Missing control: #sizeSlider');
    slider.value = '24';
    slider.dispatchEvent(new Event('input', { bubbles: true }));

    draw('#e07040', [[.15, .2], [.3, .25], [.45, .2], [.6, .25]]);
    const sky = cm.addLayer('Sky');
    draw('#3070d0', [[.2, .5], [.4, .45], [.6, .5], [.8, .45]]);
    const notes = cm.addLayer('Notes');
    draw('#30a050', [[.2, .75], [.4, .8], [.6, .75], [.8, .8]]);
    const ink = cm.addLayer('Ink');
    draw('#202020', [[.3, .3], [.4, .5], [.5, .65], [.6, .8]]);
    cm.setLayerOpacity(sky.id, .5);
    cm.setLayerOpacity(notes.id, .8);
    cm.setLayerVisible(notes.id, false);
    must(cm.getLayers().map(l => l.name).join('|') === 'Background|Sky|Notes|Ink', 'Test layers were not arranged as intended');

    const firstSave = await save();
    check(firstSave.added.length === 1 && firstSave.updated.length === 0, 'First Save adds one gallery record', firstSave);
    must(firstSave.added.length === 1, 'First Save created no single record');
    const artworkId = firstSave.added[0];
    const savedRecord = signature(await Gallery.getById(artworkId));

    // Unsaved edits: a stroke on a middle layer (so "top" or "bottom" is wrong
    // for the active layer) plus a layer-setting change.
    const autosaveBefore = signature(await latestAutosave());
    cm.setActiveLayer(sky.id);
    const lastColor = '#902060';
    const lastStroke = draw(lastColor, [[.7, .12], [.75, .2], [.8, .28], [.88, .34]]);
    cm.setLayerOpacity(ink.id, .55);
    const editedAt = Date.now();
    const expected = describe();
    const activeIndex = cm.getLayers().findIndex((l) => l.id === cm.getActiveLayerId());
    const { width: pixelWidth, height: pixelHeight } = sky.canvas;

    // Durable: committed in IndexedDB (read on a separate connection) and newer than the last edit.
    let recovery = null;
    try {
      recovery = await waitFor(async () => {
        const record = await latestAutosave();
        if (!record || signature(record) === autosaveBefore) return null;
        if (record.savedAt && savedAt(record) < editedAt) return null;
        const project = projectOf(record);
        if (project && project.layers.length !== expected.length) return null;
        // A layered snapshot must already carry the last setting change
        if (project && Math.abs(project.layers[3]?.opacity - .55) > .005) return null;
        return record;
      }, 'no recovery snapshot written after the unsaved edits', 10000);
    } catch (error) {
      failures.push(error.message);
    }
    if (recovery) {
      passes.push('Unsaved edits reach a committed recovery snapshot in IndexedDB');
      const project = projectOf(recovery);
      check(project, 'Recovery snapshot keeps the layers, not a flattened picture', Object.keys(recovery));
      if (project) {
        check(JSON.stringify(project.layers.map(l => l.name)) === JSON.stringify(expected.map(l => l.name)),
          'Recovery snapshot keeps layer names and order', project.layers.map(l => l.name));
        check(project.activeLayer === activeIndex, 'Recovery snapshot records the active layer', project.activeLayer);
        check(project.layers.every((l, i) => l.visible === expected[i].visible && Math.abs(l.opacity - expected[i].opacity) < .005),
          'Recovery snapshot keeps layer visibility and opacity', project.layers.map(l => [l.name, l.visible, l.opacity]));
        try {
          const skyImage = await decodeTo(project.layers[1].image);
          check(strokeKept(skyImage, lastStroke, hex(lastColor)) >= .9, 'Recovery snapshot holds the last unsaved stroke on its layer');
        } catch (error) {
          failures.push('Recovery snapshot layer unreadable: ' + error.message);
        }
      }
    }
    check($('#saveStatus')?.dataset.state === 'saved', 'Status tells the artist the work is kept on this device',
      $('#saveStatus')?.textContent);
    check(signature(await Gallery.getById(artworkId)) === savedRecord, 'Unsaved edits do not rewrite the saved gallery record');

    if (failures.length) {
      throw new Error(`Editable recovery phase 1: ${failures.length} failed, ${passes.length} passed\n- ${failures.join('\n- ')}`);
    }
    sessionStorage.setItem(KEY, JSON.stringify({
      phase: 'recover', artworkId, savedRecord, galleryCount: firstSave.count, online: navigator.onLine,
      pixelWidth, pixelHeight, activeIndex, activeName: 'Sky',
      layers: expected, lastStroke, lastColor
    }));
    return {
      phase: 1, passed: passes.length, checks: passes, online: navigator.onLine,
      next: 'Reload the app in this same tab (npx agent-browser reload), wait for #mainCanvas, then run this file again.'
    };
  }

  // ════════════════════════════════════════════════════════
  // Phase 2: accept the recovery prompt, verify, save to the same record
  // ════════════════════════════════════════════════════════
  sessionStorage.removeItem(KEY); // one attempt per phase-1 run; a rerun starts over
  must(stored.phase === 'recover', 'Unknown test state in sessionStorage: ' + KEY);
  check(navigator.onLine === stored.online, 'Network state matches phase 1', { phase1: stored.online, now: navigator.onLine });
  try {
    const galleryBefore = await Gallery.getAll();
    await waitFor(() => visible('#confirmDialog'), 'the app did not offer to restore the unsaved drawing', 8000);
    passes.push('Reload offers to restore the unsaved drawing');
    click('#confirmOk');
    const names = stored.layers.map(l => l.name);
    await waitFor(() => !visible('#confirmDialog') &&
      JSON.stringify(cm.getLayers().map(l => l.name)) === JSON.stringify(names), 'layers', 8000).catch(() => {});
    await wait(300);

    const actual = describe();
    const byName = (name) => actual.find((layer) => layer.name === name);
    check(JSON.stringify(actual.map(l => l.name)) === JSON.stringify(names),
      'Recovery restores layer names and order', actual.map(l => l.name));
    check(stored.layers.every((l) => byName(l.name)?.visible === l.visible),
      'Recovery restores layer visibility', actual.map(l => [l.name, l.visible]));
    check(stored.layers.every((l) => Math.abs((byName(l.name)?.opacity ?? -1) - l.opacity) < .005),
      'Recovery restores layer opacity, including the unsaved change', actual.map(l => [l.name, l.opacity]));
    const lost = stored.layers.filter((l) => !byName(l.name) || !sameCells(byName(l.name).cells, l.cells)).map(l => l.name);
    check(lost.length === 0, "Recovery restores every layer's own pixels", { lost });
    const active = cm.getActiveLayer();
    check(active?.name === stored.activeName && cm.getLayers().indexOf(active) === stored.activeIndex,
      'Recovery restores the active layer', active?.name);
    const sky = cm.getLayers().find((l) => l.name === stored.activeName);
    check(sky && sky.canvas.width === stored.pixelWidth && sky.canvas.height === stored.pixelHeight,
      'Recovery restores the picture size', sky && [sky.canvas.width, sky.canvas.height]);
    check(sky && strokeKept(snapshot(sky), stored.lastStroke, hex(stored.lastColor)) >= .9,
      'Recovery keeps the last unsaved stroke on its layer');
    check(cm.isDirty(), 'Recovered edits still count as unsaved');

    const afterRestore = await changesSince(galleryBefore);
    check(afterRestore.added.length === 0 && afterRestore.removed.length === 0 && afterRestore.updated.length === 0,
      'Restoring does not touch the gallery', afterRestore);
    check(signature(await Gallery.getById(stored.artworkId)) === stored.savedRecord,
      'Saved record still holds the pre-crash save until Save');

    const recoveredSave = await save();
    check(recoveredSave.count === recoveredSave.before && recoveredSave.added.length === 0 && recoveredSave.removed.length === 0,
      'Saving recovered work keeps the gallery count', recoveredSave);
    check(recoveredSave.updated.length === 1 && recoveredSave.updated[0] === stored.artworkId,
      'Saving recovered work updates the same record ID', { expected: stored.artworkId, updated: recoveredSave.updated, added: recoveredSave.added });
  } catch (error) {
    failures.push('Run stopped: ' + (error?.message || error));
  }

  if (failures.length) {
    throw new Error(`Editable recovery phase 2: ${failures.length} failed, ${passes.length} passed\n- ${failures.join('\n- ')}`);
  }
  return { phase: 2, passed: passes.length, checks: passes, online: navigator.onLine };
})();

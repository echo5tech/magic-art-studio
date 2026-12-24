/* Editable-project regression checks for a DISPOSABLE localhost session with fresh storage.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
        npx agent-browser wait '#mainCanvas'
        npx agent-browser eval --stdin < tests/editable-projects.browser.js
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

  // ── Setup ────────────────────────────────────────────────
  await waitFor(() => window.CanvasManager?.getCanvas(), 'drawing app initialization');
  await waitFor(() => Gallery.getAll().then(() => true, () => false), 'gallery storage initialization');
  await wait(500); // initial layout resize and any recovery prompt
  const cm = window.CanvasManager;
  must(document.body.classList.contains('mode-studio'), 'Open the app with ?mode=studio');
  must(!cm.isDirty() && cm.getLayers().length === 1 && !visible('#confirmDialog') && !document.querySelector('.modal-overlay.visible'),
    'Needs a fresh session: blank paper, no recovery prompt, no open dialog');

  // ── Drawing helpers ──────────────────────────────────────
  const snapshot = (layer) => layer.ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
  const capture = () => cm.getLayers().map((layer) => ({
    name: layer.name, visible: layer.visible, opacity: layer.opacity, pixels: snapshot(layer)
  }));
  // Premultiplied comparison: a lossless PNG round trip may nudge the color of
  // nearly transparent edge pixels, which is invisible and not a lost layer.
  const samePixels = (a, b) => {
    if (a.width !== b.width || a.height !== b.height) return false;
    for (let i = 0; i < a.data.length; i += 4) {
      const aa = a.data[i + 3], ba = b.data[i + 3];
      if (Math.abs(aa - ba) > 2) return false;
      for (let c = 0; c < 3; c++) {
        if (Math.abs(a.data[i + c] * aa - b.data[i + c] * ba) > 2 * 255) return false;
      }
    }
    return true;
  };
  const draw = (color, points) => {
    const picker = $('#colorPicker');
    picker.value = color;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    const layer = cm.getActiveLayer();
    const before = snapshot(layer);
    const canvas = cm.getCanvas();
    const r = canvas.getBoundingClientRect();
    points.forEach(([x, y], i) => {
      const last = i === points.length - 1;
      canvas.dispatchEvent(new PointerEvent(i === 0 ? 'pointerdown' : last ? 'pointerup' : 'pointermove', {
        bubbles: true, cancelable: true, pointerId: 71, pointerType: 'pen',
        pressure: .7, button: 0, buttons: last ? 0 : 1,
        clientX: r.left + r.width * x, clientY: r.top + r.height * y
      }));
    });
    must(!samePixels(before, snapshot(layer)), `Stroke did not reach layer "${layer.name}"`);
  };

  // ── Gallery helpers ──────────────────────────────────────
  const signature = (art) => JSON.stringify([art.date, art.name, art.thumbnail, art.fullImage]);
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
    return changes;
  };
  const checkSameRecord = (changes, id, before, action) => {
    check(changes.count === before && changes.added.length === 0 && changes.removed.length === 0,
      `${action} keeps the gallery count`, { before, after: changes.count, added: changes.added });
    check(changes.updated.length === 1 && changes.updated[0] === id,
      `${action} updates the same record ID`, { expected: id, updated: changes.updated, added: changes.added });
  };
  // Replacing the paper may or may not ask first, depending on unsaved work.
  const confirmUntil = async (done, message) => {
    await waitFor(() => visible('#confirmDialog') || done(), message);
    if (visible('#confirmDialog')) {
      click('#confirmOk');
      await waitFor(done, message);
    }
    await wait(100);
  };
  const newPicture = () => {
    click('#btn-new');
    click('#paperScreen');
    return confirmUntil(() => cm.getLayers().length === 1 && !cm.isDirty(), 'New did not provide a blank sheet');
  };
  const openArtwork = async (id) => {
    const art = await Gallery.getById(id);
    must(art, 'Gallery record disappeared: ' + id);
    click('#btn-gallery');
    await wait(250); // the grid keeps its previous cards until storage answers
    const button = await waitFor(() => [...document.querySelectorAll('#galleryGrid .gallery-item__open')]
      .find((el) => el.querySelector('img')?.src === art.thumbnail), 'saved artwork is not in My art: ' + id);
    button.click();
    await confirmUntil(() => !visible('#galleryModal'), 'saved artwork did not open: ' + id);
  };
  const checkLayers = async (expected, action) => {
    // Bounded grace period in case layer images are decoded after the dialog closes.
    await waitFor(() => cm.getLayers().length === expected.length, 'layers', 2500).catch(() => {});
    await wait(150);
    const actual = capture();
    const byName = (name) => actual.find((layer) => layer.name === name);
    check(actual.length === expected.length, `${action} keeps ${expected.length} layers`, actual.length);
    check(JSON.stringify(actual.map(l => l.name)) === JSON.stringify(expected.map(l => l.name)),
      `${action} keeps layer names and order`, actual.map(l => l.name));
    check(expected.every((l) => byName(l.name)?.visible === l.visible),
      `${action} keeps layer visibility`, actual.map(l => [l.name, l.visible]));
    check(expected.every((l) => Math.abs((byName(l.name)?.opacity ?? -1) - l.opacity) < .005),
      `${action} keeps layer opacity`, actual.map(l => [l.name, l.opacity]));
    const lost = expected.filter((l) => !byName(l.name) || !samePixels(byName(l.name).pixels, l.pixels)).map(l => l.name);
    check(lost.length === 0, `${action} keeps every layer's own pixels`, { lost });
  };

  // An artwork exactly as the flattened-image gallery stored it.
  const seedLegacyArtwork = (color = '#204080', extra = {}) => {
    const flat = document.createElement('canvas');
    flat.width = cm.getCanvas().width;
    flat.height = cm.getCanvas().height;
    const thumb = document.createElement('canvas');
    thumb.width = 120;
    thumb.height = Math.max(1, Math.round(120 * flat.height / flat.width));
    for (const canvas of [flat, thumb]) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e0a030';
      ctx.fillRect(Math.floor(canvas.width / 2), 0, canvas.width, canvas.height);
    }
    const record = {
      thumbnail: thumb.toDataURL('image/png'), fullImage: flat.toDataURL('image/png'),
      name: 'Old raster artwork', date: new Date().toISOString(), ...extra
    };
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('MagicArtStudio'); // no version: use whatever the app created
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        try {
          // My art lists from 'artmeta', which always changes together with 'artworks'
          const tx = db.transaction(['artworks', 'artmeta'], 'readwrite');
          const add = tx.objectStore('artworks').add(record);
          add.onsuccess = () => tx.objectStore('artmeta').put(
            { id: add.result, name: record.name, date: record.date, thumbnail: record.thumbnail, bookId: 'book-1' });
          tx.oncomplete = () => { db.close(); resolve(add.result); };
          tx.onabort = () => { db.close(); reject(tx.error); };
        } catch (error) { db.close(); reject(error); }
      };
    });
  };

  try {
    const legacyId = await seedLegacyArtwork();
    const legacySignature = signature(await Gallery.getById(legacyId));

    // ── A Studio picture whose layers cannot survive flattening ──
    click('#tool-paintbrush');
    const slider = $('#sizeSlider');
    slider.value = '24';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    draw('#e07040', [[.15, .2], [.3, .25], [.45, .2], [.6, .25]]);
    const wash = cm.addLayer('Color wash');
    draw('#3070d0', [[.2, .5], [.4, .45], [.6, .5], [.8, .45]]);
    const secret = cm.addLayer('Secret sketch');
    draw('#30a050', [[.2, .75], [.4, .8], [.6, .75], [.8, .8]]);
    const ink = cm.addLayer('Ink');
    draw('#202020', [[.3, .3], [.4, .5], [.5, .65], [.6, .8]]);
    cm.setLayerOpacity(wash.id, .35);
    cm.setLayerOpacity(secret.id, .8);
    cm.setLayerVisible(secret.id, false);
    cm.moveLayer(ink.id, -1); // stacking order now differs from creation order
    must(cm.getLayers().map(l => l.name).join('|') === 'Background|Color wash|Ink|Secret sketch', 'Test layers were not arranged as intended');

    // ── Repeated Save ──
    const firstSave = await save();
    check(firstSave.added.length === 1 && firstSave.updated.length === 0, 'First Save adds one gallery record', firstSave);
    must(firstSave.added.length > 0, 'First Save created no record');
    const projectId = firstSave.added[0];

    cm.setActiveLayer(ink.id);
    draw('#902060', [[.7, .15], [.75, .25], [.8, .3], [.85, .35]]);
    const project = capture();
    const secondSave = await save();
    checkSameRecord(secondSave, projectId, firstSave.count, 'Saving the same picture again');
    await checkLayers(project, 'Save');
    // Without same-record saves the newest copy holds the latest edit; open that one,
    // so lost layers are reported independently from duplicate records.
    let latestId = secondSave.added[0] ?? projectId;

    // ── New ──
    let before = await Gallery.getAll();
    await newPicture();
    let changes = await changesSince(before);
    check(changes.added.length === 0 && changes.removed.length === 0, 'New does not duplicate an already saved picture', changes);

    draw('#d02020', [[.2, .2], [.5, .5], [.6, .7], [.8, .8]]);
    before = await Gallery.getAll();
    const projectSignature = signature(await Gallery.getById(latestId));
    const doodleSave = await save();
    check(doodleSave.added.length === 1 && doodleSave.count === before.length + 1, 'A new picture gets its own gallery record', doodleSave);
    check(signature(await Gallery.getById(latestId)) === projectSignature, 'Saving a new picture leaves the previous one untouched');

    // ── Reopen the layered picture from My art ──
    before = await Gallery.getAll();
    await openArtwork(latestId);
    changes = await changesSince(before);
    check(changes.added.length === 0 && changes.removed.length === 0, 'Opening saved art does not duplicate the picture being replaced', changes);
    await checkLayers(project, 'Reopening from My art');

    // ── Keep editing the reopened picture ──
    const reopenedInk = cm.getLayers().find((layer) => layer.name === 'Ink');
    if (reopenedInk) cm.setActiveLayer(reopenedInk.id);
    draw('#108080', [[.1, .9], [.2, .85], [.3, .9], [.4, .85]]);
    const edited = capture();
    before = await Gallery.getAll();
    const editedSave = await save();
    checkSameRecord(editedSave, latestId, before.length, 'Saving a reopened picture');
    latestId = editedSave.added[0] ?? latestId;

    // ── Old flattened artwork ──
    await openArtwork(legacyId);
    await wait(300);
    const near = (pixel, rgb) => [pixel.r, pixel.g, pixel.b].every((value, i) => Math.abs(value - rgb[i]) <= 3);
    const left = cm.getPixel(cm.getWidth() * .25, cm.getHeight() * .5);
    const right = cm.getPixel(cm.getWidth() * .75, cm.getHeight() * .5);
    const legacyLayers = cm.getLayers();
    check(legacyLayers.length === 1 && legacyLayers[0].visible && legacyLayers[0].opacity === 1,
      'Old raster art opens as one visible layer', legacyLayers.map(l => [l.name, l.visible, l.opacity]));
    check(near(left, [32, 64, 128]) && near(right, [224, 160, 48]), 'Old raster art keeps its picture', { left, right });
    check(signature(await Gallery.getById(legacyId)) === legacySignature, 'Opening old raster art leaves its stored picture unchanged');

    // ── Switching pictures keeps the later edit and its layers ──
    await openArtwork(latestId);
    await checkLayers(edited, 'Reopening after another edit');

    // ── Changes to layer settings alone are saved work too ──
    const layerNamed = (name) => cm.getLayers().find((layer) => layer.name === name);
    must(layerNamed('Color wash') && layerNamed('Ink'), 'Layered picture is not open');
    cm.setLayerOpacity(layerNamed('Color wash').id, .6);
    cm.setActiveLayer(layerNamed('Color wash').id);
    const adjusted = capture();
    await wait(2200); // autosave delay plus encoding
    const recovery = await Gallery.getAutosave();
    check(recovery?.galleryId === latestId && recovery.gallerySaved === false && recovery.project?.layers.length === 4,
      'Recovery keeps the layers and gallery ID of an edited picture',
      [recovery?.galleryId, recovery?.gallerySaved, recovery?.project?.layers.length]);
    before = await Gallery.getAll();
    await newPicture();
    changes = await changesSince(before);
    check(changes.added.length === 0 && changes.updated.length === 1 && changes.updated[0] === latestId,
      'New archives a layer-settings change into the same record', changes);
    await openArtwork(latestId);
    await checkLayers(adjusted, 'Reopening after a layer-settings change');
    check(cm.getActiveLayer().name === 'Color wash', 'Reopening keeps the active layer', cm.getActiveLayer().name);

    // ── Unreadable layers fall back to the flat picture, without overwriting them ──
    const brokenId = await seedLegacyArtwork('#802040', { project: { version: 1, layers: [{ image: 'broken' }] } });
    const brokenSignature = signature(await Gallery.getById(brokenId));
    await openArtwork(brokenId);
    check(cm.getLayers().length === 1 && near(cm.getPixel(cm.getWidth() * .25, cm.getHeight() * .5), [128, 32, 64]),
      'Unreadable layers open as the flat picture');
    const copy = await save();
    check(copy.added.length === 1 && copy.updated.length === 0 && signature(await Gallery.getById(brokenId)) === brokenSignature,
      'Saving a flat fallback leaves the original record alone', copy);

    // ── An ID that no longer exists is not brought back ──
    const missingId = 1e9;
    const source = await Gallery.getById(brokenId);
    const replacementId = await Gallery.save(source.thumbnail, source.fullImage, 'Replacement', { id: missingId });
    check(replacementId !== missingId && !(await Gallery.getById(missingId)), 'Saving never revives a deleted gallery ID', replacementId);
  } catch (error) {
    failures.push('Run stopped: ' + (error?.message || error));
  }

  if (failures.length) {
    throw new Error(`Editable projects: ${failures.length} failed, ${passes.length} passed\n- ${failures.join('\n- ')}`);
  }
  return { passed: passes.length, checks: passes };
})();

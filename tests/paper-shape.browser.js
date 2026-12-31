/* Paper that follows the screen, and paper with a chosen shape. Turning or folding the device
   adds blank paper around a picture and takes it away again. Needs fresh storage and the CI
   harness (tests/ci/browser.mjs), which gives the page testViewport(width, height) to turn it.
   Run: cd tests/ci && node build.mjs && node browser.mjs paper-shape */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  if (!window.testViewport) throw new Error('Run through tests/ci/browser.mjs.');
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
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (probe, message, timeout = 8000) => {
    for (const end = performance.now() + timeout; performance.now() < end; await wait(30)) {
      const value = await probe();
      if (value) return value;
    }
    throw new Error('Timed out: ' + message);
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
    // Pictures from before our own drawings hold emoji. The browser draws those
    // exactly alike anywhere on the paper, so exact comparisons use one.
    window.Tools.Stamp.setSticker('🐱');
  };
  const canvas = cm.getCanvas();
  const studio = document.body.classList.contains('mode-studio');
  if (cm.isDirty() || (await Gallery.getAll()).length || await Gallery.getAutosave()) {
    throw new Error('Start with blank paper and fresh browser storage.');
  }

  const TALL = [innerWidth, innerHeight], WIDE = [innerHeight, innerWidth];
  // The paper follows 200 ms after the last change of size, which can come late
  // on a busy computer. This timer starts again with each change, like the
  // app's own, so it always goes off after it.
  let settled = () => {}, timer;
  const changed = () => { clearTimeout(timer); timer = setTimeout(() => settled(), 320); };
  window.addEventListener('resize', changed);
  new ResizeObserver(changed).observe(document.querySelector('#canvasContainer'));
  const frame = () => new Promise(requestAnimationFrame);
  const turn = async ([width, height], settle) => {
    await window.testViewport(width, height);
    await waitFor(() => innerWidth === width && innerHeight === height, `viewport ${width}x${height}`);
    if (settle !== undefined) return wait(settle);
    await frame();
    await frame();   // by now the app has heard of the new size
    await new Promise(resolve => { settled = resolve; changed(); });
  };
  const picture = () => cm.exportDataURL();
  const size = () => [cm.getWidth(), cm.getHeight()];
  const layerPixels = layer => {
    const { ctx, canvas } = layer || cm.getActiveLayer();
    return { width: canvas.width, height: canvas.height, data: new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer) };
  };
  const isInk = pixel => pixel !== 0xffffffff && pixel >>> 24 !== 0;
  const ink = layer => layerPixels(layer).data.reduce((n, pixel) => n + isInk(pixel), 0);
  /** Middle of the ink, in logical px. */
  const inkCentre = () => {
    const { width, data } = layerPixels();
    let left = Infinity, right = -1, top = Infinity, bottom = -1;
    data.forEach((pixel, i) => {
      if (!isInk(pixel)) return;
      const x = i % width, y = Math.floor(i / width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    });
    return { x: (left + right + 1) / 2 / cm.getDPR(), y: (top + bottom + 1) / 2 / cm.getDPR() };
  };
  /** Share of the space around the paper that the paper covers. */
  const coverage = () => {
    const paper = canvas.getBoundingClientRect();
    const box = $('#canvasContainer');
    const pad = box.clientWidth < 560 || box.clientHeight < 480 ? 12 : 24;
    return paper.width * paper.height / ((box.clientWidth - pad * 2) * (box.clientHeight - pad * 2));
  };
  const pointer = (type, [x, y]) => {
    const rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, pressure: .6,
      button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y
    }));
  };
  /** Points are fractions of the paper. */
  const stroke = (...points) => {
    pointer('pointerdown', points[0]);
    points.slice(1).forEach(point => pointer('pointermove', point));
    pointer('pointerup', points[points.length - 1]);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const near = (a, b, slack) => Math.hypot(a.x - b.x, a.y - b.y) <= slack;
  const undoCount = () => cm.getHistoryStats().undoCount;
  const fresh = async () => {
    click('#btn-new');
    click('#paperScreen');
    await waitFor(() => !cm.isDirty() && !cm.canUndo(), 'fresh paper');
    click('#tool-paintbrush');
  };

  // ── Turning adds paper and takes it away ─────────────────
  await wait(300);
  click('#tool-paintbrush');
  stroke([.2, .2], [.8, .5]);
  const tall = size(), drawn = picture(), revision = cm.getRevision(), inkDrawn = ink();
  await turn(WIDE);
  assert(size()[0] > tall[0] && size()[0] > size()[1], 'Turning makes the paper wide', size());
  assert(coverage() > .9, 'and it fills the space again', coverage());
  assert(ink() === inkDrawn && picture() === drawn, 'The picture itself keeps every pixel, and its shape until the new paper is used');
  assert(cm.getRevision() === revision && undoCount() === 1, 'Turning is neither a change nor an undo step');
  const wide = size();
  click('#btn-resize');
  assert(same([$('#paperWidth').valueAsNumber, $('#paperHeight').valueAsNumber], tall),
    'Resize starts with the saved picture size, without spare paper from rotation');
  click('[data-paper="1:1"]');
  assert($('#paperWidth').valueAsNumber === Math.max(...tall), 'Square fits the picture without extra margins');
  click('#paperClose');
  await turn(TALL);
  assert(same(size(), tall) && picture() === drawn, 'Turning back gives the same paper', size());
  for (let i = 0; i < 3; i++) { await turn(WIDE, 260); await turn(TALL, 260); }
  assert(same(size(), tall) && picture() === drawn && ink() === inkDrawn, 'however often it is turned');

  // ── Drawing on the added paper ───────────────────────────
  await turn(WIDE);
  assert(same(size(), wide), 'The wide paper is the same each time', size());
  stroke([.45, .5], [.55, .55]);
  const inside = picture();
  await turn(TALL);
  assert(same(size(), tall) && picture() === inside && undoCount() === 2, 'A stroke on the old part leaves the shape alone');
  cm.undo();
  assert(picture() === drawn, 'Undo works on paper that has been turned');
  cm.redo();
  assert(picture() === inside, 'and so does redo');
  await turn(WIDE);
  stroke([.03, .3], [.08, .7]);
  const grown = picture(), inkGrown = ink();
  await turn(TALL);
  assert(ink() === inkGrown && picture() === grown, 'Ink on the added paper is never cut off when turning back');
  assert(size()[0] >= wide[0], 'so that paper stays', size());
  while (cm.canUndo()) cm.undo();
  assert(ink() === 0, 'Everything can be undone on the grown paper');
  await turn(WIDE);
  while (cm.canRedo()) cm.redo();
  assert(ink() === inkGrown && picture() === grown, 'and redone after another turn');

  // ── A stroke that starts before the paper has followed ───
  await fresh();
  await turn(TALL);
  stroke([.3, .3], [.6, .4]);
  await turn(WIDE, 40);
  pointer('pointerdown', [.4, .5]);
  pointer('pointermove', [.45, .6]);
  await wait(400);
  assert(cm.isStrokeActive() && !same(size(), wide), 'The paper waits for the finger to lift');
  const underway = ink();
  pointer('pointermove', [.5, .6]);
  pointer('pointerup', [.5, .6]);
  await wait(320);
  assert(undoCount() === 2 && ink() >= underway && coverage() > .9, 'Then it follows, with the stroke on it', coverage());

  // ── Stickers and shapes ──────────────────────────────────
  await fresh();
  await turn(TALL);
  click('#family-make');
  pickSticker();
  stroke([.3, .4]);
  stroke([.7, .7]);
  const chosen = cm.getSelectedSticker();
  const stickers = JSON.stringify(cm.snapshotProject().stickers), stuck = picture();
  const spot = s => { const r = canvas.getBoundingClientRect(); return { x: s.x / cm.getWidth() * r.width + r.left, y: s.y / cm.getHeight() * r.height + r.top }; };
  await turn(WIDE);
  const after = cm.getSelectedSticker();
  assert(after?.id === chosen.id && cm.stickerAt(after.x, after.y)?.id === chosen.id && after.x > chosen.x, 'Stickers move with the picture and stay selected');
  assert(JSON.stringify(cm.snapshotProject().stickers) === stickers, 'and are stored exactly where they were, so the picture does not count as changed');
  assert(picture() === stuck, 'with the same picture');
  assert(spot(after).x > 0 && spot(after).x < innerWidth, 'on the screen');
  cm.undo();
  cm.undo();
  cm.redo();
  cm.redo();
  assert(cm.snapshotProject().stickers.length === 2 && picture() === stuck, 'Placing stickers can be undone after turning');
  stroke([.05, .5]);   // on added paper
  const placed = cm.snapshotProject().stickers.length;
  await turn(TALL);
  assert(placed === 3 && cm.snapshotProject().stickers.length === 3 && size()[0] >= wide[0], 'A sticker on the added paper keeps it');

  // Our own drawings: the browser smooths their edges by where they lie on the
  // paper, so a few edge pixels may differ by an amount that nobody can see
  await fresh();
  await turn(TALL);
  click('#family-make');
  pickSticker();
  const pixels = async () => {
    const image = new Image();
    image.src = picture();
    await image.decode();
    const board = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    board.getContext('2d').drawImage(image, 0, 0);
    return board.getContext('2d').getImageData(0, 0, board.width, board.height);
  };
  [[.25, .3], [.7, .35], [.4, .7]].forEach(([x, y], i) => {
    cm.holdSticker(cm.newSticker('🐱', x * cm.getWidth(), y * cm.getHeight(), 72, 1, ['animal-cat', 'garden-bunny', 'smiling-sun'][i]));
    cm.releaseSticker(true);
  });
  const drawnStored = JSON.stringify(cm.snapshotProject().stickers), upright = await pixels();
  await turn(WIDE);
  const turned = await pixels();
  const off = upright.data.map((value, i) => Math.abs(value - turned.data[i]));
  assert(JSON.stringify(cm.snapshotProject().stickers) === drawnStored && upright.width === turned.width && upright.height === turned.height &&
    off.every(value => value <= 32) && off.filter(Boolean).length < off.length * .001, 'Drawn stickers look the same after turning', [off.reduce((a, b) => Math.max(a, b)), off.filter(Boolean).length]);

  // ── Rubbing out where nothing is ─────────────────────────
  await fresh();
  await turn(TALL);
  stroke([.3, .3], [.6, .4]);
  const unrubbed = picture();
  await turn(WIDE);
  click('#family-eraser');
  stroke([.04, .3], [.08, .7]);          // blank added paper only
  stroke([.02, .5], [.45, .5]);          // and on into the picture
  const rubbed = picture();
  await turn(TALL);
  assert(same(size(), tall) && picture() === rubbed, 'Rubbing out blank added paper does not make it part of the picture', size());
  while (cm.canUndo()) cm.undo();
  cm.redo();
  assert(picture() === unrubbed, 'and leaves undo and redo in order');
  while (cm.canRedo()) cm.redo();
  assert(picture() === rubbed, 'to the last step');

  // ── Stickers over the edge ───────────────────────────────
  await fresh();
  await turn(TALL);
  click('#family-make');
  pickSticker();
  stroke([.98, .5]);   // cut off by the edge of the paper
  // As far out as a finger can drag it
  cm.holdSticker({ ...cm.getSelectedSticker(), x: 1e6 });
  cm.releaseSticker(true);
  const cut = picture(), cutStored = JSON.stringify(cm.snapshotProject().stickers);
  assert(JSON.parse(cutStored)[0].x === tall[0], 'Test setup: the middle of the sticker is on the edge');
  await turn(WIDE);
  assert(JSON.stringify(cm.snapshotProject().stickers) === cutStored, 'A sticker on the edge is stored exactly where it was');
  assert(picture() === cut, 'A sticker that was cut off by the edge stays cut off when turned');
  /** Sticker ink right beside the picture's old edge, as shown on the screen. */
  const shownBeyond = () => {
    const dpr = cm.getDPR(), edge = Math.round((cm.getWidth() + tall[0]) / 2 * dpr) + 2;
    const { data } = canvas.getContext('2d').getImageData(edge, 0, Math.round(12 * dpr), canvas.height);
    return new Uint32Array(data.buffer).reduce((n, pixel) => n + isInk(pixel), 0);
  };
  cm.deselectSticker();
  await wait(60);
  assert(shownBeyond() === 0, 'on the screen as well as in the saved picture', shownBeyond());
  await turn(TALL);
  assert(same(size(), tall) && picture() === cut, 'and turning back brings the same paper', size());
  assert(JSON.stringify(cm.snapshotProject().stickers) === cutStored, 'with the sticker exactly on its edge, or the picture could not be opened');
  await turn(WIDE);
  const reaching = cm.stickerAt((cm.getWidth() + tall[0]) / 2 - 4, cm.getHeight() / 2, 10);
  assert(reaching, 'Test setup: the sticker is where it was');
  cm.holdSticker({ ...reaching, size: reaching.size * 1.1 });
  cm.releaseSticker(true);
  cm.deselectSticker();
  const whole = picture();
  await wait(60);
  assert(whole !== cut && shownBeyond() > 0, 'Changing it makes it whole');
  await turn(TALL);
  assert(size()[0] >= wide[0] && picture() === whole, 'and keeps the paper that it reaches onto', size());

  if (studio) {
    await fresh();
    await turn(TALL);
    click('#tool-shape');
    stroke([.3, .3], [.6, .5]);
    const handles = () => window.Tools.Shape.getPendingHandles();
    assert(near(handles().center, inkCentre(), 3), 'A new shape has handles around it');
    await turn(WIDE);
    assert(handles() && near(handles().center, inkCentre(), 3), 'Turning keeps the handles on the shape', [handles()?.center, inkCentre()]);
    const { center } = handles(), from = [center.x / cm.getWidth(), center.y / cm.getHeight()];
    const before = ink();
    stroke(from, [from[0] + .05, from[1]], [from[0] + .1, from[1]]);
    assert(undoCount() === 1 && Math.abs(ink() - before) < before * .05 && near(handles().center, inkCentre(), 3), 'and it can still be moved');

    // ── A shape that goes with the paper it is on ──
    await fresh();
    await turn(TALL);
    stroke([.3, .3], [.6, .4]);
    const kept = picture();
    await turn(WIDE);
    click('#family-eraser');
    for (const y of [.35, .4, .45, .5, .55]) stroke([.02, y], [.12, y]);
    click('#tool-shape');
    const color = document.querySelector('#pocketPalette [aria-pressed="true"]')?.dataset.color;
    click('#colorGrid [data-color="#FFFFFF"]');
    stroke([.04, .38], [.08, .5]);
    assert(handles(), 'Test setup: a white shape on rubbed-out added paper');
    await turn(TALL);
    assert(same(size(), tall) && !handles() && picture() === kept, 'A shape that leaves with its paper takes its handles along', [size(), handles()]);
    if (color) click(`#colorGrid [data-color="${color}"]`);

    // ── Layers and text ──
    await fresh();
    await turn(TALL);
    stroke([.2, .2], [.4, .3]);
    cm.addLayer();
    stroke([.5, .6], [.7, .7]);
    const inks = cm.getLayers().map(ink), layered = picture();
    await turn(WIDE);
    assert(same(cm.getLayers().map(ink), inks) && picture() === layered, 'Every layer moves along');
    await turn(TALL);
    assert(same(size(), tall) && picture() === layered, 'and back');
    cm.deleteLayer(cm.getActiveLayerId());

    click('#tool-text');
    pointer('pointerdown', [.5, .5]);
    pointer('pointerup', [.5, .5]);
    await window.testViewport(TALL[0], TALL[1] - 260);   // a keyboard
    await wait(320);
    assert(same(size(), tall), 'The paper does not change behind a keyboard', size());
    $('#textInput').value = 'Hi';
    await turn(WIDE);
    const textInk = ink();
    click('#textSubmit');
    assert(ink() > textInk && !$('#textPopup').classList.contains('visible'), 'Text can still be placed after turning');
    click('#tool-paintbrush');
  }

  // ── Coloring pages ───────────────────────────────────────
  await fresh();
  await turn(TALL);
  click('#btn-templates');
  click('#templateGrid .template-item[aria-label="Butterfly"]');
  await waitFor(() => cm.getOutlineLayer()?.visible, 'the coloring page');
  const walls = () => cm.getOutlineMask().reduce((n, wall) => n + wall, 0);
  const lines = walls(), page = picture();
  const coloringSize = size();
  cm.resizePaper(coloringSize[0] + 32, coloringSize[1] + 32);
  assert(walls() === lines, 'A larger sheet keeps the coloring page and its mask');
  cm.resizePaper(...coloringSize);
  assert(walls() === lines, 'Removing blank borders keeps the coloring page');
  cm.resizePaper();
  await turn(WIDE);
  assert(walls() === lines && cm.getOutlineMask().length === layerPixels().data.length && coverage() > .9, 'A coloring page gets paper beside it, lines and all');
  assert(picture() === page, 'and is still the same page');
  cm.setMagicLines(true);
  click('#dock-crayon');
  stroke([.5, .1], [.9, .9]);
  assert(cm.getOutlineLayer().magicLines, 'Magic Lines stays on');
  await turn(TALL);
  assert(walls() === lines, 'The lines survive turning back');
  // ── Resize the current picture, including work that is not visible ──
  await fresh();
  cm.resizePaper(400, 400);
  await turn(WIDE);
  assert(same(size(), [400, 400]) && !cm.isDirty(), 'A blank custom sheet survives a turn');
  await turn(TALL);
  stroke([.35, .35], [.65, .65]);
  const first = picture();
  const extra = cm.addLayer('Details');
  stroke([.35, .65], [.65, .35]);
  const cross = picture();
  cm.holdSticker(cm.newSticker('⭐', 180, 210, 36, 1));
  cm.releaseSticker(true);
  const withSticker = cm.snapshotProject(), all = picture();
  const steps = undoCount();
  cm.resizePaper(451, 463);
  const larger = cm.snapshotProject();
  assert(larger.width === 451 && larger.height === 463 && larger.layers.length === 2 &&
    near(larger.stickers[0], { x: 205.5, y: 241.5 }, 1) && undoCount() === steps,
    'Resize adds paper around the layers and sticker without adding ink');
  assert(larger.layers.every((l, i) => l.image !== withSticker.layers[i].image),
    'A larger project replaces every cached layer PNG');
  cm.resizePaper(400, 400);
  assert(picture() === all && same(cm.snapshotProject(), withSticker), 'Growing then shrinking is pixel exact');
  cm.undo();
  assert(picture() === cross, 'Undo still removes only the sticker');
  cm.undo();
  assert(picture() === first, 'Then just the second layer stroke');
  cm.redo();
  cm.redo();
  assert(picture() === all, 'Redo puts both back on the same pixels');

  const refusesCrop = why => {
    const current = cm.getRevision(), full = picture(), history = cm.getHistoryStats();
    let message;
    try { cm.resizePaper(240, 240); } catch (error) { message = error.message; }
    assert(message?.includes('cut off') && same(size(), [400, 400]) && current === cm.getRevision() &&
      picture() === full && same(cm.getHistoryStats(), history), 'A rejected resize preserves ' + why);
  };
  stroke([.04, .5], [.08, .55]);
  cm.setLayerVisible(extra.id, false);
  refusesCrop('hidden ink');
  cm.setLayerVisible(extra.id, true);
  cm.undo();
  refusesCrop('ink in a redo step');
  cm.holdSticker(cm.newSticker('⭐', 40, 200, 36, 1));
  cm.releaseSticker(true);
  refusesCrop('an edge sticker');
  cm.undo();
  refusesCrop('a sticker in a redo step');
  cm.commitProject(await cm.prepareProject(larger));
  assert(same(size(), [451, 463]) && same(cm.snapshotProject(), larger), 'Reopening keeps custom dimensions and layers');
  cm.resizePaper(240, 240);
  assert(same(size(), [240, 240]), 'Unused paper can be trimmed');

  if (studio) {
    await fresh();
    cm.resizePaper(400, 400);
    click('#tool-shape');
    stroke([.3, .3], [.6, .5]);
    cm.resizePaper(512, 448);
    const handles = window.Tools.Shape.getPendingHandles();
    assert(handles && near(handles.center, inkCentre(), 3), 'Explicit resizing keeps adjustable shapes in place');
  }

  // ── Growing has a limit ──────────────────────────────────
  await fresh();
  await turn(TALL);
  let total = 0, largest = 0;
  for (let i = 0; i < 6; i++) {
    stroke([.01, .01], [.99, .99]);
    stroke([.99, .01], [.01, .99]);
    total = ink();
    await turn(i % 2 ? TALL : WIDE);
    if (ink() !== total) throw new Error('Ink was lost on turn ' + i);
    largest = Math.max(largest, layerPixels().data.length);
  }
  const limit = Math.max(8e6, tall[0] * tall[1] * cm.getDPR() ** 2);
  assert(largest <= limit, 'Paper that is drawn full on every turn stops growing in time', largest);

  // ── Chosen shapes ────────────────────────────────────────
  await turn(TALL);
  const choices = [...document.querySelectorAll('#paperModal [data-paper]')].filter(b => getComputedStyle(b).display !== 'none');
  assert(choices.length === (studio ? 6 : 4), 'Little artists get four papers, the Studio six', choices.length);
  for (const { dataset: { paper } } of choices.slice(1)) {
    const [w, h] = paper.split(':').map(Number);
    click('#btn-new');
    assert($('#paperModal').classList.contains('visible'), 'New offers paper');
    click(`#paperModal [data-paper="${paper}"]`);
    await waitFor(() => !cm.isDirty() && Math.abs(cm.getWidth() / cm.getHeight() / (w / h) - 1) < .01, paper + ' paper');
    const chosenSize = size();
    click('#tool-paintbrush');
    stroke([.1, .1], [.9, .9]);
    const art = picture();
    await turn(WIDE);
    assert(same(size(), chosenSize) && picture() === art, paper + ' paper keeps its shape when turned', size());
    const rect = canvas.getBoundingClientRect(), area = $('#canvasArea').getBoundingClientRect();
    assert(rect.left >= area.left - 1 && rect.right <= area.right + 1 && rect.top >= area.top - 1 && rect.bottom <= area.bottom + 1, 'and is all in view');
    await turn(TALL);
  }
  const project = cm.snapshotProject();
  assert(Math.abs(project.paperShape - (studio ? 16 / 9 : 4 / 3)) < 1e-9, 'The shape is stored with the picture', project.paperShape);
  const reopened = await cm.prepareProject(project);
  cm.commitProject(reopened);
  await turn(WIDE);
  assert(cm.getWidth() === project.width && cm.getHeight() === project.height, 'and still counts when it is opened again');
  cm.commitProject(await cm.prepareProject({ ...project, paperShape: 'wide' }));
  await wait(50);
  assert(cm.getWidth() >= project.width, 'An unknown shape does not stop a picture from opening');

  // ── Looking at a finished picture changes nothing ────────
  await fresh();
  await turn(TALL);
  stroke([.2, .3], [.7, .6]);
  click('#btn-save');
  await waitFor(() => /My art/.test($('#saveStatus').textContent), 'the save');
  const id = Math.max(...(await Gallery.getAll()).map(art => art.id));
  const record = JSON.stringify(await Gallery.getById(id));
  await fresh();
  await turn(WIDE);
  click('#btn-gallery');
  const thumbnail = JSON.parse(record).thumbnail;
  (await waitFor(() => [...document.querySelectorAll('#galleryGrid .gallery-item__open')].find(b => b.querySelector('img')?.src === thumbnail), 'it in My art')).click();
  await waitFor(() => cm.isDirty(), 'the picture');
  await wait(320);
  assert(coverage() > .9 && size()[0] > tall[0], 'A tall picture opened on a wide screen gets paper beside it');
  assert(picture() === JSON.parse(record).fullImage, 'but is still the picture that was saved');
  await waitFor(async () => (await Gallery.getAutosave())?.galleryId === id, 'the autosave');
  assert((await Gallery.getAutosave()).fullImage === JSON.parse(record).fullImage, 'also in the autosave');
  await fresh();
  assert(JSON.stringify(await Gallery.getById(id)) === record, 'My art is untouched');
  await turn(TALL);

  return { passed: checks.length, checks };
})()

/* Run separately in fresh, disposable localhost sessions with ?mode=kids and ?mode=studio.
   npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
   npx agent-browser eval --stdin < tests/wave2-creation-magic.browser.js
   Saves test artwork to My art and a paint mix to local storage. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const click = selector => {
    const control = $(selector);
    if (!control || control.disabled) throw new Error('Missing or disabled control: ' + selector);
    control.click();
  };
  const visible = selector => $(selector)?.classList.contains('visible');
  const touchTarget = button => button.type === 'button' && button.offsetWidth >= 44 && button.offsetHeight >= 44;
  const fitsPanel = () => document.documentElement.scrollWidth <= innerWidth &&
    $$('#panelContent, #layerList, #stickerGrid, #stickerTabs').every(el => el.scrollWidth <= el.clientWidth);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (probe, message) => {
    const deadline = performance.now() + 6000;
    while (performance.now() < deadline) {
      const result = await probe();
      if (result) return result;
      await wait(50);
    }
    throw new Error('Timed out: ' + message);
  };

  await waitFor(() => window.CanvasManager?.getCanvas(), 'app initialization');
  await wait(500); // Let initial layout and recovery settle.
  const cm = window.CanvasManager;
  const studio = document.body.classList.contains('mode-studio');
  if (cm.isDirty() || cm.isStrokeActive() || visible('#confirmDialog') || $('.modal-overlay.visible') ||
      (await Gallery.getAll()).length || await Gallery.getAutosave()) {
    throw new Error('Start with blank paper and fresh browser storage.');
  }

  // Keep all gestures in logical paper coordinates, including sticker and shape handles.
  const point = (x, y) => ({ x: x * cm.getWidth(), y: y * cm.getHeight() });
  const offset = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });
  const gesture = (from, to = from) => {
    const canvas = cm.getCanvas();
    const rect = canvas.getBoundingClientRect();
    const send = (type, p) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 71, pointerType: 'pen', isPrimary: true,
      pressure: type === 'pointerup' ? 0 : .85, button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: rect.left + rect.width * p.x / cm.getWidth(),
      clientY: rect.top + rect.height * p.y / cm.getHeight()
    }));
    send('pointerdown', from);
    if (from !== to) {
      for (let i = 1; i <= 12; i++) send('pointermove', offset(from, (to.x - from.x) * i / 12, (to.y - from.y) * i / 12));
    }
    send('pointerup', to);
  };
  const picture = () => cm.exportDataURL();
  const pixel = (ctx, p) => ctx.getImageData(Math.floor(p.x * cm.getDPR()), Math.floor(p.y * cm.getDPR()), 1, 1).data;
  const exported = async () => {
    const image = new Image();
    image.src = picture();
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return p => pixel(ctx, p);
  };
  const rgb = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));
  const matches = (sample, hex) => sample[3] === 255 && rgb(hex).every((value, i) => sample[i] === value);
  const dark = sample => sample[3] === 255 && Math.max(...sample.slice(0, 3)) < 115;
  const white = sample => matches(sample, '#ffffff');
  const newPaper = async () => {
    click('#btn-new');
    click('#paperScreen');
    await waitFor(() => !cm.isDirty() && !cm.canUndo(), 'blank paper');
    assert(!cm.getOutlineLayer() && !$('#section-coloring').getClientRects().length, 'New paper clears the outline and hides Magic Lines');
  };
  const coloringPage = async () => {
    click('#btn-templates');
    click('#templateGrid .template-item[aria-label="Butterfly"]');
    await waitFor(() => !visible('#templateModal') && cm.getOutlineLayer()?.visible, 'visible Butterfly outline');
    assert(cm.getOutlineLayer().name === 'Butterfly' && $('#tool-fill').classList.contains('active'), 'Butterfly loads as a visible outline with Fill selected');
  };
  const magicState = on => cm.getMagicLines() === on && $('#magicLinesToggle').classList.contains('active') === on &&
    $('#magicLinesToggle').getAttribute('aria-pressed') === String(on);
  const blue = '#7BA9D2';
  const selectBlue = () => click('#colorGrid [data-color="' + blue + '"]');

  // The butterfly's body runs vertically between its wings. Account for the
  // square template being centered on both portrait and landscape paper.
  await coloringPage();
  const side = Math.min(cm.getWidth(), cm.getHeight());
  const body = offset(point(.5, .5), 0, -.05 * side);
  const inside = offset(body, -.06 * side, 0);
  const across = offset(body, .06 * side, 0);
  const corner = point(.05, .05);
  const toggle = $('#magicLinesToggle');
  assert(touchTarget(toggle) && toggle.offsetHeight >= 48 && fitsPanel(), 'Magic Lines has a 48px target and fits the panel');
  assert(magicState(!studio), 'Magic Lines starts on in Little Artist and off in Studio');
  if (!studio) toggle.click();
  assert(magicState(false), 'Magic Lines is off for the outline protection test');
  const original = await exported();
  assert(dark(original(body)) && white(original(inside)) && white(original(across)), 'Two white wing interiors straddle a dark outline pixel');
  click('#tool-paintbrush');
  click('[data-size="28"]');
  selectBlue();
  gesture(inside, across);
  assert(matches(pixel(cm.getActiveLayer().ctx, body), blue) && dark((await exported())(body)), 'Brush paints under the line while the exported outline stays dark');
  click('#family-eraser');
  gesture(inside, across);
  const erased = pixel(cm.getActiveLayer().ctx, body);
  assert((erased[3] === 0 || white(erased)) && dark((await exported())(body)), 'Eraser clears paint under the line while the exported outline stays dark');

  click('#btn-save');
  const art = await waitFor(async () => (await Gallery.getAll())[0], 'saved artwork');
  await newPaper();
  click('#btn-gallery');
  const reopen = await waitFor(() => $$('#galleryGrid .gallery-item__open').find(el => el.querySelector('img')?.src === art.thumbnail), 'saved Butterfly in My art');
  reopen.click();
  await waitFor(() => !visible('#galleryModal'), 'reopened artwork');
  assert(cm.getOutlineLayer()?.visible && cm.getOutlineLayer().name === 'Butterfly' && dark((await exported())(body)) &&
    touchTarget(toggle) && magicState(false), 'My art restores the protected Butterfly outline and its Magic Lines setting');
  await newPaper();

  await coloringPage();
  selectBlue();
  gesture(inside);
  const filled = await exported();
  assert(matches(filled(inside), blue) && matches(filled(offset(inside, -.025 * side, 0)), blue) &&
    white(filled(across)) && white(filled(corner)), 'Bucket fills the wing without bleeding through the body or into the outer corner');
  click('#btn-undo');
  click('#tool-paintbrush');
  click('[data-size="28"]');
  if (studio) toggle.click();
  assert(magicState(true), 'Magic Lines is enabled for a brush stroke');
  gesture(inside, corner);
  const clipped = await exported();
  const outside = [corner, offset(corner, 3, 0), offset(corner, 0, 3),
    offset(corner, (inside.x - corner.x) / 5, (inside.y - corner.y) / 5)];
  assert(matches(clipped(inside), blue) && outside.every(p => white(clipped(p))), 'Thick stroke paints inside the wing and leaves the outer corner pure white');
  toggle.click();
  assert(magicState(false), 'Magic Lines can be switched off');
  gesture(inside, corner);
  const free = await exported();
  assert(outside.every(p => matches(free(p), blue)), 'The same stroke crosses the boundary with Magic Lines off');

  if (studio) {
    click('#btn-layers');
    const row = '#layerList > .layer-item--outline:first-child';
    const visibility = row + ' [data-control="visibility"]';
    assert($(row)?.dataset.layerId === 'outline' && !$(row + ' [data-control="select"]') && $(visibility)?.getAttribute('aria-pressed') === 'true',
      'The locked outline sits above the editable layers');
    const controls = $$(row + ' button');
    assert(controls.length === 2 && controls.every(touchTarget) && fitsPanel() &&
      $(visibility).getAttribute('aria-label') === 'Show Coloring Lines' &&
      $(row + ' [data-control="delete"]').getAttribute('aria-label') === 'Remove Coloring Lines',
      'Outline controls have named 44px targets and fit the layer list');
    click(visibility);
    assert(cm.getOutlineLayer()?.visible === false && $(visibility).getAttribute('aria-pressed') === 'false' && white((await exported())(body)),
      'The outline visibility button hides the exported lines');
    click(visibility);
    assert(cm.getOutlineLayer()?.visible && dark((await exported())(body)), 'The outline can be shown again');
    click(row + ' [data-control="delete"]');
    assert(visible('#confirmDialog') && cm.getOutlineLayer(), 'Removing the outline requires confirmation');
    click('#confirmOk');
    assert(!cm.getOutlineLayer() && matches((await exported())(corner), blue), 'Removing coloring lines keeps the paint');
    click('#btn-layers');
  }

  await newPaper();
  click('#tool-paintbrush');
  click('#colorMoreBtn');
  assert(visible('#paintMixerModal'), 'Mix a color opens the paint puddle');
  click('#paintMixerResetBtn');
  click('#paintMixerModal [data-pigment="#2563EB" i]');
  click('#paintMixerModal [data-pigment="#FFD12A" i]');
  const green = PaintMixer.getMixedColor().toLowerCase();
  const [r, g, b] = rgb(green);
  assert(g > r + 25 && g > b + 10, 'Ocean Blue and Sunny Yellow mix into green');
  click('#paintMixerApplyBtn');
  assert(getComputedStyle(document.documentElement).getPropertyValue('--brush-color').trim().toLowerCase() === green &&
    PaintMixer.getSavedMixes().some(hex => hex.toLowerCase() === green), 'Apply updates the brush color and saves the mix');
  const center = point(.5, .5);
  gesture(center);
  assert(matches((await exported())(center), green), 'The brush paints the exact mixed green');

  click('#family-make');
  const originals = $('#stickerCategories [data-cat="originals"]');
  assert(originals && originals === $('#stickerCategories button'), 'Originals is the first sticker category');
  originals.click();
  const stickers = $$('#stickerGrid button.sticker-item');
  assert(stickers.length === 12 && stickers.every(btn => btn.querySelector('svg') && btn.getAttribute('aria-label')?.endsWith(' sticker')),
    'Originals shows twelve named SVG sticker buttons');
  assert(stickers.every(touchTarget) && fitsPanel(), 'Originals has 44px targets without horizontal overflow');
  stickers[0].click();
  assert(cm.snapshotProject().stickers?.length === 1 && cm.getSelectedSticker()?.svgId, 'One tap in the tray adds the sticker');
  cm.undo();
  if (document.body.classList.contains('sticker-tray')) click('#trayDone');
  const stickerCount = () => cm.snapshotProject().stickers?.length || 0;
  const handles = () => cm.getStickerHandlePositions();
  const beforeSticker = picture();
  gesture(center);
  const first = { ...cm.getSelectedSticker() };
  assert(first?.svgId && stickerCount() === 1 && picture() !== beforeSticker, 'Placing an Original adds a visible SVG sticker');
  const h = handles();
  assert(h?.resize && h.duplicate && h.remove && h.duplicate.x < h.remove.x && h.duplicate.y < h.resize.y,
    'Sticker has duplicate, remove and resize handles');
  gesture(h.resize, offset(h.resize, 20, 20));
  assert(cm.getSelectedSticker().size > first.size, 'Dragging the bottom-right handle enlarges the sticker');
  const count = stickerCount();
  gesture(handles().duplicate);
  assert(stickerCount() === count + 1 && cm.getSelectedSticker()?.svgId === first.svgId, 'The plus handle duplicates the Original');
  if (studio) {
    const rotate = handles().rotate;
    const selected = { ...cm.getSelectedSticker() };
    const before = picture();
    assert(rotate && rotate.y < selected.y, 'Studio offers a rotation handle above the sticker');
    gesture(rotate, { x: selected.x + (selected.y - rotate.y), y: selected.y });
    const rotated = cm.getSelectedSticker();
    assert(picture() !== before && rotated.id === selected.id && rotated.x === selected.x && rotated.y === selected.y &&
      rotated.size === selected.size && stickerCount() === count + 1, 'Dragging the rotation handle turns the sticker in place');
  }
  gesture(handles().remove);
  assert(stickerCount() === count, 'The remove handle deletes one sticker');

  await newPaper();
  click('#tool-shape');
  click('#shapeGrid [data-shape="square"]');
  const blank = picture();
  const shape = Tools.Shape;
  const singleUndo = () => cm.getHistoryStats().undoCount === 1;
  gesture(point(.25, .25), point(.55, .55));
  const initial = shape.getPendingHandles();
  const drawn = picture();
  assert(shape.hasPendingShape() && initial?.resize && initial.center && initial.remove && drawn !== blank && singleUndo(),
    'A new shape has editing handles and one undo entry');
  gesture(initial.resize, offset(initial.resize, 24, 24));
  const enlarged = shape.getPendingHandles();
  const resized = picture();
  assert(enlarged.box.right - enlarged.box.left > initial.box.right - initial.box.left && resized !== drawn && singleUndo(),
    'Resizing the pending shape keeps one undo entry');
  gesture(enlarged.center, offset(enlarged.center, 28, 18));
  const moved = shape.getPendingHandles();
  assert(moved.center.x > enlarged.center.x && moved.center.y > enlarged.center.y && picture() !== resized && singleUndo(),
    'Dragging the shape interior moves it without adding undo entries');
  click('#btn-undo');
  assert(!cm.canUndo() && picture() === blank, 'One undo restores the exact pixels from before all shape edits');
  return { passed: checks.length, checks };
})();

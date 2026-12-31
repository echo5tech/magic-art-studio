/* Browser regression checks for a DISPOSABLE localhost session.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
        npx agent-browser eval --stdin < tests/art-desk.browser.js
   Uses the real controls and pointer-event pipeline, and writes test art to IndexedDB. */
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
  const picture = () => cm.exportDataURL();
  const draw = (points, pointerType = 'pen') => {
    const canvas = $('#mainCanvas');
    const r = canvas.getBoundingClientRect();
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      canvas.dispatchEvent(new PointerEvent(i === 0 ? 'pointerdown' : i === points.length - 1 ? 'pointerup' : 'pointermove', {
        bubbles: true, cancelable: true, pointerId: 71, pointerType,
        pressure: .7, button: 0, buttons: i === points.length - 1 ? 0 : 1,
        clientX: r.left + r.width * x, clientY: r.top + r.height * y
      }));
    }
  };
  if ($('#confirmDialog').classList.contains('visible')) click('#confirmCancel');
  document.querySelectorAll('.modal-overlay.visible .modal__close').forEach(button => button.click());
  cm.clearCanvas();
  await Gallery.clearAutosave();
  await wait(250);
  assert(document.body.classList.contains('mode-kids'), 'Little Artist mode is active');
  assert(!$('#welcomeOverlay').classList.contains('visible'), 'First drawing is not blocked by onboarding');
  const blank = picture();
  // It waits until the app has looked for the last drawing
  for (const end = Date.now() + 5000; $('#paperInvitation').hidden && Date.now() < end;) await new Promise(done => setTimeout(done, 20));
  assert(!$('#paperInvitation').hidden, 'Empty paper has a visual invitation');
  click('#dock-crayon');
  click('#family-draw');
  assert($('#tool-paintbrush').classList.contains('active'), 'Brush stays a brush after using the separate Crayon tool');
  click('[data-size="28"]');
  assert($('#sizeSlider').value === '28', 'Big size preset changes the actual brush size');
  click('#colorGrid [data-color="#7BA9D2"]');
  assert($('#colorPicker').value === '#7ba9d2', 'Palette selection changes drawing color');
  // Observe the native chooser request without leaving an OS dialog open in CI.
  const picker = $('#colorPicker');
  let chooserRequests = 0;
  const interceptChooser = (event) => { chooserRequests++; event.preventDefault(); };
  picker.addEventListener('click', interceptChooser);
  try {
    click('#colorMoreBtn');
    assert($('#paintMixerModal')?.classList.contains('visible') && chooserRequests === 0, 'Mix a color opens the paint puddle first');
    click('#paintMixerNativeBtn');
    assert(chooserRequests === 1, 'The paint puddle offers the native picker');
    assert(picker.value === '#7ba9d2', 'Custom picker starts with the current brush color');
    click('#colorMoreBtn');
    assert($('#paintMixerModal').classList.contains('visible') && chooserRequests === 1, 'Mix a color can reopen the paint puddle');
    click('#paintMixerNativeBtn');
    assert(chooserRequests === 2, 'The reopened paint puddle can request the native picker again');
    click('#currentColorDot');
    assert(chooserRequests === 3, 'Current-color button opens the same native picker');
    assert(picture() === blank, 'Opening or cancelling the color picker leaves the drawing unchanged');
    picker.value = '#123456';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    assert(document.documentElement.style.getPropertyValue('--brush-color') === '#123456', 'Committed custom color updates the brush preview');
    draw([[.1,.15], [.1,.15], [.1,.15]]);
    const customPixel = cm.getPixel(cm.getWidth() * .1, cm.getHeight() * .15);
    assert(customPixel.r === 18 && customPixel.g === 52 && customPixel.b === 86, 'The brush paints with the chosen custom color');
    click('#btn-undo');
    assert(picture() === blank, 'Custom-color stroke can be undone exactly');
    picker.value = '#abcdef';
    picker.dispatchEvent(new Event('input', { bubbles: true }));
    assert(document.documentElement.style.getPropertyValue('--brush-color') === '#abcdef', 'Live custom-color changes update the brush');
    click('[data-palette="soft"]');
    click('[data-palette="bright"]');
    click('#colorMoreBtn');
    assert($('#paintMixerModal').classList.contains('visible') && chooserRequests === 3, 'Mix a color still opens after switching palettes');
    click('#paintMixerNativeBtn');
    assert(chooserRequests === 4, 'The native picker still opens from the mixer after switching palettes');
  } finally { picker.removeEventListener('click', interceptChooser); }
  click('#colorGrid [data-color="#7BA9D2"]');
  draw([[.2,.25], [.3,.3], [.4,.25]]);
  const stroke = picture();
  assert(stroke !== blank && cm.canUndo(), 'Pen stroke changes pixels and creates undo history');
  assert($('#paperInvitation').hidden, 'Invitation disappears when drawing begins');
  click('#btn-undo');
  assert(picture() === blank, 'Undo restores the exact original pixels');
  click('#btn-redo');
  assert(picture() === stroke, 'Redo restores the exact stroke');

  click('#mirrorToggle');
  assert(cm.getSymmetry().mode === 'vertical', 'Child mirror switch enables left/right symmetry');
  draw([[.22,.6], [.24,.62], [.26,.6]], 'touch');
  const mirrored = cm.getPixel(cm.getWidth() * .78, cm.getHeight() * .6);
  assert(mirrored.r < 245 || mirrored.g < 245 || mirrored.b < 245, 'Touch drawing produces pixels on the mirrored side');
  click('#mirrorToggle');
  click('#family-magic');
  assert($('#tool-rainbow').classList.contains('active') && !$('#toolVariantPopover').classList.contains('visible'), 'One tap activates the rainbow brush without a menu');
  click('#family-magic');
  assert($('#toolVariantPopover').classList.contains('visible'), 'Second tap opens the magic brush choices');
  click('#tool-sparkle');
  assert(!$('#toolVariantPopover').classList.contains('visible'), 'Picking a magic brush closes its choices');
  click('#panelClose');
  draw([[.55,.4], [.6,.42], [.65,.4]]);

  click('#family-make');
  assert($('#tool-stamp').classList.contains('active'), 'Stickers are directly accessible');
  pickSticker();
  const beforeSticker = picture();
  draw([[.5,.7], [.5,.7], [.5,.7]]);
  assert(picture() !== beforeSticker, 'A sticker is painted through the pointer pipeline');
  click('#btn-undo');
  assert(picture() === beforeSticker, 'Sticker placement can be undone');
  click('#btn-redo');
  click('#dock-shapes');
  assert($('#tool-shape').classList.contains('active'), 'Shapes are directly accessible');
  click('#panelClose');
  const beforeShape = picture();
  draw([[.65,.6], [.8,.8], [.8,.8]]);
  assert(picture() !== beforeShape, 'Shape gesture renders a shape');
  click('#btn-undo');
  assert(picture() === beforeShape, 'Shape gesture can be undone');

  click('[data-palette="soft"]');
  assert($('#colorGrid [aria-label="Lavender"]'), 'Soft palette is available');
  click('#colorGrid [aria-label="Lavender"]');
  assert($('#colorPicker').value === '#c8b8e1', 'Soft colors reach the drawing state');
  click('[data-palette="bright"]');
  const beforeIdea = picture();
  click('#ideaButton');
  const idea = $('#ideaText').textContent;
  click('#ideaButton');
  assert($('#ideaText').textContent !== idea && picture() === beforeIdea, 'New ideas change the prompt without touching artwork');

  await wait(1800);
  const recovery = await Gallery.getAutosave();
  assert(recovery?.fullImage === picture(), 'Autosave persists the actual latest drawing');
  assert($('#saveStatus').dataset.state === 'saved', 'Saved status follows successful storage');
  const oldCount = (await Gallery.getAll()).length;
  click('#btn-save');
  await wait(350);
  assert((await Gallery.getAll()).length === oldCount + 1, 'Save adds the artwork to My art');
  click('#btn-gallery');
  await wait(100);
  assert($('#galleryGrid .gallery-item__open')?.tagName === 'BUTTON', 'Saved pictures are keyboard-accessible buttons');
  click('#galleryClose');

  click('#btn-new');
  assert($('#paperModal').classList.contains('visible') && !$('#paperKeepNote').hidden, 'New picture asks for paper and says the old one is kept');
  click('#paperClose');
  assert(picture() === beforeIdea, 'Cancel keeps every pixel intact');
  // An already saved picture needs no archive, so give it one unsaved edit.
  draw([[.3,.75], [.45,.9], [.45,.9]]);
  const edited = picture();
  assert(edited !== beforeIdea, 'Saved picture can still be edited');
  const originalSave = Gallery.save;
  try {
    Gallery.save = () => Promise.reject(new Error('Simulated storage full'));
    click('#btn-new');
    click('#paperScreen');
    await wait(50);
    assert(picture() === edited && cm.isDirty(), 'Failed archive keeps current artwork intact');
  } finally { Gallery.save = originalSave; }
  const beforeArchive = (await Gallery.getAll()).length;
  click('#btn-new');
  click('#paperScreen');
  await wait(400);
  const archived = await Gallery.getAll();
  assert(archived.length === beforeArchive && archived.some(art => art.fullImage === edited),
    'New picture archives unsaved edits into the artwork already in My art');
  assert(!cm.isDirty() && !cm.canUndo(), 'New picture provides a clean sheet');

  click('#btn-gallery');
  await wait(150);
  click('#galleryGrid .gallery-item__open');
  await wait(400);
  assert(picture() === edited, 'Opening saved artwork restores the original pixels');
  cm.clearCanvas();

  click('#btn-templates');
  click('#templateGrid .template-item');
  await wait(250);
  assert(cm.isDirty() && !$('#templateModal').classList.contains('visible'), 'A coloring page loads straight onto empty paper');
  assert($('#tool-fill').classList.contains('active'), 'Coloring pages start with the fill tool');
  const beforeFill = picture();
  draw([[.3,.35], [.3,.35], [.3,.35]]);
  assert(picture() !== beforeFill, 'Paint bucket colors a region on the coloring page');
  assert((await cm.exportPNG()).type === 'image/png', 'Artwork exports as a real PNG');
  assert(document.documentElement.scrollWidth <= innerWidth, 'The page has no horizontal overflow');
  await wait(1800);
  sessionStorage.setItem('magicart_test_recovery', picture());
  return { passed: results.length, checks: results };
})();

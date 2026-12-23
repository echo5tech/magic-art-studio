/* Run in separate fresh localhost sessions at 1366 × 900 (?mode=studio) and 390 × 844 (?mode=kids).
   npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
   npx agent-browser eval --stdin < tests/wave3-artbook-studio.browser.js
   Creates test artwork and a second art book in browser storage. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const click = selector => {
    const control = $(selector);
    if (!control || control.disabled) throw new Error('Missing or disabled control: ' + selector);
    control.click();
  };
  const input = (selector, value) => {
    const control = $(selector);
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const open = selector => $(selector).classList.contains('visible');
  const visible = el => el && el.offsetWidth > 0 && el.offsetHeight > 0 &&
    getComputedStyle(el).visibility === 'visible' && !el.closest('[hidden], [inert], [aria-hidden="true"]');
  const touchTarget = el => {
    if (!visible(el) || el.disabled || getComputedStyle(el).pointerEvents === 'none') return false;
    const r = el.getBoundingClientRect();
    return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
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
  const canvas = $('#mainCanvas');
  if (cm.isDirty() || cm.isStrokeActive() || open('#confirmDialog') || $('.modal-overlay.visible') ||
      (await Gallery.getAll()).length || await Gallery.getAutosave() || (await Gallery.listTrash()).length ||
      (await Gallery.getBooks()).length !== 1 || await Gallery.getActiveBookId() !== 'book-1') {
    throw new Error('Start with blank paper and fresh browser storage.');
  }

  const picture = () => cm.exportDataURL();
  const newPaper = async () => {
    click('#btn-new');
    if (open('#confirmDialog')) click('#confirmOk');
    await waitFor(() => !cm.isDirty() && !cm.canUndo() && !cm.canRedo(), 'fresh paper');
  };
  const stroke = (color, y) => {
    click('#tool-paintbrush');
    click('#colorGrid [data-color="' + color + '"]');
    const rect = canvas.getBoundingClientRect();
    const send = (type, x) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 71, pointerType: 'pen', isPrimary: true,
      pressure: type === 'pointerup' ? 0 : .85, button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y
    }));
    send('pointerdown', .2);
    for (let i = 1; i <= 12; i++) send('pointermove', .2 + i * .05);
    send('pointerup', .8);
    const pixel = cm.getActiveLayer().ctx.getImageData(canvas.width / 2, canvas.height * y, 1, 1).data;
    assert(pixel[3] === 255 && color.slice(1).match(/../g).every((hex, i) => pixel[i] === parseInt(hex, 16)),
      'Paintbrush draws a ' + color + ' stroke across the paper');
    return picture();
  };
  const tab = id => '#galleryBookBar .artbook-tab[data-book-id="' + CSS.escape(id) + '"]';
  const openGallery = async () => {
    click('#btn-gallery');
    await waitFor(() => open('#galleryModal') && visible($('#galleryModal #galleryBookBar')), 'visible art book bar');
    const active = await Gallery.getActiveBookId();
    await waitFor(() => visible($(tab(active))) && $(tab(active)).getAttribute('aria-pressed') === 'true',
      'selected tab for ' + active);
  };
  const closeGallery = () => {
    if (open('#galleryModal')) click('#galleryClose');
  };
  const item = '#galleryModal .gallery-item .gallery-item__open';
  const blank = picture();
  const red = stroke('#E98283', .35);
  click('#btn-save');
  const saved = await waitFor(async () => {
    const artworks = await Gallery.getAll();
    return artworks.length === 1 && artworks[0];
  }, 'one saved artwork');
  // Leave the saved picture first. Reopening an already active picture skips decoding it.
  await newPaper();
  assert(picture() === blank && red !== blank, 'New clears the red picture before the restore test');
  await openGallery();
  const keepDrawing = await waitFor(() => {
    const button = $(item);
    return touchTarget(button) && button.querySelector('img')?.naturalWidth && button;
  }, 'loaded thumbnail with a 44 × 44 px or larger target in My art');
  assert(await Gallery.getActiveBookId() === 'book-1', 'My art shows the book bar with Book 1 selected');
  assert(/keep\s+drawing/i.test(keepDrawing.innerText + ' ' + (keepDrawing.getAttribute('aria-label') || '')),
    'Keep Drawing has a thumbnail, readable label and at least a 44 × 44 px target');

  click('#galleryModal .gallery-item__delete');
  if (open('#confirmDialog')) click('#confirmOk');
  await waitFor(async () => !(await Gallery.getAll()).length && (await Gallery.listTrash()).length === 1,
    'drawing moved from My art to Trash');
  assert(!(await Gallery.getById(saved.id)), 'A drawing in Trash is no longer accessible by gallery ID');
  closeGallery();
  click('#btn-grownups');
  const [a, b] = $('#parentGateQuestion').textContent.match(/\d+/g);
  for (const digit of String(a * b)) click('[data-gate-digit="' + digit + '"]');
  click('#parentGateOk');
  const trash = '#grownupsModal .modal__body.grownups #grownupsTrashSection';
  const restore = await waitFor(() => open('#grownupsModal') && visible($(trash)) &&
    $(trash + ' .trash-restore-btn[data-trash-id]'), 'Restore in Grown-ups Trash');
  restore.scrollIntoView({ block: 'center' });
  await waitFor(() => touchTarget(restore), '44 × 44 px Restore target after the dialog opens');
  assert(restore.dataset.trashId === String(saved.id) && restore.getAttribute('type') === 'button',
    'Grown-ups shows the deleted drawing with a 44 × 44 px or larger Restore button');
  restore.click();
  await waitFor(async () => !(await Gallery.listTrash()).length && (await Gallery.getAll()).length === 1,
    'restored drawing back in My art and out of Trash');
  click('#grownupsClose');
  await openGallery();
  (await waitFor(() => $(item), 'restored artwork')).click();
  await waitFor(() => !open('#galleryModal'), 'reopening restored artwork');
  assert(picture() === red, 'Restoring and reopening the deleted drawing recovers the exact red stroke');

  // Observe the entire switch, including a dialog that opens and closes between polls.
  const changeBook = async (selector, expectedId, expectedPicture) => {
    await openGallery();
    if (expectedId) assert(document.documentElement.scrollWidth <= innerWidth,
      'Both book tabs fit without page overflow before switching to ' + expectedId);
    await waitFor(() => visible($(selector)) && !$(selector).disabled, selector);
    let prompted = false;
    const observer = new MutationObserver(records => {
      if (open('#confirmDialog') || records.some(r => r.oldValue?.split(/\s+/).includes('visible'))) prompted = true;
    });
    observer.observe($('#confirmDialog'), { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    try {
      click(selector);
      await waitFor(async () => {
        if (prompted || open('#confirmDialog')) throw new Error('Unexpected confirmation for ' + selector);
        const books = await Gallery.getBooks();
        if (books.length !== 2) return false;
        const id = expectedId || books.find(book => book.id !== 'book-1')?.id;
        return id && await Gallery.getActiveBookId() === id && picture() === expectedPicture;
      }, 'switching to ' + (expectedId || 'a new book') + ' with the expected picture');
      assert(!prompted && !open('#confirmDialog'),
        'Opening ' + (expectedId || 'a new book') + ' restores the expected paper without confirmation');
      closeGallery();
    } finally {
      observer.disconnect();
    }
  };
  await changeBook('#galleryBookBar #addBookBtn', null, blank);
  const secondId = await Gallery.getActiveBookId();
  assert(secondId !== 'book-1' && !cm.isDirty(), 'The new sibling book starts on clean, blank paper');
  const blue = stroke('#7BA9D2', .65);
  await changeBook(tab('book-1'), 'book-1', red);
  await changeBook(tab(secondId), secondId, blue);
  await changeBook(tab('book-1'), 'book-1', red);
  assert(document.documentElement.scrollWidth <= innerWidth, 'Switching between two books preserves pixels without horizontal overflow');

  if (document.body.classList.contains('mode-studio')) {
    const panel = $('#sidePanel');
    if (!panel.classList.contains('open')) click('#panelToggleBtn');
    const theme = $('#studioThemeToggle');
    await waitFor(() => visible(panel) && visible(theme), 'Studio panel and theme toggle');
    const luminance = color => {
      const [r, g, b] = color.match(/[\d.]+/g).map(value => {
        const n = Number(value) / 255;
        return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    };
    click('#studioThemeToggle');
    assert(theme.getAttribute('aria-pressed') === 'true' && document.body.classList.contains('theme-slate'),
      'Studio theme button turns on Slate');
    const contrast = () => {
      const style = getComputedStyle(panel);
      return (luminance(style.color) + .05) / (luminance(style.backgroundColor) + .05);
    };
    await waitFor(() => contrast() >= 4.5, 'light text on dark Slate panel');
    assert(contrast() >= 4.5, 'Slate panel text has at least 4.5:1 contrast');
    const exported = picture();
    const sample = document.createElement('canvas').getContext('2d');
    sample.drawImage(await cm.decodeImage(exported), 2, 2, 1, 1, 0, 0, 1, 1);
    const white = pixel => pixel.data.every(channel => channel === 255);
    assert(white(canvas.getContext('2d').getImageData(2, 2, 1, 1)) && white(sample.getImageData(0, 0, 1, 1)) &&
      exported === red && getComputedStyle(canvas).backgroundColor === 'rgb(255, 255, 255)',
      'Slate keeps untouched paper pure white and leaves the entire export unchanged');
    click('#studioThemeToggle');
    assert(theme.getAttribute('aria-pressed') === 'false' && !document.body.classList.contains('theme-slate'),
      'Studio theme button returns to Warm Craft');

    if (innerWidth >= 768) {
      const collapse = $('#panelCollapseBtn');
      assert(visible(collapse), 'Studio shows the panel collapse button on larger screens');
      click('#panelCollapseBtn');
      await waitFor(() => visible($('#studioScrubRail')), 'visible scrub rail');
      assert(collapse.getAttribute('aria-expanded') === 'false' && document.body.classList.contains('panel-collapsed'),
        'Collapsing the Studio panel reveals the scrub rail');
      for (const id of ['scrubColorBtn', 'scrubSizeSlider', 'scrubOpacitySlider', 'scrubExpandBtn']) {
        await waitFor(() => touchTarget($('#studioScrubRail #' + id)), id + ' with at least a 44 × 44 px target');
      }
      input('#scrubSizeSlider', '38');
      input('#scrubOpacitySlider', '65');
      assert($('#sizeSlider').value === '38' && $('#opacitySlider').value === '65',
        'Scrub rail updates brush size and opacity in the panel');
      click('#scrubExpandBtn');
      assert(collapse.getAttribute('aria-expanded') === 'true' && !document.body.classList.contains('panel-collapsed'),
        'Expand restores the full Studio panel');
      input('#sizeSlider', '12');
      input('#opacitySlider', '100');
      assert($('#scrubSizeSlider').value === '12' && $('#scrubOpacitySlider').value === '100',
        'Panel sliders also update the scrub rail');
    }
  }

  const tap = async count => {
    const rect = canvas.getBoundingClientRect();
    const fingers = Array.from({ length: count }, (_, i) => ({
      target: canvas, identifier: i, clientX: rect.left + rect.width * (.4 + i * .1), clientY: rect.top + rect.height / 2
    }));
    const send = (type, touches) => canvas.dispatchEvent(Object.assign(new Event(type, {
      bubbles: true, cancelable: true
    }), { touches, changedTouches: fingers }));
    send('touchstart', fingers);
    await wait(30);
    send('touchend', []);
  };
  await newPaper();
  const before = picture();
  const drawn = stroke('#E98283', .5);
  assert(cm.canUndo() && !cm.canRedo() && drawn !== before, 'One brush stroke is ready to undo');
  await tap(2);
  await waitFor(() => !cm.canUndo() && cm.canRedo(), 'two-finger undo');
  assert(picture() === before, 'Two-finger tap undoes the stroke and restores blank paper exactly');
  await tap(3);
  await waitFor(() => cm.canUndo() && !cm.canRedo(), 'three-finger redo');
  assert(picture() === drawn, 'Three-finger tap redoes the exact stroke');
  return { passed: checks.length, checks };
})();

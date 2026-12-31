/* Garden kit checks for a FRESH, disposable localhost session.
   npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
   npx agent-browser eval --stdin < tests/garden-kit.browser.js
   Uses the page's own storage: saves and deletes one drawing. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let attempt = 0; attempt < 100 && !$('.starter-card--garden')?.getClientRects().length; attempt++) await wait(50);
  const cm = window.CanvasManager;
  // A tap in the tray also adds the sticker: take that one away again. On small
  // screens the tray stays open beside the paper until Done.
  const pickSticker = (button = '#stickerGrid .sticker-item') => {
    (typeof button === 'string' ? document.querySelector(button) : button).click();
    window.CanvasManager.undo();
    if (document.body.classList.contains('sticker-tray')) document.getElementById('trayDone').click();
  };
  if (!cm?.getCanvas() || cm.isDirty() || (await Gallery.getAll()).length) throw new Error('Start with blank paper and fresh browser storage.');
  await wait(300);
  const layer = () => cm.getLayers()[0];
  const stickers = () => cm.snapshotProject().stickers || [];
  const copy = value => JSON.parse(JSON.stringify(value));

  // ── The kit ──────────────────────────────────────────────
  // Released pictures name these pieces, so this list may grow but never change.
  const released = ['sunflower', 'tulips', 'berry-bush', 'apple-tree', 'bee', 'ladybug', 'snail', 'caterpillar', 'robin', 'bunny',
    'hill', 'pond', 'fence', 'watering-child', 'wheelchair-child', 'grandparent',
    'mushrooms', 'hedgehog', 'butterfly', 'birdhouse', 'pumpkin', 'carrots', 'watering-can', 'daisies'].map(name => 'garden-' + name);
  const items = Stickers.getCategory('garden').items;
  assert(released.every(id => items.some(item => item.svgId === id)), 'Every garden piece keeps its saved name');
  assert(items.length === 24 && ['svgId', 'name'].every(key => new Set(items.map(item => item[key])).size === 24),
    'The kit has 24 pieces with their own ids and names');
  assert(items.every(item => item.svgId.length <= 40 && item.emoji && item.emoji.length <= 32 && item.scale > 0 && item.scale * 72 <= 400),
    'Every piece has a stand-in emoji and a starting size that can be saved');
  const board = Object.assign(document.createElement('canvas'), { width: 192, height: 192 });
  const ctx = board.getContext('2d', { willReadFrequently: true });
  const bad = items.filter(item => {
    ctx.clearRect(0, 0, 192, 192);
    if (!Stickers.drawOriginal(ctx, item.svgId, 96, 96, 128)) return true;
    const { data } = ctx.getImageData(0, 0, 192, 192);
    let inside = 0, outside = 0;
    for (let i = 3; i < data.length; i += 4) {
      const x = (i >> 2) % 192, y = Math.floor((i >> 2) / 192);
      if (data[i]) (x >= 32 && x < 160 && y >= 32 && y < 160) ? inside++ : outside++;
    }
    return outside || inside < 128 * 128 * .25;
  });
  assert(!bad.length, 'Every piece draws and stays inside its own square ' + bad.map(item => item.svgId));
  assert(Stickers.drawOriginal(ctx, 'garden-nothing', 96, 96, 128) === false, 'An unknown piece is left to its emoji');

  // ── The card ─────────────────────────────────────────────
  const cards = $$('#paperInvitation .starter-card, #paperInvitation .starter-speak-btn');
  const paper = $('#paperInvitation').parentElement.getBoundingClientRect();
  const boxes = cards.map(card => card.getBoundingClientRect());
  assert($$('#paperInvitation .starter-card').length === 4 && boxes.every(box => box.width >= 44 && box.height >= 44 &&
    box.left >= paper.left && box.right <= paper.right && box.top >= paper.top && box.bottom <= paper.bottom), 'Four starter cards fit on the paper');
  assert(boxes.every((a, i) => boxes.every((b, j) => i === j || a.right <= b.left + .5 || b.right <= a.left + .5 || a.bottom <= b.top + .5 || b.bottom <= a.top + .5)),
    'The cards and the speaker do not overlap');
  $('.starter-card--garden').focus();
  $('.starter-card--garden').click();
  await wait(400);
  const tray = () => $$('#stickerGrid .sticker-item');
  assert($('#stickerTabs [data-category="garden"]').getAttribute('aria-pressed') === 'true' && tray().length === 24, 'The Garden card opens the garden stickers');
  assert(tray().includes(document.activeElement), 'Keyboard focus continues in the tray');
  assert($('#paperInvitation').hidden && !cm.isDirty() && !stickers().length && !cm.canUndo(), 'The paper stays blank and unsaved');
  assert($$('#stickerTabs .sticker-tab')[1].dataset.category === 'garden', 'Garden is the second sticker tab');
  assert(tray().every((button, i) => button.offsetWidth >= 44 && button.offsetHeight >= 44 && button.getAttribute('aria-label').includes(items[i].name) && button.querySelector('svg')),
    'All named picture buttons are at least 44 × 44 px');
  assert(['#panelContent', '#stickerGrid', '#stickerTabs'].every(selector => $(selector).scrollWidth <= $(selector).clientWidth) &&
    document.documentElement.scrollWidth <= innerWidth, 'The tray does not scroll sideways');

  // ── Placing ──────────────────────────────────────────────
  const pointer = (type, { x, y }) => {
    const canvas = cm.getCanvas(), rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', pressure: .5, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: rect.left + x * rect.width / cm.getWidth(), clientY: rect.top + y * rect.height / cm.getHeight()
    }));
  };
  const gesture = (from, to = from) => {
    pointer('pointerdown', from);
    for (let step = 1; step <= 4; step++) pointer('pointermove', { x: from.x + (to.x - from.x) * step / 4, y: from.y + (to.y - from.y) * step / 4 });
    pointer('pointerup', to);
  };
  const at = (x, y) => ({ x: x * cm.getWidth(), y: y * cm.getHeight() });
  const place = (category, index, where) => {
    if (!$(`#stickerTabs [data-category="${category}"]`)) throw new Error('No tab ' + category);
    $(`#stickerTabs [data-category="${category}"]`).click();
    pickSticker(tray()[index]);
    gesture(where);
    return stickers().at(-1);
  };
  const plain = place('animals', 0, at(.2, .2)).size;
  const bee = items.findIndex(item => item.svgId === 'garden-bee'), tree = items.findIndex(item => item.svgId === 'garden-apple-tree');
  assert(Math.abs(place('garden', bee, at(.8, .2)).size - plain * .7) < .01, 'A bee starts smaller than other stickers');
  const placed = place('garden', tree, at(.5, .6));
  assert(Math.abs(placed.size - plain * 2) < .01 && placed.svgId === 'garden-apple-tree' && placed.emoji === '🌳', 'A tree starts twice as big and keeps its emoji');
  const handles = () => cm.getStickerHandlePositions(cm.getSelectedSticker());
  const settled = copy(stickers());
  gesture(handles().resize, { x: handles().resize.x - 14, y: handles().resize.y - 14 });
  const resized = copy(stickers());
  assert(resized.at(-1).size < placed.size && resized.at(-1).svgId === placed.svgId, 'A garden piece can be resized');
  $('#btn-undo').click();
  assert(JSON.stringify(stickers()) === JSON.stringify(settled), 'Undo restores its size');
  $('#btn-redo').click();
  assert(JSON.stringify(stickers()) === JSON.stringify(resized), 'Redo resizes it again');
  const last = stickers().at(-1);
  gesture({ x: last.x, y: last.y }, { x: last.x - 30, y: last.y - 20 });
  assert(stickers().length === 3 && Math.abs(stickers().at(-1).x - (last.x - 30)) < 2, 'Dragging a garden piece moves it');
  gesture(handles().remove);
  assert(stickers().length === 2, 'The remove handle takes it away');
  place('garden', tree, at(.5, .6));
  assert(Math.abs(place('animals', 0, at(.2, .8)).size - plain) < .01, 'Other stickers keep their usual size afterwards');

  // ── Saving ───────────────────────────────────────────────
  const until = async (probe, what) => {
    for (const end = performance.now() + 6000; performance.now() < end; await wait(50)) {
      const value = await probe();
      if (value) return value;
    }
    throw new Error('Timed out: ' + what);
  };
  const pixels = () => {
    const { canvas, ctx: paint } = layer();
    return new Uint32Array(paint.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  };
  const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
  const drawn = { layer: pixels(), picture: cm.exportDataURL(), list: JSON.stringify(stickers()) };
  $('#btn-save').click();
  const [art] = await until(async () => { const all = await Gallery.getAll(); return all.length && all; }, 'saving');
  await wait(150);
  $('#btn-new').click();
  await until(() => $('#paperModal').classList.contains('visible'), 'choosing new paper');
  $('#paperScreen').click();
  await until(() => !cm.isDirty() && !stickers().length, 'new paper');
  assert(cm.exportDataURL() !== drawn.picture, 'New paper is blank');
  $('#btn-gallery').click();
  (await until(() => $('#galleryGrid .gallery-item__open'), 'My art')).click();
  await until(() => stickers().length === 4, 'the saved garden');
  await wait(100);
  assert(JSON.stringify(stickers()) === drawn.list && cm.exportDataURL() === drawn.picture && same(pixels(), drawn.layer), 'A saved garden reopens with identical pixels');
  await Gallery.remove(art.id);

  // ── Ideas ────────────────────────────────────────────────
  const idea = 'What lives in this garden?';
  const seen = new Set();
  for (let tap = 0; tap < 400 && !seen.has(idea); tap++) {
    $('#ideaButton').click();
    seen.add($('#ideaText').textContent);
  }
  assert(seen.has(idea) && StarterCards.getCurrentIdea().id === 'garden-life',
    'The garden idea has its own picture');
  return { passed: checks.length, checks };
})();

/* Checks every sticker drawing and the picture tabs, in a FRESH, disposable
   localhost session. See tests/ci/browser.mjs for the screen sizes. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message, detail) => {
    if (!condition) throw new Error(message + (detail === undefined ? '' : ' ' + JSON.stringify(detail)));
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const cm = window.CanvasManager;
  if (!cm?.getCanvas() || cm.isDirty()) throw new Error('Start with blank paper.');
  await wait(400);
  const stickers = () => cm.snapshotProject().stickers || [];
  const emoji = /\p{Extended_Pictographic}/u;

  // ── The drawings ─────────────────────────────────────────
  // Released pictures name these pieces, so each list may grow but never lose one.
  const released = {
    originals: ['smiling-sun', 'friendly-dino', 'magic-rocket', 'rainbow-cloud', 'cute-kitty', 'crowned-frog', 'shooting-star', 'butterfly-friend', 'sparkle-unicorn', 'cozy-castle', 'happy-cupcake', 'art-palette',
      'robot-pal', 'happy-octopus', 'hot-air-balloon', 'little-sailboat', 'little-train', 'party-narwhal', 'crayon-buddy', 'cozy-penguin'],
    animals: ['cat', 'dog', 'bunny', 'butterfly', 'unicorn', 'dinosaur', 'frog', 'chick'].map(name => 'animal-' + name),
    nature: ['sun', 'moon', 'star', 'cloud', 'flower', 'tree', 'rainbow', 'leaf'].map(name => 'nature-' + name),
    shapes: ['heart', 'star', 'lightning', 'crown', 'gem', 'fire', 'sparkle', 'bow'].map(name => 'shape-' + name),
    emojis: ['smile', 'laugh', 'silly', 'love', 'star-eyes', 'cool', 'party', 'sleepy'].map(name => 'face-' + name),
    fantasy: ['castle', 'dragon', 'wizard', 'fairy', 'sword', 'crystal-ball', 'magic-wand', 'treasure'].map(name => 'fantasy-' + name),
    space: ['rocket', 'planet', 'alien', 'astronaut', 'earth', 'ufo', 'comet', 'moon-buggy'].map(name => 'space-' + name),
    food: ['ice-cream', 'pizza', 'cupcake', 'apple', 'strawberry', 'donut', 'cookie', 'watermelon'].map(name => 'food-' + name)
  };
  for (const [name, ids] of Object.entries(released)) {
    const has = Stickers.getCategory(name).items.map(item => item.svgId);
    assert(ids.every(id => has.includes(id)), 'Every released piece is still on the page ' + name, ids.filter(id => !has.includes(id)));
  }
  const all = Stickers.getCategoryNames().flatMap(name => Stickers.getCategory(name).items);
  assert(all.every(item => item.svgId && item.svgId.length <= 40 && item.svg && item.name && emoji.test(item.emoji) && item.emoji.length <= 32),
    'Every sticker is our own drawing, with an emoji to stand in for older versions');
  assert(new Set(all.map(item => item.svgId)).size === all.length, 'No two stickers share an id');
  assert(all.every(item => !emoji.test(item.svg) && !/NaN|undefined/.test(item.svg)), 'The drawings hold no emoji and no broken numbers');

  const board = Object.assign(document.createElement('canvas'), { width: 192, height: 192 });
  const ctx = board.getContext('2d', { willReadFrequently: true });
  const looks = new Set();
  const bad = all.filter(item => {
    ctx.clearRect(0, 0, 192, 192);
    if (!Stickers.drawOriginal(ctx, item.svgId, 96, 96, 128)) return true;
    const { data } = ctx.getImageData(0, 0, 192, 192);
    let inside = 0, outside = 0, look = 0;
    for (let i = 3; i < data.length; i += 4) {
      const x = (i >> 2) % 192, y = Math.floor((i >> 2) / 192);
      if (data[i]) (x >= 32 && x < 160 && y >= 32 && y < 160) ? inside++ : outside++;
      look = (look * 31 + data[i] + data[i - 1] * 3 + data[i - 2] * 5) | 0;
    }
    looks.add(look);
    return outside || inside < 128 * 128 * .25;
  });
  assert(!bad.length, 'Every sticker draws on the paper and stays inside its own square', bad.map(item => item.svgId));
  assert(looks.size === all.length, 'No two stickers look the same');

  // ── The tabs ─────────────────────────────────────────────
  ($('#family-make')?.offsetHeight ? $('#family-make') : $('#tool-stamp')).click();
  await wait(500);
  const tray = document.body.classList.contains('sticker-tray');
  assert(tray === (innerWidth < 768), 'The stickers are in the panel on tablets and in the tray on phones');
  const tabs = $$('.sticker-tab'), list = $('#stickerCategories'), grid = $('#stickerGrid');
  assert(tabs.length === 9 && tabs.every(tab => tab.querySelector('svg') && tab.textContent.trim() && !emoji.test(tab.textContent)), 'Nine tabs show our own art above a word');
  assert(tabs.every(tab => tab.offsetWidth >= 44 && tab.offsetHeight >= 44 && tab.scrollWidth <= tab.clientWidth), 'Each is at least 44 × 44 px and holds its word');
  if (!tray) {
    const boxes = tabs.map(tab => tab.getBoundingClientRect()), art = grid.getBoundingClientRect(), panel = $('#sidePanel').getBoundingClientRect();
    assert(boxes.every((box, i) => box.left === boxes[0].left && (!i || box.top >= boxes[i - 1].bottom)), 'The tabs are one column');
    assert(boxes[0].right <= art.left && Math.abs(boxes[0].top - art.top) < 8 && art.right <= panel.right, 'with the stickers beside it');
    assert(new Set($$('.sticker-item').slice(0, 4).map(item => item.offsetLeft)).size === 2, 'in two columns');
    assert(grid.scrollWidth <= grid.clientWidth && list.scrollWidth <= list.clientWidth && $('#panelContent').scrollWidth <= $('#panelContent').clientWidth, 'Nothing scrolls sideways');
    if (innerHeight >= 820) assert(list.scrollHeight <= list.clientHeight, 'All nine tabs are in view on an 11-inch iPad', [list.scrollHeight, list.clientHeight]);
  }
  for (const tab of [...tabs].reverse()) {
    tab.click();
    const at = tab.getBoundingClientRect(), view = list.getBoundingClientRect();
    assert(tab.getAttribute('aria-pressed') === 'true' && at.top >= view.top - 1 && at.bottom <= view.bottom + 1 && at.left >= view.left - 1 && at.right <= view.right + 1, 'The chosen tab is in view: ' + tab.textContent);
    const items = $$('.sticker-item');
    assert(items.length >= 8 && items.every(item => item.querySelector('svg') && !item.textContent.trim() && item.offsetWidth >= 44 && item.offsetHeight >= 44), 'and its stickers are drawings of at least 44 × 44 px');
  }

  // ── Pictures ─────────────────────────────────────────────
  $('[data-category="space"]').click();
  $$('.sticker-item')[1].click();
  assert(stickers().length === 1 && stickers()[0].svgId === 'space-planet' && stickers()[0].emoji === '🪐', 'A tap adds the drawing and keeps its emoji for older versions');
  // Pictures from before keep the emoji they were made with
  const project = cm.snapshotProject();
  project.stickers = [{ emoji: '🐱', x: cm.getWidth() / 2, y: cm.getHeight() / 2, size: 72, opacity: 1 }];
  cm.commitProject(await cm.prepareProject(project));
  await wait(200);
  assert(stickers().length === 1 && stickers()[0].emoji === '🐱' && !('svgId' in stickers()[0]), 'An older picture opens with its emoji sticker unchanged', stickers());
  return { passed: checks.length, checks };
})();

/* Sticker tray checks for a FRESH, disposable localhost session, started folded
   (466 × 678). Needs window.testViewport(width, height); see tests/ci/browser.mjs. */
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
  const trayOpen = () => document.body.classList.contains('sticker-tray');
  const box = selector => $(selector).getBoundingClientRect();
  const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  const items = () => $$('#stickerGrid .sticker-item');
  const size = () => [cm.getWidth(), cm.getHeight()].join('x');
  const undoCount = () => { let n = 0; while (cm.canUndo()) { cm.undo(); n++; } for (let i = 0; i < n; i++) cm.redo(); return n; };

  // ── It stays open and leaves the paper alone ─────────────
  const full = size();
  $('#family-make').click();
  $('#trayDone').focus();
  assert(document.activeElement === $('#trayDone'), 'The tray can take the focus at once');
  await wait(400);
  assert(trayOpen() && apart(box('#sidePanel'), cm.getCanvas().getBoundingClientRect()), 'The tray opens without covering the paper');
  assert(!$('#panelOverlay').classList.contains('visible'), 'Nothing dims the paper');
  assert(size() === full && !cm.isDirty(), 'Blank paper keeps its size behind the tray', [full, size()]);
  $('[data-category="garden"]').click();
  for (let i = 0; i < 6; i++) items()[i].click();
  assert(trayOpen() && stickers().length === 6, 'Six taps add six stickers and the tray is still open', stickers().length);
  assert(!$('#btn-undo').disabled && $('#paperInvitation').hidden, 'Undo is ready and the starter cards are gone');
  assert(cm.getSelectedSticker()?.svgId === stickers().at(-1).svgId, 'The new sticker is selected, ready to move');
  assert(stickers().every((s, i) => stickers().every((other, j) => i === j || Math.hypot(s.x - other.x, s.y - other.y) > (s.size + other.size) * .3)),
    'New stickers look for a free spot', stickers());
  assert(stickers().every(s => s.x >= 0 && s.y >= 0 && s.x <= cm.getWidth() && s.y <= cm.getHeight()), 'and stay on the paper');
  $('#btn-undo').click();
  assert(stickers().length === 5 && trayOpen(), 'One Undo takes one sticker away');
  $('#btn-redo').click();
  assert(stickers().length === 6, 'and Redo brings it back');

  // ── Folding and turning ──────────────────────────────────
  const before = JSON.stringify(stickers()), steps = undoCount();
  const pick = () => {
    // Paper added on a turn moves everything, so look where the last one is now
    const last = stickers().at(-1);
    for (let i = 0; i < 1600; i++) {
      const s = cm.stickerAt((i % 40 + .5) / 40 * cm.getWidth(), (Math.floor(i / 40) + .5) / 40 * cm.getHeight());
      if (s?.svgId === last.svgId) { cm.holdSticker(s); break; }
    }
    cm.releaseSticker(true);
    return cm.getSelectedSticker().id;
  };
  const chosen = pick();
  // Duo open, upright, folded on its side, half; Fold, small tablet, tablet; folded again
  for (const [w, h] of [[951, 669], [669, 951], [678, 466], [475, 669], [984, 1092], [412, 960], [744, 1133], [1180, 820], [466, 678]]) {
    await window.testViewport(w, h);
    await wait(330);
    const covers = w < 768 || h <= 500;
    assert(trayOpen() === covers && $('#section-stickers').offsetHeight > 0, `Stickers stay at hand at ${w} × ${h}`);
    assert($('[data-category="garden"]').getAttribute('aria-pressed') === 'true', 'on the same page');
    assert(JSON.stringify(stickers()) === before && cm.getSelectedSticker()?.id === chosen, 'with the same picture and selection');
    assert(apart(box('#sidePanel'), cm.getCanvas().getBoundingClientRect()), 'beside the paper');
    assert(document.documentElement.scrollWidth <= innerWidth, 'without scrolling sideways');
    const count = stickers().length;
    items()[4].click();
    assert(stickers().length === count + 1, 'and a tap adds a sticker');
    cm.undo();
    pick();   // Undo lets go of the sticker
  }
  assert(undoCount() === steps, 'Folding adds no undo steps');
  // The paper must not wait for Done to suit the folded screen. Nothing is
  // touched in between: a tap would make it follow anyway.
  const visit = async (w, h) => {
    await window.testViewport(w, h);
    await wait(400);
    return size();
  };
  const settled = async (w, h) => {   // the shape without a tray
    await visit(w, h);
    if (trayOpen()) $('#trayDone').click();
    await wait(400);
    const shape = size();
    $('#family-make').click();
    await wait(60);
    return shape;
  };
  const inner = await settled(951, 669), outer = await settled(412, 960);
  assert(inner !== outer, 'Test setup: the two screens want paper of different shapes', [inner, outer]);
  for (let i = 0; i < 2; i++) {
    assert(await visit(951, 669) === inner && !trayOpen(), 'Unfolding gives the paper its shape for the inner screen', size());
    assert(await visit(412, 960) === outer && trayOpen(), 'and folding the one for the outer screen, with the tray still open', size());
  }
  const upright = await settled(669, 951);
  await settled(951, 669);
  assert(await visit(669, 951) === upright && trayOpen(), 'The same on an inner screen held upright', [upright, size()]);
  assert(await visit(412, 960) === outer && trayOpen(), 'and from one tray to the next', [outer, size()]);
  assert($('[data-category="garden"]').getAttribute('aria-pressed') === 'true' && JSON.stringify(stickers()) === before, 'with the same page and picture');
  await visit(466, 678);

  // ── Done ─────────────────────────────────────────────────
  $('#trayDone').click();
  await wait(400);
  assert(!trayOpen() && !$('#sidePanel').classList.contains('open'), 'Done closes the tray');
  assert(document.activeElement === $('#family-make'), 'and the keyboard is back at the Stickers tool');
  assert($('.desk-footer').offsetHeight > 0 && $('#pocketPalette').offsetHeight > 0 && JSON.stringify(stickers()) === before, 'The desk is back with the same picture');
  $('#family-make').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert(!trayOpen(), 'Escape closes it too');
  $('#family-make').click();
  $('#dock-crayon').click();
  assert(!trayOpen() && !$('#sidePanel').classList.contains('open') && !$('#panelOverlay').classList.contains('visible'), 'Another tool puts the tray away');
  $('#family-make').click();
  $('#dock-shapes').click();
  assert(!trayOpen() && $('#sidePanel').classList.contains('open') && $('#panelOverlay').classList.contains('visible'), 'Shapes open their own panel');
  $('#panelClose').click();
  $('#family-make').click();
  $('#btn-gallery').click();
  assert(!trayOpen() && $('#galleryModal').classList.contains('visible'), 'My art gets the whole screen');
  $('#galleryClose').click();

  // ── Full paper ───────────────────────────────────────────
  $('#family-make').click();
  for (let i = stickers().length; i < 203; i++) items()[0].click();
  assert(stickers().length === 200 && trayOpen(), 'It stops at 200 stickers, and says so');
  assert(/lot of stickers/.test($('#toastContainer').textContent), 'in words');
  return { passed: checks.length, checks };
})();

import assert from 'node:assert/strict';

// Exercise the actual touch -> pointer event order in a disposable offline tab.
// Run both modes with: node browser.mjs canvas-view
export async function canvasViewChecks(page) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = selector => page.locator(selector).tap({ timeout: 5000 });
  const box = selector => page.locator(selector).boundingBox();
  const visible = selector => page.locator(selector).isVisible();
  const zoom = () => page.evaluate(() => Zoom.getZoom());
  const under = ({ x, y }) => page.evaluate(([x, y]) => CanvasManager.screenToCanvas(x, y), [x, y]);
  const near = (actual, expected, message) => assert(Math.abs(actual - expected) < .01, message + ' got ' + actual);
  const turn = async (width, height) => {
    await page.setViewportSize({ width, height });
    // The canvas waits for the browser to finish turning before it refits.
    await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
    await page.waitForTimeout(350);
  };

  async function pinch(start, end, dx = 0, dy = 0) {
    const area = await box('#canvasArea');
    const x = Math.round(area.x + area.width / 2 - 20);
    const y = Math.round(area.y + area.height / 2 - 10);
    const pair = (radius, mx, my) => [
      { id: 1, x: mx - radius, y: my }, { id: 2, x: mx + radius, y: my }
    ];
    const before = await under({ x, y });
    const initial = await zoom();
    await touch('touchStart', [pair(start, x, y)[0]]);
    await touch('touchStart', pair(start, x, y));
    await touch('touchMove', pair(end, x + dx, y + dy));
    await touch('touchEnd', []);
    near(await zoom(), initial * end / start, 'pinch scale');
    const after = await under({ x: x + dx, y: y + dy });
    near(after.x, before.x, 'horizontal pinch anchor');
    near(after.y, before.y, 'vertical pinch anchor');
  }

  await tap('[data-starter="draw"]');
  const portrait = await box('#canvasArea');
  await tap('#toolsToggle');
  await tap('#toolsToggle');
  assert(!await visible('#paperInvitation'), 'a blank Free draw stays clear when tools return');
  // Start with a single real stroke. Neither navigating nor changing the
  // available screen space should affect what the artist saves.
  const point = (dx) => ({ id: 1, x: portrait.x + portrait.width / 2 + dx, y: portrait.y + portrait.height / 2 });
  await touch('touchStart', [point(-30)]);
  await touch('touchMove', [point(30)]);
  await touch('touchEnd', []);
  await page.evaluate(() => { window.originalPicture = CanvasManager.exportDataURL(); });
  const checkArt = async () => assert.deepEqual(await page.evaluate(() => ({
    same: CanvasManager.exportDataURL() === window.originalPicture,
    steps: CanvasManager.getHistoryStats().undoCount, drawing: CanvasManager.isStrokeActive()
  })), { same: true, steps: 1, drawing: false });
  await checkArt();
  await pinch(40, 80, 14, 20);
  await pinch(60, 60, -30, -12);
  await pinch(80, 40);
  await checkArt();
  await tap('#zoomReset');
  await tap('#zoomOut');
  near(await zoom(), .75, 'zoom out below fit');
  await tap('#zoomIn');
  near(await zoom(), 1, 'return to fit');

  await tap('#toolsToggle');
  assert.equal(await page.getByRole('button', { name: 'Show tools' }).getAttribute('aria-expanded'), 'false');
  await page.locator('.tool-dock').waitFor({ state: 'hidden', timeout: 2000 });
  assert((await box('#canvasArea')).height > portrait.height, 'hiding gives the paper more space');
  for (const selector of ['#toolbar', '.tool-dock', '#sidePanel', '#panelCollapseBtn', '#pocketPalette',
    '#zoomControls', '#paperInvitation', '#studioScrubRail', '#actionPopover', '#toolVariantPopover']) {
    assert(!await visible(selector), selector + ' should be hidden');
  }
  await pinch(40, 60);
  await turn(844, 390);
  near(await zoom(), 1.5, 'rotation keeps zoom');
  assert(!await visible('#toolbar') && await visible('#toolsToggle'));
  await pinch(60, 40);
  await tap('#toolsToggle');
  assert(await visible('#toolbar') && await visible('#zoomControls'));
  await tap('#zoomReset');
  await checkArt();

  // A first finger over the drawing must not open a keyboard or fill a layer.
  for (const key of ['t', 'f', 's', 'u']) {
    await page.keyboard.press(key);
    if (await visible('#panelOverlay.visible')) await tap('#panelClose');
    // The sticker tray leaves the paper free, so two fingers work beside it too
    if (key === 's') {
      assert(await visible('#trayDone'), 'the sticker tray opens');
      await pinch(40, 60);
      await checkArt();
      await tap('#trayDone');
      await tap('#zoomReset');
    }
    await pinch(40, 60);
    assert(!await visible('#textPopup'));
    await tap('#zoomReset');
    await checkArt();
  }
  await page.keyboard.press('b');
  await page.keyboard.press('Backslash');
  assert(!await visible('#toolbar'));
  await page.keyboard.press('=');
  near(await zoom(), 1.25, 'keyboard zoom');
  await page.keyboard.press('-');
  near(await zoom(), 1, 'keyboard zoom out');
  await page.keyboard.press('Escape');
  assert(await visible('#toolbar'));
  await turn(390, 844);
  await checkArt();

  const openResize = async () => {
    await tap('#btn-more');
    await tap('#btn-resize');
    await page.locator('#paperResize').waitFor({ timeout: 2500 });
  };
  await openResize();
  assert.equal(await page.getAttribute('#paperScreen', 'aria-pressed'), 'true');
  await page.fill('#paperWidth', '480');
  await page.keyboard.press('Escape');
  assert(!await visible('#paperModal.visible'), 'Escape closes the form from a number field');
  await openResize();
  await tap('[data-paper="1:1"]');
  assert.equal(await page.inputValue('#paperWidth'), await page.inputValue('#paperHeight'));
  await page.fill('#paperWidth', '640');
  await page.fill('#paperHeight', '720');
  const dpr = await page.evaluate(() => devicePixelRatio);
  assert((await page.textContent('#paperSizeHint')).includes(Math.floor(640 * dpr) + ' × ' + Math.floor(720 * dpr)));
  await tap('.resize-apply');
  await page.locator('#paperResize').waitFor({ state: 'hidden', timeout: 2500 });
  await turn(844, 390);
  const size = () => page.evaluate(() => [CanvasManager.getWidth(), CanvasManager.getHeight()]);
  assert.deepEqual(await size(), [640, 720], 'fixed size survives rotation');
  await pinch(35, 70);
  await page.keyboard.press('0');
  near(await zoom(), 1, 'keyboard fit');
  await tap('#toolsToggle');
  assert.deepEqual(await size(), [640, 720]);
  await tap('#toolsToggle');
  assert(await page.evaluate(() => {
    const cm = CanvasManager, picture = cm.exportDataURL();
    return cm.undo() && cm.exportDataURL() !== picture && cm.redo() && cm.exportDataURL() === picture;
  }), 'resized drawing can still undo and redo');

  await openResize();
  assert.equal(await page.getAttribute('#paperScreen', 'aria-pressed'), 'false');
  await page.fill('#paperWidth', '4000');
  await page.fill('#paperHeight', '4000');
  await tap('.resize-apply');
  assert(await visible('#paperSizeHint.error'), 'oversized allocation is rejected');
  assert.deepEqual(await size(), [640, 720]);
  await tap('#paperScreen');
  await tap('.resize-apply');
  assert(await page.evaluate(() => !('paperShape' in CanvasManager.snapshotProject())));

  await turn(1366, 900);
  await tap('#panelCollapseBtn');
  assert.equal(await page.getAttribute('#panelCollapseBtn', 'aria-expanded'), 'false');
  await tap('#toolsToggle');
  await tap('#toolsToggle');
  assert.equal(await page.getAttribute('#panelCollapseBtn', 'aria-expanded'), 'false', 'hiding remembers the collapsed panel');
  await tap('#panelCollapseBtn');
  await page.locator('#sidePanel').waitFor({ timeout: 2500 });

  // Chromium exposes trackpad pinch as a wheel with Ctrl held. Keep the
  // drawing point under the cursor and never pass the zoom on to the page.
  const cursor = { x: 370, y: 400 };
  const original = await under(cursor);
  const wheel = deltaY => page.evaluate(({ x, y, deltaY }) => {
    const event = new WheelEvent('wheel', { clientX: x, clientY: y, deltaY, ctrlKey: true, bubbles: true, cancelable: true });
    document.elementFromPoint(x, y).dispatchEvent(event);
    return event.defaultPrevented;
  }, { ...cursor, deltaY });
  assert(await wheel(-175));
  near(await zoom(), Math.exp(.35), 'trackpad zoom');
  const anchored = await under(cursor);
  near(anchored.x, original.x, 'wheel x anchor');
  near(anchored.y, original.y, 'wheel y anchor');
  await wheel(-2000);
  assert(await page.isDisabled('#zoomIn') && await zoom() === 5);
  await wheel(2500);
  assert(await page.isDisabled('#zoomOut') && await zoom() === .25);
  await tap('#zoomReset');
  near(await zoom(), 1, 'Fit after a trackpad zoom');
}

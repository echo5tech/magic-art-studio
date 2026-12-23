// Grown-ups check with trusted taps and keys, real browser features and the
// native app stand-in. tests/parent-gate.browser.js covers the rest in the page.
import assert from 'node:assert/strict';

export async function parentGateChecks(browser, origin) {
  let passed = 0;
  const check = (condition, message) => { assert(condition, message); passed++; };

  async function open(width, height, mode, init) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const outside = [];
    context.on('request', request => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/')) outside.push(request.url());
    });
    // Share needs a real user gesture. `sameTap` is stricter than the browser's
    // few seconds of grace: WebKit opens a photo picker only during the tap itself.
    await context.addInitScript(() => {
      window.calls = [];
      let sameTap = false;
      addEventListener('click', () => { sameTap = true; setTimeout(() => { sameTap = false; }); }, true);
      const record = name => window.calls.push({ name, sameTap, active: navigator.userActivation.isActive });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => record('share') });
      window.print = () => record('print');
      const click = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = function () { record(this.id); click.call(this); };
    });
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/?mode=' + mode);
    await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
    const calls = () => page.evaluate(() => window.calls);
    const solution = async () => {
      const [a, b] = (await page.locator('#parentGateQuestion').innerText()).match(/\d+/g).map(Number);
      return String(a * b);
    };
    const pass = async () => {
      await page.waitForTimeout(400); // taps right after opening are ignored
      for (const digit of await solution()) await page.tap(`[data-gate-digit="${digit}"]`);
      await page.tap('#parentGateOk');
    };
    const menu = async selector => {
      if (!await page.locator('#actionPopover.visible').count()) await page.tap('#btn-more');
      return page.locator(selector);
    };
    const done = async () => {
      assert.deepEqual(errors, []);
      assert.deepEqual(outside, [], 'Requests to other hosts');
      passed++;
      await context.close();
    };
    return { context, page, calls, solution, pass, menu, done };
  }

  { // Phone, real taps
    const { context, page, calls, pass, menu, done } = await open(375, 667, 'kids');
    const isOpen = () => page.evaluate(() => window.ParentGate.isOpen());

    const share = await (await menu('#btn-share')).boundingBox();
    const [x, y] = [share.x + share.width / 2, share.y + share.height / 2];
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    check(await isOpen() && await page.locator('.parent-gate').count() === 1 &&
      await page.locator('#parentGateAnswer').innerText() === '', 'Two fast taps open one untouched check');
    await pass();
    await page.waitForFunction(() => window.calls.length);
    assert.deepEqual(await calls(), [{ name: 'share', sameTap: true, active: true }]);
    passed++;

    await (await menu('#btn-photo')).tap();
    check((await calls()).length === 1, 'Photo waits for the check');
    const chooser = page.waitForEvent('filechooser');
    await pass();
    await chooser;
    assert.deepEqual((await calls())[1], { name: 'photoInput', sameTap: true, active: true });
    passed++;

    await (await menu('#btn-print')).tap();
    check((await calls()).length === 2, 'Print waits for the check');
    await pass();
    await page.waitForFunction(() => window.calls.length === 3);

    await (await menu('#btn-grownups')).tap();
    await page.waitForTimeout(400);
    await page.touchscreen.tap(8, 8);
    check(!await isOpen(), 'A tap beside the check cancels it');
    await (await menu('#btn-grownups')).tap();
    await pass();
    await page.locator('#grownupsModal.visible').waitFor();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    await page.tap('#grownupsPolicyOpen');
    await page.locator('#grownupsPolicy h3', { hasText: 'Website' }).waitFor();
    passed++; // the policy opens offline
    await done();
  }

  { // Keyboard only
    const { page, calls, solution, done } = await open(1366, 900, 'studio');
    await page.focus('#btn-more');
    await page.keyboard.press('Enter');
    await page.focus('#btn-share');
    await page.keyboard.press('Enter');
    check(await page.evaluate(() => window.ParentGate.isOpen()) && !(await calls()).length, 'Enter on Share opens the check');
    await page.keyboard.press('Enter');
    check(await page.evaluate(() => window.ParentGate.isOpen()) && !(await calls()).length, 'Another Enter does not pass it');
    await page.keyboard.type(await solution());
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.calls.length);
    check((await calls())[0].active, 'A typed answer and Enter share with a user gesture');
    await done();
  }

  { // Nunito comes from this site and is what the browser really draws with
    const { context, page, done } = await open(1366, 900, 'kids');
    await page.evaluate(() => document.fonts.ready);
    const cdp = await context.newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.paper-invitation h1, .action-label' });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    check(fonts.length && fonts.every(font => /^Nunito/.test(font.familyName) && font.isCustomFont),
      'Headings are drawn in the bundled Nunito, got ' + JSON.stringify(fonts));
    const widths = await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d');
      return [400, 600, 700, 800].map(weight => { ctx.font = weight + ' 100px Nunito'; return ctx.measureText('Masterpiece').width; });
    });
    check(new Set(widths).size === 4, 'Every weight the app uses is a real one');
    await done();
  }

  { // Every control reachable, on each screen shape
    const { page, done } = await open(375, 667, 'kids');
    for (const [width, height] of [[375, 667], [320, 568], [667, 375], [466, 678], [334, 951], [951, 669], [1032, 1376]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { window.ParentGate.request('share this drawing'); });
      await page.waitForTimeout(400);
      const problems = await page.evaluate(() => {
        const box = document.querySelector('.parent-gate__box').getBoundingClientRect();
        const bad = [];
        if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) bad.push('box');
        for (const el of document.querySelectorAll('.parent-gate button')) {
          const r = el.getBoundingClientRect();
          if (r.width < 44 || r.height < 44) bad.push('small ' + el.textContent);
          if (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== el) bad.push('covered ' + el.textContent);
          if (r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom) bad.push('clipped ' + el.textContent);
        }
        return bad;
      });
      check(!problems.length, width + 'x' + height + ' check layout: ' + problems.join(', '));
      await page.tap('#parentGateCancel');
    }
    await done();
  }

  { // Inside the iPhone and iPad app
    const { page, pass, menu, calls, done } = await open(375, 667, 'studio', () => {
      // What the iOS shell puts in the page; js/native.js runs on top of it
      window.native = { shared: [], photo: null, fail: null };
      const plugins = {
        'Filesystem.writeFile': ({ path, data }) => { window.native.written = data; return { uri: 'file:///' + path }; },
        'Share.share': ({ title, files }) => {
          window.native.shared.push([files.length, window.native.written.slice(0, 11), title]);
          if (window.native.fail) throw new Error(window.native.fail);
        },
        'PhotoPicker.pick': () => window.native.photo || { cancelled: true },
      };
      window.Capacitor = {
        isNativePlatform: () => true,
        async nativePromise(plugin, method, options) {
          if (plugin === 'Filesystem' && /read|delete|rename/.test(method)) throw Object.assign(new Error('missing'), { code: 'OS-PLUG-FILE-0008' });
          return plugins[plugin + '.' + method]?.(options) || {};
        },
      };
    });
    await page.tap('#btn-more');
    for (const id of ['#btn-print', '#fullscreenBtn', '#grownupsCloudSection', '#grownupsPwaSection']) {
      check(await page.evaluate(id => {
        const el = document.querySelector(id);
        return !el || getComputedStyle(el).display === 'none';
      }, id), id + ' is not offered in the app');
    }
    const toasts = () => page.locator('#toastContainer').innerText();
    await (await menu('#btn-share')).tap();
    await pass();
    await page.waitForFunction(() => window.native.shared.length === 1);
    assert.deepEqual((await page.evaluate(() => window.native.shared))[0].slice(0, 2), [1, 'iVBORw0KGgo']);  // a PNG
    let downloads = 0;
    page.on('download', () => downloads++);
    for (const [fail, message] of [['Share canceled', false], ['Error sharing item', true]]) {
      await page.evaluate(name => { window.native.fail = name; document.getElementById('toastContainer').innerHTML = ''; }, fail);
      await (await menu('#btn-share')).tap();
      await pass();
      await page.waitForTimeout(300);
      check(/share/i.test(await toasts()) === message, fail + (message ? ' tells the family' : ' stays quiet'));
    }
    check(downloads === 0 && !(await calls()).length, 'The app never falls back to a browser download or share');
    const undoable = () => page.evaluate(() => window.CanvasManager.canUndo());
    await (await menu('#btn-photo')).tap();
    await pass();
    await page.waitForTimeout(200);
    check(!await undoable(), 'Closing the photo picker changes nothing');
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 40;
      canvas.getContext('2d').fillRect(0, 0, 40, 40);
      window.native.photo = { data: canvas.toDataURL().split(',')[1], mimeType: 'image/png' };
    });
    await (await menu('#btn-photo')).tap();
    await pass();
    await page.waitForFunction(() => window.CanvasManager.canUndo());
    check(!(await calls()).length, 'The app uses its own photo picker, never the file input');
    await done();
  }
  return passed;
}

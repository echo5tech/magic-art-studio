import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { parentGateChecks } from './parent-gate.mjs';
import { canvasViewChecks } from './canvas-view.mjs';

process.chdir(import.meta.dirname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const assets = new Set(readdirSync('site', { recursive: true }).filter(f => types[extname(f)]));
const server = createServer((req, res) => {
  // Firebase Hosting clean URLs redirect explicit HTML paths.
  const path = new URL(req.url, 'http://localhost').pathname;
  if (/^\/(index|privacy|support|beta)\.html$/.test(path)) {
    return res.writeHead(301, { Location: path === '/index.html' ? '/' : path.slice(0, -5) }).end();
  }
  const name = /^\/(privacy|support|beta)$/.test(path) ? path.slice(1) + '.html' : path.slice(1) || 'index.html';
  if (!assets.has(name)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(name)] });
  res.end(readFileSync('site/' + name));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  async function session(width, height, mode, offline, options) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, ...options });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    context.on('response', r => {
      if (r.url().startsWith(origin + '/') && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await context.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(origin + '/')) return route.continue();
      errors.push('Request to another host: ' + url);
      return route.abort();
    });
    await page.goto(origin + '/?mode=' + mode);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    if (offline) await context.setOffline(true);
    return { context, page, errors };
  }

  async function run(page, name) {
    const result = await page.evaluate(readFileSync('../' + name + '.browser.js', 'utf8'));
    assert(result.passed > 0 && result.passed === result.checks.length);
    console.log(name, result.passed, 'checks passed');
    return result;
  }

  // Every job opens its own context, so jobs never share storage. They run
  // concurrently; `alone` jobs measure time and run after the others finish.
  const jobs = [];
  const job = (label, run, alone = false) => jobs.push({ label, run, alone });

  for (const [width, height] of [[1366, 900], [390, 844]]) {
    job('art-desk offline ' + width, async () => {
      const { context, page, errors } = await session(width, height, 'kids', true);
      const response = await page.reload();
      assert(response.fromServiceWorker(), 'Offline page must be served by service worker');
      await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
      assert.equal(await page.evaluate(() => navigator.onLine), false);
      await run(page, 'art-desk');
      await page.goto(origin + '/privacy');
      assert((await page.locator('h1').innerText()).includes('Privacy Policy'));
      await page.goto(origin + '/support');
      assert((await page.locator('h1').innerText()).includes('Help'));
      await page.goto(origin + '/index.html');
      await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
      assert.deepEqual(errors, []);
      console.log(width, 'offline canvas initialized');
      await context.close();
    });
  }

  // Each suite needs fresh IndexedDB. Both recovery phases share one tab.
  for (const [name, mode, offline] of [
    ['editable-projects', 'studio', false],
    ['movable-sticker', 'kids', false],
    ['editable-recovery', 'studio', false],
    ['editable-recovery', 'studio', true],
  ]) {
    job(name + (offline ? ' offline' : ''), async () => {
      const { context, page, errors } = await session(1366, 900, mode, offline);
      const result = await run(page, name);
      if (name === 'editable-recovery') {
        assert.equal(result.phase, 1);
        const response = await page.reload();
        if (offline) assert(response.fromServiceWorker());
        await page.waitForSelector('#mainCanvas');
        const restored = await run(page, name);
        assert.equal(restored.phase, 2);
        assert.equal(restored.online, !offline);
      }
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  // The page that invites testers is for grown-ups; the app must not lead to it.
  job('beta page', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (!request.url().startsWith(origin + '/')) errors.push(request.url()); });
    page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
    await page.goto(origin + '/beta');
    assert.match(await page.locator('h1').innerText(), /Help test/);
    assert.match(await page.getByRole('link', { name: 'Join the beta' }).getAttribute('href'), /^https:\/\/testflight\.apple\.com\/join\/\w+$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'The page fits a phone');
    const painted = () => page.evaluate(() => {
      const paper = document.getElementById('paper');
      const { data, width } = paper.getContext('2d').getImageData(0, 0, paper.width, paper.height);
      const count = { left: 0, right: 0 };
      for (let i = 3; i < data.length; i += 4) if (data[i]) count[(i >> 2) % width < width / 2 ? 'left' : 'right']++;
      return count;
    });
    assert((await painted()).left > 0, 'The paper starts with a drawing');
    await page.click('#clear');
    assert.deepEqual(await painted(), { left: 0, right: 0 });
    await page.locator('#paper').scrollIntoViewIfNeeded();
    const box = await page.locator('#paper').boundingBox();
    await page.mouse.move(box.x + box.width * .6, box.y + box.height * .5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .8, box.y + box.height * .7, { steps: 5 });
    await page.mouse.up();
    const { left, right } = await painted();
    assert(right > 0 && Math.abs(left - right) < right * .1, 'A line is copied to the other side: ' + JSON.stringify({ left, right }));
    assert.deepEqual(errors, []);
    await page.goto(origin + '/?mode=kids');
    assert(!/beta/.test(await page.content()), 'The app does not mention the beta page');
    await context.close();
    console.log('beta page draws on both sides');
  });

  // Dragging redraws every sticker, so many detailed pieces must still keep up.
  // The bound is loose because this browser paints without a graphics chip.
  job('garden-kit drag time', async () => {
    const { context, page, errors } = await session(1024, 768, 'kids', false, { deviceScaleFactor: 2 });
    const { count, median } = await page.evaluate(async () => {
      const cm = window.CanvasManager, items = window.Stickers.getCategory('garden').items;
      const project = cm.snapshotProject();
      for (const layer of project.layers) layer.image = await layer.image;
      project.stickers = Array.from({ length: 60 }, (_, i) => {
        const { emoji, svgId, scale } = items[i % items.length];
        return { emoji, svgId, size: 60 * scale, opacity: 1, x: cm.getWidth() * (.08 + i % 10 * .09), y: cm.getHeight() * (.1 + Math.floor(i / 10) * .15) };
      });
      cm.commitProject(await cm.prepareProject(project));
      document.getElementById('tool-stamp').click();
      const canvas = cm.getCanvas(), rect = canvas.getBoundingClientRect(), times = [];
      const send = (type, step) => canvas.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 3, pointerType: 'touch', pressure: .5, buttons: type === 'pointerup' ? 0 : 1,
        clientX: rect.left + rect.width * (.89 - step * .01), clientY: rect.top + rect.height * (.85 - step * .01)
      }));
      send('pointerdown', 0);
      for (let step = 1; step <= 50; step++) {
        const start = performance.now();
        send('pointermove', step);
        await new Promise(requestAnimationFrame);
        cm.getDisplayCtx().getImageData(0, 0, 1, 1);   // wait for the paint
        times.push(performance.now() - start);
      }
      send('pointerup', 50);
      return { count: cm.snapshotProject().stickers.length, median: times.sort((a, b) => a - b)[25] };
    });
    assert.equal(count, 60, 'The drag moves a piece and adds none');
    assert(median < 50, 'Dragging among 60 garden pieces took ' + median.toFixed(1) + ' ms a step');
    assert.deepEqual(errors, []);
    await context.close();
    console.log('garden-kit drag among 60 pieces', median.toFixed(1), 'ms a step');
  }, true);

  // A slow launch must show neither a page that is not laid out nor, over a
  // drawing that is about to come back, the cards for empty paper.
  job('launch', async () => {
    const { context, page, errors } = await session(466, 678, 'kids', false);
    await page.addInitScript(() => {
      window.seen = { unready: 0, cards: 0, looks: 0 };
      const look = () => {
        requestAnimationFrame(look);
        const cards = document.getElementById('paperInvitation');
        if (!cards || getComputedStyle(document.body).opacity === '0') return;
        window.seen.looks++;
        if (!document.getElementById('mainCanvas')) window.seen.unready++;
        else if (cards.getClientRects().length) window.seen.cards++;
      };
      look();
      // Reading the last drawing takes a while on a slow device
      addEventListener('DOMContentLoaded', () => {
        const { getAutosave } = window.Gallery;
        window.Gallery.getAutosave = async (...args) => {
          await new Promise(done => setTimeout(done, 300));
          return getAutosave(...args);
        };
      });
    });
    await page.route('**/js/app.js*', async route => { await new Promise(done => setTimeout(done, 400)); await route.continue(); });
    const launch = async () => {
      await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(all => Promise.all(all.map(sw => sw.unregister()))));
      await page.reload();
    };
    await launch();
    await page.locator('#paperInvitation .starter-card').first().waitFor();
    assert.equal(await page.evaluate(() => window.seen.unready), 0, 'The page is only shown once it is laid out');
    await page.evaluate(() => {
      const canvas = document.getElementById('mainCanvas');
      const { left, top } = canvas.getBoundingClientRect();
      for (const [type, x] of [['pointerdown', 40], ['pointermove', 160], ['pointerup', 160]]) {
        canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true, pointerId: 5, pointerType: 'touch', pressure: .7, clientX: left + x, clientY: top + 60
        }));
      }
    });
    await page.locator('#saveStatus[data-state="saved"]').waitFor({ state: 'attached' });
    await launch();
    await page.waitForFunction(() => window.CanvasManager?.isDirty());
    const seen = await page.evaluate(() => window.seen);
    assert(seen.looks > 5, 'The page was watched while it waited: ' + JSON.stringify(seen));
    assert.equal(seen.unready, 0, 'The page is only shown once it is laid out');
    assert.equal(seen.cards, 0, 'No starter cards over a drawing that is coming back');
    assert.deepEqual(errors, []);
    // Without this version of js/app.js nothing takes the class away
    await page.unroute('**/js/app.js*');
    await page.route('**/js/app.js*', route => route.abort());
    await launch();
    assert.equal(await page.evaluate(() => {
      document.body.getAnimations().forEach(animation => animation.finish());
      return getComputedStyle(document.body).opacity;
    }), '1', 'The page never stays invisible');
    await context.close();
    console.log('launch shows only finished pages');
  });

  // Folding needs real viewport changes and real touches, and recovery needs reloads.
  for (const mode of ['kids', 'studio']) {
    job('canvas-view ' + mode, async () => {
      const { context, page, errors } = await session(390, 844, mode, true, {
        isMobile: true, hasTouch: true, deviceScaleFactor: mode === 'kids' ? 2 : 2.625, reducedMotion: 'reduce'
      });
      try {
        assert((await page.reload()).fromServiceWorker());
        await canvasViewChecks(page);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });

    job('desk-safety ' + mode, async () => {
      const { context, page, errors } = await session(466, 678, mode, false);
      const cdp = await context.newCDPSession(page);
      await page.exposeFunction('testViewport', (width, height) => page.setViewportSize({ width, height }));
      await page.exposeFunction('testTouch', (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }));
      // A child who draws before the app has finished looking for the last drawing
      await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
        if (sessionStorage.getItem('magicart-test:draw-early') !== 'yes') return;
        const canvas = document.getElementById('mainCanvas');
        const { left, top } = canvas.getBoundingClientRect();
        for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
          canvas.dispatchEvent(new PointerEvent(type, {
            bubbles: true, pointerId: 5, pointerType: 'touch', pressure: .7,
            clientX: left + (type === 'pointerdown' ? 40 : 160), clientY: top + 60
          }));
        }
        window.testDrewEarly = window.CanvasManager.isDirty();
      }));
      let result = await run(page, 'desk-safety');
      for (let phase = 0; result.next === 'reload'; phase++) {
        assert(phase < 6, 'desk-safety keeps asking for reloads');
        await page.reload();
        await page.waitForSelector('#mainCanvas');
        result = await run(page, 'desk-safety');
      }
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  // Beside the paper on tablets, in the tray on a phone
  for (const [width, height, mode] of [[1180, 820, 'kids'], [820, 1180, 'studio'], [1133, 744, 'kids'], [1376, 1032, 'studio'], [960, 696, 'kids'], [393, 852, 'kids']]) {
    job('sticker-art ' + width + ' ' + mode, async () => {
      const { context, page, errors } = await session(width, height, mode, false);
      await run(page, 'sticker-art');
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  for (const mode of ['kids', 'studio']) {
    job('sticker-tray ' + mode, async () => {
      const { context, page, errors } = await session(466, 678, mode, false);
      await page.exposeFunction('testViewport', (width, height) => page.setViewportSize({ width, height }));
      await run(page, 'sticker-tray');
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  // Turning needs real viewport changes too, and device pixels that don't divide evenly
  for (const [width, height, mode, deviceScaleFactor] of [[466, 678, 'kids', 1], [402, 874, 'kids', 3], [412, 915, 'studio', 2.625], [820, 1180, 'studio', 2]]) {
    job('paper-shape ' + width + ' ' + mode, async () => {
      const { context, page, errors } = await session(width, height, mode, false, { deviceScaleFactor });
      await page.exposeFunction('testViewport', (width, height) => page.setViewportSize({ width, height }));
      await run(page, 'paper-shape');
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  // Pictures from before layers were stored must never be written over by the
  // smaller copy on a phone's paper just because they were opened.
  job('flat picture', async () => {
    const { context, page, errors } = await session(390, 844, 'studio', false);
    const ready = () => page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
    const store = (record) => page.evaluate(record => new Promise((resolve, reject) => {
      if (!record.fullImage) {
        const canvas = Object.assign(document.createElement('canvas'), { width: 910, height: 722 });
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#204080';
        ctx.fillRect(100, 100, 500, 300);
        record.fullImage = record.thumbnail = canvas.toDataURL();
      }
      const request = indexedDB.open('MagicArtStudio');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const { fullImage, ...meta } = record;
        const tx = request.result.transaction(['artworks', 'artmeta'], 'readwrite');
        tx.objectStore('artworks').put(record);
        tx.objectStore('artmeta').put(meta);
        tx.oncomplete = () => { request.result.close(); resolve(record); };
        tx.onabort = () => reject(tx.error);
      };
    }), record);
    const art = () => page.evaluate(() => window.Gallery.getAll({ allBooks: true }));
    // waitForFunction takes any promise for a yes
    const until = async (probe) => {
      for (const end = Date.now() + 10000; Date.now() < end; await page.waitForTimeout(50)) if (await page.evaluate(probe)) return;
      assert.fail('Timed out: ' + probe);
    };
    const startNew = async () => {
      await page.evaluate(() => document.getElementById('btn-new').click());
      await page.locator('#paperModal.visible').waitFor();
      await page.evaluate(() => document.getElementById('paperScreen').click());
      await page.waitForFunction(() => !window.CanvasManager.isDirty());
    };
    const openIt = async () => {
      await page.evaluate(() => document.getElementById('btn-gallery').click());
      await page.locator('#galleryGrid .gallery-item__open').first().waitFor();
      await page.evaluate(() => document.querySelector('#galleryGrid .gallery-item__open').click());
      await page.waitForFunction(() => window.CanvasManager.isDirty());
      await until(async () => (await window.Gallery.getAutosave())?.gallerySaved === true);
    };
    await ready();
    const flat = await store({ id: 1, name: 'Old', date: '2026-01-01T00:00:00.000Z', bookId: 'book-1' });
    for (const [name, leave] of [
      ['reload', async () => { await page.reload(); await ready(); }],
      ['art book', () => page.evaluate(async () => {
        const other = window.Gallery.getBooks()[1] || await window.Gallery.addBook({ name: 'Bo' });
        await window.Gallery.switchBook(other.id);
        await window.Gallery.switchBook('book-1');
      })],
    ]) {
      await openIt();
      await leave();
      await page.waitForFunction(() => window.CanvasManager.isDirty());
      await startNew();
      assert.deepEqual(await art(), [flat], 'A flat picture is untouched after: ' + name);
    }
    // My art can't be read while the desk is laid out
    await openIt();
    await page.addInitScript(() => {
      const { get } = IDBObjectStore.prototype;
      window.refuseArt = sessionStorage.getItem('refuse-art') === 'yes';
      window.refusedArt = 0;
      IDBObjectStore.prototype.get = function (...args) {
        if (window.refuseArt && this.name === 'artworks') {
          window.refusedArt++;
          throw new DOMException('Not now', 'UnknownError');
        }
        return get.apply(this, args);
      };
    });
    await page.evaluate(() => sessionStorage.setItem('refuse-art', 'yes'));
    await page.reload();
    await ready();
    await page.waitForFunction(() => window.CanvasManager.isDirty());
    assert(await page.evaluate(() => { sessionStorage.clear(); window.refuseArt = false; return window.refusedArt; }) > 0);
    await startNew();
    assert.deepEqual((await art()).find(({ id }) => id === 1), flat, 'A flat picture that could not be looked up is not replaced');
    for (const { id } of await art()) if (id !== 1) await page.evaluate(id => window.Gallery.remove(id), id);
    // Drawn on, saved with layers, and then only the old version is left in My art
    await openIt();
    await page.evaluate(() => {
      window.CanvasManager.getActiveLayer().ctx.fillRect(0, 0, 90, 90);
      window.CanvasManager.saveState();
      document.getElementById('btn-save').click();
    });
    await until(async () => !!(await window.Gallery.getById(1)).project);
    const drawn = (await art())[0].fullImage;
    await store(flat);
    await page.reload();
    await ready();
    await page.waitForFunction(() => window.CanvasManager.isDirty());
    await startNew();
    assert((await art()).some(({ fullImage }) => fullImage === drawn), 'A desk with newer layers is not taken for the old flat picture');
    assert.deepEqual(errors, []);
    await context.close();
    console.log('flat pictures are kept as they were');
  });

  // PWA & offline checks: run both online and after an offline SW reload.
  for (const offline of [false, true]) {
    job('pwa-offline' + (offline ? ' offline' : ''), async () => {
      const { context, page, errors } = await session(1366, 900, 'kids', offline);
      if (offline) {
        const response = await page.reload();
        assert(response.fromServiceWorker(), 'PWA offline reload must be served by service worker');
        await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
      }
      await run(page, 'pwa-offline');
      assert.deepEqual(errors, []);
      await context.close();
    });
  }

  // New Roadmap suites: each runs in a fresh context with zero errors.
  for (const [width, height, name, mode] of [
    [1366, 900, 'history-perf', 'studio'],
    [1366, 900, 'ui-a11y', 'studio'],
    [390, 844, 'ui-a11y', 'kids'],
    [1366, 900, 'cloud-sync', 'studio'],
    [1366, 900, 'tools-engine', 'studio'],
    [390, 844, 'tools-engine', 'studio'],
    [1366, 900, 'wave1-living-ui', 'studio'],
    [390, 844, 'wave1-living-ui', 'kids'],
    [1366, 900, 'wave2-creation-magic', 'studio'],
    [390, 844, 'wave2-creation-magic', 'kids'],
    [1366, 900, 'wave3-artbook-studio', 'studio'],
    [390, 844, 'wave3-artbook-studio', 'kids'],
    [1366, 900, 'art-files', 'studio'],
    [1024, 768, 'garden-kit', 'kids'],
    [390, 844, 'garden-kit', 'kids'],
    [320, 568, 'garden-kit', 'kids'],
    [844, 390, 'garden-kit', 'studio'],
    [390, 844, 'native-bridge', 'kids'],
    [375, 667, 'parent-gate', 'kids'],
    [1366, 900, 'parent-gate', 'studio'],
  ]) {
    job(name + ' ' + width + ' ' + mode, async () => {
      const { context, page, errors } = await session(width, height, mode, false);
      await run(page, name);
      assert.deepEqual(errors, []);
      await context.close();
    }, name === 'history-perf');
  }

  job('parent-gate trusted input', async () => {
    console.log('parent-gate trusted input', await parentGateChecks(browser, origin), 'checks passed');
  });

  // Optional name filters while developing: node browser.mjs editable ui-a11y
  // --timed and --untimed pick the suites that do and don't measure time
  const flags = process.argv.slice(2).filter(a => a.startsWith('--'));
  const filters = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const selected = jobs.filter(j => (!filters.length || filters.some(f => j.label.includes(f))) &&
    !flags.includes(j.alone ? '--untimed' : '--timed'));
  assert(selected.length, 'No suite matches ' + filters.join(', '));
  const failures = [];
  const times = [];
  const attempt = async ({ label, run }) => {
    const started = Date.now();
    try { await run(); } catch (error) { failures.push(label); console.error('FAILED', label, error); }
    times.push([Math.round((Date.now() - started) / 100) / 10, label]);
  };
  // The longest suites start first, so that none is left running by itself
  const long = j => /^(?:art-files|desk-safety|parent-gate trusted)/.test(j.label);
  const queue = selected.filter(j => !j.alone).sort((a, b) => long(b) - long(a));
  const workers = Math.max(2, Math.min(10, Math.floor(availableParallelism() / 2)));
  await Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) await attempt(queue.shift());
  }));
  for (const j of selected.filter(j => j.alone)) await attempt(j);
  console.log('Slowest:', times.sort((a, b) => b[0] - a[0]).slice(0, 4).map(([s, label]) => `${label} ${s} s`).join(', '));
  assert.deepEqual(failures, [], 'Failed suites');
  console.log(selected.length, 'of', jobs.length, 'browser jobs passed');
} finally {
  await browser?.close();
  server.close();
}

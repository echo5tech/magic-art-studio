// Run after build.mjs. Each upgrade gets a fresh temporary Chromium profile.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

process.chdir(import.meta.dirname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const assets = new Set(readdirSync('site', { recursive: true }).filter(f => types[extname(f)]));
const current = readFileSync('site/sw.js', 'utf8');
const previous = current.replace("const VERSION = 'v32'", "const VERSION = 'v25-prev'");
assert.notEqual(previous, current, 'Expected the staged v32 worker');
let worker;
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/sw.js') {
    return res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' }).end(worker);
  }
  // Firebase Hosting clean URLs redirect explicit HTML paths.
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

async function assertController(page, version) {
  await page.waitForFunction(() => window.CanvasManager?.getCanvas() &&
    navigator.serviceWorker.controller?.state === 'activated');
  const info = await page.evaluate(async () => {
    const controller = navigator.serviceWorker.controller;
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration?.active !== controller) throw new Error('Active worker does not control the page');
    const channel = new MessageChannel();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('GET_VERSION timed out')), 10000);
      channel.port1.onmessage = event => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(event.data);
      };
      controller.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    });
  });
  assert.deepEqual(info, { version, cache: 'magic-art-studio-' + version });
}

async function upgrade(scenario) {
  worker = previous;
  const context = await chromium.launchPersistentContext('', { viewport: { width: 1366, height: 900 } });
  try {
    const page = context.pages()[0];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    context.on('response', r => {
      if (r.url().startsWith(origin + '/') && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin + '/?mode=kids');
    await assertController(page, 'v25-prev');

    // Left behind by versions that loaded fonts from Google
    await page.evaluate(() => caches.open('magic-art-fonts-v1'));

    let navigations = 0;
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame()) navigations++;
    });
    await page.evaluate(scenario => {
      const cm = window.CanvasManager;
      if (cm.isDirty() || cm.canUndo() || cm.isStrokeActive()) throw new Error('Expected blank paper');
      window.__upgrade = {};
      if (scenario === 'clean') return;
      const canvas = cm.getCanvas();
      const rect = canvas.getBoundingClientRect();
      function pointer(type, x) {
        canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: 71, pointerType: 'pen',
          pressure: .7, button: 0, buttons: type === 'pointerup' ? 0 : 1,
          clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * .4
        }));
      }
      // Compare the displayed composite, including every layer, in the original window.
      function pixels() {
        const display = cm.getCanvas();
        return display.getContext('2d').getImageData(0, 0, display.width, display.height);
      }
      const blank = pixels();
      function matches(snapshot) {
        const now = pixels();
        return now.width === snapshot.width && now.height === snapshot.height &&
          now.data.every((value, i) => value === snapshot.data[i]);
      }
      function finishStroke() {
        pointer('pointerup', .6);
        if (cm.isStrokeActive() || !cm.isDirty() || !cm.canUndo() || matches(blank)) {
          throw new Error('Stroke did not commit changed pixels and undo history');
        }
      }
      pointer('pointerdown', .2);
      pointer('pointermove', .5);
      if (!cm.isStrokeActive() || cm.isDirty() || cm.canUndo()) throw new Error('Expected an uncommitted first stroke');
      if (scenario === 'dirty') {
        finishStroke();
        const artwork = pixels();
        window.__upgrade.matchesArtwork = () => matches(artwork);
      } else {
        window.__upgrade.finishStroke = finishStroke;
      }
    }, scenario);

    worker = current;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      // sessionStorage preserves evidence of controllerchange across the automatic reload.
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        sessionStorage.setItem('controllerChanged', 'yes');
      }, { once: true });
      await registration.update();
    });
    const clean = scenario === 'clean';
    await page.waitForFunction(clean => sessionStorage.getItem('controllerChanged') === 'yes' &&
      (!clean || performance.getEntriesByType('navigation')[0]?.type === 'reload'), clean);
    await assertController(page, 'v32');
    assert.equal(await page.evaluate(() => caches.has('magic-art-fonts-v1')), false, 'The old font cache must be deleted');
    if (clean) {
      await page.waitForTimeout(750); // Catch a second, unintended reload.
      assert.equal(await page.evaluate(() => !!window.__upgrade), false);
    } else {
      assert.equal(await page.evaluate(() => !!window.__upgrade), true, 'Original window must survive the upgrade');
      if (scenario === 'dirty') {
        await page.locator('#toastContainer').getByText('Update ready').waitFor({ state: 'visible' });
        assert(await page.evaluate(() => window.__upgrade.matchesArtwork()), 'Artwork pixels changed');
      } else {
        assert(await page.evaluate(() => window.CanvasManager.isStrokeActive()), 'Upgrade interrupted the first stroke');
        await page.evaluate(() => window.__upgrade.finishStroke());
      }
    }
    assert.equal(navigations, clean ? 1 : 0, scenario + ' canvas reload count');
    assert.deepEqual(errors, []);
    console.log(scenario, 'v25-prev → v32 passed, reloads:', navigations);
  } finally {
    await context.close();
  }
}

try {
  for (const scenario of ['clean', 'dirty', 'active first stroke']) await upgrade(scenario);
} finally {
  server.close();
}

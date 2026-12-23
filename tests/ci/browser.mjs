import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { parentGateChecks } from './parent-gate.mjs';

process.chdir(import.meta.dirname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const assets = new Set(readdirSync('site', { recursive: true }).filter(f => types[extname(f)]));
const server = createServer((req, res) => {
  // Firebase Hosting clean URLs redirect explicit HTML paths.
  const path = new URL(req.url, 'http://localhost').pathname;
  if (/^\/(index|privacy|support)\.html$/.test(path)) {
    return res.writeHead(301, { Location: path === '/index.html' ? '/' : path.slice(0, -5) }).end();
  }
  const name = path === '/privacy' || path === '/support' ? path.slice(1) + '.html' : path.slice(1) || 'index.html';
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
  async function session(width, height, mode, offline) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500 });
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

  // Folding needs real viewport changes and real touches, and recovery needs reloads.
  for (const mode of ['kids', 'studio']) {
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

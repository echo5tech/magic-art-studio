import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

process.chdir(import.meta.dirname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png' };
const assets = new Set(readdirSync('site', { recursive: true }).filter(f => types[extname(f)]));
const server = createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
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
  for (const [width, height] of [[1366, 900], [390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    context.on('response', r => {
      if (r.url().startsWith(origin + '/') && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    await page.goto(origin + '/?mode=kids');
    const result = await page.evaluate(readFileSync('../art-desk.browser.js', 'utf8'));
    assert(result.passed > 0 && result.passed === result.checks.length);
    console.log(width, result.passed, 'art desk checks passed');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    const response = await page.reload();
    assert(response.fromServiceWorker(), 'Offline page must be served by service worker');
    await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
    assert.deepEqual(errors, []);
    console.log(width, 'offline canvas initialized');
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
}

// The iOS app's web folder: what goes in, what must be refused, and that the
// app runs from it under its Content-Security-Policy. Run: node native-web.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { buildWeb } from '../../native/build-web.mjs';

process.chdir(import.meta.dirname);
const scratch = mkdtempSync(join(tmpdir(), 'native-web-'));
let browser;
let server;
try {
  // ─── Contents ──────────────────────────────────────────────
  const out = join(scratch, 'www');
  buildWeb({ out });
  const shipped = readdirSync(out, { recursive: true }).filter(f => statSync(join(out, f)).isFile()).sort();
  const allowed = /^(?:(?:index|privacy)\.html|(?:styles|studio)\.css|js\/.+\.js|fonts\/.+\.(?:woff2|txt))$/;
  for (const file of shipped) assert.match(file, allowed, 'Unexpected file in the app: ' + file);
  for (const file of ['index.html', 'privacy.html', 'styles.css', 'js/native.js', 'js/app.js']) assert(shipped.includes(file), 'Missing ' + file);
  for (const file of ['js/cloud.js', 'js/pwa.js', 'js/templates-extra.js', 'sw.js', 'manifest.json']) assert(!shipped.includes(file), 'Website-only file in the app: ' + file);
  const index = readFileSync(join(out, 'index.html'), 'utf8');
  assert.doesNotMatch(index, /cloud\.js|pwa\.js|sw\.js|rel="manifest"|web-app-capable|apple-touch-icon|googleapis|gstatic/);
  assert(index.indexOf('Content-Security-Policy') < index.indexOf('<link') && index.indexOf('Content-Security-Policy') < index.indexOf('<script'),
    'The policy must come before anything it governs');
  const web = readFileSync('../../index.html', 'utf8');
  assert(web.includes('js/cloud.js') && web.includes('js/pwa.js'), 'The website keeps cloud and PWA support');

  // ─── Refusals ──────────────────────────────────────────────
  const root = join(scratch, 'root');
  const source = () => {
    rmSync(root, { recursive: true, force: true });
    for (const item of ['index.html', 'privacy.html', 'styles.css', 'studio.css', 'js', 'fonts']) {
      if (existsSync('../../' + item)) cpSync('../../' + item, join(root, item), { recursive: true });
    }
  };
  const append = (file, text) => writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8') + text);
  const inBody = (html) => writeFileSync(join(root, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8').replace('</body>', html + '\n</body>'));
  const inHead = (html) => writeFileSync(join(root, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8').replace('</head>', html + '\n</head>'));
  const refused = (change, reason) => {
    source();
    change();
    const target = join(scratch, 'refused');
    assert.throws(() => buildWeb({ root, out: target }), reason);
    assert(!existsSync(target), 'A refused build must not leave a web folder behind');
  };
  refused(() => append('js/app.js', '\nfetch("https://example.com/collect");'), /example\.com/);
  refused(() => append('js/app.js', '\nnew WebSocket("wss://example.com");'), /example\.com/);
  refused(() => append('styles.css', '\n.x { background: url(//example.com/x.png); }'), /example\.com/);
  refused(() => append('privacy.html', '<img src="http://example.com/pixel.gif">'), /example\.com/);
  refused(() => inBody('<script src="//example.com/x.js"></script>'), /example\.com/);
  refused(() => inHead('<link rel="preload" href="HTTPS://EXAMPLE.COM/x">'), /example\.com/i);
  // The policy page's address may be shown as text, never loaded or linked
  refused(() => inBody('<iframe src="https://magic-art-studio.web.app/privacy"></iframe>'), /magic-art-studio\.web\.app/);
  refused(() => append('js/app.js', '\nfetch("https://magic-art-studio.web.app/privacy");'), /magic-art-studio\.web\.app/);
  refused(() => append('js/app.js', '\n// http://www.w3.org.example.com/2000/svg'), /example\.com/);
  refused(() => append('js/app.js', '\nnavigator.serviceWorker.register("x");'), /service worker/i);
  refused(() => inBody('<script src="js/missing.js"></script>'), /missing\.js/);
  refused(() => inBody('<script src="js/templates-extra.js"></script>'), /templates-extra\.js/);
  refused(() => inBody('<script src="extra/tracker.js"></script>'), /tracker\.js/);
  refused(() => inBody('<script>alert(1)</script>'), /inline script/i);
  refused(() => inBody('<button onclick="go()">Go</button>'), /inline/i);
  // Shown text and mail links are fine
  source();
  inBody('<p>Policy: https://magic-art-studio.web.app/privacy <a href="mailto:help@example.com">Email</a></p>');
  buildWeb({ root, out: join(scratch, 'text') });
  console.log('native web folder:', shipped.length, 'files, refusals passed');

  // ─── Promises of the Xcode project that Linux can check ────
  const read = (file) => readFileSync('../../native/' + file, 'utf8');
  const config = JSON.parse(read('capacitor.config.json'));
  // Art is stored under this address and bundle ID: changing one loses it all
  assert.equal(config.appId, 'net.saturnhq.artstudio');
  assert.deepEqual(config.server, { hostname: 'localhost', iosScheme: 'capacitor' });
  const { dependencies, devDependencies } = JSON.parse(read('package.json'));
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) {
    assert.match(version, /^\d+\.\d+\.\d+$/, name + ' must be pinned exactly');
  }
  const plist = read('ios/App/App/Info.plist');
  assert.doesNotMatch(plist, /NSCameraUsageDescription|NSPhotoLibraryUsageDescription/, 'The app asks for neither the camera nor the library');
  assert.match(plist, /<key>UISupportedInterfaceOrientations<\/key>\s*<array>\s*<string>UIInterfaceOrientationPortrait<\/string>\s*<\/array>/, 'The iPhone stays in portrait');
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.deepEqual([...new Set(project.match(/IPHONEOS_DEPLOYMENT_TARGET = [\d.]+/g))], ['IPHONEOS_DEPLOYMENT_TARGET = 18.2']);
  const icon = readFileSync('../../native/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]], [1024, 1024, 2], 'The icon is 1024 px RGB with no alpha');
  // Every bridge call to our own plugin has a Swift method: an unknown one never answers
  assert.match(read('ios/App/App/PhotoPickerPlugin.swift'), /jsName = "PhotoPicker"[\s\S]*name: "pick"[\s\S]*@objc func pick\(/);

  // ─── The app runs from it ──────────────────────────────────
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2' };
  server = createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!shipped.includes(name)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[extname(name)] || 'text/plain' });
    res.end(readFileSync(join(out, name)));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch();

  // Stands in for what the iOS shell injects before the page's own scripts
  const fakeShell = () => {
    window.nativeCalls = [];
    window.Capacitor = {
      isNativePlatform: () => true,
      async nativePromise(plugin, method, options) {
        window.nativeCalls.push(plugin + '.' + method);
        if (plugin === 'Filesystem' && /read|delete|rename/.test(method)) throw Object.assign(new Error('missing'), { code: 'OS-PLUG-FILE-0008' });
        return {};
      },
    };
  };

  async function open(viewport, mode, shell) {
    const context = await browser.newContext({ viewport, hasTouch: true });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    page.on('requestfailed', request => problems.push('failed ' + request.url()));
    page.on('response', response => { if (response.status() >= 400) problems.push(response.status() + ' ' + response.url()); });
    page.on('request', request => {
      if (!/^(?:data|blob):/.test(request.url()) && !request.url().startsWith(origin + '/')) problems.push('remote ' + request.url());
    });
    await page.exposeFunction('reportViolation', text => problems.push('CSP ' + text));
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation',
      event => window.reportViolation(`${event.violatedDirective} ${event.blockedURI}`)));
    if (shell) await page.addInitScript(fakeShell);
    await page.goto(origin + '/?mode=' + mode);
    await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
    return { context, page, problems };
  }

  await Promise.all([
    (async () => {
      const { context, page, problems } = await open({ width: 390, height: 844 }, 'kids', true);
      const state = await page.evaluate(async () => ({
        native: window.NativeBridge.isNative && !!window.NativeBridge.fs,
        cloud: 'Cloud' in window,
        workers: (await navigator.serviceWorker.getRegistrations()).length,
      }));
      assert.deepEqual(state, { native: true, cloud: false, workers: 0 });
      // The policy is live, not just present
      assert.equal(await page.evaluate(() => new Promise(resolve => {
        document.addEventListener('securitypolicyviolation', () => resolve('blocked'), { once: true });
        fetch('https://example.com/').then(() => resolve('allowed'), () => {});
      })), 'blocked');
      assert.equal(problems.length, 1, problems.join('\n'));
      assert.match(problems[0], /^CSP connect-src/);
      await context.close();
      console.log('native shell boots, policy blocks other hosts');
    })(),
    // Drawing, stickers, photos, templates and saving under the policy
    ...[
      ['wave3-artbook-studio', 'studio', { width: 1366, height: 900 }],
      ['wave2-creation-magic', 'kids', { width: 390, height: 844 }],
      ['editable-projects', 'studio', { width: 1366, height: 900 }],
    ].map(async ([name, mode, viewport]) => {
      const { context, page, problems } = await open(viewport, mode, false);
      const result = await page.evaluate(readFileSync('../' + name + '.browser.js', 'utf8'));
      assert(result.passed > 0 && result.passed === result.checks.length);
      assert.deepEqual(problems, [], name);
      await context.close();
      console.log(name, 'under the app policy', result.passed, 'checks passed');
    }),
  ]);
} finally {
  await browser?.close();
  server?.close();
  rmSync(scratch, { recursive: true, force: true });
}

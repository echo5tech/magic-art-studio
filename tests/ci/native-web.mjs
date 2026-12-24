// The iOS app's web folder: what goes in, what must be refused, and that the
// app runs from it under its Content-Security-Policy. Run: node native-web.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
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
  assert.match(plist, /<key>UISupportedInterfaceOrientations<\/key>\s*<array>\s*<string>UIInterfaceOrientationPortrait<\/string>\s*<string>UIInterfaceOrientationLandscapeLeft<\/string>\s*<string>UIInterfaceOrientationLandscapeRight<\/string>\s*<\/array>/, 'The iPhone turns too');
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  const objects = project.match(/^\t\t[0-9A-F]{24}(?= .*= \{)/gm);
  assert.deepEqual(objects.filter((id, i) => objects.indexOf(id) !== i), [], 'Two objects in the Xcode project share an ID');
  assert.match(read('ios/App/CapApp-SPM/Package.swift'), /^\/\/ swift-tools-version: 6\.0\n[\s\S]*\.iOS\(\.v18\)/, 'iOS 18 needs Swift tools 6.0');
  assert.deepEqual([...new Set(project.match(/IPHONEOS_DEPLOYMENT_TARGET = [\d.]+/g))], ['IPHONEOS_DEPLOYMENT_TARGET = 18.2']);
  const icon = readFileSync('../../native/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]], [1024, 1024, 2], 'The icon is 1024 px RGB with no alpha');
  // Every bridge call to our own plugin has a Swift method: an unknown one never answers
  assert.match(read('ios/App/App/ScreenAreasPlugin.swift'), /jsName = "ScreenAreas"[\s\S]*name: "taken"[\s\S]*@objc func taken\(/);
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

  /** The shell with files that outlive the page and its web storage. */
  function device() {
    const files = new Map();
    const calls = [];
    const slow = { reads: null, delay: 0 };   // paths that take a while to read
    const missing = { code: 'OS-PLUG-FILE-0008', message: 'does not exist' };
    const methods = {
      writeFile: ({ path, data }) => { files.set(path, data); return { value: { uri: 'file:///' + path } }; },
      readFile: ({ path }) => files.has(path) ? { value: { data: files.get(path) } } : { error: missing },
      deleteFile: ({ path }) => files.delete(path) ? { value: {} } : { error: missing },
      rename({ from, to }) {
        if (!files.has(from)) return { error: missing };
        files.set(to, files.get(from));
        files.delete(from);
        return { value: {} };
      },
      readdir({ path }) {
        const names = new Set([...files.keys()].filter(f => f.startsWith(path + '/')).map(f => f.slice(path.length + 1).split('/')[0]));
        return names.size ? { value: { files: [...names].map(name => ({ name })) } } : { error: missing };
      },
    };
    const answer = async (plugin, method, options) => {
      calls.push([plugin + '.' + method, options]);
      if (method === 'readFile' && slow.reads?.test(options.path)) await new Promise(resolve => setTimeout(resolve, slow.delay));
      return plugin === 'Filesystem' ? methods[method](options) : { value: {} };
    };
    const shell = () => {
      window.Capacitor = {
        isNativePlatform: () => true,
        async nativePromise(plugin, method, options) {
          const { value, error } = await window.nativeAnswer(plugin, method, options);
          if (error) throw Object.assign(new Error(error.message), { code: error.code });
          return value;
        },
      };
    };
    return { files, calls, slow, answer, shell };
  }

  /** Pictures are compared by this, which also fits in an error message. */
  const brief = (image) => createHash('sha1').update(image).digest('hex').slice(0, 8);

  /** The app on such a device, with what a test needs to use it. */
  async function install() {
    const { files, calls, slow, answer, shell } = device();
    const context = await browser.newContext({ viewport: { width: 1032, height: 1376 }, hasTouch: true });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    await page.exposeFunction('nativeAnswer', answer);
    await page.addInitScript(shell);
    const app = {
      files, calls, slow, context, page, problems,
      async start() {
        await page.goto(origin + '/?mode=studio');
        await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
      },
      quit: () => page.goto('about:blank'),
      async emptyWebStorage() {
        await page.goto('about:blank');
        const cdp = await context.newCDPSession(page);
        await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
      },
      picture: async () => brief(await page.evaluate(() => window.CanvasManager.exportDataURL())),
      art: async () => (await page.evaluate(() => window.Gallery.getAll({ allBooks: true })
        .then(all => all.map(({ fullImage }) => fullImage)))).map(brief),
      async line(y) {
        await page.evaluate(() => document.querySelector('.starter-card--draw')?.click());
        const box = await page.locator('#mainCanvas').boundingBox();
        await page.mouse.move(box.x + box.width * .2, box.y + box.height * y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * .8, box.y + box.height * (y + .1), { steps: 8 });
        await page.mouse.up();
      },
      click: (id) => page.evaluate(id => document.getElementById(id).click(), id),
      async startNew() {
        await app.click('btn-new');
        await page.locator('#paperModal.visible').waitFor();
        await app.click('paperScreen');
        await page.waitForFunction(() => !window.CanvasManager.isDirty());
      },
      status: (text) => page.waitForFunction(text => document.getElementById('saveStatus').textContent === text, text, { timeout: 15000 }),
      async until(probe, message) {
        for (const end = Date.now() + 15000; Date.now() < end; await page.waitForTimeout(100)) if (await probe()) return;
        assert.fail(message);
      },
      index: () => JSON.parse(files.get('art/index.json') || '{}'),
      drawn: () => page.waitForFunction(() => window.CanvasManager.isDirty(), null, { timeout: 15000 }),
    };
    return app;
  }

  await Promise.all([
    // The reason for the files: iOS may empty web storage at any time
    (async () => {
      const app = await install();
      const { calls, page, line, picture, index } = app;
      await app.start();
      const blank = await picture();
      await line(.3);
      await app.click('btn-save');
      await app.until(() => Object.keys(index().art || {}).length, 'The saved picture was not written');
      await line(.6);
      await app.status('Saved on this device');
      await app.until(() => Object.keys(index().desk || {}).length, 'The desk was not written');
      await app.click('studioThemeToggle');
      const drawn = await picture();
      assert.notEqual(drawn, blank);
      assert(calls.some(([name]) => name.startsWith('Haptics.')), 'A button in the app can be felt');
      assert.equal(calls.filter(([name]) => name === 'SystemBars.setStyle').at(-1)[1].style, 'DARK', 'The dark theme gets a readable status bar');
      assert(calls.some(([name]) => name === 'AgeSignals.getRegulatoryRequirements'), 'The app checks whether an age range is required');
      assert(!calls.some(([name]) => name === 'AgeSignals.requestAgeRange'), 'It does not ask where it is not');

      await app.emptyWebStorage();
      await app.start();
      await app.drawn().catch(() => assert.fail('The drawing did not come back from the files'));
      assert(await picture() === drawn, 'The drawing on the desk comes back unchanged');
      assert.equal((await app.art()).length, 1, 'My art comes back');
      assert.deepEqual(app.problems, []);
      await app.context.close();
      console.log('art survives emptied web storage');
    })(),
    // One file of a saved picture is damaged, so My art and the desk come back
    // in different versions, and the desk's note that it is saved is not true
    ...['desk is newer', 'drawing already', 'gallery is newer'].map(async (which) => {
      const app = await install();
      const { files, line, picture, index } = app;
      const json = (kind, name) => `art/${kind}/${name}/${index()[kind]?.[name]?.gen}.json`;
      const versions = [];
      let olderDesk;
      await app.start();
      for (const y of [.3, .6]) {
        const before = [json('art', 1), json('desk', 'current')];
        await line(y);
        await app.click('btn-save');
        // The desk is written after the picture, and the previous one says it is saved too
        await app.until(() => json('art', 1) !== before[0] && json('desk', 'current') !== before[1] &&
          files.get(json('desk', 'current'))?.includes('"gallerySaved":true'), 'A version was not written');
        olderDesk = olderDesk || new Map([...files].filter(([path]) => path.startsWith('art/desk/')));
        versions.push(await picture());
      }
      const [a, b] = versions;
      await app.quit();
      if (which === 'gallery is newer') {
        for (const path of files.keys()) if (path.startsWith('art/desk/')) files.delete(path);
        olderDesk.forEach((text, path) => files.set(path, text));
      } else files.set(json('art', 1), 'garbage');
      await app.emptyWebStorage();
      if (which === 'drawing already') {
        app.slow.reads = /art\/desk/;
        app.slow.delay = 5000;   // time to draw first, also on a slow machine
        await app.start();
        await line(.45);
        const mine = await picture();
        await app.until(async () => (await app.art()).length === 2, 'The version only the desk had was not kept');
        assert.deepEqual(await app.art(), [a, b], 'It becomes a picture of its own');
        assert.equal(await picture(), mine);
      } else {
        await app.start();
        await app.drawn();
        assert.equal(await picture(), which === 'gallery is newer' ? a : b);
        await app.startNew();
        const all = await app.art();
        if (which === 'gallery is newer') assert(all.includes(b), 'An older desk never replaces the newer picture in My art');
        else assert.deepEqual(all, [b], 'New keeps the newer version, in the same picture');
      }
      assert.deepEqual(app.problems, []);
      await app.context.close();
      console.log('saved versions differ:', which);
    }),
    // iOS may end the app long before a big gallery has been rebuilt
    (async () => {
      const app = await install();
      const { files, line, picture, index, page } = app;
      await app.start();
      for (const y of [.2, .3, .4]) {
        await line(y);
        await app.click('btn-save');
        await app.until(async () => (await app.art()).length === Math.round(y * 10) - 1, 'A picture was not saved');
        await app.startNew();
      }
      await line(.5);
      await app.status('Saved on this device');
      await app.until(() => Object.keys(index().art || {}).length === 3 && index().desk?.current, 'The desk was not written');
      const evening = await picture();
      const early = () => [...files.keys()].filter(path => path.startsWith('art/early/'));

      const slowly = async (y) => {
        await app.emptyWebStorage();
        app.slow.reads = /art\/art\//;
        app.slow.delay = 5000;   // three pictures: still going when we look, also on a slow machine
        await app.start();
        await line(y);
        await page.waitForTimeout(8400);
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
        await page.waitForTimeout(300);
        app.slow.delay = 0;
        return picture();
      };
      const morning = await slowly(.7);
      assert(early().length > 0, 'What is drawn during a long rebuild is stored');
      await app.emptyWebStorage();
      await app.start();
      await app.drawn();
      assert.equal(await picture(), evening, 'The last drawing is still on the desk');
      await app.until(async () => (await app.art()).length === 4 && !early().length, 'The early drawing did not reach My art');
      assert.equal((await app.art()).at(-1), morning, 'The early drawing is in My art');
      await app.quit();
      await app.start();
      await app.drawn();
      await page.waitForTimeout(500);
      assert.equal((await app.art()).length, 4, 'and only once');

      // Not cut short: the ordinary path takes over
      const noon = await slowly(.8);
      assert(early().length > 0);
      await app.status('Saved on this device');
      await app.until(() => !early().length, 'The early copy outlived the ordinary one');
      assert.equal(await picture(), noon);
      await app.quit();
      await app.start();
      await app.drawn();
      await page.waitForTimeout(500);
      assert.equal(await picture(), noon);
      const all = await app.art();
      assert(all.length === 5 && all.includes(evening) && !all.includes(noon), 'and leaves no second copy');

      // Cut short between storing it properly and clearing the early copy
      await page.evaluate(async () => {
        const desk = await window.Gallery.getAutosave();
        const mirror = window.ArtFiles.create(window.NativeBridge.fs);
        await mirror.putEarly('leftover1', { ...desk, bookId: 'book-1' });
        const [art] = await window.Gallery.getAll();
        await mirror.putEarly('leftover2', { ...art, paperId: 'other', savedAt: art.date, bookId: 'book-1' });
      });
      await app.quit();
      await app.start();
      await app.until(() => !early().length, 'Leftovers were not cleared');
      assert.equal((await app.art()).length, 5, 'A picture that is kept already gets no copy');
      assert.deepEqual(app.problems, []);
      await app.context.close();
      console.log('drawing during a long rebuild is kept');
    })(),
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

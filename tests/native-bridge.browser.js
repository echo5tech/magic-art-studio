/* Native bridge checks. Run in a disposable localhost session after opening /?mode=kids.
   npx agent-browser eval --stdin < tests/native-bridge.browser.js
   The native half loads js/native.js in a frame against a fake Capacitor whose
   file system copies the real plugin's behaviour, awkward parts included. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const same = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message} (got ${JSON.stringify(actual)})`);
  const rejection = async (promise) => {
    try { await promise; } catch (error) { return error; }
    return null;
  };

  // ─── In a browser: present and inert ──────────────────────
  const web = window.NativeBridge;
  assert(web && web.isNative === false, 'A browser is not native');
  assert(web.fs === null, 'A browser has no native file system');
  same(Object.keys(web).sort(), ['call', 'checkAgeRange', 'fs', 'haptic', 'isNative', 'pickPhoto', 'setDarkChrome', 'sharePNG', 'takenAreas'], 'The bridge has exactly the agreed shape');
  assert(await rejection(web.call('Haptics', 'impact', {})), 'call rejects in a browser');
  assert(await rejection(web.sharePNG(new Blob(['x']), 'Art')), 'sharePNG rejects in a browser');
  assert(await rejection(web.pickPhoto()), 'pickPhoto rejects in a browser');
  assert(web.haptic('light') === undefined && web.haptic('success') === undefined, 'haptic does nothing in a browser');
  assert(await web.checkAgeRange() === undefined, 'The age range check does nothing in a browser');
  assert(web.setDarkChrome(true) === undefined, 'setDarkChrome does nothing in a browser');
  same(await web.takenAreas(), [], 'A browser reports nothing over the page');
  const firstLocalScript = document.querySelector('script[src]');
  assert(new URL(firstLocalScript.src).pathname === '/js/native.js', 'native.js loads before every other script');

  // ─── A fake device ────────────────────────────────────────
  const fail = (code, message) => Object.assign(new Error(message), { code });
  function makeDevice() {
    const files = new Map();     // 'LIBRARY/art/index.json' → text
    const folders = new Set(['LIBRARY', 'CACHE']);
    const device = {
      files, folders, calls: [], crashBefore: null, fault: null,
      shareResult: async () => ({ activityType: 'x' }),
      photoResult: async () => ({ cancelled: true }),
      ageResult: async () => ({ ageAssuranceRequired: false, regulatoryFeatures: [] }),
    };
    const parentOf = (path) => path.slice(0, path.lastIndexOf('/'));
    const missing = () => fail('OS-PLUG-FILE-0008', 'does not exist');
    const under = (map, path) => [...map.keys()].filter(key => key.startsWith(path + '/'));
    const plugins = {
      Filesystem: {
        writeFile({ path, data, directory, encoding, recursive }) {
          const key = directory + '/' + path;
          const parents = parentOf(key).split('/').map((_, i, all) => all.slice(0, i + 1).join('/'));
          if (!folders.has(parentOf(key)) && !recursive) throw fail('OS-PLUG-FILE-0011', 'Missing parent directory');
          parents.forEach(folder => folders.add(folder));
          files.set(key, encoding === 'utf8' ? data : 'base64:' + data);
          return { uri: 'file:///' + encodeURI(key) };
        },
        readFile({ path, directory, encoding }) {
          const key = directory + '/' + path;
          if (!files.has(key)) throw missing();
          if (files.get(key) === 'TORN') throw fail('OS-PLUG-FILE-0013', 'readFile failed');
          if (encoding !== 'utf8') throw new Error('Text must be read as utf8');
          return { data: files.get(key) };
        },
        rename({ from, to, directory }) {
          const [source, target] = [directory + '/' + from, directory + '/' + to];
          if (!files.has(source)) throw missing();
          // The real plugin deletes the destination first, then moves
          files.delete(target);
          device.betweenDeleteAndMove?.();
          files.set(target, files.get(source));
          files.delete(source);
        },
        deleteFile({ path, directory }) {
          const key = directory + '/' + path;
          if (!files.has(key) && !folders.has(key)) throw missing();
          files.delete(key);
          under(files, key).forEach(child => files.delete(child));
          [...folders].filter(folder => folder === key || folder.startsWith(key + '/')).forEach(folder => folders.delete(folder));
        },
        readdir({ path, directory }) {
          const key = directory + '/' + path;
          if (!folders.has(key)) throw missing();
          const names = [...files.keys(), ...folders].filter(item => parentOf(item) === key);
          return { files: names.map(name => ({ name: name.slice(key.length + 1), type: folders.has(name) ? 'directory' : 'file' })) };
        },
      },
      Share: { share: (options) => device.shareResult(options) },
      PhotoPicker: { pick: (options) => device.photoResult(options) },
      Haptics: { impact: () => {}, notification: () => {} },
      SystemBars: { setStyle: () => {} },
      ScreenAreas: { taken: () => device.areasResult() },
      AgeSignals: {
        getRegulatoryRequirements: () => device.ageResult(),
        requestAgeRange: () => ({ status: 'SHARED', ageRange: { lowerBound: 13, upperBound: 15 } }),
      },
    };
    plugins.Filesystem.rmdir = plugins.Filesystem.deleteFile;
    device.capacitor = {
      isNativePlatform: () => true,
      async nativePromise(plugin, method, options) {
        const label = plugin + '.' + method;
        device.calls.push([label, options]);
        await null;
        const fault = device.fault?.(label, options);
        if (fault) throw fault;
        if (!plugins[plugin]?.[method]) throw new Error('Unknown native method ' + label);
        return plugins[plugin][method](options);
      },
    };
    return device;
  }

  async function nativeBridge(device) {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    document.body.append(frame);
    const inside = frame.contentWindow;
    inside.Capacitor = device.capacitor;
    const script = inside.document.createElement('script');
    script.src = new URL('js/native.js', location.href);
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = () => reject(new Error('js/native.js did not load'));
      inside.document.head.append(script);
    });
    frames.push(frame);
    return inside.NativeBridge;
  }

  const frames = [];
  try {
    let device = makeDevice();
    let bridge = await nativeBridge(device);
    let { fs } = bridge;
    assert(bridge.isNative === true && fs, 'With Capacitor the bridge is native and has a file system');
    same(Object.keys(fs).sort(), ['list', 'read', 'remove', 'rename', 'write'], 'ArtFs has exactly the agreed shape');

    // ─── File system ──────────────────────────────────────
    assert(await fs.read('index.json') === null, 'Reading a missing file gives null');
    same(await fs.list('art'), [], 'Listing a missing folder gives nothing');
    await fs.write('art/7/1.json', '{"title":"Déjà 🎨"}');
    assert(device.files.has('LIBRARY/art/art/7/1.json'), 'Files live under Library/art, the backed-up folder');
    assert(await fs.read('art/7/1.json') === '{"title":"Déjà 🎨"}', 'Text survives a round trip, and parents are created');
    await fs.write('art/7/2.json', '2');
    await fs.write('art/12/1.json', '1');
    same(await fs.list('art/7'), ['1.json', '2.json'], 'list gives the names in a folder');
    same(await fs.list('art'), ['12', '7'], 'list includes folders');
    await fs.remove('art/7/2.json');
    assert(await fs.read('art/7/2.json') === null, 'remove deletes the file');
    assert(await rejection(fs.remove('art/7/2.json')) === null, 'Removing a missing file is not an error');
    device.files.set('LIBRARY/art/torn.json', 'TORN');
    assert(await rejection(fs.read('torn.json')), 'A file that cannot be read rejects; it is never reported as missing');
    device.files.delete('LIBRARY/art/torn.json');
    assert(await rejection(fs.write('../outside.json', 'x')), 'Paths cannot leave Library/art');
    assert(await rejection(fs.read('/etc/hosts')), 'Absolute paths are refused');

    await fs.write('index.json', 'old');
    await fs.write('index.json.tmp', 'new');
    await fs.rename('index.json.tmp', 'index.json');
    assert(await fs.read('index.json') === 'new', 'rename replaces an existing file');
    same(await fs.list(''), ['art', 'index.json'], 'rename leaves no temporary files behind');
    await fs.rename('index.json', 'moved.json');
    assert(await fs.read('moved.json') === 'new' && await fs.read('index.json') === null, 'rename to a new name works');
    assert(await rejection(fs.rename('nothing.json', 'moved.json')), 'Renaming a missing file rejects');
    assert(await fs.read('moved.json') === 'new', 'A failed rename keeps the destination');

    // Stop the "process" before each native call of a replacement, then start again
    let crashes = 0;
    for (let step = 1; ; step++) {
      device = makeDevice();
      ({ fs } = await nativeBridge(device));
      await fs.write('index.json', 'old');
      await fs.write('index.json.tmp', 'new');
      let count = 0;
      device.fault = () => ++count >= step ? new Error('process killed') : null;
      const died = await rejection(fs.rename('index.json.tmp', 'index.json'));
      device.fault = null;
      ({ fs } = await nativeBridge(device));
      const survivor = await fs.read('index.json');
      if (!['old', 'new'].includes(survivor)) throw new Error(`Killed before call ${step}: index.json reads ${survivor}`);
      if (!(await fs.list('')).includes('index.json')) throw new Error(`Killed before call ${step}: index.json is not listed`);
      await fs.write('index.json.tmp', 'newest');
      await fs.rename('index.json.tmp', 'index.json');
      if (await fs.read('index.json') !== 'newest') throw new Error(`Killed before call ${step}: the next replacement failed`);
      same(await fs.list(''), ['index.json'], `Killed before call ${step}: the next replacement tidies up`);
      await fs.remove('index.json');
      if (await fs.read('index.json') !== null) throw new Error(`Killed before call ${step}: a removed file came back`);
      if (!died) break;
      crashes++;
    }
    assert(crashes >= 2, 'A kill at any point of a replacement leaves the whole old or whole new file');

    // The plugin's own delete-then-move must never see the live file
    device = makeDevice();
    ({ fs } = await nativeBridge(device));
    await fs.write('index.json', 'old');
    await fs.write('index.json.tmp', 'new');
    let exposed = false;
    device.betweenDeleteAndMove = () => {
      exposed ||= ![...device.files.values()].includes('old') && !device.files.has('LIBRARY/art/index.json');
    };
    const [, during] = await Promise.all([fs.rename('index.json.tmp', 'index.json'), fs.read('index.json')]);
    assert(!exposed, 'The old copy exists until the new one is in place');
    assert(['old', 'new'].includes(during), 'A read during a replacement still finds the file');

    // ─── Sharing ──────────────────────────────────────────
    device = makeDevice();
    bridge = await nativeBridge(device);
    const pixel = new Blob([new Uint8Array([137, 80, 78, 71, 0, 255])], { type: 'image/png' });
    const lastCall = (label) => device.calls.filter(([name]) => name === label).at(-1)?.[1];
    await bridge.sharePNG(pixel, 'Mia’s Cat / Dog');
    const written = lastCall('Filesystem.writeFile');
    assert(written.directory === 'CACHE', 'The shared copy goes to Caches, which is never backed up');
    assert(written.data === 'iVBORwD/' && !written.encoding, 'The PNG bytes are written unchanged');
    assert(/^share\/[\w-]+\.png$/.test(written.path), 'The shared file has a safe name ending in .png');
    same(lastCall('Share.share').files, ['file:///CACHE/' + written.path], 'The share sheet gets the file');
    assert(!lastCall('Share.share').text, 'The share sheet gets no extra text item');
    await bridge.sharePNG(pixel, '🎨');
    same([...device.files.keys()].length, 1, 'The previous shared copy is cleared by the next one');
    bridge = await nativeBridge(device);
    await new Promise(resolve => setTimeout(resolve));
    same([...device.files.keys()].length, 0, 'The last shared copy is cleared when the app starts');
    device.shareResult = async () => { throw new Error('Share canceled'); };
    assert((await rejection(bridge.sharePNG(pixel, 'Art')))?.name === 'AbortError', 'Closing the share sheet rejects with AbortError');
    device.shareResult = async () => { throw new Error('Error sharing item'); };
    const broken = await rejection(bridge.sharePNG(pixel, 'Art'));
    assert(broken && broken.name !== 'AbortError', 'A real share failure is not reported as a cancel');
    const sharesSoFar = device.calls.filter(([name]) => name === 'Share.share').length;
    assert(await rejection(bridge.sharePNG(null, 'Art')), 'A missing picture rejects');
    assert(device.calls.filter(([name]) => name === 'Share.share').length === sharesSoFar, 'A missing picture never opens the share sheet');

    // ─── Photos ───────────────────────────────────────────
    assert(await bridge.pickPhoto() === null, 'Closing the photo picker gives null');
    device.photoResult = async () => ({ data: 'iVBORwD/', mimeType: 'image/jpeg' });
    const photo = await bridge.pickPhoto();
    assert(photo.type === 'image/jpeg', 'A chosen photo is a Blob of the right type');
    same([...new Uint8Array(await photo.arrayBuffer())], [137, 80, 78, 71, 0, 255], 'A chosen photo keeps its bytes');
    device.photoResult = async () => { throw new Error('unreadable'); };
    assert(await rejection(bridge.pickPhoto()), 'A photo that cannot be read rejects');

    // ─── Age range ────────────────────────────────────────
    const asked = () => device.calls.filter(([name]) => name === 'AgeSignals.requestAgeRange');
    await bridge.checkAgeRange();
    same(asked().length, 0, 'Where no law requires it, nobody is asked for an age range');
    device.ageResult = async () => ({ ageAssuranceRequired: true, regulatoryFeatures: [] });
    const callsBefore = device.calls.length;
    assert(await bridge.checkAgeRange() === undefined, 'The age range is not even returned');
    same(asked().map(([, options]) => options), [{ ageGates: [13, 16, 18] }], 'Where a law requires it, iOS is asked once');
    same(device.calls.length - callsBefore, 2, 'Nothing is done with the age range: no file, no other call');
    device.ageResult = async () => { throw fail('UNAVAILABLE', 'This method is not available on this device.'); };
    assert(await rejection(bridge.checkAgeRange()) === null, 'An iOS without the check is fine');

    // ─── Clock and camera ─────────────────────────────────
    const clock = [{ x: 550, y: 27, width: 92, height: 39 }];
    device.areasResult = async () => ({ areas: clock });
    same(await bridge.takenAreas(), clock, 'What iOS covers comes through as it is');
    device.areasResult = async () => ({});
    same(await bridge.takenAreas(), [], 'An answer without areas means nothing is covered');
    device.areasResult = async () => { throw fail('UNAVAILABLE', 'No window yet'); };
    same(await bridge.takenAreas(), [], 'No answer from iOS means nothing is known, not an error');

    // ─── Haptics and status bar ───────────────────────────
    bridge.haptic('light');
    bridge.haptic('success');
    bridge.setDarkChrome(true);
    same(lastCall('Haptics.impact'), { style: 'LIGHT' }, 'light is a light tap');
    same(lastCall('Haptics.notification'), { type: 'SUCCESS' }, 'success is the success pattern');
    same(lastCall('SystemBars.setStyle'), { style: 'DARK' }, 'Dark chrome gets light status bar text');
    bridge.setDarkChrome(false);
    same(lastCall('SystemBars.setStyle'), { style: 'LIGHT' }, 'Light chrome gets dark status bar text');
    device.fault = () => new Error('no haptic engine');
    let unhandled = 0;
    const count = () => { unhandled++; };
    const inner = frames.at(-1).contentWindow;
    inner.addEventListener('unhandledrejection', count);
    bridge.haptic('light');
    bridge.setDarkChrome(true);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert(unhandled === 0, 'A failing haptic or status bar call is ignored');
  } finally {
    frames.forEach(frame => frame.remove());
  }
  return { passed: results.length, checks: results };
})()

/* Run in a fresh localhost session (any size or mode).
   npx agent-browser open 'http://127.0.0.1:4173/?mode=studio'
   npx agent-browser eval --stdin < tests/art-files.browser.js
   Starts extra copies of gallery.js against throwaway databases and an
   in-memory disk, so the app's own gallery is never touched. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message, detail) => {
    if (!condition) throw new Error(message + (detail === undefined ? '' : ' ' + JSON.stringify(detail)));
    checks.push(message);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (probe, message, limit = 8000) => {
    const deadline = performance.now() + limit;
    while (performance.now() < deadline) {
      const result = await probe();
      if (result) return result;
      await wait(20);
    }
    throw new Error('Timed out: ' + message);
  };
  const within = (promise, ms, message) => Promise.race([promise,
    wait(ms).then(() => { throw new Error('Too slow: ' + message); })]);
  const outcome = promise => promise.then(value => ({ value }), error => ({ error }));
  const source = async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Missing ' + path);
    return response.text();
  };
  const gallerySource = await source('js/gallery.js');
  const filesSource = await source('js/art-files.js');

  // ── Every read of whole artwork records goes through these spies ──
  let bulkReads = [];
  for (const method of ['getAll', 'openCursor']) {
    const original = IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method] = function (...args) {
      if (this.name === 'artworks' && this.transaction.db.name.startsWith('art-files-')) bulkReads.push(method);
      return original.apply(this, args);
    };
  }

  // ── A device: one disk, one database, one localStorage, many launches ──
  let devices = 0;
  const cleanups = [];
  function makeDevice() {
    const prefix = 'art-files-' + (++devices) + '-';
    const disk = new Map();
    const local = new Map();
    const device = {
      disk, prefix, launches: [], log: [], busy: 0, peak: 0, largest: 0,
      fail: null,       // (op, path) => true to reject that file operation
      delay: 0,
      brokenDatabase: false
    };
    const step = async (launch, op, path, work) => {
      if (launch.dead) return new Promise(() => {});
      device.log.push(op + ' ' + path);
      device.busy++;
      device.peak = Math.max(device.peak, device.busy);
      await (device.delay ? wait(device.delay) : null);
      device.busy--;
      if (launch.dead) return new Promise(() => {});
      if (device.fail?.(op, path)) throw new Error('Disk refused to ' + op + ' ' + path);
      return work();
    };
    const makeFs = launch => ({
      write: (path, text) => step(launch, 'write', path, () => {
        if (typeof text !== 'string') throw new Error('Not text: ' + path);
        device.largest = Math.max(device.largest, text.length);
        disk.set(path, text);
      }),
      read: path => step(launch, 'read', path, () => disk.has(path) ? disk.get(path) : null),
      rename: (from, to) => step(launch, 'rename', from, () => {
        if (!disk.has(from)) throw new Error('Nothing to rename: ' + from);
        disk.set(to, disk.get(from));
        disk.delete(from);
      }),
      remove: path => step(launch, 'remove', path, () => { disk.delete(path); }),
      list: dir => step(launch, 'list', dir, () => [...new Set([...disk.keys()]
        .filter(path => path.startsWith(dir + '/')).map(path => path.slice(dir.length + 1).split('/')[0]))])
    });

    device.launch = ({ files = true } = {}) => {
      device.quit();
      const launch = { dead: false, toasts: [], connections: [], persisted: 0 };
      const fakeWindow = { showToast: text => launch.toasts.push(text) };
      const fakeIndexedDB = {
        open(name, version) {
          if (launch.dead || device.brokenDatabase) throw new DOMException('Storage is broken', 'UnknownError');
          const request = indexedDB.open(prefix + name, version);
          request.addEventListener('success', () => launch.connections.push(request.result));
          return request;
        }
      };
      const fakeStorage = {
        getItem: key => local.has(key) ? local.get(key) : null,
        setItem: (key, value) => local.set(key, String(value))
      };
      const fakeNavigator = { storage: { persist() { launch.persisted++; return Promise.reject(new Error('refused')); } } };
      new Function('window', 'document', 'indexedDB', 'localStorage', 'navigator', filesSource + '\n' + gallerySource)(
        fakeWindow, undefined, fakeIndexedDB, fakeStorage, fakeNavigator);
      launch.gallery = fakeWindow.Gallery;
      if (files) {
        launch.mirror = fakeWindow.ArtFiles.create(makeFs(launch));
        launch.gallery.setFiles(launch.mirror);
      }
      device.launches.push(launch);
      return launch;
    };
    // A killed app: nothing it had in flight ever finishes
    device.quit = () => {
      for (const launch of device.launches) {
        launch.dead = true;
        launch.connections.forEach(db => db.close());
      }
    };
    device.start = async options => {
      const launch = device.launch(options);
      await within(launch.gallery.init(), 10000, 'gallery start');
      return launch;
    };
    device.wipeDatabase = () => {
      device.quit();
      return new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(prefix + 'MagicArtStudio');
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    };
    device.raw = (stores, mode, work, version) => new Promise((resolve, reject) => {
      const request = indexedDB.open(prefix + 'MagicArtStudio', version);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(stores, mode);
        const result = work(tx);
        tx.oncomplete = () => { db.close(); resolve(result?.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
    device.indexed = () => JSON.parse(disk.get('index.json') || 'null');
    device.has = id => [...disk.keys()].some(path => path.startsWith('art/' + id + '/'));
    cleanups.push(() => device.wipeDatabase());
    return device;
  }

  const image = (seed, size = 90) => 'data:image/png;base64,' + String(seed).repeat(Math.ceil(size / String(seed).length)).slice(0, size);
  const project = (seed, size) => ({ version: 1, activeLayer: 1, layers: [
    { name: 'Background', visible: true, opacity: 1, image: image(seed + 'a', size) },
    { name: 'Ink', visible: false, opacity: .5, image: image(seed + 'b', size) }
  ] });
  const save = (gallery, seed, options = {}, size) =>
    gallery.save(image(seed + 't'), image(seed + 'f', size), 'Picture ' + seed, { project: project(seed, size), ...options });
  let clock = Date.now();
  const desk = (seed, extra = {}) => ({
    fullImage: image(seed), project: project(seed), gallerySaved: false, paperId: 'paper-' + seed, galleryId: null,
    savedAt: new Date(clock += 1000).toISOString(), ...extra
  });
  const full = gallery => gallery.getAll({ allBooks: true });
  const settled = launch => launch.mirror.idle();

  try {
    // ── Upgrading a version 3 gallery ──
    {
      const device = makeDevice();
      const old = [
        { id: 3, name: 'Old one', date: '2026-01-01T00:00:00.000Z', thumbnail: image('x'), fullImage: image('big', 300000) },
        { id: 5, name: 'Layered', date: '2026-02-01T00:00:00.000Z', thumbnail: image('y'), fullImage: image('y'), project: project('y', 200000), bookId: 'book-2' },
        { id: 8, name: 'Binned', date: '2026-03-01T00:00:00.000Z', thumbnail: image('z'), fullImage: image('z'), bookId: 'book-1', trashedAt: new Date().toISOString() }
      ];
      const oldDesk = desk('olddesk');
      // The database exactly as version 3 created it. `onversionchange` is left
      // alone, like a frozen tab that never lets go.
      const secondTab = await new Promise((resolve, reject) => {
        const request = indexedDB.open(device.prefix + 'MagicArtStudio', 3);
        request.onupgradeneeded = () => {
          const db = request.result;
          const art = db.createObjectStore('artworks', { keyPath: 'id', autoIncrement: true });
          art.createIndex('date', 'date', { unique: false });
          old.forEach(record => art.put(record));
          db.createObjectStore('autosave').put(oldDesk, 'current');
          const books = db.createObjectStore('books', { keyPath: 'id' });
          books.put({ id: 'book-1', name: 'Ada', avatar: '🦊', color: '#111111', createdAt: '2026-01-01T00:00:00.000Z' });
          books.put({ id: 'book-2', name: 'Bo', avatar: '🐰', color: '#222222', createdAt: '2026-01-01T00:00:00.000Z' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const launch = device.launch({ files: false });
      const { gallery } = launch;
      await within(gallery.init(), 7000, 'start while another tab holds the old gallery');
      assert(true, 'A second tab holding the old gallery does not hang the start');
      const refused = await within(outcome(save(gallery, 'blocked')), 1000, 'save while blocked');
      assert(refused.error, 'Saving while blocked fails at once instead of waiting forever');
      assert(launch.toasts.length === 1, 'The blocked gallery is explained once', launch.toasts);
      bulkReads = [];
      secondTab.close();
      await waitFor(() => gallery.listArtworks({ allBooks: true }).then(list => list.length === 2, () => false),
        'gallery opens once the other tab closes');
      assert(!bulkReads.includes('getAll') && bulkReads.length === 1, 'The upgrade walks pictures one at a time', bulkReads);
      const listed = await gallery.listArtworks({ allBooks: true });
      assert(same(listed.map(a => [a.id, a.name, a.bookId, a.thumbnail]),
        [[5, 'Layered', 'book-2', image('y')], [3, 'Old one', 'book-1', image('x')]]),
        'Every old picture is listed after the upgrade', listed);
      assert(same((await gallery.listTrash()).map(a => a.id), [8]), 'The old Recycle Bin is kept');
      for (const record of old) {
        assert(same(await gallery.getById(record.id, { includeTrashed: true }), record),
          'Picture ' + record.id + ' is unchanged by the upgrade');
      }
      assert(same(gallery.getBooks().map(b => b.name), ['Ada', 'Bo']), 'Old art books are kept');

      // The app never got to read this desk, so a new picture must not replace it silently
      await gallery.putAutosave(desk('fresh'));
      const kept = (await full(gallery)).find(a => a.fullImage === oldDesk.fullImage);
      assert(kept && same(kept.project, oldDesk.project), 'An unread desk is kept in My art before a new picture takes its place');
      assert((await gallery.getAutosave()).paperId === 'paper-fresh', 'The new picture holds the desk');

      bulkReads = [];
      const again = await device.start({ files: false });
      assert(again.persisted === 1, 'Lasting storage is requested once and a refusal is ignored', again.persisted);
      await again.gallery.listArtworks();
      await again.gallery.remove(3);
      await again.gallery.pruneTrash();
      await again.gallery.listTrash();
      await again.gallery.restoreFromTrash(3);
      await again.gallery.remove(3);
      await again.gallery.emptyTrash();
      assert(bulkReads.length === 0, 'Startup, listing and the Recycle Bin never load whole pictures in bulk', bulkReads);
      assert(!(await again.gallery.getById(8, { includeTrashed: true })) && !(await again.gallery.getById(3, { includeTrashed: true })),
        'Emptying the Recycle Bin deletes its pictures');

      // Storage full: the oldest binned picture makes room
      const first = await save(again.gallery, 'bin1');
      const second = await save(again.gallery, 'bin2');
      await again.gallery.remove(first);
      await wait(5);
      await again.gallery.remove(second);
      const add = IDBObjectStore.prototype.add;
      let full1 = 1;
      IDBObjectStore.prototype.add = function (...args) {
        if (this.transaction.db.name.startsWith(device.prefix) && full1-- > 0) throw new DOMException('Full', 'QuotaExceededError');
        return add.apply(this, args);
      };
      bulkReads = [];
      try { assert(await save(again.gallery, 'squeeze'), 'A full gallery still saves after making room'); }
      finally { IDBObjectStore.prototype.add = add; }
      assert(same((await again.gallery.listTrash()).map(a => a.id), [second]) && bulkReads.length === 0,
        'Making room removes only the oldest binned picture, without loading pictures');
    }

    // ── A lost database connection ──
    {
      const device = makeDevice();
      const { gallery, connections } = await device.start({ files: false });
      const id = await save(gallery, 'one');
      connections.at(-1).close();   // the next transaction throws InvalidStateError
      const second = await save(gallery, 'two');
      assert(second > id && connections.length === 2, 'Saving reopens a connection that was closed underneath', connections.length);
      connections.at(-1).dispatchEvent(new Event('close'));
      await gallery.putAutosave(desk('after'));
      assert((await gallery.getAutosave()).paperId === 'paper-after' && connections.length === 3,
        'Autosave reopens the gallery after a close event', connections.length);
      connections.at(-1).close();
      const older = gallery.putAutosave(desk('older'));
      const newer = gallery.putAutosave(desk('newer'));
      await Promise.all([older, newer]);
      assert((await gallery.getAutosave()).paperId === 'paper-newer', 'Retried autosaves keep the newest picture');
      // The first write is lost halfway and only retried after the second one
      const transaction = IDBDatabase.prototype.transaction;
      let lose = true;
      IDBDatabase.prototype.transaction = function (...args) {
        const tx = transaction.apply(this, args);
        if (lose && this.name.startsWith(device.prefix)) { lose = false; Promise.resolve().then(() => tx.abort()); }
        return tx;
      };
      try { await Promise.all([gallery.putAutosave(desk('stale')), gallery.putAutosave(desk('latest'))]); }
      finally { IDBDatabase.prototype.transaction = transaction; }
      assert(!lose && (await gallery.getAutosave()).paperId === 'paper-latest', 'A late retry never replaces newer art');
      connections.at(-1).close();
      assert((await gallery.listArtworks()).length === 2, 'My art opens after a lost connection');
      connections.at(-1).close();
      await gallery.remove(id);
      assert((await gallery.listTrash()).length === 1, 'Deleting works after a lost connection');
    }

    // ── Files hold everything, in small steps ──
    {
      const device = makeDevice();
      const { gallery, mirror, toasts } = await device.start();
      const big = 200000;
      const first = await save(gallery, 'red', {}, big);
      await gallery.updateBook('book-1', { name: 'Ada' });
      const book = await gallery.addBook({ name: 'Bo' });
      const second = await save(gallery, 'blue', { bookId: book.id }, big);
      const binned = await save(gallery, 'grey');
      const gone = await save(gallery, 'gone');
      await gallery.remove(binned);
      await gallery.remove(gone);
      await gallery.permanentlyDelete(gone);
      const onDesk = desk('desk', { galleryId: first });
      const boDesk = desk('bodesk');
      await gallery.putAutosave(onDesk);
      await gallery.putAutosave(boDesk, false, book.id);
      const before = await full(gallery);
      const trashBefore = await gallery.listTrash();
      await mirror.idle();
      assert(device.peak === 1, 'Files are written strictly one at a time', device.peak);
      assert(device.largest <= big + 100, 'Each layer goes to storage by itself, never a whole record at once', device.largest);
      assert(!device.has(gone), 'Deleting for good removes the files', [...device.disk.keys()]);
      assert(device.indexed().art[first] && [...device.disk.keys()].every(path => !path.startsWith('index.next')),
        'The index is swapped in under its final name');

      // iOS empties web storage: everything comes back from the files
      await device.wipeDatabase();
      device.log = [];
      const next = await device.start();
      assert(same(await full(next.gallery), before), 'An emptied gallery is rebuilt with the same ids, names, books and layers');
      assert(same(await next.gallery.listTrash(), trashBefore), 'The Recycle Bin is rebuilt too');
      assert(same(next.gallery.getBooks().map(b => b.name), ['Ada', 'Bo']), 'Art book names are rebuilt');
      assert(same(await next.gallery.getAutosave(), onDesk) && same(await next.gallery.getAutosave(book.id), boDesk),
        'Every art book gets its unfinished picture back');
      const imported = [...new Set(device.log.filter(l => /^read art\//.test(l)).map(l => Number(l.split('/')[1])))];
      assert(same(imported, [binned, second, first]), 'The highest id is rebuilt first', imported);
      const fresh = await save(next.gallery, 'fresh');
      assert(fresh > gone, 'A new picture never reuses an id, even one deleted for good', { fresh, gone });
      assert(toasts.length === 0, 'Healthy storage stays quiet', toasts);

      await settled(next);
      const quiet = device.log.length;
      const third = await device.start();
      await wait(1500);
      assert(!device.log.slice(quiet).some(l => /^(read|write) (art|desk)\//.test(l)),
        'An ordinary start reads and writes no artwork files', device.log.slice(quiet));
      assert((await full(third.gallery)).length === before.length + 1, 'An ordinary start changes nothing');
    }

    // ── Only two generations are kept, and a damaged newest one is skipped ──
    {
      const device = makeDevice();
      const { gallery } = await device.start();
      const id = await save(gallery, 'v1', {}, 70000);
      await settled(device.launches.at(-1));
      await save(gallery, 'v2', { id }, 70000);
      await settled(device.launches.at(-1));
      await save(gallery, 'v3', { id }, 70000);
      await settled(device.launches.at(-1));
      const parts = [...device.disk.keys()].filter(path => /^art\/.*\.txt$/.test(path)).sort();
      assert(parts.length === 6, 'Large layers of older generations are cleaned up too', parts);
      const generations = [...device.disk.keys()].filter(path => /^art\/\d+\/\d+\.json$/.test(path)).sort();
      assert(generations.length === 2, 'Only the newest file and the one before it are kept', generations);
      for (const damaged of [generations[1], parts.at(-1)]) {
        const intact = device.disk.get(damaged);
        device.disk.set(damaged, intact.slice(0, 200));
        await device.wipeDatabase();
        const next = await device.start();
        assert((await next.gallery.getById(id)).fullImage === image('v2f', 70000),
          'A damaged newest file falls back to the one before: ' + damaged.split('.').pop());
        next.dead = true;
        device.disk.set(damaged, intact);
      }
    }

    // ── One picture beyond repair ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const lost = await save(launch.gallery, 'lost');
      const fine = await save(launch.gallery, 'fine');
      await settled(launch);
      const file = [...device.disk.keys()].find(path => path.startsWith('art/' + lost + '/'));
      const original = device.disk.get(file);
      device.disk.set(file, 'garbage');
      await device.wipeDatabase();
      launch = await device.start();
      assert(same((await full(launch.gallery)).map(a => a.id), [fine]) && launch.toasts.some(t => /couldn’t be opened/.test(t)),
        'An unreadable picture is reported and does not stop the others', launch.toasts);
      await wait(1000);
      assert(device.disk.get(file) === 'garbage', 'Its files are left alone');
      device.disk.set(file, original);
      launch = await device.start();
      assert((await launch.gallery.getById(lost)).fullImage === image('lostf'), 'And it returns once it can be read again');
    }

    // ── A write that fails halfway ──
    for (const broken of ['part', 'picture', 'index', 'rename']) {
      const device = makeDevice();
      const { gallery, toasts } = await device.start();
      const id = await save(gallery, 'good', {}, 100000);
      await settled(device.launches.at(-1));
      let writes = 0;
      device.fail = (op, path) => broken === 'part' ? op === 'write' && path.startsWith('art/') && ++writes > 1
        : broken === 'picture' ? op === 'write' && /^art\/.*\.json$/.test(path)
        : broken === 'index' ? op === 'write' && path.startsWith('index')
        : op === 'rename';
      await save(gallery, 'next', { id }, 100000);
      await save(gallery, 'other');
      assert((await gallery.getById(id)).fullImage === image('nextf', 100000), 'A refused file write (' + broken + ') never blocks saving');
      await settled(device.launches.at(-1));
      assert(toasts.length === 1, 'File trouble (' + broken + ') is shown once', toasts);
      device.fail = null;
      await device.wipeDatabase();
      const next = await device.start();
      const restored = await next.gallery.getById(id);
      assert([image('goodf', 100000), image('nextf', 100000)].includes(restored?.fullImage) && restored.project.layers.length === 2,
        'After a refused write (' + broken + ') a complete picture is still readable');
    }

    // ── Deleted for good, unfinished writes and unfinished rebuilds ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const ids = [];
      for (const seed of ['a', 'b', 'c', 'd']) ids.push(await save(launch.gallery, seed));
      await settled(launch);

      // Killed after the delete, before its files were removed
      device.fail = op => op === 'remove';
      await launch.gallery.remove(ids[1]);
      await launch.gallery.permanentlyDelete(ids[1]);
      await settled(launch);
      assert(device.has(ids[1]), 'Test setup: the deleted picture still has files');
      device.fail = null;
      launch = await device.start();
      assert(!(await launch.gallery.getById(ids[1], { includeTrashed: true })), 'A picture deleted for good does not return');
      await waitFor(() => !device.has(ids[1]), 'leftover files of the deleted picture to go');
      await settled(launch);
      await device.wipeDatabase();
      launch = await device.start();
      assert(same((await full(launch.gallery)).map(a => a.id), [ids[0], ids[2], ids[3]]), 'Not even after storage was emptied');

      // Killed before the file write finished
      device.fail = op => op === 'write';
      const unfinished = await save(launch.gallery, 'e');
      await settled(launch);
      device.fail = null;
      launch = await device.start();
      assert((await launch.gallery.getById(unfinished))?.fullImage === image('ef'), 'A picture without files yet is not treated as deleted');
      await waitFor(() => device.indexed().art[unfinished], 'files for the unfinished picture');
      await settled(launch);

      // Killed halfway through a rebuild
      await device.wipeDatabase();
      device.delay = 15;
      const interrupted = device.launch();
      interrupted.gallery.init();
      const early = outcome(save(interrupted.gallery, 'early'));
      await waitFor(() => device.raw(['artworks'], 'readonly', tx => tx.objectStore('artworks').count()).then(n => n >= 1, () => false),
        'first rebuilt picture');
      device.quit();
      device.delay = 0;
      const partial = await device.raw(['artworks'], 'readonly', tx => tx.objectStore('artworks').getAllKeys());
      assert(partial.length < 4 && partial.at(-1) === unfinished, 'A rebuild starts with the highest id and lets no save in early', partial);
      launch = await device.start();
      assert(same((await full(launch.gallery)).map(a => a.id), [ids[0], ids[2], ids[3], unfinished]),
        'An interrupted rebuild carries on at the next start');
      void early;

      // A save asked for during a rebuild waits for it
      await device.wipeDatabase();
      device.delay = 5;
      launch = device.launch();
      const started = launch.gallery.init();
      const during = await within(save(launch.gallery, 'during'), 10000, 'save during a rebuild');
      device.delay = 0;
      await started;
      assert(during > unfinished && (await full(launch.gallery)).length === 5, 'A save during a rebuild gets a new id and replaces nothing', during);
    }

    // ── The app's first native start: a gallery without any files ──
    {
      const device = makeDevice();
      let launch = await device.start({ files: false });
      const first = await save(launch.gallery, 'p1');
      const second = await save(launch.gallery, 'p2');
      await launch.gallery.remove(first);
      await launch.gallery.putAutosave(desk('waiting'));
      const everything = await full(launch.gallery);
      launch = await device.start();
      assert(![...device.disk.keys()].some(path => path.startsWith('art/')), 'Copying old pictures to files does not hold up the start');
      await waitFor(() => device.indexed()?.art[first] && device.indexed().art[second] && device.indexed().desk.current, 'files for old pictures');
      await settled(launch);
      await device.wipeDatabase();
      launch = await device.start();
      assert(same(await full(launch.gallery), everything) && same((await launch.gallery.listTrash()).map(a => a.id), [first]),
        'Pictures from before files existed survive emptied storage');
      assert((await launch.gallery.getAutosave()).paperId === 'paper-waiting', 'So does the unfinished picture');
      await settled(launch);

      // A lost index is put together again from the picture files
      device.disk.set('index.json', '{"broken');
      await device.wipeDatabase();
      launch = await device.start();
      assert(same((await full(launch.gallery)).map(a => a.id), [first, second]) &&
        (await launch.gallery.getAutosave())?.paperId === 'paper-waiting',
        'A damaged index loses no picture');

      // A native rename removes the old file first, and the app may die in between
      await launch.gallery.remove(first);
      await launch.gallery.updateBook('book-1', { name: 'Ada' });
      await settled(launch);
      device.disk.set('index.next.json', device.disk.get('index.json'));
      device.disk.delete('index.json');
      await device.wipeDatabase();
      launch = await device.start();
      assert(same((await launch.gallery.listTrash()).map(a => a.id), [first]) && launch.gallery.getBooks()[0].name === 'Ada',
        'An index caught halfway through its rename is still used');
    }

    // ── The desk ──
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('early'));
      await settled(launch);

      launch.connections.at(-1).close();
      device.brokenDatabase = true;
      await within(launch.gallery.putAutosave(desk('rescued')), 3000, 'autosave with a broken database');
      assert(JSON.stringify([...device.disk]).includes('paper-rescued'), 'Autosave reaches the files while the database is failing');
      assert((await launch.gallery.getAutosave()).paperId === 'paper-rescued', 'And can be read back from them');
      device.fail = op => op === 'write';
      assert((await outcome(launch.gallery.putAutosave(desk('nowhere')))).error, 'Autosave reports failure when nothing could be stored');
      device.fail = null;
      device.brokenDatabase = false;
      launch = await device.start();
      assert((await launch.gallery.getAutosave()).paperId === 'paper-rescued', 'The next start prefers the newer picture from the files');

      // A slow disk only ever gets the newest waiting autosave
      await settled(launch);
      device.log = [];
      device.delay = 20;
      await Promise.all(['q1', 'q2', 'q3', 'q4', 'q5'].map(seed => launch.gallery.putAutosave(desk(seed))));
      await settled(launch);
      device.delay = 0;
      const written = device.log.filter(l => /^write desk\/.*\.json$/.test(l)).length;
      assert(written === 2, 'Waiting autosaves collapse into the newest one', written);
      await device.wipeDatabase();
      launch = await device.start();
      assert((await launch.gallery.getAutosave()).paperId === 'paper-q5', 'And that one is what comes back');

      // Cleared, but killed before the file was
      device.fail = op => op === 'remove';
      await launch.gallery.clearAutosave();
      await settled(launch);
      device.fail = null;
      launch = await device.start();
      assert((await launch.gallery.getAutosave()) === null, 'A cleared desk does not come back');

      // New pressed while an early drawing was still waiting to be stored
      launch = device.launch();
      const starting = launch.gallery.init();
      const waiting = launch.gallery.putAutosave(desk('dropped'));
      await launch.gallery.clearAutosave();
      await starting;
      assert((await launch.gallery.getAutosave()) === null, 'Nothing is on the desk yet');
      await waiting;
      assert((await launch.gallery.getAutosave()) === null, 'A cleared early drawing does not come back');

      // Drawing before recovery has finished loading
      await launch.gallery.putAutosave(desk('yesterday'));
      await settled(launch);
      await device.wipeDatabase();
      device.delay = 5;
      launch = device.launch();
      const started = launch.gallery.init();
      const early = launch.gallery.putAutosave(desk('today'));
      await started;
      const recovered = await launch.gallery.getAutosave();
      assert(recovered?.paperId === 'paper-yesterday', 'Drawing early does not hide the recovered picture from the app', recovered?.paperId);
      await within(early, 5000, 'held autosave');
      assert((await launch.gallery.getAutosave()).paperId === 'paper-today', 'The early drawing is stored right after');
      device.delay = 0;
    }

    // ── Files that cannot be read while the database is empty ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const first = await save(launch.gallery, 'safe');
      await settled(launch);
      const index = device.disk.get('index.json');
      await device.wipeDatabase();
      device.fail = () => true;
      launch = await device.start();
      const stranger = await save(launch.gallery, 'stranger');
      device.fail = null;
      const third = await save(launch.gallery, 'third');
      await settled(launch);
      assert(stranger !== first && device.disk.size > 0 && index.includes('"' + first + '"') && device.indexed().art[first],
        'An index that could not be read is never replaced by an empty one');
      launch = await device.start();
      const all = await full(launch.gallery);
      assert(same(all.map(a => a.fullImage).sort(), [image('safef'), image('strangerf'), image('thirdf')].sort()) && all.length === 3,
        'Old and new pictures both survive', all.map(a => a.id));
      void third;
    }
    // ── A folder that cannot be listed is not an empty one ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const first = await save(launch.gallery, 'original');
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('listed'));
      await settled(launch);
      device.disk.delete('index.json');
      await device.wipeDatabase();
      let refusals = 1;
      device.fail = (op, path) => op === 'list' && path === 'art' && refusals-- > 0;
      launch = await device.start();
      device.fail = null;
      const second = await save(launch.gallery, 'newcomer');
      await save(launch.gallery, 'newcomer2', { id: second });
      await settled(launch);
      assert(second !== first && device.has(first), 'A failed listing never lets a new picture take over an old one', { first, second });
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-listed', 'and the unfinished picture is looked for again');
      launch = await device.start();
      assert(same((await full(launch.gallery)).map(a => a.fullImage), [image('originalf'), image('newcomer2f')]), 'Both are there at the next start');

      // Nor does it cost the art books their names
      await launch.gallery.updateBook('book-1', { name: 'Ada' });
      await settled(launch);
      await device.wipeDatabase();
      refusals = 1;
      device.fail = (op, path) => op === 'list' && path === 'art' && refusals-- > 0;
      launch = await device.start();
      await wait(100);
      await settled(launch);
      launch = await device.start();
      assert(launch.gallery.getBooks()[0].name === 'Ada', 'Art book names survive it too', launch.gallery.getBooks());

      // The id of a picture beyond repair stays taken
      await settled(launch);
      for (const path of [...device.disk.keys()]) if (path === 'index.json' || path.startsWith('art/' + second + '/')) device.disk.set(path, 'garbage');
      await device.wipeDatabase();
      launch = await device.start();
      assert(await save(launch.gallery, 'after') > second && device.has(second), 'An unreadable picture keeps its id when the index is lost');
      await settled(launch);

      // Cleaning up is still only an attempt
      device.fail = op => op === 'list';
      await save(launch.gallery, 'after2', { id: first });
      await settled(launch);
      assert(launch.toasts.every(t => !/Backup/.test(t)) && device.indexed().art[first], 'A picture is stored even if old files cannot be listed', launch.toasts);
      device.fail = null;
    }

    // ── The database refuses an unfinished picture, the files take it ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const { gallery } = launch;
      const other = (await gallery.addBook({ name: 'Bo' })).id;
      await gallery.getAutosave();
      await gallery.putAutosave(desk('a'));
      await settled(launch);
      const put = IDBObjectStore.prototype.put;
      // Thrown inside a request's callback it only ends the transaction, as a full disk does
      const full = event => { if (event.error?.name === 'QuotaExceededError') event.preventDefault(); };
      window.addEventListener('error', full);
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'autosave' && this.transaction.db.name.startsWith(device.prefix)) throw new DOMException('Full', 'QuotaExceededError');
        return put.apply(this, args);
      };
      try {
        await gallery.putAutosave(desk('b'));
        await gallery.switchBook(other);
        await gallery.getAutosave();
        await gallery.switchBook('book-1');
        assert((await gallery.getAutosave()).paperId === 'paper-b', 'A picture only the files could take is the one that comes back');
        launch = await device.start();
        assert((await launch.gallery.getAutosave()).paperId === 'paper-b', 'also at the next start, with the database still full');
      } finally {
        IDBObjectStore.prototype.put = put;
        window.removeEventListener('error', full);
      }
      await launch.gallery.putAutosave(desk('c'));
      assert((await launch.gallery.getAutosave()).paperId === 'paper-c', 'Once the database takes pictures again it is read first');
      await launch.gallery.clearAutosave();
      assert((await launch.gallery.getAutosave()) === null, 'and a cleared desk stays empty');
    }

    // ── An unfinished picture that cannot be read right now ──
    for (const lost of ['picture', 'index', 'both']) {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('hidden'));
      await settled(launch);
      await device.wipeDatabase();
      if (lost === 'both') device.disk.delete('index.json');
      device.fail = (op, path) => op === 'read' && path.startsWith(lost === 'index' ? 'index' : 'desk/');
      launch = await device.start();
      assert((await outcome(launch.gallery.getAutosave())).error, 'An unreadable desk is not reported as an empty one (' + lost + ')');
      await outcome(launch.gallery.putAutosave(desk('x1')));
      device.fail = null;
      await outcome(launch.gallery.putAutosave(desk('x2')));
      await outcome(launch.gallery.putAutosave(desk('x3')));
      const saved = await save(launch.gallery, 'aside', { recovery: desk('x4') });
      await launch.gallery.clearAutosave();
      await settled(launch);
      assert(saved && (await launch.gallery.getAutosave())?.paperId === 'paper-hidden', 'It is never written over, and returns once it can be read (' + lost + ')');
      await launch.gallery.putAutosave(desk('next'));
      assert((await launch.gallery.getAutosave()).paperId === 'paper-next', 'after which the desk works as usual (' + lost + ')');
    }

    // ── The newest file is damaged and the one before is older than the database ──
    for (const cleared of [false, true]) {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('a'));
      await settled(launch);
      device.fail = op => op === 'write' || op === 'remove';
      await (cleared ? launch.gallery.clearAutosave() : launch.gallery.putAutosave(desk('b')));
      await settled(launch);
      device.fail = null;
      clock = Math.max(clock, Date.now()) + 5000;
      await launch.mirror.putAutosave('current', desk('c'));
      const newest = [...device.disk.keys()].filter(path => /^desk\/.*\.json$/.test(path)).sort().at(-1);
      device.disk.set(newest, 'garbage');
      launch = await device.start();
      const got = await outcome(launch.gallery.getAutosave());
      assert((got.value?.paperId ?? null) === (cleared ? null : 'paper-b'), 'An older file never replaces what the database knows' + (cleared ? ' was cleared' : ''), got.value?.paperId);
    }

    // ── A desk file is damaged, or only refuses to be read for a moment ──
    for (const trouble of ['newest damaged', 'all damaged', 'newest refused']) {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      for (const seed of ['a', 'b']) {
        await launch.gallery.putAutosave(desk(seed));
        await settled(launch);
      }
      const files = [...device.disk.keys()].filter(path => /^desk\/.*\.json$/.test(path)).sort();
      assert(files.length === 2, 'Test setup: two desk files', files);
      await device.wipeDatabase();
      if (trouble === 'newest refused') {
        device.fail = (op, path) => op === 'read' && path === files[1];
        launch = await device.start();
        assert((await outcome(launch.gallery.getAutosave())).error, 'An older desk never passes for a newer one that can’t be read');
        await outcome(launch.gallery.putAutosave(desk('c')));
        device.fail = null;
        launch = await device.start();
        assert((await launch.gallery.getAutosave())?.paperId === 'paper-b', 'and the newer one is still there later');
        continue;
      }
      files.slice(trouble === 'all damaged' ? 0 : 1).forEach(path => device.disk.set(path, 'garbage'));
      launch = await device.start();
      const found = await outcome(launch.gallery.getAutosave());
      assert(!found.error && (found.value?.paperId ?? null) === (trouble === 'all damaged' ? null : 'paper-a'),
        'Damage opens the version before, or an empty desk (' + trouble + ')', String(found.error || found.value?.paperId));
      await launch.gallery.putAutosave(desk('c'));
      await settled(launch);
      launch = await device.start();
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-c' && !launch.toasts.length,
        'and the desk works as usual again (' + trouble + ')', launch.toasts);
    }

    // ── The database has a good desk and its newest file is damaged ──
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('a'));
      await settled(launch);
      device.fail = op => op === 'write';
      await launch.gallery.putAutosave(desk('b'));
      await settled(launch);
      device.fail = null;
      clock = Math.max(clock, Date.now()) + 5000;
      await launch.mirror.putAutosave('current', desk('c'));
      device.disk.set([...device.disk.keys()].filter(path => /^desk\/.*\.json$/.test(path)).sort().at(-1), 'garbage');
      launch = await device.start();
      assert((await launch.gallery.getAutosave()).paperId === 'paper-b', 'Test setup: the database has the good one');
      await waitFor(() => JSON.stringify([...device.disk]).includes('paper-b'), 'a new file for the good desk');
      await settled(launch);
      await device.wipeDatabase();
      launch = await device.start();
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-b', 'A damaged desk file is replaced from the database');
    }

    // ── The database answers late and has a newer picture than the files showed ──
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('shown'));
      await settled(launch);
      device.fail = op => op === 'write';
      await launch.gallery.putAutosave(desk('unseen'));
      await settled(launch);
      device.fail = null;
      device.brokenDatabase = true;
      launch = device.launch();
      await outcome(launch.gallery.init());
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-shown', 'Without a database the desk comes from the files');
      device.brokenDatabase = false;
      await launch.gallery.putAutosave(desk('mine'));
      assert((await launch.gallery.getAutosave()).paperId === 'paper-mine', 'What is drawn next is stored');
      assert(same((await full(launch.gallery)).map(a => a.fullImage), [image('unseen')]),
        'and the picture nobody was shown goes to My art', (await full(launch.gallery)).length);
    }

    // The same, but the newer file can be read only at the second try
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      device.fail = op => op === 'write';
      await launch.gallery.putAutosave(desk('unseen'));
      await settled(launch);
      device.fail = null;
      device.brokenDatabase = true;
      launch = device.launch();
      await outcome(launch.gallery.init());
      await outcome(launch.gallery.getAutosave());
      await launch.gallery.putAutosave(desk('shown'));
      await settled(launch);
      device.brokenDatabase = false;
      let refusals = 1;
      device.fail = (op, path) => op === 'read' && path.startsWith('desk/') && refusals-- > 0;
      launch = await device.start();
      device.fail = null;
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-shown', 'The newer file is read at the second try');
      await launch.gallery.putAutosave(desk('mine'));
      assert(same((await full(launch.gallery)).map(a => a.fullImage), [image('unseen')]) &&
        (await launch.gallery.getAutosave()).paperId === 'paper-mine', 'and the older one in the database goes to My art');
    }

    // ── The index is lost and the newest desk file refuses to be read once ──
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('b'));
      await settled(launch);
      device.brokenDatabase = true;
      launch = device.launch();
      await outcome(launch.gallery.init());
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('c'));
      await settled(launch);
      device.brokenDatabase = false;
      device.disk.delete('index.json');
      const newest = [...device.disk.keys()].filter(path => /^desk\/.*\.json$/.test(path)).sort().at(-1);
      let refusals = 1;
      device.fail = (op, path) => op === 'read' && path === newest && refusals-- > 0;
      launch = await device.start();
      device.fail = null;
      assert((await launch.gallery.getAutosave())?.paperId === 'paper-c', 'A desk file nobody could date is read before an older one is believed');
      await settled(launch);
      await launch.gallery.updateBook('book-1', { name: 'Ada' });
      await settled(launch);
      assert(device.indexed().desk.current.savedAt !== '~', 'and the index then has its date', device.indexed().desk);
    }

    // ── A newer autosave overtakes ──
    {
      const device = makeDevice();
      let launch = await device.start();
      await launch.gallery.getAutosave();
      const comesBack = async (seed, message) => {
        await settled(launch);
        await device.wipeDatabase();
        launch = await device.start();
        const found = (await launch.gallery.getAutosave())?.paperId;
        assert(found === 'paper-' + seed, message, found);
      };
      // Asked for after the Save wrote its desk, and before that is committed
      const put = IDBObjectStore.prototype.put;
      let newer = null;
      IDBObjectStore.prototype.put = function (...args) {
        if (args[0].paperId === 'paper-saved') Promise.resolve().then(() => { newer = launch.gallery.putAutosave(desk('newer1')); });
        return put.apply(this, args);
      };
      try { await save(launch.gallery, 's', { recovery: desk('saved') }); }
      finally { IDBObjectStore.prototype.put = put; }
      await newer;
      await comesBack('newer1', 'The files do not go back to the desk of an older Save');
      await Promise.all([launch.gallery.clearAutosave(), launch.gallery.putAutosave(desk('newer2'))]);
      await comesBack('newer2', 'nor to an older Clear');
      await launch.gallery.putAutosave(desk('same', { galleryId: 7 }));
      await Promise.all([launch.gallery.putAutosave(desk('same'), true), launch.gallery.putAutosave(desk('newer3'))]);
      await comesBack('newer3', 'nor to an autosave that was given its picture’s id');

      // A background copy for a desk from before files existed
      await settled(launch);
      launch = await device.start({ files: false });
      await launch.gallery.getAutosave();
      await launch.gallery.clearAutosave();
      await launch.gallery.putAutosave(desk('unfiled'));
      device.disk.clear();
      launch = await device.start();
      await launch.gallery.getAutosave();
      const get = IDBObjectStore.prototype.get;
      newer = null;
      IDBObjectStore.prototype.get = function (...args) {
        const request = get.apply(this, args);
        if (!newer && this.name === 'autosave' && this.transaction.db.name.startsWith(device.prefix)) newer = launch.gallery.putAutosave(desk('newer4'));
        return request;
      };
      try { await waitFor(() => newer !== null, 'the background copy'); }
      finally { IDBObjectStore.prototype.get = get; }
      await newer;
      await wait(100);
      await comesBack('newer4', 'nor to what a background copy had read');
    }

    // ── Index and database lost: an unfinished picture still has its book ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const book = await launch.gallery.addBook({ name: 'Bo' });
      await launch.gallery.getAutosave(book.id);
      await launch.gallery.putAutosave(desk('only'), false, book.id);
      await settled(launch);
      device.disk.delete('index.json');
      await device.wipeDatabase();
      launch = await device.start();
      assert(launch.gallery.getBooks().some(b => b.id === book.id) && (await launch.gallery.getAutosave(book.id))?.paperId === 'paper-only',
        'A book with only an unfinished picture is rebuilt');

      await launch.gallery.clearAutosave(book.id);
      await settled(launch);
      launch = await device.start();
      assert(launch.gallery.getBooks().length === 2, 'and stays');
    }

    // ── Drawn before the gallery was ready ──
    {
      const device = makeDevice();
      let launch = await device.start();
      const first = await save(launch.gallery, 'before');
      await launch.gallery.getAutosave();
      await launch.gallery.putAutosave(desk('evening'));
      await settled(launch);
      await device.wipeDatabase();
      device.delay = 40;
      launch = device.launch();
      launch.gallery.init();
      await within(launch.gallery.putEarly(desk('morning1')), 5000, 'an early drawing');
      assert(!launch.connections.length || !(await outcome(within(launch.gallery.getById(first), 1, 'x'))).value, 'Test setup: the gallery is still being rebuilt');
      device.quit();
      device.delay = 0;
      // Killed again, before the first one was looked at
      launch = device.launch();
      await launch.gallery.putEarly(desk('morning2'));
      launch = await device.start();
      assert((await launch.gallery.getAutosave()).paperId === 'paper-evening', 'An early drawing never replaces the last one');
      await launch.gallery.putEarly(desk('morning3'));
      const early = await launch.gallery.listEarly();
      const found = await Promise.all(early.map(key => launch.gallery.getEarly(key)));
      assert(same(found.map(e => [e.paperId, e.bookId]), [['paper-morning1', 'book-1'], ['paper-morning2', 'book-1']]),
        'Early drawings of cut short launches are found, without the current one', found.map(e => [e.paperId, e.bookId]));
      assert(launch.gallery.getBooks().length === 1 && (await full(launch.gallery)).length === 1, 'and pass for neither a book nor a picture');
      await launch.gallery.clearEarly();
      for (const key of early) await launch.gallery.clearEarly(key);
      assert(![...device.disk.keys()].some(path => path.startsWith('early/')), 'Clearing them leaves no files');
      launch = await device.start();
      assert(same(await launch.gallery.listEarly(), []), 'nor anything to find');
    }
  } finally {
    for (const cleanup of cleanups) await outcome(cleanup());
  }
  return { passed: checks.length, checks };
})()

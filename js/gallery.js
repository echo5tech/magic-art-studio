/**
 * Gallery — Save, load, and browse artwork using IndexedDB.
 * Supports sibling Art Books (up to 4), per-book desk autosave,
 * a bounded 30-day / 15-item Recycle Bin, and quota auto-eviction.
 * In the native app every picture is also kept as files (see art-files.js),
 * and an emptied database is rebuilt from them before anything is saved.
 */
window.Gallery = (function () {
  'use strict';

  const DB_NAME = 'MagicArtStudio';
  const DB_VERSION = 4; // v2: 'autosave'; v3: 'books'; v4: 'artmeta', 'filelog' (non-destructive)
  const STORE_NAME = 'artworks';
  const AUTOSAVE_STORE = 'autosave';
  const BOOKS_STORE = 'books';
  // Everything but the pictures. Written in the same transaction as every
  // artwork, so lists and the Recycle Bin never have to load whole pictures.
  const META_STORE = 'artmeta';
  // What the file copies may not know yet: { id, removed } for a picture deleted
  // for good, { id: 'desk:<key>', at, cleared } for an unfinished one
  const LOG_STORE = 'filelog';
  const AUTOSAVE_KEY = 'current';

  const DEFAULT_BOOK_ID = 'book-1';
  const MAX_BOOKS = 4;
  const BOOK_SLOTS = Object.freeze(['book-1', 'book-2', 'book-3', 'book-4']);
  const ACTIVE_BOOK_KEY = 'magicart_active_book';

  const MAX_TRASH_DAYS = 30;
  const MAX_TRASH_ITEMS = 15;
  const MS_PER_DAY = 86400000;

  const OPEN_WAIT = 10000;     // a database that never answers
  const BLOCKED_WAIT = 3000;   // an older tab that doesn't let go
  const DESK_READ_WAIT = 3000;
  const FILE_COPY_PAUSE = 800;

  const CURATED_AVATARS = Object.freeze(['🦊', '🐰', '🐻', '🦄', '🐼', '🦁', '🐸', '🦋']);
  const AVATAR_DEFAULTS = Object.freeze({
    '🦊': Object.freeze({ name: 'Fox Book', color: '#E08F62' }),
    '🐰': Object.freeze({ name: 'Bunny Book', color: '#D98DA8' }),
    '🐻': Object.freeze({ name: 'Bear Book', color: '#A68570' }),
    '🦄': Object.freeze({ name: 'Unicorn Book', color: '#9B7EDE' }),
    '🐼': Object.freeze({ name: 'Panda Book', color: '#78A29A' }),
    '🦁': Object.freeze({ name: 'Lion Book', color: '#E6A84C' }),
    '🐸': Object.freeze({ name: 'Frog Book', color: '#76A979' }),
    '🦋': Object.freeze({ name: 'Butterfly Book', color: '#7BA9D2' })
  });

  const FALLBACK_CSS_ID = 'gallery-artbook-fallback-css';

  // ─── Internal state ──────────────────────────────────────
  let db = null;            // set only once it is ready to use, after any rebuild
  let opening = null;
  let everOpened = false;
  let files = null;         // ArtMirror, only in the native app
  let fileTroubleShown = false;
  let copyingFiles = false;
  const seenDesks = new Set();     // recovery slots the app has read or written
  const deskTurns = new Map();     // newest request per slot, see takeTurn
  const storedTurns = new Map();   // newest one the database has committed
  // Slots the files hold a newer picture for than the database, or may hold one.
  // False until the app has been given it: nothing may be stored there before.
  const filesAhead = new Map();
  const EARLY_KEY = Date.now().toString(36) + Math.random().toString(36).slice(2);   // see putEarly
  let turns = 0;
  let deskGate = null;
  let openDeskGate = () => {};
  let booksCache = [createDefaultBook()];
  let activeBookId = readStoredActiveBookId() || DEFAULT_BOOK_ID;
  let deskBridge = null;
  let switchChain = Promise.resolve();
  let lastGalleryRender = null;
  let galleryRenderSeq = 0;
  let trashRenderSeq = 0;
  const booksListeners = new Set();

  // ─── Helpers ─────────────────────────────────────────────
  function createDefaultBook() {
    return {
      id: DEFAULT_BOOK_ID,
      name: 'My Art Book',
      avatar: '🦊',
      color: '#E08F62',
      createdAt: new Date().toISOString()
    };
  }

  function readStoredActiveBookId() {
    try {
      if (typeof localStorage !== 'undefined') {
        const val = localStorage.getItem(ACTIVE_BOOK_KEY);
        return (typeof val === 'string' && val) ? val : null;
      }
    } catch {
      // Restricted storage
    }
    return null;
  }

  function persistActiveBookId(id) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ACTIVE_BOOK_KEY, id);
      }
    } catch {
      // Restricted storage
    }
  }

  function bookOf(art) {
    return (art && typeof art.bookId === 'string' && art.bookId) ? art.bookId : DEFAULT_BOOK_ID;
  }

  function autosaveKeyFor(bookId) {
    const id = (typeof bookId === 'string' && bookId) ? bookId : activeBookId;
    return id === DEFAULT_BOOK_ID ? AUTOSAVE_KEY : (AUTOSAVE_KEY + ':' + id);
  }

  function bookOfDesk(key) {
    return key === AUTOSAVE_KEY ? DEFAULT_BOOK_ID : key.slice(AUTOSAVE_KEY.length + 1);
  }

  function sortBooks(list) {
    return list.slice().sort((a, b) => {
      const ia = BOOK_SLOTS.indexOf(a.id);
      const ib = BOOK_SLOTS.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  function isQuotaError(err) {
    if (!err) return false;
    return err.name === 'QuotaExceededError' ||
      err.code === 22 ||
      err.code === 1014 ||
      /quota/i.test(String(err.message || ''));
  }

  function parseTimestamp(val) {
    if (!val) return NaN;
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : NaN;
  }

  function formatShortDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function cloneBook(book) {
    return book ? { ...book } : null;
  }

  function notifyBooksChanged() {
    const payload = {
      books: getBooks(),
      activeBookId,
      activeBook: getActiveBook()
    };
    booksListeners.forEach((cb) => {
      try {
        cb(payload);
      } catch (err) {
        console.warn('Gallery onBooksChanged listener failed:', err);
      }
    });
  }

  function findBookById(bookId) {
    return booksCache.find((b) => b.id === bookId) || null;
  }

  // ─── Database lifecycle ──────────────────────────────────
  /** `known` holds the art books from the files, null if those can't be read:
      then nothing is made up that would stand in for them at the next start. */
  async function loadAndSeedBooks(database, known) {
    let rows = booksCache;
    await transact(database, [BOOKS_STORE], 'readwrite', (tx) => {
      const store = tx.objectStore(BOOKS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        rows = req.result.filter((b) => b && typeof b.id === 'string' && b.id);
        const add = (book) => {
          if (rows.some((b) => b.id === book.id)) return;
          store.put(book);
          rows.push(book);
        };
        known?.forEach(add);
        if (known && rows.length === 0) booksCache.forEach(add);
      };
    }).catch((err) => console.warn('Failed to seed books store:', err));   // no reason to lose the gallery
    booksCache = sortBooks(rows.length ? rows : booksCache);
    reconcileActiveBookId();
  }

  function reconcileActiveBookId() {
    const stored = readStoredActiveBookId();
    const candidate = stored || activeBookId || DEFAULT_BOOK_ID;
    if (booksCache.some((b) => b.id === candidate)) {
      activeBookId = candidate;
      return;
    }
    const fallback = booksCache.some((b) => b.id === DEFAULT_BOOK_ID)
      ? DEFAULT_BOOK_ID
      : (booksCache[0] ? booksCache[0].id : DEFAULT_BOOK_ID);
    activeBookId = fallback;
    persistActiveBookId(fallback);
  }

  /** Open / upgrade the IndexedDB database non-destructively. */
  function openDatabase(giveUp) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      let timer = setTimeout(giveUp, OPEN_WAIT);

      request.onblocked = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          giveUp();
          toast('Close the other Rainbow Attic window to see your saved pictures', 5000);
        }, BLOCKED_WAIT);
      };

      request.onupgradeneeded = (e) => {
        clearTimeout(timer);
        const database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, {
            keyPath: 'id',
            autoIncrement: true
          });
          store.createIndex('date', 'date', { unique: false });
        }
        if (!database.objectStoreNames.contains(AUTOSAVE_STORE)) {
          database.createObjectStore(AUTOSAVE_STORE);
        }
        if (!database.objectStoreNames.contains(BOOKS_STORE)) {
          database.createObjectStore(BOOKS_STORE, { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains(LOG_STORE)) {
          database.createObjectStore(LOG_STORE, { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          const meta = database.createObjectStore(META_STORE, { keyPath: 'id' });
          // A cursor holds one picture at a time, however large the gallery is
          const walk = e.target.transaction.objectStore(STORE_NAME).openCursor();
          walk.onsuccess = () => {
            const cursor = walk.result;
            if (!cursor) return;
            meta.put(metaOf(cursor.value));
            cursor.continue();
          };
        }
      };

      request.onsuccess = (e) => {
        clearTimeout(timer);
        const database = e.target.result;
        database.onversionchange = () => dropConnection(database);
        // iOS can close it at any time, mostly while the app is in the background
        database.onclose = () => dropConnection(database);
        resolve(database);
      };

      request.onerror = (e) => {
        clearTimeout(timer);
        console.error('Gallery DB error:', e.target.error);
        reject(e.target.error);
      };
    });
  }

  function dropConnection(database) {
    try { database.close(); } catch { /* ignore */ }
    if (db === database) db = null;
  }

  /**
   * The open database, reopening it if needed. Callers share one attempt and
   * continue in the order they asked. An open request cannot be cancelled, so
   * after a stall this fails fast until the request finally gets through.
   */
  function connect() {
    if (db) return Promise.resolve(db);
    if (!opening) {
      let stalled = false;
      let fail;
      const stall = new Promise((resolve, reject) => { fail = reject; });
      const opened = openDatabase(() => {
        stalled = true;
        fail(new DOMException('The gallery is not answering', 'TimeoutError'));
      }).then(async (database) => {
        let index;
        try {
          index = await readFileIndex();
          await loadAndSeedBooks(database, index.unreadable ? null : index.books);
          await rebuildFromFiles(database, index);
        } catch (err) {
          dropConnection(database);
          throw err;
        }
        db = database;
        everOpened = true;
        opening = null;
        if (!index.unreadable) copyToFiles();   // or it might file wrong book names
        if (stalled) refreshAfterLateOpen();
        return database;
      });
      opened.catch(() => { opening = null; });
      stall.catch(() => {});
      opening = Promise.race([opened, stall]);
    }
    return opening;
  }

  function refreshAfterLateOpen() {
    notifyBooksChanged();
    refreshBookBarIfMounted();
    refreshTrashUIIfMounted();
    refreshGalleryGridIfMounted().catch(() => {});
  }

  /** One transaction. `work` may set out.value, which is returned on commit. */
  function transact(database, stores, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(stores, mode);
      const out = { value: undefined };
      let failure = null;
      tx.onerror = (e) => { failure = (e.target && e.target.error) || failure; };
      tx.oncomplete = () => resolve(out.value);
      tx.onabort = () => reject(tx.error || failure ||
        new DOMException('Storage transaction aborted', 'AbortError'));
      try {
        work(tx, out);
      } catch (err) {
        reject(err);
        tx.abort();
      }
    });
  }

  function isLostConnection(err) {
    return Boolean(err) && !isQuotaError(err) &&
      ['InvalidStateError', 'UnknownError', 'AbortError'].includes(err.name);
  }

  /**
   * Every transaction goes through here. With an open database it starts in the
   * caller's own task, so overlapping writes commit in the order they were
   * asked for. If the connection turns out to be gone, reopen and retry once.
   */
  function run(stores, mode, work) {
    let used = db;
    const attempt = (database) => {
      used = database;
      return transact(database, stores, mode, work);
    };
    return (db ? attempt(db) : connect().then(attempt)).catch((err) => {
      if (!isLostConnection(err)) throw err;
      if (used) dropConnection(used);
      return connect().then(attempt);
    });
  }

  /** Without any storage (some private windows) these calls quietly do nothing. */
  function ifStored(promise, fallback) {
    return promise.catch((err) => {
      if (everOpened) throw err;
      return fallback;
    });
  }

  function toast(message, duration) {
    if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
      window.showToast(message, duration);
    }
  }

  // ─── File copies (native app only) ───────────────────────
  /** Attach the ArtMirror from art-files.js. Call before init(). */
  function setFiles(mirror) {
    files = mirror || null;
  }

  function reportFileTrouble(err) {
    console.warn('Art files:', err);
    if (fileTroubleShown) return;
    fileTroubleShown = true;
    toast('⚠️ Backup copies aren’t being saved. Is this device full?', 4000);
  }

  /** Copy a finished database change to the files, never holding anything up. */
  function toFiles(write) {
    if (files) write(files).catch(reportFileTrouble);
  }

  /** Delete the files of pictures deleted for good, then forget about them. */
  function forgetFiles(ids) {
    ids.forEach((id) => toFiles((mirror) => mirror.removeArtwork(id).then(() =>
      run([LOG_STORE], 'readwrite', (tx) => { tx.objectStore(LOG_STORE).delete(id); }))));
  }

  async function readFileIndex() {
    const nothing = { lastId: 0, books: [], artworks: [], autosaves: [], unreadable: false };
    if (!files) return nothing;
    try {
      return await files.loadIndex();
    } catch (err) {
      reportFileTrouble(err);
      return { ...nothing, unreadable: true };
    }
  }

  /**
   * Bring back whatever the files have and the database has lost. That is
   * everything after iOS emptied web storage, or the rest of a rebuild that was
   * cut short. A picture missing here was only deleted if the log says so.
   * Runs before `db` is set, so no save can take the id of a missing picture.
   */
  async function rebuildFromFiles(database, index) {
    if (!files) return;
    const { ids, log, desks } = await transact(database, [META_STORE, LOG_STORE, AUTOSAVE_STORE], 'readonly', (tx, out) => {
      const idReq = tx.objectStore(META_STORE).getAllKeys();
      const logReq = tx.objectStore(LOG_STORE).getAll();
      const deskReq = tx.objectStore(AUTOSAVE_STORE).getAllKeys();
      deskReq.onsuccess = () => {
        out.value = {
          ids: idReq.result,
          log: new Map(logReq.result.map((row) => [row.id, row])),
          desks: new Set(deskReq.result)
        };
      };
    });

    // New ids must stay above every id ever used, including deleted ones. If the
    // files can't be read now, their ids are unknown: start far above them.
    const newest = ids.length ? ids[ids.length - 1] : 0;
    const floor = index.unreadable ? (newest ? 0 : Math.floor(Date.now() / 1000)) : index.lastId;
    if (floor > newest) {
      await transact(database, [STORE_NAME], 'readwrite', (tx) => {
        const store = tx.objectStore(STORE_NAME);
        store.put({ id: floor });
        store.delete(floor);
      });
    }

    let left = 0;
    const keep = async (label, load, stores, write) => {
      try {
        const record = await load();
        if (!record) throw new Error('No readable file');
        await transact(database, stores, 'readwrite', (tx) => write(tx, record));
        return true;
      } catch (err) {
        left++;   // its files stay, so the next start tries again
        console.warn('Could not bring back', label, err);
        return false;
      }
    };

    const isNewDesk = (key, savedAt) => {
      const row = log.get('desk:' + key);
      return desks.has(key) ? Boolean(row && savedAt > row.at) : !(row && row.cleared && savedAt <= row.at);
    };
    const newDesks = index.autosaves.filter(({ key, savedAt }) => isNewDesk(key, savedAt)).map(({ key }) => key);
    const have = new Set(ids);
    const missing = index.artworks.filter(({ id }) => !have.has(id) && !log.has(id)).sort((a, b) => b.id - a.id);

    // Never leave a picture in a book that cannot be opened. First of all,
    // because once the pictures are back nothing would point to a lost book.
    const lost = new Set([...missing.map(bookOf), ...newDesks.map(bookOfDesk)].filter((bookId) => !findBookById(bookId)));
    if (lost.size) await loadAndSeedBooks(database, [...lost].map(replacementBook));

    // Whether the app was already given the picture of a slot
    const wasShown = (key) => filesAhead.get(key) === true || seenDesks.has(key);
    for (const key of newDesks) {
      const shown = wasShown(key);
      filesAhead.delete(key);
      const settled = await keep('desk ' + key, () => files.loadAutosave(key), [STORE_NAME, META_STORE, AUTOSAVE_STORE, LOG_STORE], (tx, record) => {
        // If the newest file is damaged this is an older one than the index says
        if (isNewDesk(key, record.savedAt || '')) putDesk(tx, key, record, false, {});
      });
      if (!settled) filesAhead.set(key, shown);
    }
    if (index.unreadable) {
      // Any desk the database knows nothing about may be waiting in the files
      for (const key of BOOK_SLOTS.map(autosaveKeyFor)) {
        if (!desks.has(key) && !log.has('desk:' + key)) filesAhead.set(key, wasShown(key));
      }
    }

    if (missing.length) toast('Getting your pictures back…', 3000);
    for (const { id } of missing) {   // one at a time: each may be 16 MB
      await keep('picture ' + id, () => files.loadArtwork(id), [STORE_NAME, META_STORE], (tx, record) => {
        putArt(tx, { ...record, id });
      });
    }

    if (left) toast('Some pictures couldn’t be opened yet. They are still kept on this device.', 4000);
  }

  /**
   * Finish, in the background, whatever the files are behind on: leftovers of
   * deleted pictures and copies for pictures that have none or an older one.
   */
  async function copyToFiles() {
    if (!files || copyingFiles) return;
    copyingFiles = true;
    const turn = turns;   // a desk used since then looks after its own files
    try {
      const index = await files.loadIndex();
      const { metas, log, desks } = await run([META_STORE, LOG_STORE, AUTOSAVE_STORE], 'readonly', (tx, out) => {
        const metaReq = tx.objectStore(META_STORE).getAll();
        const logReq = tx.objectStore(LOG_STORE).getAll();
        const deskReq = tx.objectStore(AUTOSAVE_STORE).getAllKeys();
        deskReq.onsuccess = () => {
          out.value = { metas: metaReq.result, log: logReq.result, desks: deskReq.result };
        };
      });

      forgetFiles(log.filter((row) => row.removed).map((row) => row.id));
      if (JSON.stringify(index.books) !== JSON.stringify(booksCache)) await files.putBooks(getBooks());

      // The copy is queued as soon as its read commits, so it can never
      // overtake a later save or delete of the same picture.
      const deskRows = new Map(log.map((row) => [row.id, row]));
      const deskFiles = new Map(index.autosaves.map((desk) => [desk.key, desk]));
      for (const { key, savedAt } of index.autosaves) {
        const row = deskRows.get('desk:' + key);
        if (!desks.includes(key) && row && row.cleared && savedAt <= row.at && !isOvertaken(key, turn)) await files.clearAutosave(key);
      }
      for (const key of desks) {
        const file = deskFiles.get(key);
        const row = deskRows.get('desk:' + key);
        if (file && row && file.savedAt >= row.at) continue;
        await quietMoment();
        const record = await readOne(AUTOSAVE_STORE, key);
        if (record && !isOvertaken(key, turn)) await files.putAutosave(key, record);
      }

      const artFiles = new Map(index.artworks.map((art) => [art.id, art]));
      for (const meta of metas.reverse()) {   // newest first
        const file = artFiles.get(meta.id);
        if (file && file.date === meta.date) {
          if (file.trashedAt !== meta.trashedAt) await files.updateArtwork(meta);
          continue;
        }
        await quietMoment();
        const record = await readOne(STORE_NAME, meta.id);
        if (record) await files.putArtwork(record);
      }
    } catch (err) {
      reportFileTrouble(err);   // the next start picks up where this stopped
    } finally {
      copyingFiles = false;
    }
  }

  /** A pause between background copies, never in the middle of a stroke. */
  async function quietMoment() {
    do {
      await new Promise((resolve) => setTimeout(resolve, FILE_COPY_PAUSE));
    } while (window.CanvasManager?.isStrokeActive?.());
  }

  // ─── Shared record helpers ───────────────────────────────
  function readOne(storeName, key) {
    return run([storeName], 'readonly', (tx, out) => {
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => { out.value = req.result; };
    });
  }

  function readMetas() {
    return run([META_STORE], 'readonly', (tx, out) => {
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => { out.value = req.result; };
    });
  }

  function metaOf(record) {
    const { id, name, date, thumbnail, trashedAt } = record;
    return { id, name, date, thumbnail, bookId: bookOf(record), ...(trashedAt ? { trashedAt } : {}) };
  }

  /** Store a picture together with its row in the light list. */
  function putArt(tx, record) {
    tx.objectStore(STORE_NAME).put(record);
    tx.objectStore(META_STORE).put(metaOf(record));
  }

  function addArt(tx, fields, done) {
    const request = tx.objectStore(STORE_NAME).add(fields);
    request.onsuccess = () => {
      const record = { ...fields, id: request.result };
      tx.objectStore(META_STORE).put(metaOf(record));
      done(record);
    };
  }

  function deleteArt(tx, ids) {
    ids.forEach((id) => {
      tx.objectStore(STORE_NAME).delete(id);
      tx.objectStore(META_STORE).delete(id);
      if (files) tx.objectStore(LOG_STORE).put({ id, removed: true });
    });
  }

  function logDesk(tx, key, record) {
    if (files) tx.objectStore(LOG_STORE).put({ id: 'desk:' + key, at: record.savedAt || '' });
  }

  function replacementBook(id) {
    const avatar = CURATED_AVATARS[Math.max(0, BOOK_SLOTS.indexOf(id))];
    return { ...createDefaultBook(), id, avatar, ...AVATAR_DEFAULTS[avatar] };
  }

  function oldestTrashFirst(a, b) {
    return ((parseTimestamp(a.trashedAt) || 0) - (parseTimestamp(b.trashedAt) || 0)) || (a.id - b.id);
  }

  // ─── Artworks CRUD & Quota Auto-Eviction ─────────────────
  async function writeSaveOnce(thumbnail, fullImage, name, options) {
    const { id, project, recovery, bookId } = options || {};
    const explicitBookId = (typeof bookId === 'string' && bookId) ? bookId : null;
    const turn = ++turns;

    const { saved, desk, key, kept } = await run([STORE_NAME, META_STORE, AUTOSAVE_STORE, LOG_STORE], 'readwrite', (tx, out) => {
      const store = tx.objectStore(STORE_NAME);
      const fields = { thumbnail, fullImage, date: new Date().toISOString() };
      if (project) fields.project = project;

      const finish = (record) => {
        out.value = { saved: record };
        if (!recovery) return;
        const deskKey = autosaveKeyFor(record.bookId);
        // A retry must not undo a newer autosave
        if (isOvertaken(deskKey, turn) || filesAhead.get(deskKey) === false) return;
        out.value.key = deskKey;
        out.value.desk = { ...recovery, galleryId: record.id };
        putDesk(tx, deskKey, out.value.desk, false, out.value);
      };

      const add = () => addArt(tx, {
        ...fields,
        name: name || 'Untitled',
        bookId: explicitBookId || activeBookId
      }, finish);

      if (id === undefined || id === null) {
        add();
        return;
      }
      const lookup = store.get(id);
      lookup.onsuccess = () => {
        const existing = lookup.result;
        // Never revive a deleted or trashed record ID
        if (!existing || existing.trashedAt) {
          add();
          return;
        }
        const artwork = { ...existing, ...fields, bookId: explicitBookId || existing.bookId || activeBookId };
        if (!project) delete artwork.project; // never pair old layers with a new image
        putArt(tx, artwork);
        finish(artwork);
      };
    });

    if (desk) deskStored(key, turn);
    if (kept) toFiles((mirror) => mirror.putArtwork(kept));
    toFiles((mirror) => mirror.putArtwork(saved));
    if (desk && !isOvertaken(key, turn)) toFiles((mirror) => mirror.putAutosave(key, desk));
    return saved.id;
  }

  /**
   * Evict the oldest `count` trashed artworks to reclaim storage quota.
   */
  function evictOldestTrash(count) {
    return deleteTrash((trash) => trash.slice(0, Math.max(1, Number(count) || 1))).catch(() => 0);
  }

  /**
   * Delete some of the Recycle Bin for good; `pick` gets it oldest first.
   * One transaction, so a picture restored meanwhile is never among them.
   */
  async function deleteTrash(pick) {
    const ids = await run([STORE_NAME, META_STORE, LOG_STORE], 'readwrite', (tx, out) => {
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => {
        const trash = req.result.filter((meta) => meta.trashedAt).sort(oldestTrashFirst);
        out.value = pick(trash).map((meta) => meta.id);
        deleteArt(tx, out.value);
      };
    });
    forgetFiles(ids);
    return ids.length;
  }

  /**
   * Save an artwork; resolves with its record ID once the write has committed.
   * On QuotaExceededError, evicts the oldest trashed item and retries once.
   */
  async function save(thumbnail, fullImage, name, options) {
    try {
      return await writeSaveOnce(thumbnail, fullImage, name, options);
    } catch (err) {
      if (isQuotaError(err)) {
        const evicted = await evictOldestTrash(1);
        if (evicted > 0) {
          await refreshTrashUIIfMounted();
          return await writeSaveOnce(thumbnail, fullImage, name, options);
        }
      }
      throw err;
    }
  }

  /**
   * Lightweight listing for the gallery grid, newest first.
   * Skips trashed items and filters to active/specified book unless allBooks === true.
   */
  function listArtworks(opts) {
    const allBooks = Boolean(opts && opts.allBooks === true);
    const targetBookId = (opts && typeof opts.bookId === 'string' && opts.bookId) ? opts.bookId : activeBookId;

    return readMetas().then((metas) => metas
      .filter((meta) => !meta.trashedAt && (allBooks || meta.bookId === targetBookId))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id));
  }

  /**
   * Get all non-trashed artworks for the active/specified book (or all books).
   * Loads every picture at once: use listArtworks and getById where possible.
   */
  function getAll(opts) {
    const allBooks = Boolean(opts && opts.allBooks === true);
    const targetBookId = (opts && typeof opts.bookId === 'string' && opts.bookId) ? opts.bookId : activeBookId;

    return run([STORE_NAME], 'readonly', (tx, out) => {
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => { out.value = request.result; };
    }).then((rows) => rows.filter((art) => !art.trashedAt && (allBooks || bookOf(art) === targetBookId)));
  }

  /**
   * Get a single artwork by ID. Excludes trashed items unless includeTrashed === true.
   */
  function getById(id, opts) {
    const includeTrashed = Boolean(opts && opts.includeTrashed === true);

    return readOne(STORE_NAME, id).then((record) =>
      (!record || (record.trashedAt && !includeTrashed)) ? undefined : record);
  }

  // ─── Soft-Delete Recycle Bin (30 days / 15 items) ────────
  /**
   * Soft-delete an artwork by stamping trashedAt, then enforce trash bounds.
   * Note: Cloud Sync wraps Gallery.remove externally; never call Cloud.deleteArtwork here.
   */
  async function remove(id) {
    const meta = await run([STORE_NAME, META_STORE], 'readwrite', (tx, out) => {
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        if (!req.result) return;
        const binned = { ...req.result, trashedAt: new Date().toISOString() };
        putArt(tx, binned);
        out.value = metaOf(binned);
      };
    });
    if (meta) toFiles((mirror) => mirror.updateArtwork(meta));

    await pruneTrash();
    await refreshTrashUIIfMounted();
  }

  /**
   * Enforce 30-day age cap and 15-item count cap on trashed artworks.
   * Returns number of permanently deleted items.
   */
  function pruneTrash() {
    const cutoff = Date.now() - MAX_TRASH_DAYS * MS_PER_DAY;
    return ifStored(deleteTrash((trash) => {
      const fresh = trash.filter((meta) => parseTimestamp(meta.trashedAt) >= cutoff);
      const surviving = new Set(fresh.slice(-MAX_TRASH_ITEMS));
      return trash.filter((meta) => !surviving.has(meta));
    }), 0);
  }

  /**
   * List all trashed artworks across all books, newest trashedAt first.
   */
  async function listTrash() {
    return (await readMetas()).filter((meta) => meta.trashedAt).sort((a, b) =>
      ((parseTimestamp(b.trashedAt) || 0) - (parseTimestamp(a.trashedAt) || 0)) || (b.id - a.id));
  }

  /**
   * Restore a soft-deleted artwork back to its book.
   */
  async function restoreFromTrash(id) {
    const restored = await run([STORE_NAME, META_STORE], 'readwrite', (tx, out) => {
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        if (!req.result || !req.result.trashedAt) return;
        const copy = { ...req.result, bookId: bookOf(req.result) };
        delete copy.trashedAt;
        putArt(tx, copy);
        out.value = copy;
      };
    });

    if (!restored) return null;
    toFiles((mirror) => mirror.updateArtwork(metaOf(restored)));

    notifyBooksChanged();
    await refreshTrashUIIfMounted();
    await refreshGalleryGridIfMounted();

    // Best-effort re-sync to Cloud ONLY if Cloud backup is enabled
    try {
      if (
        window.Cloud &&
        typeof window.Cloud.isEnabled === 'function' &&
        window.Cloud.isEnabled() &&
        typeof window.Cloud.syncArtwork === 'function'
      ) {
        window.Cloud.syncArtwork(id).catch(() => {});
      }
    } catch {
      // Cloud sync optional
    }

    return restored;
  }

  /**
   * Permanently delete a single record, and its files.
   */
  async function permanentlyDelete(id) {
    await run([STORE_NAME, META_STORE, LOG_STORE], 'readwrite', (tx) => deleteArt(tx, [id]));
    forgetFiles([id]);
    await refreshTrashUIIfMounted();
  }

  /**
   * Permanently delete all trashed records. Returns count deleted.
   */
  async function emptyTrash() {
    const count = await deleteTrash((trash) => trash);
    await refreshTrashUIIfMounted();
    return count;
  }

  // ─── Per-Book Active Desk Autosave ───────────────────────
  /** Numbers each request for a slot, so a delayed or retried one can tell it
      has been overtaken. */
  function takeTurn(key) {
    deskTurns.set(key, ++turns);
    return turns;
  }

  /** Whether a newer request for a slot was made or stored. Its file is then
      queued already, and an older one must not follow it. */
  function isOvertaken(key, turn) {
    return deskTurns.get(key) > turn || storedTurns.get(key) > turn;
  }

  /** The database holds the newest picture of a slot. */
  function deskStored(key, turn) {
    seenDesks.add(key);
    storedTurns.set(key, turn);
    if (!isOvertaken(key, turn)) filesAhead.delete(key);
  }

  /**
   * Put a record on a desk inside an open transaction; out.desk is what was
   * stored. If the app never got to read what was there (storage answered too
   * late), that unsaved picture goes to My art instead of being overwritten.
   */
  function putDesk(tx, key, record, inheritId, out) {
    const store = tx.objectStore(AUTOSAVE_STORE);
    const write = (desk) => {
      store.put(desk, key);
      logDesk(tx, key, desk);
      out.desk = desk;
    };
    if (!inheritId && seenDesks.has(key)) {
      write(record);
      return;
    }
    const lookup = store.get(key);
    lookup.onsuccess = () => {
      const previous = lookup.result;
      const samePaper = previous && record.paperId && previous.paperId === record.paperId;
      if (previous && previous.fullImage && !samePaper && !previous.gallerySaved && !seenDesks.has(key)) {
        addArt(tx, {
          thumbnail: previous.fullImage,
          fullImage: previous.fullImage,
          ...(previous.project ? { project: previous.project } : {}),
          date: previous.savedAt || new Date().toISOString(),
          name: 'Artwork',
          bookId: bookOfDesk(key)
        }, (kept) => { out.kept = kept; });
      }
      write(inheritId && samePaper ? { ...record, galleryId: previous.galleryId ?? record.galleryId } : record);
    };
  }

  /**
   * Autosave snapshot (per-book, best-effort crash recovery).
   * @param {object} record
   * @param {boolean} [inheritId]
   * @param {string} [bookId]
   */
  function putAutosave(record, inheritId, bookId) {
    const key = autosaveKeyFor(bookId);
    const turn = takeTurn(key);
    const write = () => writeAutosave(key, record, inheritId, turn);
    // Drawing can start before the app has read the previous picture
    return deskGate ? deskGate.then(write) : write();
  }

  function writeAutosave(key, record, inheritId, turn) {
    if (isOvertaken(key, turn)) return Promise.resolve();   // a newer one covers it
    if (filesAhead.get(key) === false) return Promise.reject(new Error('The last picture here can’t be read yet'));
    // Not after the database but beside it, which may be slow or broken
    const filed = files ? files.putAutosave(key, record) : null;
    if (filed) filed.catch(reportFileTrouble);

    const stores = seenDesks.has(key) ? [AUTOSAVE_STORE, LOG_STORE] : [STORE_NAME, META_STORE, AUTOSAVE_STORE, LOG_STORE];
    return run(stores, 'readwrite', (tx, out) => {
      out.value = {};
      if (!isOvertaken(key, turn)) putDesk(tx, key, record, inheritId, out.value);
    }).then(({ desk, kept }) => {
      if (kept) toFiles((mirror) => mirror.putArtwork(kept));
      if (!desk) return;
      deskStored(key, turn);
      if (desk.galleryId !== record.galleryId && !isOvertaken(key, turn)) toFiles((mirror) => mirror.putAutosave(key, desk));
    }, (err) => {
      if (!filed) throw err;
      return filed.then(() => {
        console.warn('Autosave went to files only:', err);
        if (!(storedTurns.get(key) > turn)) filesAhead.set(key, true);
      }, () => { throw err; });
    });
  }

  /** The newest picture for a slot, or null. Rejects if there is, or may be,
      one that can't be read: that is not an empty desk. */
  async function getAutosave(bookId) {
    const key = autosaveKeyFor(bookId);
    try {
      const { row, err } = await readOne(AUTOSAVE_STORE, key).then((row) => ({ row }), (err) => ({ err }));
      const copy = files && (err || filesAhead.has(key)) ? await files.loadAutosave(key) : null;
      if (err && !copy) {
        if (everOpened) throw err;
        return null;
      }
      const fromFiles = copy && !(row && row.savedAt >= copy.savedAt);
      if (fromFiles) filesAhead.set(key, true);
      else filesAhead.delete(key);
      // The database may still hold another picture nobody was shown: see putDesk
      if (!err && !(fromFiles && row)) seenDesks.add(key);
      return (fromFiles ? copy : row) || null;
    } finally {
      openDeskGate();
    }
  }

  async function clearAutosave(bookId) {
    const key = autosaveKeyFor(bookId);
    const turn = takeTurn(key);
    const cleared = await ifStored(run([AUTOSAVE_STORE, LOG_STORE], 'readwrite', (tx, out) => {
      // Never throw away a picture the app hasn't been shown yet
      if (!seenDesks.has(key) || isOvertaken(key, turn)) return;
      tx.objectStore(AUTOSAVE_STORE).delete(key);
      out.value = true;
      if (!files) return;
      const log = tx.objectStore(LOG_STORE);
      const last = log.get('desk:' + key);
      last.onsuccess = () => {
        // Never earlier than what it clears, even if the clock was set back
        const now = new Date().toISOString();
        const at = last.result && last.result.at > now ? last.result.at : now;
        log.put({ id: 'desk:' + key, at, cleared: true });
      };
    }));
    if (!cleared) return;
    deskStored(key, turn);
    if (!isOvertaken(key, turn)) toFiles((mirror) => mirror.clearAutosave(key));
  }

  // ─── Drawn Before the Gallery Was Ready (native app only) ─
  // A rebuild can take a while and iOS may end the app before it is over. What
  // is drawn meanwhile waits in the files, one slot per launch, away from the
  // desks: it must never replace the last picture there.
  function putEarly(record) {
    return files.putEarly(EARLY_KEY, { ...record, bookId: activeBookId });
  }

  function clearEarly(key) {
    return files.clearEarly(key || EARLY_KEY);
  }

  /** Slots left behind by launches that were cut short. */
  async function listEarly() {
    return files ? (await files.loadIndex()).early.filter((key) => key !== EARLY_KEY) : [];
  }

  async function getEarly(key) {
    const record = await files.loadEarly(key);
    return record && { ...record, bookId: findBookById(record.bookId) ? record.bookId : activeBookId };
  }

  // ─── Sibling Art Books API & Zero-Dialog Desk Bridge ─────
  function setDeskBridge(bridge) {
    deskBridge = (bridge && typeof bridge === 'object') ? bridge : null;
  }

  function onBooksChanged(cb) {
    if (typeof cb !== 'function') return () => {};
    booksListeners.add(cb);
    return () => booksListeners.delete(cb);
  }

  function getBooks() {
    return booksCache.map(cloneBook);
  }

  function getActiveBook() {
    const found = findBookById(activeBookId) || booksCache[0] || createDefaultBook();
    return cloneBook(found);
  }

  function getActiveBookId() {
    return activeBookId;
  }

  async function addBook(opts) {
    if (booksCache.length >= MAX_BOOKS) return null;

    const usedIds = new Set(booksCache.map((b) => b.id));
    const nextId = BOOK_SLOTS.find((slot) => !usedIds.has(slot));
    if (!nextId) return null;

    const usedAvatars = new Set(booksCache.map((b) => b.avatar));
    const requestedAvatar = (opts && typeof opts.avatar === 'string' && opts.avatar.trim()) ? opts.avatar.trim() : null;
    const avatar = requestedAvatar || CURATED_AVATARS.find((a) => !usedAvatars.has(a)) || CURATED_AVATARS[0];
    const defaults = AVATAR_DEFAULTS[avatar] || { name: 'Art Book', color: '#E08F62' };

    const requestedName = (opts && typeof opts.name === 'string' && opts.name.trim())
      ? opts.name.trim().slice(0, 40)
      : null;
    const defaultName = (nextId === DEFAULT_BOOK_ID && avatar === '🦊') ? 'My Art Book' : defaults.name;
    const name = requestedName || defaultName;

    const requestedColor = (opts && typeof opts.color === 'string' && opts.color.trim())
      ? opts.color.trim().slice(0, 32)
      : null;
    const color = requestedColor || defaults.color;

    const book = {
      id: nextId,
      name,
      avatar,
      color,
      createdAt: new Date().toISOString()
    };

    await ifStored(run([BOOKS_STORE], 'readwrite', (tx) => { tx.objectStore(BOOKS_STORE).put(book); }));

    booksCache = sortBooks([...booksCache, book]);
    toFiles((mirror) => mirror.putBooks(getBooks()));
    notifyBooksChanged();
    refreshBookBarIfMounted();
    return cloneBook(book);
  }

  async function updateBook(id, patch) {
    const idx = booksCache.findIndex((b) => b.id === id);
    if (idx === -1) return null;

    const current = booksCache[idx];
    const next = { ...current };
    if (patch && typeof patch === 'object') {
      if (typeof patch.name === 'string' && patch.name.trim()) {
        next.name = patch.name.trim().slice(0, 40);
      }
      if (typeof patch.avatar === 'string' && patch.avatar.trim()) {
        next.avatar = patch.avatar.trim().slice(0, 12);
      }
      if (typeof patch.color === 'string' && patch.color.trim()) {
        next.color = patch.color.trim().slice(0, 32);
      }
    }

    await ifStored(run([BOOKS_STORE], 'readwrite', (tx) => { tx.objectStore(BOOKS_STORE).put(next); }));

    booksCache = sortBooks(booksCache.map((b, i) => (i === idx ? next : b)));
    toFiles((mirror) => mirror.putBooks(getBooks()));
    notifyBooksChanged();
    refreshBookBarIfMounted();
    await refreshTrashUIIfMounted();
    return cloneBook(next);
  }

  function switchBook(bookId) {
    const run = switchChain.then(async () => {
      if (!bookId || bookId === activeBookId || !findBookById(bookId)) {
        return getActiveBook();
      }
      const prevBookId = activeBookId;

      if (deskBridge && typeof deskBridge.saveDesk === 'function') {
        await deskBridge.saveDesk(prevBookId);
      }

      activeBookId = bookId;
      persistActiveBookId(bookId);

      if (deskBridge && typeof deskBridge.loadDesk === 'function') {
        await deskBridge.loadDesk(bookId);
      }

      notifyBooksChanged();
      refreshBookBarIfMounted();
      await refreshGalleryGridIfMounted();
      return getActiveBook();
    });

    // Keep chain usable even if a single switch rejects
    switchChain = run.catch(() => {});
    return run;
  }

  // ─── Zero-Specificity Fallback Styles ────────────────────
  function injectFallbackCSS() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(FALLBACK_CSS_ID)) return;

    const style = document.createElement('style');
    style.id = FALLBACK_CSS_ID;
    style.textContent = `
:where(#galleryModal button, #galleryBookBar button, #grownupsTrashSection button) {
  min-width: 44px;
  min-height: 44px;
  box-sizing: border-box;
}

:where(#galleryBookBar) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  padding: 6px;
  max-width: 100%;
  box-sizing: border-box;
  border-radius: 16px;
  background: var(--bg-secondary, #F3EDE4);
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
}

:where(#galleryBookBar .artbook-tab) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 12px;
  max-width: 100%;
  border-radius: 999px;
  border: 2px solid transparent;
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  color: var(--text-primary, #3D3A35);
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
}

:where(#galleryBookBar .artbook-tab.active, #galleryBookBar .artbook-tab[aria-pressed="true"]) {
  border-color: var(--book-color, var(--accent-primary, #A8D5BA));
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  box-shadow: 0 2px 8px rgba(61, 58, 53, 0.12), inset 0 0 0 1px var(--book-color, var(--accent-primary, #A8D5BA));
}

:where(#galleryBookBar .artbook-tab__avatar) {
  font-size: 1.15rem;
  line-height: 1;
  flex-shrink: 0;
}

:where(#galleryBookBar .artbook-tab__name) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 140px;
}

:where(#galleryBookBar .artbook-add-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1.5px dashed var(--border-medium, rgba(61, 58, 53, 0.24));
  background: transparent;
  color: var(--text-secondary, #6B665E);
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
}

:where(.gallery-item.artbook-page) {
  box-sizing: border-box;
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  border-radius: 14px;
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
  padding: 8px;
}

:where(.gallery-item.artbook-page)::before {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 10px;
  border: 1.5px dashed var(--border-medium, rgba(61, 58, 53, 0.18));
  pointer-events: none;
  z-index: 1;
}

:where(.gallery-item.artbook-page .gallery-item__open) {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--bg-secondary, #F3EDE4);
  cursor: pointer;
}

:where(.gallery-item.artbook-page .gallery-item__open img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

:where(.gallery-item.artbook-page .gallery-item__delete) {
  z-index: 2;
  top: 6px;
  right: 6px;
}

:where(.gallery-item.artbook-page .gallery-item__label) {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 10px;
  z-index: 1;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 10px;
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
  color: var(--text-primary, #3D3A35);
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.2;
  box-shadow: 0 2px 6px rgba(61, 58, 53, 0.1);
}

:where(.artbook-page__cta) {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-primary, #A8D5BA);
  color: var(--text-primary, #3D3A35);
  font-size: 0.68rem;
  font-weight: 800;
  white-space: nowrap;
}

:where(.artbook-page__date) {
  color: inherit;
  opacity: 0.9;
  font-size: 0.68rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:where(#grownupsTrashSection) {
  box-sizing: border-box;
  max-width: 100%;
}

:where(#grownupsTrashSection .trash-empty) {
  color: var(--text-secondary, #6B665E);
  margin: 4px 0 0;
}

:where(#grownupsTrashSection .trash-list) {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0 12px;
  max-width: 100%;
  box-sizing: border-box;
}

:where(#grownupsTrashSection .trash-item) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px;
  max-width: 100%;
  box-sizing: border-box;
  border-radius: 12px;
  background: var(--bg-secondary, #F3EDE4);
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
}

:where(#grownupsTrashSection .trash-item__thumb) {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
}

:where(#grownupsTrashSection .trash-item__info) {
  flex: 1 1 110px;
  min-width: 0;
}

:where(#grownupsTrashSection .trash-item__name) {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--text-primary, #3D3A35);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(#grownupsTrashSection .trash-item__meta) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 0.76rem;
  color: var(--text-secondary, #6B665E);
}

:where(#grownupsTrashSection .trash-item__book) {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-card, var(--bg-panel-solid, #FFFFFF));
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.14));
  color: var(--text-primary, #3D3A35);
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(#grownupsTrashSection .trash-restore-btn) {
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.16));
  background: var(--accent-primary, #A8D5BA);
  color: var(--text-primary, #3D3A35);
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 800;
  cursor: pointer;
  flex-shrink: 0;
}

:where(#grownupsTrashSection .trash-empty-btn) {
  margin-top: 4px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--border-medium, rgba(61, 58, 53, 0.18));
  background: var(--bg-secondary, #F3EDE4);
  color: var(--text-primary, #3D3A35);
  font-family: inherit;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
}
`;
    document.head.appendChild(style);
  }

  // ─── Gallery Book Bar UI ─────────────────────────────────
  function ensureBookBarMounted(gridContainer) {
    if (typeof document === 'undefined') return null;
    const grid = gridContainer || document.getElementById('galleryGrid');
    if (!grid || !grid.parentElement) return null;

    let bar = document.getElementById('galleryBookBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'galleryBookBar';
      bar.className = 'gallery-book-bar';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Art books');
    }

    // Ensure #galleryBookBar sits right before #galleryGrid (never inside it)
    if (bar.parentElement !== grid.parentElement || bar.nextElementSibling !== grid) {
      grid.parentElement.insertBefore(bar, grid);
    }

    return bar;
  }

  function renderBookBar(gridContainer) {
    injectFallbackCSS();
    const bar = ensureBookBarMounted(gridContainer);
    if (!bar) return null;

    bar.innerHTML = '';

    booksCache.forEach((book) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = book.id === activeBookId;
      btn.className = 'artbook-tab' + (isActive ? ' active' : '');
      btn.dataset.bookId = book.id;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.style.setProperty('--book-color', book.color || '#E08F62');

      const avatarEl = document.createElement('span');
      avatarEl.className = 'artbook-tab__avatar';
      avatarEl.setAttribute('aria-hidden', 'true');
      avatarEl.textContent = book.avatar || '🦊';

      const nameEl = document.createElement('span');
      nameEl.className = 'artbook-tab__name';
      nameEl.textContent = book.name || 'My Art Book';

      btn.append(avatarEl, nameEl);
      btn.addEventListener('click', () => {
        switchBook(book.id).catch((err) => console.warn('Failed to switch art book:', err));
      });
      bar.appendChild(btn);
    });

    if (booksCache.length < MAX_BOOKS) {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.id = 'addBookBtn';
      addBtn.className = 'artbook-add-btn';
      addBtn.setAttribute('aria-label', 'Create new sibling art book');
      addBtn.textContent = '+ New Book';
      addBtn.addEventListener('click', async () => {
        addBtn.disabled = true;
        try {
          const created = await addBook();
          if (created) {
            await switchBook(created.id);
          }
        } catch (err) {
          console.warn('Failed to create sibling art book:', err);
        } finally {
          if (addBtn.isConnected) addBtn.disabled = false;
        }
      });
      bar.appendChild(addBtn);
    }

    return bar;
  }

  function refreshBookBarIfMounted() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('galleryBookBar') || document.getElementById('galleryGrid')) {
      renderBookBar();
    }
  }

  async function refreshGalleryGridIfMounted() {
    if (!lastGalleryRender || !lastGalleryRender.container || !lastGalleryRender.container.isConnected) {
      return;
    }
    await renderGallery(
      lastGalleryRender.container,
      lastGalleryRender.onLoad,
      lastGalleryRender.onDeleteRequest
    );
  }

  // ─── Grown-Ups' Corner Recycle Bin UI ────────────────────
  function ensureTrashSectionMounted() {
    if (typeof document === 'undefined') return null;
    const existing = document.getElementById('grownupsTrashSection');
    if (existing) return existing;

    const modalBody = document.querySelector('#grownupsModal .modal__body.grownups');
    if (!modalBody) return null;

    const section = document.createElement('section');
    section.id = 'grownupsTrashSection';
    section.className = 'grownups-section';
    section.setAttribute('aria-labelledby', 'grownupsTrashTitle');

    const cloudSection = document.getElementById('grownupsCloudSection');
    if (cloudSection && cloudSection.parentElement === modalBody) {
      modalBody.insertBefore(section, cloudSection);
    } else {
      const sections = modalBody.querySelectorAll('.grownups-section');
      let questionsSection = null;
      for (let i = sections.length - 1; i >= 0; i--) {
        const h3 = sections[i].querySelector('h3');
        if (h3 && /questions/i.test(h3.textContent || '')) {
          questionsSection = sections[i];
          break;
        }
      }
      if (questionsSection) {
        modalBody.insertBefore(section, questionsSection);
      } else {
        modalBody.appendChild(section);
      }
    }

    return section;
  }

  async function renderTrashSection() {
    if (typeof document === 'undefined') return null;
    const seq = ++trashRenderSeq;
    injectFallbackCSS();
    const section = ensureTrashSectionMounted();
    if (!section) return null;

    let items = [];
    try {
      items = await listTrash();
    } catch (err) {
      console.warn('Failed to list recycle bin items:', err);
    }
    if (seq !== trashRenderSeq) return section;

    section.innerHTML = '';

    const title = document.createElement('h3');
    title.id = 'grownupsTrashTitle';
    title.textContent = 'Recycle Bin (Last 30 Days)';
    section.appendChild(title);

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'trash-empty';
      empty.textContent = 'Recycle Bin is empty.';
      section.appendChild(empty);
      return section;
    }

    const list = document.createElement('div');
    list.className = 'trash-list';

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'trash-item';

      const thumb = document.createElement('img');
      thumb.className = 'trash-item__thumb';
      thumb.src = item.thumbnail || '';
      thumb.alt = item.name || 'Deleted artwork';

      const info = document.createElement('div');
      info.className = 'trash-item__info';

      const nameEl = document.createElement('div');
      nameEl.className = 'trash-item__name';
      nameEl.textContent = item.name || 'Untitled';

      const metaEl = document.createElement('div');
      metaEl.className = 'trash-item__meta';

      const book = findBookById(item.bookId) || createDefaultBook();
      const bookBadge = document.createElement('span');
      bookBadge.className = 'trash-item__book';
      bookBadge.textContent = (book.avatar || '🦊') + ' ' + (book.name || 'My Art Book');

      const dateEl = document.createElement('span');
      dateEl.className = 'trash-item__date';
      const trashedStr = formatShortDate(item.trashedAt);
      dateEl.textContent = trashedStr ? ('Deleted ' + trashedStr) : 'Deleted recently';

      metaEl.append(bookBadge, dateEl);
      info.append(nameEl, metaEl);

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'trash-restore-btn';
      restoreBtn.dataset.trashId = String(item.id);
      restoreBtn.setAttribute('aria-label', 'Restore ' + (item.name || 'Untitled'));
      restoreBtn.textContent = 'Restore';
      restoreBtn.addEventListener('click', async () => {
        restoreBtn.disabled = true;
        try {
          const restored = await restoreFromTrash(item.id);
          if (restored && typeof window !== 'undefined' && typeof window.showToast === 'function') {
            window.showToast('♻️ Drawing restored!', 2000);
          }
        } catch (err) {
          console.warn('Failed to restore artwork:', err);
          if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
            window.showToast('😢 Could not restore drawing', 2000);
          }
        } finally {
          if (restoreBtn.isConnected) restoreBtn.disabled = false;
        }
      });

      row.append(thumb, info, restoreBtn);
      list.appendChild(row);
    });

    const emptyBtn = document.createElement('button');
    emptyBtn.type = 'button';
    emptyBtn.id = 'emptyTrashBtn';
    emptyBtn.className = 'grownups-btn trash-empty-btn';
    emptyBtn.setAttribute('aria-label', 'Empty recycle bin');
    emptyBtn.textContent = 'Empty Trash';
    emptyBtn.addEventListener('click', async () => {
      emptyBtn.disabled = true;
      try {
        await emptyTrash();
        if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
          window.showToast('🗑️ Recycle Bin emptied', 2000);
        }
      } catch (err) {
        console.warn('Failed to empty recycle bin:', err);
      } finally {
        if (emptyBtn.isConnected) emptyBtn.disabled = false;
      }
    });

    section.append(list, emptyBtn);
    return section;
  }

  function refreshTrashUIIfMounted() {
    if (typeof document === 'undefined') return Promise.resolve();
    if (document.getElementById('grownupsTrashSection')) {
      return renderTrashSection().catch(() => {});
    }
    return Promise.resolve();
  }

  // ─── Stitched Art Book Gallery Rendering ─────────────────
  /**
   * Render the gallery grid in the modal.
   * @param {HTMLElement} container - The gallery grid container
   * @param {function} onLoad - Callback when user selects a drawing to load;
   *   receives { id, name, date, thumbnail, bookId }, use getById for the picture
   * @param {function} [onDeleteRequest] - Optional (art, doDelete) hook so the
   *   app can confirm before deleting; doDelete removes + re-renders.
   */
  async function renderGallery(container, onLoad, onDeleteRequest) {
    const seq = ++galleryRenderSeq;
    lastGalleryRender = { container, onLoad, onDeleteRequest };

    injectFallbackCSS();
    if (container && container.id === 'galleryGrid') {
      renderBookBar(container);
    } else {
      refreshBookBarIfMounted();
    }

    try {
      const artworks = await listArtworks();
      if (seq !== galleryRenderSeq) return;

      if (artworks.length === 0) {
        container.innerHTML = `
          <div class="gallery-empty">
            <div class="gallery-empty__icon" aria-hidden="true">🎨</div>
            <div class="gallery-empty__title">No drawings yet</div>
            <p>Your saved masterpieces will live here.<br>Tap Save to keep something you love!</p>
          </div>
        `;
        return;
      }

      container.innerHTML = '';

      artworks.forEach((art) => {
        const item = document.createElement('div');
        item.className = 'gallery-item artbook-page';
        const dateStr = formatShortDate(art.date);

        const openButton = document.createElement('button');
        openButton.type = 'button';
        openButton.className = 'gallery-item__open';
        openButton.setAttribute('aria-label', 'Keep drawing ' + art.name);

        const preview = document.createElement('img');
        preview.src = art.thumbnail;
        preview.alt = art.name;
        openButton.appendChild(preview);
        openButton.addEventListener('click', () => {
          if (onLoad) onLoad(art);
        });

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'gallery-item__delete';
        removeButton.textContent = '✕';
        removeButton.setAttribute('aria-label', 'Delete ' + art.name);

        const label = document.createElement('div');
        label.className = 'gallery-item__label';

        const cta = document.createElement('span');
        cta.className = 'artbook-page__cta';
        cta.textContent = 'Keep Drawing';

        const dateSpan = document.createElement('span');
        dateSpan.className = 'artbook-page__date';
        dateSpan.textContent = dateStr;

        label.append(cta, dateSpan);
        item.append(openButton, removeButton, label);

        // Delete button — defer to the app's confirm flow when provided
        const deleteBtn = item.querySelector('.gallery-item__delete');
        deleteBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const doDelete = async () => {
            await remove(art.id);
            await renderGallery(container, onLoad, onDeleteRequest);
          };
          if (onDeleteRequest) {
            onDeleteRequest(art, doDelete);
          } else {
            await doDelete();
          }
        });

        container.appendChild(item);
      });
    } catch (err) {
      if (seq !== galleryRenderSeq) return;
      console.error('Failed to render gallery:', err);
      container.innerHTML = `
        <div class="gallery-empty">
          <div class="gallery-empty__icon" aria-hidden="true">😢</div>
          <div class="gallery-empty__title">Couldn't open the gallery</div>
          <p>Please try again in a moment.</p>
        </div>
      `;
    }
  }

  // ─── Initialize ──────────────────────────────────────────
  /** Ask the browser not to evict the gallery. It may refuse; nothing changes then. */
  function askForLastingStorage() {
    try {
      navigator.storage?.persist?.()?.catch?.(() => {});
    } catch { /* not available */ }
  }

  async function init() {
    injectFallbackCSS();
    askForLastingStorage();
    // Hold early autosaves until the app has read the previous picture, which
    // it does right after this resolves
    deskGate = new Promise((resolve) => {
      openDeskGate = () => { deskGate = null; resolve(); };
    });
    try {
      await connect();
      await pruneTrash().catch(() => {});
    } catch (err) {
      reconcileActiveBookId();
      console.warn('Gallery storage not available:', err);
    }
    setTimeout(openDeskGate, DESK_READ_WAIT);

    notifyBooksChanged();

    if (typeof document !== 'undefined') {
      if (document.getElementById('galleryGrid')) {
        renderBookBar();
      }
      if (document.querySelector('#grownupsModal .modal__body.grownups')) {
        await renderTrashSection().catch(() => {});
      }
    }
  }

  return {
    init,
    setFiles,
    save,
    listArtworks,
    getAll,
    getById,
    remove,
    renderGallery,
    putAutosave,
    getAutosave,
    clearAutosave,
    putEarly,
    clearEarly,
    listEarly,
    getEarly,
    autosaveKeyFor,
    getBooks,
    getActiveBook,
    getActiveBookId,
    addBook,
    updateBook,
    switchBook,
    setDeskBridge,
    onBooksChanged,
    listTrash,
    restoreFromTrash,
    permanentlyDelete,
    emptyTrash,
    pruneTrash,
    renderTrashSection,
    MAX_BOOKS,
    MAX_TRASH_DAYS,
    MAX_TRASH_ITEMS,
    CURATED_AVATARS
  };
})();

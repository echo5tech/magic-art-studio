/**
 * Gallery — Save, load, and browse artwork using IndexedDB.
 * Supports sibling Art Books (up to 4), per-book desk autosave,
 * a bounded 30-day / 15-item Recycle Bin, and quota auto-eviction.
 */
window.Gallery = (function () {
  'use strict';

  const DB_NAME = 'MagicArtStudio';
  const DB_VERSION = 3; // v2: 'autosave'; v3: 'books' (non-destructive)
  const STORE_NAME = 'artworks';
  const AUTOSAVE_STORE = 'autosave';
  const BOOKS_STORE = 'books';
  const AUTOSAVE_KEY = 'current';

  const DEFAULT_BOOK_ID = 'book-1';
  const MAX_BOOKS = 4;
  const BOOK_SLOTS = Object.freeze(['book-1', 'book-2', 'book-3', 'book-4']);
  const ACTIVE_BOOK_KEY = 'magicart_active_book';

  const MAX_TRASH_DAYS = 30;
  const MAX_TRASH_ITEMS = 15;
  const MS_PER_DAY = 86400000;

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
  let db = null;
  let openPromise = null;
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
  function loadAndSeedBooks(database) {
    return new Promise((resolve, reject) => {
      if (!database.objectStoreNames.contains(BOOKS_STORE)) {
        booksCache = [createDefaultBook()];
        reconcileActiveBookId();
        resolve(booksCache);
        return;
      }

      const tx = database.transaction([BOOKS_STORE], 'readwrite');
      const store = tx.objectStore(BOOKS_STORE);
      const req = store.getAll();
      let loaded = null;

      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result.filter((b) => b && typeof b.id === 'string' && b.id) : [];
        if (rows.length === 0) {
          const def = createDefaultBook();
          store.put(def);
          loaded = [def];
        } else {
          loaded = sortBooks(rows);
        }
      };

      tx.oncomplete = () => {
        booksCache = loaded && loaded.length ? loaded : [createDefaultBook()];
        reconcileActiveBookId();
        resolve(booksCache);
      };
      tx.onabort = () => reject(tx.error || new Error('Books store initialization aborted'));
      tx.onerror = () => reject(tx.error || new Error('Books store initialization failed'));
    });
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

  /**
   * Open / upgrade the IndexedDB database non-destructively.
   */
  function openDB() {
    if (db) {
      return loadAndSeedBooks(db).then(() => db);
    }
    if (openPromise) return openPromise;

    openPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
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
      };

      request.onsuccess = (e) => {
        const database = e.target.result;
        database.onversionchange = () => {
          try { database.close(); } catch { /* ignore */ }
          if (db === database) db = null;
        };
        loadAndSeedBooks(database).then(() => {
          db = database;
          resolve(db);
        }).catch((err) => {
          db = database;
          console.warn('Failed to seed books store:', err);
          resolve(db);
        });
      };

      request.onerror = (e) => {
        console.error('Gallery DB error:', e.target.error);
        reject(e.target.error);
      };
    }).finally(() => {
      openPromise = null;
    });

    return openPromise;
  }

  // ─── Artworks CRUD & Quota Auto-Eviction ─────────────────
  function writeSaveOnce(thumbnail, fullImage, name, options) {
    const { id, project, recovery, bookId } = options || {};
    const explicitBookId = (typeof bookId === 'string' && bookId) ? bookId : null;

    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      try {
        const withRecovery = !!recovery && db.objectStoreNames.contains(AUTOSAVE_STORE);
        const transaction = db.transaction(
          withRecovery ? [STORE_NAME, AUTOSAVE_STORE] : [STORE_NAME],
          'readwrite'
        );
        const store = transaction.objectStore(STORE_NAME);
        const fields = { thumbnail, fullImage, date: new Date().toISOString() };
        if (project) fields.project = project;

        let savedId;
        let txError = null;
        const captureErr = (e) => {
          if (e && e.target && e.target.error) txError = e.target.error;
        };

        const finish = (key, savedBookId) => {
          savedId = key;
          if (withRecovery) {
            const putReq = transaction
              .objectStore(AUTOSAVE_STORE)
              .put({ ...recovery, galleryId: key }, autosaveKeyFor(savedBookId));
            putReq.onerror = captureErr;
          }
        };

        const add = () => {
          const newBookId = explicitBookId || activeBookId;
          const request = store.add({
            ...fields,
            name: name || 'Untitled',
            bookId: newBookId
          });
          request.onsuccess = () => finish(request.result, newBookId);
          request.onerror = captureErr;
        };

        if (id === undefined || id === null) {
          add();
        } else {
          const lookup = store.get(id);
          lookup.onerror = captureErr;
          lookup.onsuccess = () => {
            const existing = lookup.result;
            // Never revive a deleted or trashed record ID
            if (!existing || existing.trashedAt) {
              add();
              return;
            }
            const nextBookId = explicitBookId || existing.bookId || activeBookId;
            const artwork = { ...existing, ...fields, bookId: nextBookId };
            if (!project) delete artwork.project; // never pair old layers with a new image
            const putReq = store.put(artwork);
            putReq.onsuccess = () => finish(id, nextBookId);
            putReq.onerror = captureErr;
          };
        }

        transaction.oncomplete = () => resolve(savedId);
        transaction.onerror = captureErr;
        transaction.onabort = () => reject(transaction.error || txError || new Error('Storage transaction aborted'));
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Evict the oldest `count` trashed artworks to reclaim storage quota.
   */
  function evictOldestTrash(count) {
    const limit = Math.max(1, Number(count) || 1);
    return new Promise((resolve) => {
      if (!db) return resolve(0);
      try {
        const tx = db.transaction([STORE_NAME], 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        let evicted = 0;

        req.onsuccess = () => {
          const all = Array.isArray(req.result) ? req.result : [];
          const trashed = all.filter((rec) => Boolean(rec && rec.trashedAt));
          if (trashed.length === 0) return;

          trashed.sort((a, b) => {
            const ta = parseTimestamp(a.trashedAt);
            const tb = parseTimestamp(b.trashedAt);
            const na = Number.isFinite(ta) ? ta : 0;
            const nb = Number.isFinite(tb) ? tb : 0;
            return (na - nb) || (a.id - b.id);
          });

          const toRemove = trashed.slice(0, limit);
          toRemove.forEach((rec) => {
            store.delete(rec.id);
          });
          evicted = toRemove.length;
        };

        tx.oncomplete = () => resolve(evicted);
        tx.onabort = () => resolve(0);
        tx.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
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

    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const request = transaction.objectStore(STORE_NAME).openCursor();
      const artworks = [];
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const record = cursor.value;
        if (record && !record.trashedAt) {
          const recBookId = bookOf(record);
          if (allBooks || recBookId === targetBookId) {
            artworks.push({
              id: record.id,
              name: record.name,
              date: record.date,
              thumbnail: record.thumbnail,
              bookId: recBookId
            });
          }
        }
        cursor.continue();
      };
      transaction.oncomplete = () => resolve(
        artworks.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id)
      );
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
    });
  }

  /**
   * Get all non-trashed artworks for the active/specified book (or all books).
   */
  function getAll(opts) {
    const allBooks = Boolean(opts && opts.allBooks === true);
    const targetBookId = (opts && typeof opts.bookId === 'string' && opts.bookId) ? opts.bookId : activeBookId;

    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      transaction.oncomplete = () => {
        const rows = Array.isArray(request.result) ? request.result : [];
        const filtered = rows.filter((art) => {
          if (!art || art.trashedAt) return false;
          return allBooks || bookOf(art) === targetBookId;
        });
        resolve(filtered);
      };
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Get a single artwork by ID. Excludes trashed items unless includeTrashed === true.
   */
  function getById(id, opts) {
    const includeTrashed = Boolean(opts && opts.includeTrashed === true);

    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      transaction.oncomplete = () => {
        const record = request.result;
        if (!record || (record.trashedAt && !includeTrashed)) {
          resolve(undefined);
        } else {
          resolve(record);
        }
      };
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // ─── Soft-Delete Recycle Bin (30 days / 15 items) ────────
  /**
   * Soft-delete an artwork by stamping trashedAt, then enforce trash bounds.
   * Note: Cloud Sync wraps Gallery.remove externally; never call Cloud.deleteArtwork here.
   */
  async function remove(id) {
    if (!db) throw new Error('DB not initialized');

    await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        const rec = req.result;
        if (rec) {
          store.put({ ...rec, trashedAt: new Date().toISOString() });
        }
      };

      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });

    await pruneTrash();
    await refreshTrashUIIfMounted();
  }

  /**
   * Enforce 30-day age cap and 15-item count cap on trashed artworks.
   * Returns number of permanently deleted items.
   */
  function pruneTrash() {
    return new Promise((resolve, reject) => {
      if (!db) return resolve(0);

      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.getAll();
      let deletedCount = 0;

      req.onsuccess = () => {
        const all = Array.isArray(req.result) ? req.result : [];
        const trashed = all.filter((rec) => Boolean(rec && rec.trashedAt));
        if (trashed.length === 0) return;

        const cutoff = Date.now() - MAX_TRASH_DAYS * MS_PER_DAY;
        const toDelete = new Set();
        const surviving = [];

        for (let i = 0; i < trashed.length; i++) {
          const rec = trashed[i];
          const ts = parseTimestamp(rec.trashedAt);
          if (!Number.isFinite(ts) || ts < cutoff) {
            toDelete.add(rec.id);
          } else {
            surviving.push({ rec, ts });
          }
        }

        if (surviving.length > MAX_TRASH_ITEMS) {
          surviving.sort((a, b) => (a.ts - b.ts) || (a.rec.id - b.rec.id));
          const excess = surviving.length - MAX_TRASH_ITEMS;
          for (let i = 0; i < excess; i++) {
            toDelete.add(surviving[i].rec.id);
          }
        }

        toDelete.forEach((recId) => store.delete(recId));
        deletedCount = toDelete.size;
      };

      transaction.oncomplete = () => resolve(deletedCount);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * List all trashed artworks across all books, newest trashedAt first.
   */
  function listTrash() {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readonly');
      const request = transaction.objectStore(STORE_NAME).openCursor();
      const items = [];

      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const rec = cursor.value;
        if (rec && rec.trashedAt) {
          items.push({
            id: rec.id,
            name: rec.name,
            date: rec.date,
            trashedAt: rec.trashedAt,
            bookId: bookOf(rec),
            thumbnail: rec.thumbnail
          });
        }
        cursor.continue();
      };

      transaction.oncomplete = () => resolve(
        items.sort((a, b) => {
          const ta = parseTimestamp(a.trashedAt);
          const tb = parseTimestamp(b.trashedAt);
          const na = Number.isFinite(ta) ? ta : 0;
          const nb = Number.isFinite(tb) ? tb : 0;
          return (nb - na) || (b.id - a.id);
        })
      );
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
    });
  }

  /**
   * Restore a soft-deleted artwork back to its book.
   */
  async function restoreFromTrash(id) {
    if (!db) throw new Error('DB not initialized');

    const restored = await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.get(id);
      let result = null;

      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || !rec.trashedAt) return;
        const copy = { ...rec };
        delete copy.trashedAt;
        copy.bookId = bookOf(copy);
        store.put(copy);
        result = copy;
      };

      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });

    if (!restored) return null;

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
   * Permanently delete a single record from IndexedDB.
   */
  async function permanentlyDelete(id) {
    if (!db) throw new Error('DB not initialized');

    await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      transaction.objectStore(STORE_NAME).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });

    await refreshTrashUIIfMounted();
  }

  /**
   * Permanently delete all trashed records. Returns count deleted.
   */
  async function emptyTrash() {
    if (!db) throw new Error('DB not initialized');

    const count = await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.getAll();
      let deleted = 0;

      req.onsuccess = () => {
        const all = Array.isArray(req.result) ? req.result : [];
        all.forEach((rec) => {
          if (rec && rec.trashedAt) {
            store.delete(rec.id);
            deleted++;
          }
        });
      };

      transaction.oncomplete = () => resolve(deleted);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });

    await refreshTrashUIIfMounted();
    return count;
  }

  // ─── Per-Book Active Desk Autosave ───────────────────────
  /**
   * Autosave snapshot (per-book, best-effort crash recovery).
   * @param {object} record
   * @param {boolean} [inheritId]
   * @param {string} [bookId]
   */
  function putAutosave(record, inheritId, bookId) {
    const key = autosaveKeyFor(bookId);
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return reject(new Error('Autosave store not available'));
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readwrite');
      const store = transaction.objectStore(AUTOSAVE_STORE);
      if (inheritId) {
        const lookup = store.get(key);
        lookup.onsuccess = () => {
          const previous = lookup.result;
          const samePaper = previous && record.paperId && previous.paperId === record.paperId;
          store.put(samePaper ? { ...record, galleryId: previous.galleryId ?? record.galleryId } : record, key);
        };
      } else {
        store.put(record, key);
      }
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function getAutosave(bookId) {
    const key = autosaveKeyFor(bookId);
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return resolve(null);
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readonly');
      const request = transaction.objectStore(AUTOSAVE_STORE).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  function clearAutosave(bookId) {
    const key = autosaveKeyFor(bookId);
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return resolve();
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readwrite');
      transaction.objectStore(AUTOSAVE_STORE).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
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

    if (db && db.objectStoreNames.contains(BOOKS_STORE)) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction([BOOKS_STORE], 'readwrite');
        tx.objectStore(BOOKS_STORE).put(book);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted'));
        tx.onerror = () => reject(tx.error);
      });
    }

    booksCache = sortBooks([...booksCache, book]);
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

    if (db && db.objectStoreNames.contains(BOOKS_STORE)) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction([BOOKS_STORE], 'readwrite');
        tx.objectStore(BOOKS_STORE).put(next);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted'));
        tx.onerror = () => reject(tx.error);
      });
    }

    booksCache = sortBooks(booksCache.map((b, i) => (i === idx ? next : b)));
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
    if (db) {
      try {
        items = await listTrash();
      } catch (err) {
        console.warn('Failed to list recycle bin items:', err);
        items = [];
      }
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
  async function init() {
    injectFallbackCSS();
    try {
      await openDB();
      await pruneTrash().catch(() => {});
    } catch (err) {
      reconcileActiveBookId();
      console.warn('Gallery storage not available:', err);
    }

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
    save,
    listArtworks,
    getAll,
    getById,
    remove,
    renderGallery,
    putAutosave,
    getAutosave,
    clearAutosave,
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

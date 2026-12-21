/**
 * Gallery — Save, load, and browse artwork using IndexedDB
 */
window.Gallery = (function () {
  'use strict';

  const DB_NAME = 'MagicArtStudio';
  const DB_VERSION = 2;   // v2 adds the 'autosave' store (crash recovery)
  const STORE_NAME = 'artworks';
  const AUTOSAVE_STORE = 'autosave';
  const AUTOSAVE_KEY = 'current';
  let db = null;

  /**
   * Open / create the IndexedDB database.
   */
  function openDB() {
    return new Promise((resolve, reject) => {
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
      };

      request.onsuccess = (e) => {
        db = e.target.result;
        resolve(db);
      };

      request.onerror = (e) => {
        console.error('Gallery DB error:', e.target.error);
        reject(e.target.error);
      };
    });
  }

  /**
   * Save a new artwork.
   * @param {string} thumbnail - Data URL of the thumbnail image
   * @param {string} fullImage - Data URL of the full-size image
   * @param {string} name - Optional name for the artwork
   */
  function save(thumbnail, fullImage, name) {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const artwork = {
        thumbnail,
        fullImage,
        name: name || 'Untitled',
        date: new Date().toISOString()
      };

      const request = store.add(artwork);

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Get all saved artworks.
   */
  function getAll() {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Get a single artwork by ID.
   */
  function getById(id) {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Delete an artwork by ID.
   */
  function remove(id) {
    return new Promise((resolve, reject) => {
      if (!db) return reject(new Error('DB not initialized'));

      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(id);

      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Autosave snapshot (single record, best-effort crash recovery).
   * Record shape: { fullImage: dataURL, savedAt: ISO string }
   */
  function putAutosave(record) {
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return reject(new Error('Autosave store not available'));
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readwrite');
      const request = transaction.objectStore(AUTOSAVE_STORE).put(record, AUTOSAVE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function getAutosave() {
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return resolve(null);
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readonly');
      const request = transaction.objectStore(AUTOSAVE_STORE).get(AUTOSAVE_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  function clearAutosave() {
    return new Promise((resolve, reject) => {
      if (!db || !db.objectStoreNames.contains(AUTOSAVE_STORE)) {
        return resolve();
      }
      const transaction = db.transaction([AUTOSAVE_STORE], 'readwrite');
      const request = transaction.objectStore(AUTOSAVE_STORE).delete(AUTOSAVE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Render the gallery grid in the modal.
   * @param {HTMLElement} container - The gallery grid container
   * @param {function} onLoad - Callback when user selects a drawing to load
   * @param {function} [onDeleteRequest] - Optional (art, doDelete) hook so the
   *   app can confirm before deleting; doDelete removes + re-renders.
   */
  async function renderGallery(container, onLoad, onDeleteRequest) {
    try {
      const artworks = await getAll();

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

      // Show newest first
      artworks.reverse().forEach((art) => {
        const item = document.createElement('div');
        item.className = 'gallery-item';
        const dateStr = new Date(art.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const openButton = document.createElement('button');
        openButton.className = 'gallery-item__open';
        openButton.setAttribute('aria-label', 'Open ' + art.name);
        const preview = document.createElement('img');
        preview.src = art.thumbnail;
        preview.alt = art.name;
        openButton.appendChild(preview);
        openButton.addEventListener('click', () => { if (onLoad) onLoad(art); });
        const removeButton = document.createElement('button');
        removeButton.className = 'gallery-item__delete';
        removeButton.textContent = '✕';
        removeButton.setAttribute('aria-label', 'Delete ' + art.name);
        const label = document.createElement('div');
        label.className = 'gallery-item__label';
        label.textContent = dateStr;
        item.append(openButton, removeButton, label);

        // Delete button — defer to the app's confirm flow when provided
        const deleteBtn = item.querySelector('.gallery-item__delete');
        deleteBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const doDelete = async () => {
            await remove(art.id);
            renderGallery(container, onLoad, onDeleteRequest);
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

  // Initialize DB on load
  async function init() {
    try {
      await openDB();
    } catch (err) {
      console.warn('Gallery storage not available:', err);
    }
  }

  return {
    init,
    save,
    getAll,
    getById,
    remove,
    renderGallery,
    putAutosave,
    getAutosave,
    clearAutosave
  };
})();

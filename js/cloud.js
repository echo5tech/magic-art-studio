/**
 * Cloud — Optional, parent-controlled cloud backup for Magic Art Studio
 *
 * Kids-first zero-network default:
 *  - When disabled or unconfigured, makes ZERO network requests and loads ZERO external scripts.
 *  - Local IndexedDB Gallery remains the instant source of truth; cloud is an optional mirror.
 *  - Supports a pluggable adapter architecture (defaults to lazy Firebase v11 Modular CDN SDK).
 */
window.Cloud = (function () {
  'use strict';

  const ENABLED_KEY = 'magicart_cloud_enabled_v1';
  const CONFIG_KEY = 'magicart_cloud_config_v1';
  const MAP_KEY = 'magicart_cloud_map_v1';
  const QUEUE_KEY = 'magicart_cloud_queue_v1';

  const FIREBASE_CDN_BASE = 'https://www.gstatic.com/firebasejs/11.6.0/';
  const MAX_NAME_LENGTH = 120;
  const MAX_THUMBNAIL_LENGTH = 250000;
  const MAX_BLOB_BYTES = 5 * 1024 * 1024;
  const MAX_ATTEMPTS = 5;
  const RETRY_BASE_DELAY_MS = 2000;
  const PERMANENT_ERROR_CODES = new Set([
    'permission-denied',
    'firestore/permission-denied',
    'storage/unauthorized',
    'invalid-argument',
    'firestore/invalid-argument',
    'storage/invalid-argument',
    'payload-too-large',
    'unauthenticated',
    'firestore/unauthenticated',
    'storage/unauthenticated'
  ]);

  // ─── Internal state ──────────────────────────────────────
  let initialized = false;
  let listenersAttached = false;
  let adapterReady = false;
  let initPromise = null;
  let flushPromise = null;
  let currentUser = null;
  let currentState = 'disabled';
  let lastSyncAt = null;
  let lastError = null;
  let adapterType = 'firebase';

  let hookedGalleryRef = null;
  let rawGallerySave = null;
  let rawGalleryRemove = null;
  let rawGalleryRender = null;

  const knownCreatedAt = new Map();
  const pendingBackgroundOps = new Set();
  const memStorage = new Map();
  const memDirtyKeys = new Set();

  // ─── Safe storage & utility helpers ──────────────────────
  function safeGetItem(key) {
    if (memDirtyKeys.has(key)) {
      return memStorage.has(key) ? memStorage.get(key) : null;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(key);
      }
    } catch (err) {
      // Fall back to in-memory storage
    }
    return memStorage.has(key) ? memStorage.get(key) : null;
  }

  function safeSetItem(key, value) {
    const strVal = String(value);
    memStorage.set(key, strVal);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, strVal);
        memDirtyKeys.delete(key);
        return true;
      }
    } catch (err) {
      // Fall back to in-memory storage
    }
    memDirtyKeys.add(key);
    return true;
  }

  function safeRemoveItem(key) {
    memStorage.delete(key);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
        memDirtyKeys.delete(key);
        return true;
      }
    } catch (err) {
      // Fall back to in-memory storage
    }
    memDirtyKeys.add(key);
    return true;
  }

  function createCloudError(code, message) {
    const err = new Error(message);
    err.code = code;
    return err;
  }

  function getErrorCode(err) {
    if (!err || typeof err !== 'object') return null;
    if (typeof err.code === 'string' && err.code) {
      return err.code;
    }
    return null;
  }

  function isPermanentError(err) {
    const code = getErrorCode(err);
    if (!code) return false;
    return PERMANENT_ERROR_CODES.has(code.toLowerCase());
  }

  function validateUploadPayload(payload) {
    if (!payload || !payload.pngBlob || typeof payload.pngBlob.size !== 'number' || !(payload.pngBlob.size > 0)) {
      throw createCloudError('invalid-argument', 'Artwork image is empty or invalid');
    }
    if (!(payload.pngBlob.size < MAX_BLOB_BYTES)) {
      throw createCloudError('payload-too-large', 'Artwork image exceeds the 5 MB cloud upload limit');
    }
    if (payload.hasProject || payload.projectBlob) {
      if (!payload.projectBlob || typeof payload.projectBlob.size !== 'number' || !(payload.projectBlob.size > 0)) {
        throw createCloudError('invalid-argument', 'Artwork project data is empty or invalid');
      }
      if (!(payload.projectBlob.size < MAX_BLOB_BYTES)) {
        throw createCloudError('payload-too-large', 'Artwork project exceeds the 5 MB cloud upload limit');
      }
    }
  }

  function safeReadJson(key) {
    const raw = safeGetItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function safeWriteJson(key, value) {
    try {
      return safeSetItem(key, JSON.stringify(value));
    } catch (err) {
      return false;
    }
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function toIsoString(val) {
    if (!val) return nowIso();
    if (typeof val === 'string') {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? nowIso() : d.toISOString();
    }
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? nowIso() : val.toISOString();
    }
    if (typeof val.toDate === 'function') {
      try {
        const d = val.toDate();
        return Number.isNaN(d.getTime()) ? nowIso() : d.toISOString();
      } catch (err) {
        return nowIso();
      }
    }
    if (typeof val === 'number') {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? nowIso() : d.toISOString();
    }
    return nowIso();
  }

  function parseIsoDate(val) {
    const d = new Date(toIsoString(val));
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }

  function parseTimeMs(val) {
    if (!val) return 0;
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }

  function timestampToIso(val) {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val.toDate === 'function') {
      try {
        return val.toDate().toISOString();
      } catch (err) {
        return null;
      }
    }
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? null : val.toISOString();
    }
    if (typeof val.seconds === 'number') {
      return new Date(val.seconds * 1000).toISOString();
    }
    return null;
  }

  function sanitizeName(name) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    return (trimmed || 'Untitled').slice(0, MAX_NAME_LENGTH);
  }

  function sanitizeThumbnail(thumbnail) {
    if (typeof thumbnail !== 'string' || !thumbnail) return '';
    let byteLength;
    if (typeof TextEncoder !== 'undefined') {
      byteLength = new TextEncoder().encode(thumbnail).length;
    } else {
      try {
        byteLength = unescape(encodeURIComponent(thumbnail)).length;
      } catch (err) {
        byteLength = thumbnail.length;
      }
    }
    return byteLength <= MAX_THUMBNAIL_LENGTH ? thumbnail : '';
  }

  function sanitizeBookId(bookId) {
    if (typeof bookId !== 'string') return null;
    const trimmed = bookId.trim();
    if (!trimmed) return null;
    return trimmed.slice(0, 64);
  }

  function generateCloudId() {
    let rand = '';
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(8);
        crypto.getRandomValues(bytes);
        for (let i = 0; i < bytes.length; i++) {
          rand += bytes[i].toString(16).padStart(2, '0');
        }
      }
    } catch (err) {
      rand = '';
    }
    if (!rand) {
      rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
    }
    return 'art_' + Date.now().toString(36) + '_' + rand;
  }

  function dataUrlToBlob(dataUrl, fallbackMime) {
    const defaultMime = fallbackMime || 'image/png';
    if (typeof dataUrl !== 'string' || !dataUrl) {
      return new Blob([], { type: defaultMime });
    }
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      return new Blob([], { type: defaultMime });
    }
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:([^;,]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : defaultMime;
    const isBase64 = /;base64$/i.test(header);

    try {
      if (isBase64) {
        const binary = atob(body);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
      }
      const decoded = decodeURIComponent(body);
      return new Blob([decoded], { type: mime });
    } catch (err) {
      return new Blob([], { type: defaultMime });
    }
  }

  function bytesToDataUrl(bytes, mime) {
    const CHUNK = 0x2000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
      parts.push(String.fromCharCode.apply(null, slice));
    }
    return 'data:' + (mime || 'image/png') + ';base64,' + btoa(parts.join(''));
  }

  async function blobToDataUrl(blob, fallbackMime) {
    if (!blob) return '';
    if (typeof blob.arrayBuffer === 'function') {
      const buf = await blob.arrayBuffer();
      return bytesToDataUrl(new Uint8Array(buf), blob.type || fallbackMime || 'image/png');
    }
    return new Promise((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        reject(new Error('FileReader is not available'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
      reader.readAsDataURL(blob);
    });
  }

  async function blobToText(blob) {
    if (!blob) return '';
    if (typeof blob.text === 'function') {
      return blob.text();
    }
    if (typeof blob.arrayBuffer === 'function') {
      const buf = await blob.arrayBuffer();
      return new TextDecoder('utf-8').decode(new Uint8Array(buf));
    }
    return new Promise((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        reject(new Error('FileReader is not available'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('Failed to read text blob'));
      reader.readAsText(blob);
    });
  }

  function getWindowConfig() {
    if (typeof window !== 'undefined' && window.MAGIC_ART_FIREBASE_CONFIG && typeof window.MAGIC_ART_FIREBASE_CONFIG === 'object') {
      return window.MAGIC_ART_FIREBASE_CONFIG;
    }
    return null;
  }

  function readConfig() {
    const cfg = safeReadJson(CONFIG_KEY);
    return cfg && typeof cfg === 'object' ? cfg : null;
  }

  function hasValidFirebaseConfig(cfg) {
    return !!(cfg && typeof cfg === 'object' && typeof cfg.apiKey === 'string' && cfg.apiKey && typeof cfg.projectId === 'string' && cfg.projectId);
  }

  function trackBackgroundOp(promise) {
    if (!promise || typeof promise.finally !== 'function') return promise;
    pendingBackgroundOps.add(promise);
    promise.finally(() => {
      pendingBackgroundOps.delete(promise);
    });
    return promise;
  }

  async function waitForBackgroundOps() {
    while (pendingBackgroundOps.size > 0) {
      const snapshot = Array.from(pendingBackgroundOps);
      await Promise.allSettled(snapshot);
    }
  }

  // ─── Persistent mapping & queue helpers ──────────────────
  function readMap() {
    const raw = safeReadJson(MAP_KEY);
    const normalized = { byLocal: {}, byCloud: {} };
    if (!raw || typeof raw !== 'object') return normalized;

    if (raw.byLocal && typeof raw.byLocal === 'object') {
      Object.keys(raw.byLocal).forEach((k) => {
        const cid = raw.byLocal[k];
        if (typeof cid === 'string' && cid) {
          normalized.byLocal[String(k)] = cid;
        }
      });
    }

    if (raw.byCloud && typeof raw.byCloud === 'object') {
      Object.keys(raw.byCloud).forEach((cid) => {
        if (!cid) return;
        const entry = raw.byCloud[cid];
        if (entry && typeof entry === 'object') {
          const hasLid = entry.localId !== undefined && entry.localId !== null && !Number.isNaN(Number(entry.localId));
          normalized.byCloud[cid] = {
            localId: hasLid ? Number(entry.localId) : null,
            updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
            lastSyncedLocalDate: typeof entry.lastSyncedLocalDate === 'string' ? entry.lastSyncedLocalDate : null
          };
        } else if (typeof entry === 'number' || (typeof entry === 'string' && entry !== '' && !Number.isNaN(Number(entry)))) {
          normalized.byCloud[cid] = {
            localId: Number(entry),
            updatedAt: null,
            lastSyncedLocalDate: null
          };
        }
      });
    }

    // Reconcile any partial/legacy entries
    Object.keys(normalized.byLocal).forEach((localKey) => {
      const cid = normalized.byLocal[localKey];
      if (!normalized.byCloud[cid]) {
        const numId = Number(localKey);
        normalized.byCloud[cid] = {
          localId: Number.isNaN(numId) ? null : numId,
          updatedAt: null,
          lastSyncedLocalDate: null
        };
      }
    });

    Object.keys(normalized.byCloud).forEach((cid) => {
      const entry = normalized.byCloud[cid];
      if (entry && entry.localId !== null && !normalized.byLocal[String(entry.localId)]) {
        normalized.byLocal[String(entry.localId)] = cid;
      }
    });

    return normalized;
  }

  function writeMap(map) {
    safeWriteJson(MAP_KEY, map);
  }

  function getOrCreateCloudId(localId) {
    const map = readMap();
    const key = String(localId);
    if (map.byLocal[key]) {
      return map.byLocal[key];
    }
    const cloudId = generateCloudId();
    const numId = Number(localId);
    map.byLocal[key] = cloudId;
    map.byCloud[cloudId] = {
      localId: Number.isNaN(numId) ? null : numId,
      updatedAt: null,
      lastSyncedLocalDate: null
    };
    writeMap(map);
    return cloudId;
  }

  function setMapping(localId, cloudId, updatedAt, lastSyncedLocalDate) {
    if (!cloudId) return;
    const map = readMap();
    const hasLocal = localId !== undefined && localId !== null && !Number.isNaN(Number(localId));
    const numId = hasLocal ? Number(localId) : null;

    // Clean stale cloudId if this localId previously mapped elsewhere
    if (hasLocal) {
      const prevCloudId = map.byLocal[String(numId)];
      if (prevCloudId && prevCloudId !== cloudId) {
        delete map.byCloud[prevCloudId];
      }
      map.byLocal[String(numId)] = cloudId;
    }

    const prevEntry = map.byCloud[cloudId];
    if (prevEntry && prevEntry.localId !== null && hasLocal && prevEntry.localId !== numId) {
      delete map.byLocal[String(prevEntry.localId)];
    }

    map.byCloud[cloudId] = {
      localId: numId,
      updatedAt: typeof updatedAt === 'string' ? updatedAt : (prevEntry ? prevEntry.updatedAt : null),
      lastSyncedLocalDate: typeof lastSyncedLocalDate === 'string'
        ? lastSyncedLocalDate
        : (prevEntry && typeof prevEntry.lastSyncedLocalDate === 'string' ? prevEntry.lastSyncedLocalDate : null)
    };
    writeMap(map);
  }

  function removeMapping(localId, cloudId) {
    const map = readMap();
    let targetCloudId = cloudId || null;
    if (!targetCloudId && localId !== undefined && localId !== null) {
      targetCloudId = map.byLocal[String(localId)] || null;
    }
    if (localId !== undefined && localId !== null) {
      delete map.byLocal[String(localId)];
    }
    if (targetCloudId) {
      const entry = map.byCloud[targetCloudId];
      if (entry && entry.localId !== null) {
        delete map.byLocal[String(entry.localId)];
      }
      delete map.byCloud[targetCloudId];
    }
    writeMap(map);
  }

  function readQueue() {
    const raw = safeReadJson(QUEUE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter((item) => {
      return item && typeof item === 'object' &&
        (item.op === 'upsert' || item.op === 'delete') &&
        typeof item.cloudId === 'string' && item.cloudId.length > 0;
    }).map((item) => {
      const attempts = typeof item.attempts === 'number' && Number.isFinite(item.attempts) && item.attempts >= 0
        ? Math.floor(item.attempts)
        : 0;
      const nextRetryAt = typeof item.nextRetryAt === 'number' && Number.isFinite(item.nextRetryAt) && item.nextRetryAt >= 0
        ? item.nextRetryAt
        : 0;
      return {
        op: item.op,
        cloudId: item.cloudId,
        localId: item.localId !== undefined && item.localId !== null && !Number.isNaN(Number(item.localId))
          ? Number(item.localId)
          : null,
        queuedAt: typeof item.queuedAt === 'string' ? item.queuedAt : nowIso(),
        attempts: attempts,
        nextRetryAt: nextRetryAt
      };
    });
  }

  function writeQueue(queue) {
    safeWriteJson(QUEUE_KEY, queue);
  }

  function enqueueOp(op, cloudId, localId) {
    if (!cloudId || (op !== 'upsert' && op !== 'delete')) return;
    const queue = readQueue().filter((entry) => entry.cloudId !== cloudId);
    queue.push({
      op,
      cloudId: String(cloudId),
      localId: localId !== undefined && localId !== null && !Number.isNaN(Number(localId))
        ? Number(localId)
        : null,
      queuedAt: nowIso(),
      attempts: 0,
      nextRetryAt: 0
    });
    writeQueue(queue);
  }

  function updateQueuedOp(cloudId, expectedOp, expectedQueuedAt, patch) {
    if (!cloudId || !patch || typeof patch !== 'object') return false;
    const queue = readQueue();
    let updated = false;
    const next = queue.map((entry) => {
      if (entry.cloudId !== cloudId) return entry;
      if (expectedOp && entry.op !== expectedOp) return entry;
      if (expectedQueuedAt && entry.queuedAt !== expectedQueuedAt) return entry;
      updated = true;
      return {
        op: entry.op,
        cloudId: entry.cloudId,
        localId: entry.localId,
        queuedAt: entry.queuedAt,
        attempts: typeof patch.attempts === 'number' && Number.isFinite(patch.attempts) && patch.attempts >= 0
          ? Math.floor(patch.attempts)
          : entry.attempts,
        nextRetryAt: typeof patch.nextRetryAt === 'number' && Number.isFinite(patch.nextRetryAt) && patch.nextRetryAt >= 0
          ? patch.nextRetryAt
          : entry.nextRetryAt
      };
    });
    if (updated) {
      writeQueue(next);
    }
    return updated;
  }

  function dequeueMatchingOp(cloudId, expectedOp, expectedQueuedAt) {
    const queue = readQueue();
    const next = queue.filter((entry) => {
      if (entry.cloudId !== cloudId) return true;
      if (expectedOp && entry.op !== expectedOp) return true;
      if (expectedQueuedAt && entry.queuedAt !== expectedQueuedAt) return true;
      return false;
    });
    if (next.length !== queue.length) {
      writeQueue(next);
    }
  }

  // ─── Built-in Lazy Firebase v11 Modular CDN Adapter ──────
  function createFirebaseAdapter() {
    let mods = null;
    let app = null;
    let auth = null;
    let db = null;
    let storage = null;

    function formatUser(user) {
      if (!user) return null;
      return {
        uid: user.uid,
        isAnonymous: Boolean(user.isAnonymous),
        email: user.email || null,
        displayName: user.displayName || null
      };
    }

    function requireUid() {
      const user = auth && auth.currentUser;
      if (!user || !user.uid) {
        throw new Error('Not signed in to cloud backup');
      }
      return user.uid;
    }

    function isNotFoundStorageError(err) {
      if (!err) return false;
      const code = err.code || '';
      return code === 'storage/object-not-found' || code === 'storage/not-found';
    }

    return {
      async init(config) {
        if (!hasValidFirebaseConfig(config)) {
          throw new Error('Invalid Firebase configuration');
        }
        if (!mods) {
          const [appMod, authMod, fsMod, storageMod] = await Promise.all([
            import(FIREBASE_CDN_BASE + 'firebase-app.js'),
            import(FIREBASE_CDN_BASE + 'firebase-auth.js'),
            import(FIREBASE_CDN_BASE + 'firebase-firestore.js'),
            import(FIREBASE_CDN_BASE + 'firebase-storage.js')
          ]);
          mods = { app: appMod, auth: authMod, firestore: fsMod, storage: storageMod };
        }

        const existingApps = typeof mods.app.getApps === 'function' ? mods.app.getApps() : [];
        app = existingApps.length ? mods.app.getApp() : mods.app.initializeApp(config);
        auth = mods.auth.getAuth(app);

        if (typeof auth.authStateReady === 'function') {
          try {
            await auth.authStateReady();
          } catch (err) {
            // Proceed even if persistence check fails
          }
        }

        try {
          db = mods.firestore.initializeFirestore(app, {
            localCache: mods.firestore.persistentLocalCache({
              tabManager: mods.firestore.persistentMultipleTabManager()
            })
          });
        } catch (err) {
          db = mods.firestore.getFirestore(app);
        }

        storage = mods.storage.getStorage(app);
      },

      getUser() {
        return formatUser(auth && auth.currentUser);
      },

      async signInAnonymously() {
        if (!auth || !mods) throw new Error('Firebase adapter not initialized');
        if (auth.currentUser) {
          return formatUser(auth.currentUser);
        }
        const cred = await mods.auth.signInAnonymously(auth);
        return formatUser(cred && cred.user);
      },

      async linkGoogle() {
        if (!auth || !mods) throw new Error('Firebase adapter not initialized');
        if (!auth.currentUser) {
          throw new Error('No active user to link');
        }
        const provider = new mods.auth.GoogleAuthProvider();
        try {
          const cred = await mods.auth.linkWithPopup(auth.currentUser, provider);
          return formatUser(cred && cred.user);
        } catch (err) {
          if (err && err.code === 'auth/credential-already-in-use') {
            const existingCred = mods.auth.GoogleAuthProvider.credentialFromError
              ? mods.auth.GoogleAuthProvider.credentialFromError(err)
              : null;
            const signedIn = (existingCred && mods.auth.signInWithCredential)
              ? await mods.auth.signInWithCredential(auth, existingCred)
              : await mods.auth.signInWithPopup(auth, provider);
            return formatUser(signedIn && signedIn.user);
          }
          throw err;
        }
      },

      async uploadArtwork(payload) {
        const uid = requireUid();
        const cloudId = payload.cloudId;
        const pngPath = 'artworks/' + uid + '/' + cloudId + '.png';
        const hasProject = Boolean(payload.hasProject && payload.projectBlob);
        const projectPath = hasProject ? ('artworks/' + uid + '/' + cloudId + '.project.json') : null;

        const pngRef = mods.storage.ref(storage, pngPath);
        await mods.storage.uploadBytes(pngRef, payload.pngBlob, { contentType: 'image/png' });

        if (hasProject) {
          const projRef = mods.storage.ref(storage, projectPath);
          await mods.storage.uploadBytes(projRef, payload.projectBlob, { contentType: 'application/json' });
        }

        const createdDate = parseIsoDate(payload.createdAt);
        const updatedDate = parseIsoDate(payload.updatedAt);

        const docRef = mods.firestore.doc(db, 'users', uid, 'artworks', cloudId);
        const docData = {
          name: sanitizeName(payload.name),
          createdAt: mods.firestore.Timestamp.fromDate(createdDate),
          updatedAt: mods.firestore.Timestamp.fromDate(updatedDate),
          thumbnail: sanitizeThumbnail(payload.thumbnail),
          storagePath: pngPath,
          projectStoragePath: projectPath,
          hasProject: hasProject,
          version: 1,
          localId: payload.localId === undefined ? null : payload.localId,
          bookId: sanitizeBookId(payload && payload.bookId)
        };

        await mods.firestore.setDoc(docRef, docData, { merge: false });
        return {
          cloudId: cloudId,
          updatedAt: updatedDate.toISOString()
        };
      },

      async deleteArtwork(cloudId) {
        const uid = requireUid();
        const docRef = mods.firestore.doc(db, 'users', uid, 'artworks', cloudId);
        await mods.firestore.deleteDoc(docRef);

        const pngRef = mods.storage.ref(storage, 'artworks/' + uid + '/' + cloudId + '.png');
        try {
          await mods.storage.deleteObject(pngRef);
        } catch (err) {
          if (!isNotFoundStorageError(err)) throw err;
        }

        const projRef = mods.storage.ref(storage, 'artworks/' + uid + '/' + cloudId + '.project.json');
        try {
          await mods.storage.deleteObject(projRef);
        } catch (err) {
          if (!isNotFoundStorageError(err)) {
            console.warn('Cloud project delete warning:', err);
          }
        }
      },

      async listArtworks() {
        const uid = requireUid();
        const colRef = mods.firestore.collection(db, 'users', uid, 'artworks');
        const snap = await mods.firestore.getDocs(colRef);
        const items = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() || {};
          items.push({
            cloudId: docSnap.id,
            name: typeof data.name === 'string' && data.name ? data.name : 'Untitled',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
            thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
            storagePath: data.storagePath || ('artworks/' + uid + '/' + docSnap.id + '.png'),
            projectStoragePath: data.projectStoragePath || null,
            hasProject: Boolean(data.hasProject),
            version: typeof data.version === 'number' ? data.version : 1,
            localId: data.localId !== undefined ? data.localId : null,
            bookId: sanitizeBookId(data.bookId)
          });
        });
        return items;
      },

      async downloadArtwork(cloudId) {
        const uid = requireUid();
        const docRef = mods.firestore.doc(db, 'users', uid, 'artworks', cloudId);
        const snap = await mods.firestore.getDoc(docRef);
        if (!snap.exists()) {
          throw new Error('Cloud artwork not found: ' + cloudId);
        }
        const data = snap.data() || {};
        const storagePath = data.storagePath || ('artworks/' + uid + '/' + cloudId + '.png');
        const pngRef = mods.storage.ref(storage, storagePath);

        let fullImage = '';
        if (typeof mods.storage.getBytes === 'function') {
          const buf = await mods.storage.getBytes(pngRef);
          fullImage = bytesToDataUrl(new Uint8Array(buf), 'image/png');
        } else {
          const blob = await mods.storage.getBlob(pngRef);
          fullImage = await blobToDataUrl(blob, 'image/png');
        }

        let project = null;
        const projectStoragePath = data.projectStoragePath || null;
        if (data.hasProject && projectStoragePath) {
          const projRef = mods.storage.ref(storage, projectStoragePath);
          let rawJson = '';
          if (typeof mods.storage.getBytes === 'function') {
            const projBuf = await mods.storage.getBytes(projRef);
            rawJson = new TextDecoder('utf-8').decode(new Uint8Array(projBuf));
          } else {
            const projBlob = await mods.storage.getBlob(projRef);
            rawJson = await blobToText(projBlob);
          }
          if (rawJson) {
            project = JSON.parse(rawJson);
          }
        }

        return {
          cloudId: cloudId,
          name: typeof data.name === 'string' && data.name ? data.name : 'Untitled',
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
          thumbnail: typeof data.thumbnail === 'string' ? data.thumbnail : '',
          fullImage: fullImage,
          project: project,
          hasProject: Boolean(project),
          localId: data.localId !== undefined ? data.localId : null,
          bookId: sanitizeBookId(data.bookId),
          storagePath: storagePath,
          projectStoragePath: projectStoragePath,
          version: typeof data.version === 'number' ? data.version : 1
        };
      }
    };
  }

  const firebaseAdapter = createFirebaseAdapter();
  let activeAdapter = firebaseAdapter;

  // ─── Adapter & Online Management ─────────────────────────
  function isOnline() {
    if (activeAdapter && typeof activeAdapter.isOnline === 'function') {
      return Boolean(activeAdapter.isOnline());
    }
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  }

  function isEnabled() {
    return safeGetItem(ENABLED_KEY) === 'true';
  }

  function getActiveUser() {
    if (adapterReady && activeAdapter && typeof activeAdapter.getUser === 'function') {
      try {
        const u = activeAdapter.getUser();
        if (u) {
          currentUser = u;
          return u;
        }
      } catch (err) {
        // Fall back to cached user
      }
    }
    return currentUser;
  }

  async function ensureAdapterReady(explicitConfig) {
    if (!isOnline()) {
      throw new Error('Device is offline');
    }
    if (adapterReady) {
      const existing = activeAdapter.getUser ? activeAdapter.getUser() : currentUser;
      if (existing && existing.uid) {
        currentUser = existing;
        return currentUser;
      }
    }
    if (initPromise) {
      return initPromise;
    }

    initPromise = (async () => {
      const cfg = explicitConfig || readConfig() || getWindowConfig() || (adapterType === 'custom' ? {} : null);
      if (adapterType === 'firebase' && !hasValidFirebaseConfig(cfg)) {
        throw new Error('Firebase configuration is missing');
      }

      if (!adapterReady && typeof activeAdapter.init === 'function') {
        await activeAdapter.init(cfg);
        adapterReady = true;
      }

      let user = typeof activeAdapter.getUser === 'function' ? activeAdapter.getUser() : null;
      if (!user && typeof activeAdapter.signInAnonymously === 'function') {
        user = await activeAdapter.signInAnonymously();
      }
      currentUser = user || null;
      return currentUser;
    })();

    try {
      return await initPromise;
    } catch (err) {
      adapterReady = false;
      throw err;
    } finally {
      initPromise = null;
    }
  }

  function buildUploadPayload(record, cloudId, uid) {
    const now = nowIso();
    const updatedAt = toIsoString(record.date || record.updatedAt || now);
    const createdAt = toIsoString(record.createdAt || knownCreatedAt.get(cloudId) || record.date || now);
    const name = sanitizeName(record.name);
    const thumbnail = sanitizeThumbnail(record.thumbnail);
    const fullImage = typeof record.fullImage === 'string' ? record.fullImage : '';
    const pngBlob = dataUrlToBlob(fullImage, 'image/png');
    const storagePath = 'artworks/' + uid + '/' + cloudId + '.png';

    let hasProject = false;
    let project = null;
    let projectJson = null;
    let projectBlob = null;
    let projectStoragePath = null;

    if (record.project && typeof record.project === 'object') {
      project = record.project;
      projectJson = JSON.stringify(record.project);
      projectBlob = new Blob([projectJson], { type: 'application/json' });
      projectStoragePath = 'artworks/' + uid + '/' + cloudId + '.project.json';
      hasProject = true;
    } else if (typeof record.project === 'string' && record.project.length > 0) {
      project = null;
      projectJson = record.project;
      projectBlob = new Blob([projectJson], { type: 'application/json' });
      projectStoragePath = 'artworks/' + uid + '/' + cloudId + '.project.json';
      hasProject = true;
    }

    return {
      cloudId: cloudId,
      uid: uid,
      name: name,
      createdAt: createdAt,
      updatedAt: updatedAt,
      thumbnail: thumbnail,
      fullImage: fullImage,
      pngBlob: pngBlob,
      hasProject: hasProject,
      project: project,
      projectJson: projectJson,
      projectBlob: projectBlob,
      storagePath: storagePath,
      projectStoragePath: projectStoragePath,
      version: 1,
      localId: record.id !== undefined && record.id !== null ? Number(record.id) : null,
      bookId: sanitizeBookId(record && record.bookId)
    };
  }

  // ─── Non-Invasive Gallery Hook ───────────────────────────
  function hookGallery() {
    if (typeof window === 'undefined' || !window.Gallery) return;
    const gallery = window.Gallery;
    if (hookedGalleryRef === gallery && gallery.save && gallery.save.__cloudWrapped) {
      return;
    }

    rawGallerySave = (gallery.save && gallery.save.__cloudRaw) || gallery.save;
    rawGalleryRemove = (gallery.remove && gallery.remove.__cloudRaw) || gallery.remove;
    rawGalleryRender = (gallery.renderGallery && gallery.renderGallery.__cloudRaw) || gallery.renderGallery;

    if (typeof rawGallerySave === 'function') {
      const wrappedSave = async function (thumbnail, fullImage, name, options) {
        const savedId = await rawGallerySave.apply(window.Gallery, arguments);
        if (isEnabled()) {
          const fallbackRecord = {
            id: savedId,
            thumbnail: thumbnail,
            fullImage: fullImage,
            name: name || 'Untitled',
            date: nowIso()
          };
          if (options && options.project) {
            fallbackRecord.project = options.project;
          }
          const activeBookId = (options && typeof options.bookId === 'string' && options.bookId)
            ? options.bookId
            : (typeof window.Gallery.getActiveBookId === 'function' ? window.Gallery.getActiveBookId() : null);
          if (activeBookId) {
            fallbackRecord.bookId = activeBookId;
          }

          if (!isOnline()) {
            // Enqueue synchronously when offline so state/queue are immediately consistent
            const cid = getOrCreateCloudId(savedId);
            enqueueOp('upsert', cid, savedId);
            currentState = 'offline';
            renderUI();
          } else {
            // Allocate cloudId synchronously so a racing delete can find it.
            getOrCreateCloudId(savedId);
            const bg = (async () => {
              let record = null;
              let lookupFailed = false;
              if (typeof window.Gallery.getById === 'function') {
                try {
                  record = await window.Gallery.getById(savedId);
                } catch (err) {
                  lookupFailed = true;
                  record = null;
                }
                if (!lookupFailed && (!record || record.trashedAt)) return; // Deleted or trashed before background sync started.
              }
              await syncArtwork(record || fallbackRecord);
            })().catch((err) => {
              console.warn('Cloud background save sync failed:', err);
            });
            trackBackgroundOp(bg);
          }
        }
        return savedId;
      };
      wrappedSave.__cloudWrapped = true;
      wrappedSave.__cloudRaw = rawGallerySave;
      gallery.save = wrappedSave;
    }

    if (typeof rawGalleryRemove === 'function') {
      const wrappedRemove = async function (id) {
        const result = await rawGalleryRemove.apply(window.Gallery, arguments);
        if (isEnabled()) {
          if (!isOnline()) {
            queueDeleteSyncOffline(id);
          } else {
            const bg = deleteArtwork(id).catch((err) => {
              console.warn('Cloud background delete failed:', err);
            });
            trackBackgroundOp(bg);
          }
        }
        return result;
      };
      wrappedRemove.__cloudWrapped = true;
      wrappedRemove.__cloudRaw = rawGalleryRemove;
      gallery.remove = wrappedRemove;
    }

    if (typeof rawGalleryRender === 'function') {
      const wrappedRender = function (container, onLoad, onDeleteRequest) {
        const wrappedOnDeleteRequest = function (art, doDelete) {
          const wrappedDoDelete = async function () {
            const res = await doDelete();
            if (isEnabled() && art && art.id !== undefined && art.id !== null) {
              if (!isOnline()) {
                queueDeleteSyncOffline(art.id);
              } else {
                const bg = deleteArtwork(art.id).catch((err) => {
                  console.warn('Cloud background modal delete failed:', err);
                });
                trackBackgroundOp(bg);
              }
            }
            return res;
          };
          if (typeof onDeleteRequest === 'function') {
            return onDeleteRequest(art, wrappedDoDelete);
          }
          return wrappedDoDelete();
        };
        return rawGalleryRender.call(window.Gallery, container, onLoad, wrappedOnDeleteRequest);
      };
      wrappedRender.__cloudWrapped = true;
      wrappedRender.__cloudRaw = rawGalleryRender;
      gallery.renderGallery = wrappedRender;
    }

    hookedGalleryRef = gallery;
  }

  function findCloudIdForLocal(localId) {
    const map = readMap();
    if (localId !== undefined && localId !== null) {
      const fromMap = map.byLocal[String(localId)];
      if (fromMap) return fromMap;
      if (typeof localId === 'string' && map.byCloud[localId]) {
        return localId;
      }
      const numId = Number(localId);
      if (!Number.isNaN(numId)) {
        const queued = readQueue().find((q) => q.localId === numId);
        if (queued) return queued.cloudId;
      }
    }
    return null;
  }

  function queueDeleteSyncOffline(localId) {
    const cloudId = findCloudIdForLocal(localId);
    if (!cloudId) return { deleted: false, queued: false, skipped: true };
    const numId = localId !== undefined && localId !== null && !Number.isNaN(Number(localId))
      ? Number(localId)
      : null;
    enqueueOp('delete', cloudId, numId);
    removeMapping(numId, cloudId);
    knownCreatedAt.delete(cloudId);
    currentState = 'offline';
    renderUI();
    return { deleted: false, queued: true, cloudId: cloudId, localId: numId };
  }

  // ─── Core Sync Methods ───────────────────────────────────
  async function syncArtwork(localIdOrRecord) {
    if (!isEnabled()) {
      return { synced: false, queued: false, skipped: true };
    }

    let record = null;
    let localId = null;

    if (localIdOrRecord && typeof localIdOrRecord === 'object') {
      record = localIdOrRecord;
      if (record.id !== undefined && record.id !== null && !Number.isNaN(Number(record.id))) {
        localId = Number(record.id);
      }
    } else if (localIdOrRecord !== undefined && localIdOrRecord !== null) {
      const parsed = Number(localIdOrRecord);
      if (!Number.isNaN(parsed)) {
        localId = parsed;
      }
    }

    if (localId === null && !record) {
      return { synced: false, queued: false, skipped: true };
    }

    if (record && record.trashedAt) {
      return { synced: false, queued: false, skipped: true };
    }

    const cloudId = localId !== null
      ? getOrCreateCloudId(localId)
      : ((record && record.cloudId) || generateCloudId());

    if (!isOnline()) {
      enqueueOp('upsert', cloudId, localId);
      currentState = 'offline';
      renderUI();
      return { synced: false, queued: true, cloudId: cloudId, localId: localId };
    }

    if (!record && localId !== null) {
      if (typeof window !== 'undefined' && window.Gallery && typeof window.Gallery.getById === 'function') {
        record = await window.Gallery.getById(localId);
      }
      if (!record || record.trashedAt) {
        return { synced: false, queued: false, skipped: true };
      }
    }

    currentState = 'syncing';
    lastError = null;
    renderUI();

    try {
      const user = await ensureAdapterReady();
      const uid = (user && user.uid) || 'anonymous';
      const payload = buildUploadPayload(record, cloudId, uid);
      validateUploadPayload(payload);
      const result = await activeAdapter.uploadArtwork(payload);
      const finalCloudId = (result && result.cloudId) || cloudId;
      const updatedAt = (result && result.updatedAt) || payload.updatedAt;
      const lastSyncedLocalDate = typeof record.date === 'string' ? record.date : updatedAt;

      setMapping(localId, finalCloudId, updatedAt, lastSyncedLocalDate);
      knownCreatedAt.set(finalCloudId, payload.createdAt);
      dequeueMatchingOp(cloudId, 'upsert');
      if (finalCloudId !== cloudId) {
        dequeueMatchingOp(finalCloudId, 'upsert');
      }

      lastSyncAt = nowIso();
      currentState = readQueue().length > 0 ? 'idle' : 'synced';
      renderUI();
      return {
        synced: true,
        queued: false,
        cloudId: finalCloudId,
        localId: localId,
        updatedAt: updatedAt
      };
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      if (isPermanentError(err)) {
        dequeueMatchingOp(cloudId);
        currentState = 'error';
        renderUI();
        return {
          synced: false,
          queued: false,
          permanent: true,
          cloudId: cloudId,
          localId: localId,
          error: lastError,
          code: getErrorCode(err)
        };
      }
      enqueueOp('upsert', cloudId, localId);
      currentState = isOnline() ? 'error' : 'offline';
      renderUI();
      return {
        synced: false,
        queued: true,
        cloudId: cloudId,
        localId: localId,
        error: lastError
      };
    }
  }

  async function deleteArtwork(localId) {
    if (!isEnabled()) {
      return { deleted: false, queued: false, skipped: true };
    }

    const cloudId = findCloudIdForLocal(localId);
    if (!cloudId) {
      return { deleted: false, queued: false, skipped: true };
    }

    const numId = localId !== undefined && localId !== null && !Number.isNaN(Number(localId))
      ? Number(localId)
      : null;

    if (!isOnline()) {
      return queueDeleteSyncOffline(localId);
    }

    currentState = 'syncing';
    lastError = null;
    renderUI();

    try {
      await ensureAdapterReady();
      await activeAdapter.deleteArtwork(cloudId);
      removeMapping(numId, cloudId);
      knownCreatedAt.delete(cloudId);
      dequeueMatchingOp(cloudId);

      lastSyncAt = nowIso();
      currentState = readQueue().length > 0 ? 'idle' : 'synced';
      renderUI();
      return { deleted: true, queued: false, cloudId: cloudId, localId: numId };
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      if (isPermanentError(err)) {
        dequeueMatchingOp(cloudId);
        currentState = 'error';
        renderUI();
        return {
          deleted: false,
          queued: false,
          permanent: true,
          cloudId: cloudId,
          localId: numId,
          error: lastError,
          code: getErrorCode(err)
        };
      }
      enqueueOp('delete', cloudId, numId);
      removeMapping(numId, cloudId);
      knownCreatedAt.delete(cloudId);
      currentState = isOnline() ? 'error' : 'offline';
      renderUI();
      return { deleted: false, queued: true, cloudId: cloudId, localId: numId, error: lastError };
    }
  }

  async function flushQueue(options) {
    if (flushPromise) {
      return flushPromise;
    }

    const force = Boolean(options && options.force);

    flushPromise = (async () => {
      await waitForBackgroundOps();

      const initialQueue = readQueue();
      if (!isEnabled()) {
        return { flushed: 0, failed: 0, quarantined: 0, deferred: 0, remaining: initialQueue.length };
      }

      if (initialQueue.length === 0) {
        if (isOnline() && currentState === 'offline') {
          currentState = 'idle';
        }
        renderUI();
        return { flushed: 0, failed: 0, quarantined: 0, deferred: 0, remaining: 0 };
      }

      if (!isOnline()) {
        currentState = 'offline';
        renderUI();
        return { flushed: 0, failed: 0, quarantined: 0, deferred: 0, remaining: initialQueue.length };
      }

      const now = Date.now();
      let quarantined = 0;
      const dueItems = [];
      for (let i = 0; i < initialQueue.length; i++) {
        const item = initialQueue[i];
        if ((item.attempts || 0) >= MAX_ATTEMPTS) {
          dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
          quarantined++;
          continue;
        }
        if (force || !item.nextRetryAt || item.nextRetryAt <= now) {
          dueItems.push(item);
        }
      }

      if (dueItems.length === 0) {
        const remainingAfterCheck = readQueue().length;
        renderUI();
        return {
          flushed: 0,
          failed: 0,
          quarantined: quarantined,
          deferred: remainingAfterCheck,
          remaining: remainingAfterCheck
        };
      }

      currentState = 'syncing';
      lastError = null;
      renderUI();

      let user = null;
      try {
        user = await ensureAdapterReady();
      } catch (err) {
        lastError = err && err.message ? err.message : String(err);
        currentState = isOnline() ? 'error' : 'offline';
        renderUI();
        const remainingNow = readQueue().length;
        return {
          flushed: 0,
          failed: dueItems.length,
          quarantined: quarantined,
          deferred: Math.max(0, remainingNow - dueItems.length),
          remaining: remainingNow
        };
      }

      const uid = (user && user.uid) || 'anonymous';
      let flushed = 0;
      let failed = 0;

      for (let i = 0; i < dueItems.length; i++) {
        const item = dueItems[i];
        try {
          if (item.op === 'upsert') {
            let record = null;
            if (item.localId !== null && typeof window !== 'undefined' && window.Gallery && typeof window.Gallery.getById === 'function') {
              record = await window.Gallery.getById(item.localId);
            }
            if (!record || record.trashedAt) {
              // Local item no longer exists or is trashed — drop stale upsert
              dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
              continue;
            }
            const payload = buildUploadPayload(record, item.cloudId, uid);
            validateUploadPayload(payload);
            const res = await activeAdapter.uploadArtwork(payload);
            const finalCloudId = (res && res.cloudId) || item.cloudId;
            const updatedAt = (res && res.updatedAt) || payload.updatedAt;
            const lastSyncedLocalDate = typeof record.date === 'string' ? record.date : updatedAt;
            setMapping(item.localId, finalCloudId, updatedAt, lastSyncedLocalDate);
            knownCreatedAt.set(finalCloudId, payload.createdAt);
            dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
            flushed++;
          } else if (item.op === 'delete') {
            await activeAdapter.deleteArtwork(item.cloudId);
            removeMapping(item.localId, item.cloudId);
            knownCreatedAt.delete(item.cloudId);
            dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
            flushed++;
          }
        } catch (err) {
          failed++;
          lastError = err && err.message ? err.message : String(err);
          if (isPermanentError(err)) {
            dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
            quarantined++;
          } else {
            const nextAttempts = (item.attempts || 0) + 1;
            if (nextAttempts >= MAX_ATTEMPTS) {
              dequeueMatchingOp(item.cloudId, item.op, item.queuedAt);
              quarantined++;
            } else {
              const nextRetryAt = Date.now() + RETRY_BASE_DELAY_MS * Math.pow(2, nextAttempts - 1);
              updateQueuedOp(item.cloudId, item.op, item.queuedAt, {
                attempts: nextAttempts,
                nextRetryAt: nextRetryAt
              });
            }
          }
        }
      }

      const afterQueue = readQueue();
      const remaining = afterQueue.length;
      const afterNow = Date.now();
      const deferred = afterQueue.filter((entry) => entry.nextRetryAt && entry.nextRetryAt > afterNow).length;
      if (flushed > 0) {
        lastSyncAt = nowIso();
      }
      if (failed > 0) {
        currentState = isOnline() ? 'error' : 'offline';
      } else if (remaining === 0) {
        currentState = 'synced';
      } else {
        currentState = 'idle';
      }

      renderUI();
      return {
        flushed: flushed,
        failed: failed,
        quarantined: quarantined,
        deferred: deferred,
        remaining: remaining
      };
    })();

    try {
      return await flushPromise;
    } finally {
      flushPromise = null;
    }
  }

  async function pullToLocalGallery() {
    if (!isEnabled()) {
      return { pulled: 0, updated: 0, skipped: 0, localIds: [] };
    }
    if (!isOnline()) {
      currentState = 'offline';
      renderUI();
      return { pulled: 0, updated: 0, skipped: 0, localIds: [] };
    }

    hookGallery();

    if (typeof window === 'undefined' || !window.Gallery) {
      return { pulled: 0, updated: 0, skipped: 0, localIds: [] };
    }

    const saveLocalRaw = rawGallerySave || window.Gallery.save;
    if (typeof saveLocalRaw !== 'function') {
      return { pulled: 0, updated: 0, skipped: 0, localIds: [] };
    }

    currentState = 'syncing';
    lastError = null;
    renderUI();

    try {
      await ensureAdapterReady();
      const remoteList = (await activeAdapter.listArtworks()) || [];
      const map = readMap();
      const queue = readQueue();
      const pendingDeletes = new Set(
        queue.filter((q) => q.op === 'delete').map((q) => q.cloudId)
      );
      const pendingUpserts = new Set(
        queue.filter((q) => q.op === 'upsert').map((q) => q.cloudId)
      );

      let pulled = 0;
      let updated = 0;
      let skipped = 0;
      const localIds = [];

      for (let i = 0; i < remoteList.length; i++) {
        const meta = remoteList[i];
        const cloudId = meta && (meta.cloudId || meta.id);
        if (!cloudId) continue;

        if (pendingDeletes.has(cloudId) || pendingUpserts.has(cloudId)) {
          skipped++;
          continue;
        }

        const existingEntry = map.byCloud[cloudId] || null;
        let existingLocalRecord = null;
        if (existingEntry && existingEntry.localId !== null && typeof window.Gallery.getById === 'function') {
          try {
            existingLocalRecord = await window.Gallery.getById(existingEntry.localId);
          } catch (err) {
            existingLocalRecord = null;
          }
        }

        if (existingLocalRecord) {
          const remoteMs = parseTimeMs(meta.updatedAt);
          const localMs = parseTimeMs(existingEntry.updatedAt || existingLocalRecord.date);
          if ((remoteMs > 0 && localMs >= remoteMs) || (meta.updatedAt && meta.updatedAt === existingEntry.updatedAt)) {
            skipped++;
            localIds.push(existingLocalRecord.id);
            continue;
          }
        }

        const remote = await activeAdapter.downloadArtwork(cloudId);
        if (!remote) {
          skipped++;
          continue;
        }

        const thumb = remote.thumbnail || remote.fullImage || '';
        const fullImg = remote.fullImage || remote.thumbnail || '';
        const name = sanitizeName(remote.name || meta.name);
        const saveOpts = {};
        if (existingLocalRecord) {
          saveOpts.id = existingLocalRecord.id;
        }
        if (remote.project && typeof remote.project === 'object') {
          saveOpts.project = remote.project;
        }
        const remoteBookId = sanitizeBookId(remote.bookId || meta.bookId);
        if (remoteBookId) {
          saveOpts.bookId = remoteBookId;
        }

        // Write via unwrapped Gallery.save so pulling NEVER triggers a re-upload loop
        const savedId = await saveLocalRaw.call(window.Gallery, thumb, fullImg, name, saveOpts);
        let savedRec = null;
        if (typeof window.Gallery.getById === 'function') {
          try {
            savedRec = await window.Gallery.getById(savedId);
          } catch (err) {
            savedRec = null;
          }
        }
        const savedLocalDate = savedRec && typeof savedRec.date === 'string' ? savedRec.date : nowIso();
        const remoteUpdatedAt = remote.updatedAt || meta.updatedAt || nowIso();
        setMapping(savedId, cloudId, remoteUpdatedAt, savedLocalDate);
        if (remote.createdAt || meta.createdAt) {
          knownCreatedAt.set(cloudId, remote.createdAt || meta.createdAt);
        }

        if (existingLocalRecord) {
          updated++;
        } else {
          pulled++;
        }
        localIds.push(savedId);
      }

      lastSyncAt = nowIso();
      currentState = readQueue().length > 0 ? 'idle' : 'synced';
      renderUI();
      return { pulled: pulled, updated: updated, skipped: skipped, localIds: localIds };
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      currentState = isOnline() ? 'error' : 'offline';
      renderUI();
      throw err;
    }
  }

  async function linkParentGoogleAccount() {
    if (!isEnabled()) {
      throw new Error('Cloud backup must be enabled before linking an account');
    }
    if (!isOnline()) {
      throw new Error('Connect to the internet to link a Google account');
    }

    await ensureAdapterReady();
    if (typeof activeAdapter.linkGoogle !== 'function') {
      throw new Error('Google account linking is not supported by the active adapter');
    }

    lastError = null;
    try {
      const linkedUser = await activeAdapter.linkGoogle();
      currentUser = linkedUser || getActiveUser();
      renderUI();
      return currentUser;
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      renderUI();
      throw err;
    }
  }

  // ─── Lifecycle & Status API ──────────────────────────────
  function getStatus() {
    const enabled = isEnabled();
    const online = isOnline();
    const user = enabled ? getActiveUser() : null;
    const pendingCount = readQueue().length;
    const hasConfig = Boolean(readConfig() || getWindowConfig());

    let state = currentState;
    if (!enabled) {
      state = 'disabled';
    } else if (!online && state !== 'syncing') {
      state = 'offline';
    } else if (state === 'disabled') {
      state = 'idle';
    }

    const uid = user && user.uid ? user.uid : null;
    const isAnonymous = user ? Boolean(user.isAnonymous) : false;
    const linkedAccount = user && !user.isAnonymous
      ? (user.email || user.displayName || 'Google Account')
      : null;

    return {
      enabled: enabled,
      state: state,
      online: online,
      uid: uid,
      isAnonymous: isAnonymous,
      linkedAccount: linkedAccount,
      pendingCount: pendingCount,
      lastSyncAt: lastSyncAt,
      lastError: lastError,
      hasConfig: hasConfig,
      adapterType: adapterType
    };
  }

  function setAdapter(adapter) {
    if (adapter === null || adapter === undefined) {
      activeAdapter = firebaseAdapter;
      adapterType = 'firebase';
    } else {
      activeAdapter = adapter;
      adapterType = 'custom';
    }
    adapterReady = false;
    initPromise = null;
    currentUser = null;
    renderUI();
  }

  async function enable(config) {
    const prevCfg = readConfig();
    const cfg = config || prevCfg || getWindowConfig();
    if (adapterType === 'firebase' && !hasValidFirebaseConfig(cfg)) {
      lastError = 'Valid Firebase config is required to enable cloud backup';
      renderUI();
      throw new Error(lastError);
    }

    if (cfg && typeof cfg === 'object') {
      const prevJson = prevCfg ? JSON.stringify(prevCfg) : null;
      const nextJson = JSON.stringify(cfg);
      if (prevJson && prevJson !== nextJson) {
        adapterReady = false;
        currentUser = null;
      }
      safeWriteJson(CONFIG_KEY, cfg);
    }
    safeSetItem(ENABLED_KEY, 'true');
    lastError = null;

    hookGallery();
    injectGrownupsUI();

    if (!isOnline()) {
      currentState = 'offline';
      renderUI();
      return getStatus();
    }

    currentState = 'syncing';
    renderUI();

    try {
      await ensureAdapterReady(cfg);
      currentState = 'idle';
      if (readQueue().length > 0) {
        await flushQueue();
      } else {
        renderUI();
      }
      return getStatus();
    } catch (err) {
      lastError = err && err.message ? err.message : String(err);
      currentState = 'error';
      renderUI();
      throw err;
    }
  }

  function disable(options) {
    const opts = options || {};
    safeRemoveItem(ENABLED_KEY);
    if (opts.clearQueue) {
      safeRemoveItem(QUEUE_KEY);
    }
    if (opts.clearConfig) {
      safeRemoveItem(CONFIG_KEY);
      adapterReady = false;
      currentUser = null;
    }
    if (opts.clearMap) {
      safeRemoveItem(MAP_KEY);
      knownCreatedAt.clear();
    }
    currentState = 'disabled';
    lastError = null;
    renderUI();
    return getStatus();
  }

  function attachNetworkListeners() {
    if (listenersAttached || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    listenersAttached = true;

    window.addEventListener('online', () => {
      if (!isEnabled()) return;
      if (currentState === 'offline') {
        currentState = 'idle';
      }
      renderUI();
      const cfg = readConfig() || getWindowConfig();
      if (adapterType === 'custom' || hasValidFirebaseConfig(cfg)) {
        const bg = ensureAdapterReady(cfg)
          .then(() => flushQueue())
          .catch((err) => {
            lastError = err && err.message ? err.message : String(err);
            currentState = 'error';
            renderUI();
          });
        trackBackgroundOp(bg);
      }
    });

    window.addEventListener('offline', () => {
      if (!isEnabled()) return;
      currentState = 'offline';
      renderUI();
    });
  }

  function init() {
    hookGallery();
    injectGrownupsUI();
    attachNetworkListeners();

    if (!initialized) {
      initialized = true;
      if (isEnabled()) {
        const cfg = readConfig() || getWindowConfig();
        if (!isOnline()) {
          currentState = 'offline';
        } else if (adapterType === 'custom' || hasValidFirebaseConfig(cfg)) {
          currentState = 'idle';
          const bg = ensureAdapterReady(cfg)
            .then(() => {
              if (readQueue().length > 0) {
                return flushQueue();
              }
              renderUI();
              return null;
            })
            .catch((err) => {
              lastError = err && err.message ? err.message : String(err);
              currentState = isOnline() ? 'error' : 'offline';
              renderUI();
            });
          trackBackgroundOp(bg);
        } else {
          currentState = 'idle';
        }
      } else {
        currentState = 'disabled';
      }
    }

    renderUI();
    return getStatus();
  }

  // ─── Grown-ups' Corner UI Injection ──────────────────────
  async function syncAllLocalAndFlush() {
    await flushQueue({ force: true });
    if (typeof window !== 'undefined' && window.Gallery && typeof window.Gallery.getAll === 'function') {
      const artworks = (await window.Gallery.getAll({ allBooks: true })) || [];
      const map = readMap();
      for (let i = 0; i < artworks.length; i++) {
        const art = artworks[i];
        if (!art || art.id === undefined || art.id === null || art.trashedAt) continue;
        const cid = map.byLocal[String(art.id)];
        const mapped = cid ? map.byCloud[cid] : null;
        let shouldUpload = false;
        if (!cid) {
          shouldUpload = true;
        } else if (mapped && mapped.lastSyncedLocalDate) {
          shouldUpload = Boolean(
            art.date &&
            art.date !== mapped.lastSyncedLocalDate &&
            parseTimeMs(art.date) > parseTimeMs(mapped.lastSyncedLocalDate)
          );
        } else {
          const artMs = parseTimeMs(art.date);
          const syncedMs = mapped ? parseTimeMs(mapped.updatedAt) : 0;
          shouldUpload = artMs > 0 && artMs > syncedMs;
        }
        if (shouldUpload) {
          await syncArtwork(art);
        }
      }
    }
  }

  function showUserToast(message) {
    if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
      window.showToast(message, 2500);
    }
  }

  function formatStatusText(status) {
    if (!status.enabled) {
      return 'Local only (Off)';
    }
    const parts = [];
    if (!status.online || status.state === 'offline') {
      parts.push('Offline — changes queued');
    } else if (status.state === 'syncing') {
      parts.push('Syncing…');
    } else if (status.state === 'error') {
      parts.push('Sync paused' + (status.lastError ? ': ' + status.lastError : ''));
    } else if (status.state === 'synced') {
      parts.push('Backed up');
    } else {
      parts.push('Cloud backup on');
    }

    if (status.linkedAccount) {
      parts.push('Linked: ' + status.linkedAccount);
    } else if (status.uid && status.isAnonymous) {
      parts.push('Anonymous device backup');
    }

    if (status.pendingCount > 0) {
      parts.push(status.pendingCount + ' pending');
    }

    return parts.join(' · ');
  }

  function injectGrownupsUI() {
    if (typeof document === 'undefined') return null;
    const existing = document.getElementById('grownupsCloudSection');
    if (existing) return existing;

    const modalBody = document.querySelector('#grownupsModal .modal__body.grownups');
    if (!modalBody) return null;

    const section = document.createElement('section');
    section.className = 'grownups-section';
    section.id = 'grownupsCloudSection';

    const heading = document.createElement('h3');
    heading.textContent = 'Cloud Backup (Optional)';

    const desc = document.createElement('p');
    desc.textContent =
      'Cloud backup is optional and controlled by grown-ups. By default, artwork stays privately on this device with zero cloud activity. When turned on, backup uses an anonymous device ID until a grown-up chooses to link a Google account.';

    const statusText = document.createElement('p');
    statusText.id = 'cloudStatusText';
    statusText.setAttribute('aria-live', 'polite');

    const actions = document.createElement('div');
    actions.id = 'cloudActions';

    const enableBtn = document.createElement('button');
    enableBtn.className = 'grownups-btn';
    enableBtn.id = 'cloudEnableBtn';
    enableBtn.type = 'button';
    enableBtn.setAttribute('aria-label', 'Turn on cloud backup');
    enableBtn.textContent = '☁️ Turn on cloud backup';

    const syncNowBtn = document.createElement('button');
    syncNowBtn.className = 'grownups-btn';
    syncNowBtn.id = 'cloudSyncNowBtn';
    syncNowBtn.type = 'button';
    syncNowBtn.setAttribute('aria-label', 'Sync artwork to cloud now');
    syncNowBtn.textContent = '☁️ Sync Now';

    const pullBtn = document.createElement('button');
    pullBtn.className = 'grownups-btn';
    pullBtn.id = 'cloudPullBtn';
    pullBtn.type = 'button';
    pullBtn.setAttribute('aria-label', 'Pull artwork from cloud to this device');
    pullBtn.textContent = '⬇️ Pull from Cloud';

    const linkGoogleBtn = document.createElement('button');
    linkGoogleBtn.className = 'grownups-btn';
    linkGoogleBtn.id = 'cloudLinkGoogleBtn';
    linkGoogleBtn.type = 'button';
    linkGoogleBtn.setAttribute('aria-label', 'Link a parent Google account');
    linkGoogleBtn.textContent = '🔗 Link Google Account';

    const disableBtn = document.createElement('button');
    disableBtn.className = 'grownups-btn';
    disableBtn.id = 'cloudDisableBtn';
    disableBtn.type = 'button';
    disableBtn.setAttribute('aria-label', 'Disconnect cloud backup and keep drawings local only');
    disableBtn.textContent = '🔌 Disconnect Cloud Backup';

    enableBtn.addEventListener('click', async () => {
      enableBtn.disabled = true;
      try {
        await enable();
        showUserToast('☁️ Cloud backup turned on');
      } catch (err) {
        showUserToast('😕 Could not enable cloud backup');
      } finally {
        enableBtn.disabled = false;
        renderUI();
      }
    });

    syncNowBtn.addEventListener('click', async () => {
      syncNowBtn.disabled = true;
      try {
        await syncAllLocalAndFlush();
        showUserToast('☁️ Cloud backup up to date');
      } catch (err) {
        showUserToast('😕 Could not sync right now');
      } finally {
        syncNowBtn.disabled = false;
        renderUI();
      }
    });

    pullBtn.addEventListener('click', async () => {
      pullBtn.disabled = true;
      try {
        const res = await pullToLocalGallery();
        const total = res.pulled + res.updated;
        showUserToast(total > 0 ? ('⬇️ Restored ' + total + ' drawing' + (total === 1 ? '' : 's')) : '☁️ Gallery is already up to date');
      } catch (err) {
        showUserToast('😕 Could not pull from cloud right now');
      } finally {
        pullBtn.disabled = false;
        renderUI();
      }
    });

    linkGoogleBtn.addEventListener('click', async () => {
      linkGoogleBtn.disabled = true;
      try {
        await linkParentGoogleAccount();
        showUserToast('🔗 Parent Google account linked');
      } catch (err) {
        showUserToast('😕 Could not link Google account');
      } finally {
        linkGoogleBtn.disabled = false;
        renderUI();
      }
    });

    disableBtn.addEventListener('click', () => {
      disable();
      showUserToast('📱 Switched back to local-only gallery');
    });

    actions.append(enableBtn, syncNowBtn, pullBtn, linkGoogleBtn, disableBtn);
    section.append(heading, desc, statusText, actions);

    // Insert before the last "Questions?" section if present, else append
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

    return section;
  }

  function renderUI() {
    if (typeof document === 'undefined') return;
    const section = document.getElementById('grownupsCloudSection');
    if (!section) return;

    const status = getStatus();
    const statusEl = document.getElementById('cloudStatusText');
    const enableBtn = document.getElementById('cloudEnableBtn');
    const syncNowBtn = document.getElementById('cloudSyncNowBtn');
    const pullBtn = document.getElementById('cloudPullBtn');
    const linkGoogleBtn = document.getElementById('cloudLinkGoogleBtn');
    const disableBtn = document.getElementById('cloudDisableBtn');

    if (statusEl) {
      statusEl.textContent = formatStatusText(status);
    }

    if (enableBtn) {
      const canEnable = !status.enabled && (status.hasConfig || status.adapterType === 'custom');
      enableBtn.hidden = !canEnable;
    }

    if (syncNowBtn) {
      syncNowBtn.hidden = !status.enabled;
    }
    if (pullBtn) {
      pullBtn.hidden = !status.enabled;
    }
    if (linkGoogleBtn) {
      linkGoogleBtn.hidden = !(status.enabled && status.isAnonymous);
    }
    if (disableBtn) {
      disableBtn.hidden = !status.enabled;
    }
  }

  // ─── Safe auto-init ──────────────────────────────────────
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        try {
          init();
        } catch (err) {
          console.warn('Cloud init skipped:', err);
        }
      });
    } else {
      try {
        init();
      } catch (err) {
        console.warn('Cloud init skipped:', err);
      }
    }
  }

  return {
    init,
    enable,
    disable,
    isEnabled,
    getStatus,
    setAdapter,
    syncArtwork,
    deleteArtwork,
    flushQueue,
    syncAllLocalAndFlush,
    pullToLocalGallery,
    linkParentGoogleAccount
  };
})();

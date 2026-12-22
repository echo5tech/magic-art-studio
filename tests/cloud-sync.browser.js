/* Browser regression checks for opt-in Cloud Sync (mock adapter, zero external network).
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
        npx agent-browser eval --stdin < tests/cloud-sync.browser.js
   Runs entirely locally in a disposable localhost browser session and cleans up
   all IndexedDB and localStorage test artifacts before exiting. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) {
    throw new Error('Run only in a disposable localhost browser session.');
  }

  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (predicate, timeoutMs = 4000, intervalMs = 25) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await predicate()) return true;
      await wait(intervalMs);
    }
    return Boolean(await predicate());
  };
  const $ = (selector) => document.querySelector(selector);

  const clearCloudStorage = () => {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('magicart_cloud_')) keys.push(key);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    return keys.length;
  };

  // Detect any cross-origin Firebase / Google Cloud / Firebase CDN resource request.
  // Explicitly ignores the app's pre-existing Google Fonts stylesheet/fonts in index.html.
  const getExternalFirebaseRequests = () => {
    const entries = (typeof performance !== 'undefined' && performance.getEntriesByType)
      ? performance.getEntriesByType('resource')
      : [];
    const forbidden = [];
    for (const entry of entries) {
      const raw = entry && entry.name;
      if (!raw) continue;
      let url;
      try { url = new URL(raw, location.href); } catch { continue; }
      if (url.origin === location.origin) continue;
      const host = url.hostname.toLowerCase();
      const href = url.href.toLowerCase();
      if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') continue;
      const isForbidden =
        host === 'gstatic.com' || host.endsWith('.gstatic.com') ||
        host === 'googleapis.com' || host.endsWith('.googleapis.com') ||
        host === 'firebaseio.com' || host.endsWith('.firebaseio.com') ||
        host === 'firebasedatabase.app' || host.endsWith('.firebasedatabase.app') ||
        host === 'firebaseapp.com' || host.endsWith('.firebaseapp.com') ||
        href.includes('firebase');
      if (isForbidden) forbidden.push(url.href);
    }
    return forbidden;
  };

  const makePngDataUrl = (width, height, fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    return canvas.toDataURL('image/png');
  };

  const dataUrlToBlob = (dataUrl) => {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  };

  const loadLocalScript = (src) => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    const timer = setTimeout(() => reject(new Error('Timed out loading ' + src)), 5000);
    script.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
    script.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Failed to load ' + src)); }, { once: true });
    document.head.appendChild(script);
  });

  // ── 1 & 2. Wait for app & Gallery initialization, load js/cloud.js if needed ──
  for (let attempt = 0; attempt < 100 && !window.CanvasManager?.getCanvas(); attempt++) {
    await wait(50);
  }
  assert(Boolean(window.CanvasManager?.getCanvas()), 'Drawing app initialized on localhost');

  let galleryReady = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if (window.Gallery && typeof window.Gallery.getAll === 'function') {
        await window.Gallery.getAll();
        galleryReady = true;
        break;
      }
    } catch {
      // Gallery DB still opening
    }
    await wait(50);
  }
  assert(galleryReady, 'Gallery IndexedDB initialized');

  const preExistingIds = new Set((await window.Gallery.getAll()).map((art) => art.id));
  const createdLocalIds = new Set();

  // If Cloud isn't loaded via index.html yet, clear any leftover keys first and load same-origin js/cloud.js
  if (!window.Cloud) {
    clearCloudStorage();
    await loadLocalScript('js/cloud.js');
  }
  assert(Boolean(window.Cloud), 'window.Cloud is loaded');

  const requiredMethods = [
    'init', 'isEnabled', 'getStatus', 'setAdapter', 'enable', 'disable',
    'syncArtwork', 'deleteArtwork', 'flushQueue', 'pullToLocalGallery', 'linkParentGoogleAccount'
  ];
  assert(
    requiredMethods.every((fn) => typeof window.Cloud[fn] === 'function'),
    'window.Cloud exposes the full required API contract'
  );

  // Ensure clean default state before checking section 3
  const hadCloudKeys = (() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('magicart_cloud_')) return true;
    }
    return false;
  })();
  if (hadCloudKeys || window.Cloud.isEnabled()) {
    await window.Cloud.disable({ clearQueue: true, clearConfig: true, clearMap: true });
    clearCloudStorage();
    await window.Cloud.init();
  } else if (!$('#grownupsCloudSection')) {
    await window.Cloud.init();
  }

  try {
    // ── 3. Default privacy-safe state ──────────────────────────────────────────
    assert(!window.Cloud.isEnabled(), 'Cloud sync is disabled by default (privacy-safe local-only mode)');
    const defaultStatus = window.Cloud.getStatus();
    assert(defaultStatus && defaultStatus.enabled === false, 'Cloud.getStatus() reports enabled === false by default');

    const initialExternal = getExternalFirebaseRequests();
    assert(
      initialExternal.length === 0,
      'Zero external Firebase/CDN network requests in default state' +
        (initialExternal.length ? ' (found: ' + initialExternal.join(', ') + ')' : '')
    );

    const cloudSection = $('#grownupsModal .modal__body.grownups #grownupsCloudSection');
    assert(Boolean(cloudSection), '#grownupsCloudSection is rendered inside #grownupsModal .modal__body.grownups');
    assert(
      /off|local|not enabled|disabled|device/i.test(cloudSection.textContent || ''),
      '#grownupsCloudSection displays local-only / off state by default'
    );

    // ── 4. Configure mock adapter & enable ─────────────────────────────────────
    let mockOnline = true;
    const mockArtworks = new Map();
    let currentUser = null;

    const mockAdapter = {
      artworks: mockArtworks,
      uploadCalls: 0,
      deleteCalls: 0,
      listCalls: 0,
      downloadCalls: 0,
      async init(config) {
        this.lastConfig = config ? { ...config } : null;
        return true;
      },
      getUser() {
        return currentUser ? { ...currentUser } : null;
      },
      async signInAnonymously() {
        if (!currentUser) {
          currentUser = { uid: 'test-uid-1', isAnonymous: true };
        }
        return { ...currentUser };
      },
      async linkGoogle() {
        currentUser = {
          uid: currentUser ? currentUser.uid : 'test-uid-1',
          isAnonymous: false,
          email: 'parent@example.com'
        };
        return { ...currentUser };
      },
      isOnline() {
        return mockOnline;
      },
      async uploadArtwork(payload) {
        this.uploadCalls++;
        if (!mockOnline) throw new Error('Mock adapter offline during upload');
        const parsedProject = payload.project
          ? JSON.parse(JSON.stringify(payload.project))
          : (typeof payload.projectJson === 'string' ? JSON.parse(payload.projectJson) : null);
        const record = {
          cloudId: payload.cloudId,
          localId: payload.localId,
          uid: payload.uid,
          name: payload.name,
          createdAt: payload.createdAt,
          updatedAt: payload.updatedAt,
          thumbnail: payload.thumbnail,
          fullImage: payload.fullImage,
          pngBlob: payload.pngBlob,
          project: parsedProject,
          projectJson: payload.projectJson,
          projectBlob: payload.projectBlob,
          hasProject: Boolean(payload.hasProject),
          storagePath: payload.storagePath,
          projectStoragePath: payload.projectStoragePath,
          version: payload.version
        };
        mockArtworks.set(payload.cloudId, record);
        return {
          cloudId: payload.cloudId,
          storagePath: payload.storagePath,
          projectStoragePath: payload.projectStoragePath,
          updatedAt: payload.updatedAt
        };
      },
      async deleteArtwork(cloudId) {
        this.deleteCalls++;
        if (!mockOnline) throw new Error('Mock adapter offline during delete');
        mockArtworks.delete(cloudId);
        return { cloudId, deleted: true };
      },
      async listArtworks() {
        this.listCalls++;
        if (!mockOnline) throw new Error('Mock adapter offline during list');
        return Array.from(mockArtworks.values()).map((art) => ({
          cloudId: art.cloudId,
          localId: art.localId,
          uid: art.uid,
          name: art.name,
          createdAt: art.createdAt,
          updatedAt: art.updatedAt,
          thumbnail: art.thumbnail,
          hasProject: Boolean(art.hasProject),
          storagePath: art.storagePath,
          projectStoragePath: art.projectStoragePath,
          version: art.version
        }));
      },
      async downloadArtwork(cloudId) {
        this.downloadCalls++;
        if (!mockOnline) throw new Error('Mock adapter offline during download');
        const art = mockArtworks.get(cloudId);
        if (!art) throw new Error('Mock artwork not found: ' + cloudId);
        return {
          ...art,
          project: art.project ? JSON.parse(JSON.stringify(art.project)) : null
        };
      }
    };

    window.Cloud.setAdapter(mockAdapter);
    await window.Cloud.enable({ projectId: 'test-local' });

    assert(window.Cloud.isEnabled() === true, 'Cloud.enable() enables cloud sync with mock adapter');
    const enabledStatus = window.Cloud.getStatus();
    assert(enabledStatus.uid === 'test-uid-1', 'Cloud.getStatus().uid matches mock anonymous user test-uid-1');

    // ── 5. Save multi-layer + movable-sticker artwork & verify no duplicate ────
    const thumb = makePngDataUrl(64, 48, '#7BA9D2');
    const fullImg = makePngDataUrl(320, 240, '#7BA9D2');
    const fullImg2 = makePngDataUrl(320, 240, '#E98283');
    const layerBgImg = makePngDataUrl(320, 240, '#FFFFFF');
    const layerFgImg = makePngDataUrl(320, 240, '#9173C9');

    const makeProject = ({ layer2Name, layer2Opacity, stickers }) => ({
      version: 1,
      width: 320,
      height: 240,
      dpr: 1,
      pixelWidth: 320,
      pixelHeight: 240,
      activeLayer: 1,
      layers: [
        { name: 'Background', visible: true, opacity: 1, background: true, image: layerBgImg },
        { name: layer2Name, visible: true, opacity: layer2Opacity, background: false, image: layerFgImg }
      ],
      stickers
    });

    const initialProject = makeProject({
      layer2Name: 'Rocket Details',
      layer2Opacity: 0.75,
      stickers: [{ emoji: '⭐', x: 120, y: 140, size: 64, opacity: 1 }]
    });

    const firstId = await window.Gallery.save(thumb, fullImg, 'Rocket Ship', { project: initialProject });
    createdLocalIds.add(firstId);

    const syncedFirst = await waitFor(() => mockAdapter.uploadCalls >= 1 && mockArtworks.size === 1);
    assert(syncedFirst && mockAdapter.uploadCalls === 1 && mockArtworks.size === 1, 'Saving artwork via Gallery.save uploads 1 record to cloud');

    const uploaded1 = Array.from(mockArtworks.values())[0];
    assert(uploaded1.name === 'Rocket Ship', 'Uploaded artwork preserves artwork name');
    assert(
      uploaded1.pngBlob instanceof Blob && uploaded1.pngBlob.type === 'image/png' && uploaded1.pngBlob.size > 0,
      'Uploaded payload includes a non-empty image/png Blob'
    );
    assert(uploaded1.hasProject === true, 'Uploaded payload sets hasProject === true for editable project');

    let parsedProject1 = null;
    try {
      parsedProject1 = typeof uploaded1.projectJson === 'string' ? JSON.parse(uploaded1.projectJson) : null;
    } catch {
      parsedProject1 = null;
    }
    assert(
      parsedProject1 &&
      parsedProject1.activeLayer === 1 &&
      Array.isArray(parsedProject1.layers) && parsedProject1.layers.length === 2 &&
      parsedProject1.layers[0].name === 'Background' && parsedProject1.layers[0].visible === true && parsedProject1.layers[0].opacity === 1 &&
      parsedProject1.layers[1].name === 'Rocket Details' && parsedProject1.layers[1].visible === true && parsedProject1.layers[1].opacity === 0.75 &&
      Array.isArray(parsedProject1.stickers) && parsedProject1.stickers.length === 1 &&
      parsedProject1.stickers[0].emoji === '⭐' && parsedProject1.stickers[0].x === 120 && parsedProject1.stickers[0].y === 140,
      'Uploaded projectJson parses cleanly and preserves layers, opacity, visibility, activeLayer, and movable stickers'
    );
    assert(
      typeof uploaded1.storagePath === 'string' && uploaded1.storagePath.startsWith('artworks/test-uid-1/') &&
      typeof uploaded1.projectStoragePath === 'string' && uploaded1.projectStoragePath.startsWith('artworks/test-uid-1/'),
      'Uploaded storagePath and projectStoragePath use artworks/test-uid-1/... layout'
    );

    const firstCloudId = uploaded1.cloudId;
    assert(Boolean(firstCloudId), 'Uploaded artwork has a non-empty cloudId');

    const updatedProject = makeProject({
      layer2Name: 'Rocket Details',
      layer2Opacity: 0.45,
      stickers: [
        { emoji: '⭐', x: 120, y: 140, size: 64, opacity: 1 },
        { emoji: '🚀', x: 210, y: 95, size: 56, opacity: 0.95 }
      ]
    });

    const updatedLocalId = await window.Gallery.save(thumb, fullImg2, 'Rocket Ship', { id: firstId, project: updatedProject });
    assert(updatedLocalId === firstId, 'Updating existing artwork keeps the same local Gallery ID');

    const syncedUpdate = await waitFor(() => mockAdapter.uploadCalls >= 2);
    assert(syncedUpdate && mockAdapter.uploadCalls === 2, 'Updating artwork triggers a cloud sync upload');
    assert(mockArtworks.size === 1 && mockArtworks.has(firstCloudId), 'Updating the same artwork overwrites the existing cloudId without creating a duplicate');

    const uploaded2 = mockArtworks.get(firstCloudId);
    const parsedProject2 = typeof uploaded2.projectJson === 'string' ? JSON.parse(uploaded2.projectJson) : uploaded2.project;
    assert(
      uploaded2.cloudId === firstCloudId &&
      parsedProject2 &&
      parsedProject2.layers[1].opacity === 0.45 &&
      Array.isArray(parsedProject2.stickers) &&
      parsedProject2.stickers.some((s) => s.emoji === '🚀'),
      'Updated cloud artwork stores the new movable sticker and updated layer opacity'
    );

    // ── 6. Offline queueing & flush ────────────────────────────────────────────
    const settledBeforeOffline = await waitFor(() => window.Cloud.getStatus().pendingCount === 0);
    assert(settledBeforeOffline, 'Sync queue is empty before going offline');

    mockOnline = false;
    const uploadsBeforeOffline = mockAdapter.uploadCalls;
    const deletesBeforeOffline = mockAdapter.deleteCalls;

    const offlineProject = makeProject({
      layer2Name: 'Castle Towers',
      layer2Opacity: 0.9,
      stickers: [{ emoji: '🏰', x: 160, y: 130, size: 68, opacity: 1 }]
    });
    const offlineId = await window.Gallery.save(thumb, fullImg, 'Offline Castle', { project: offlineProject });
    createdLocalIds.add(offlineId);
    await window.Gallery.remove(firstId);

    const queuedOffline = await waitFor(() => window.Cloud.getStatus().pendingCount >= 2);
    assert(queuedOffline && window.Cloud.getStatus().pendingCount === 2, 'Offline save and delete enqueue 2 pending cloud operations');
    assert(
      mockAdapter.uploadCalls === uploadsBeforeOffline && mockAdapter.deleteCalls === deletesBeforeOffline,
      'Mock cloud backend is untouched while offline'
    );

    mockOnline = true;
    const flushRes = await window.Cloud.flushQueue();
    assert(
      window.Cloud.getStatus().pendingCount === 0 &&
      flushRes && flushRes.remaining === 0 && flushRes.failed === 0 && flushRes.flushed >= 2,
      'Restoring connectivity and flushing drains all pending operations'
    );
    assert(
      !mockArtworks.has(firstCloudId) && mockAdapter.deleteCalls === deletesBeforeOffline + 1,
      'Flushing executes the queued delete for the removed artwork'
    );
    assert(
      mockAdapter.uploadCalls === uploadsBeforeOffline + 1 &&
      Array.from(mockArtworks.values()).some((art) => art.name === 'Offline Castle'),
      'Flushing uploads the artwork saved while offline'
    );

    // ── 7. Cloud.pullToLocalGallery() restoring cloud-only artwork ─────────────
    const remoteThumb = makePngDataUrl(64, 48, '#89B58B');
    const remoteFullImg = makePngDataUrl(320, 240, '#89B58B');
    const remoteProject = makeProject({
      layer2Name: 'Rainbow Arc',
      layer2Opacity: 0.85,
      stickers: [{ emoji: '🌈', x: 200, y: 180, size: 72, opacity: 0.9 }]
    });
    const remoteProjectJson = JSON.stringify(remoteProject);
    const nowIso = new Date().toISOString();

    mockArtworks.set('remote_only_42', {
      cloudId: 'remote_only_42',
      localId: null,
      uid: 'test-uid-1',
      name: 'Cloud Rainbow',
      createdAt: nowIso,
      updatedAt: nowIso,
      thumbnail: remoteThumb,
      fullImage: remoteFullImg,
      pngBlob: dataUrlToBlob(remoteFullImg),
      project: remoteProject,
      projectJson: remoteProjectJson,
      projectBlob: new Blob([remoteProjectJson], { type: 'application/json' }),
      hasProject: true,
      storagePath: 'artworks/test-uid-1/remote_only_42.png',
      projectStoragePath: 'artworks/test-uid-1/remote_only_42.project.json',
      version: 1
    });

    const uploadsBeforePull = mockAdapter.uploadCalls;
    const pullRes = await window.Cloud.pullToLocalGallery();
    if (pullRes && Array.isArray(pullRes.localIds)) {
      pullRes.localIds.forEach((id) => createdLocalIds.add(id));
    }
    assert(Boolean(pullRes) && pullRes.pulled >= 1, 'Cloud.pullToLocalGallery() pulls the cloud-only artwork');

    const localArtworks = await window.Gallery.getAll();
    const restored = localArtworks.find((art) => art.name === 'Cloud Rainbow');
    if (restored) createdLocalIds.add(restored.id);

    assert(Boolean(restored), 'Pulled cloud-only artwork is saved in local IndexedDB Gallery');
    assert(
      typeof restored.fullImage === 'string' && restored.fullImage.startsWith('data:image/png') &&
      typeof restored.thumbnail === 'string' && restored.thumbnail.startsWith('data:image/png'),
      'Pulled artwork restores fullImage and thumbnail PNG data URLs'
    );
    assert(
      restored.project &&
      restored.project.activeLayer === 1 &&
      Array.isArray(restored.project.layers) && restored.project.layers.length === 2 &&
      restored.project.layers[0].name === 'Background' && restored.project.layers[0].visible === true && restored.project.layers[0].opacity === 1 &&
      restored.project.layers[1].name === 'Rainbow Arc' && restored.project.layers[1].visible === true && restored.project.layers[1].opacity === 0.85 &&
      Array.isArray(restored.project.stickers) && restored.project.stickers.length === 1 &&
      restored.project.stickers[0].emoji === '🌈' && restored.project.stickers[0].x === 200 &&
      restored.project.stickers[0].y === 180 && restored.project.stickers[0].size === 72 &&
      restored.project.stickers[0].opacity === 0.9,
      'Pulled artwork restores exact editable multi-layer and movable-sticker project in IndexedDB'
    );

    await wait(150);
    assert(
      mockAdapter.uploadCalls === uploadsBeforePull,
      'Pulling from cloud does not trigger an unintended re-upload'
    );

    // ── 8. Optional parent Google account linking smoke check ──────────────────
    const linked = await window.Cloud.linkParentGoogleAccount();
    assert(
      Boolean(linked) && !linked.isAnonymous && linked.email === 'parent@example.com',
      'Cloud.linkParentGoogleAccount() links anonymous session to parent Google account'
    );
  } finally {
    // ── 9. Thorough Cleanup ────────────────────────────────────────────────────
    try {
      if (window.Cloud && typeof window.Cloud.disable === 'function') {
        await window.Cloud.disable({ clearQueue: true, clearConfig: true, clearMap: true });
      }
    } catch { /* best-effort cleanup */ }

    try {
      if (window.Cloud && typeof window.Cloud.setAdapter === 'function') {
        window.Cloud.setAdapter(null);
      }
    } catch { /* best-effort cleanup */ }

    clearCloudStorage();

    try {
      const remaining = await window.Gallery.getAll();
      for (const art of remaining) {
        if (createdLocalIds.has(art.id) || !preExistingIds.has(art.id)) {
          await window.Gallery.remove(art.id);
        }
      }
    } catch { /* best-effort cleanup */ }

    clearCloudStorage();
  }

  const finalExternal = getExternalFirebaseRequests();
  assert(
    finalExternal.length === 0,
    'Zero external Firebase/CDN network requests across the entire test run' +
      (finalExternal.length ? ' (found: ' + finalExternal.join(', ') + ')' : '')
  );

  return { passed: results.length, checks: results };
})();

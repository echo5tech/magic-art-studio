/**
 * Canvas Manager — Core engine for Magic Art Studio
 *
 * v2: true layer engine.
 *  - The visible #mainCanvas is a *display* canvas: it receives pointer
 *    events and shows the composite of all layers. Tools never draw on it.
 *  - Each layer is an offscreen canvas at full device resolution. Tools draw
 *    onto the ACTIVE layer's context, then the engine composites layers
 *    (respecting visibility + opacity) onto the display canvas. During a
 *    stroke this runs on a requestAnimationFrame loop so interval-based
 *    tools (spray) stay live; otherwise composites happen on demand.
 *  - Undo/redo is delta-based and layer-aware: each entry stores the changed
 *    region (dirty rect) of one layer as before/after pixel patches, diffed
 *    against a per-layer baseline snapshot. Memory scales with stroke size,
 *    capped by a byte budget. Layer structure ops (add/delete/merge) are not
 *    undoable; deleting a layer purges its history entries.
 */
window.CanvasManager = (function () {
  'use strict';

  let displayCanvas = null;
  let displayCtx = null;
  let canvasContainer = null;
  let canvasWidth = 0;   // logical px
  let canvasHeight = 0;  // logical px
  let dpr = 1;
  let isInitialized = false;

  // ── Layers ─────────────────────────────────────────────────
  const MAX_LAYERS = 5;
  let layers = [];          // bottom → top
  let activeLayerId = null;
  let nextLayerId = 1;
  let layersChangedCb = null;

  // ── History ────────────────────────────────────────────────
  const undoStack = [];
  const redoStack = [];
  const MAX_UNDO = 50;
  const MAX_HISTORY_BYTES = 48 * 1024 * 1024;
  let historyBytes = 0;
  const baselines = new Map(); // layerId → full ImageData mirror

  // ── Compositing ────────────────────────────────────────────
  let rafId = null;
  let strokeActive = false;

  // ── Symmetry ───────────────────────────────────────────────
  // A symmetric stroke is drawn to an offscreen buffer; the buffer is mirrored
  // N ways live (composite) and baked into the active layer on stroke end. This
  // keeps it tool-agnostic — any brush "just works" mirrored.
  const symmetry = { mode: 'off', segments: 6 }; // off|vertical|horizontal|quad|radial
  let strokeBuffer = null, strokeBufferCtx = null;
  let symStrokeActive = false;

  // ═══════════════════════════════════════════════════════════
  // Init / resize
  // ═══════════════════════════════════════════════════════════

  function init(container) {
    canvasContainer = container;
    dpr = window.devicePixelRatio || 1;

    displayCanvas = document.createElement('canvas');
    displayCanvas.className = 'drawing-canvas';
    displayCanvas.id = 'mainCanvas';
    container.appendChild(displayCanvas);
    displayCtx = displayCanvas.getContext('2d', { willReadFrequently: true });

    computeSize();
    applyDisplaySize();

    // First layer: opaque white background
    const bg = createLayer('Background', true);
    layers.push(bg);
    activeLayerId = bg.id;
    baselines.set(bg.id, layerSnapshot(bg));

    composite();
    isInitialized = true;

    window.addEventListener('resize', debounce(resize, 200));

    return { canvas: displayCanvas, ctx: displayCtx };
  }

  function computeSize() {
    const rect = canvasContainer.getBoundingClientRect();
    const padding = 24;
    canvasWidth = Math.max(300, Math.min(Math.floor(rect.width - padding * 2), 4000));
    canvasHeight = Math.max(300, Math.min(Math.floor(rect.height - padding * 2), 4000));
  }

  function applyDisplaySize() {
    displayCanvas.style.width = canvasWidth + 'px';
    displayCanvas.style.height = canvasHeight + 'px';
    displayCanvas.width = canvasWidth * dpr;
    displayCanvas.height = canvasHeight * dpr;
  }

  function resize() {
    if (!canvasContainer || !displayCanvas) return;

    const oldW = canvasWidth, oldH = canvasHeight;
    computeSize();
    // Spurious resizes (mobile browser chrome show/hide) must not wipe history
    if (isInitialized && canvasWidth === oldW && canvasHeight === oldH) return;

    // A genuine resize mid-symmetric-stroke would bake a stale-sized buffer at
    // the new centre — discard the in-progress mirror.
    if (symStrokeActive) clearStrokeBuffer();

    applyDisplaySize();

    // Recreate each layer at the new size, preserving content top-left
    layers.forEach((layer) => {
      const old = layer.canvas;
      const fresh = makeLayerCanvas();
      const freshCtx = fresh.getContext('2d', { willReadFrequently: true });
      if (layer.isBackground) {
        freshCtx.save();
        freshCtx.setTransform(1, 0, 0, 1, 0, 0);
        freshCtx.fillStyle = '#FFFFFF';
        freshCtx.fillRect(0, 0, fresh.width, fresh.height);
        freshCtx.restore();
      }
      freshCtx.save();
      freshCtx.setTransform(1, 0, 0, 1, 0, 0);
      freshCtx.drawImage(old, 0, 0);
      freshCtx.restore();
      layer.canvas = fresh;
      layer.ctx = freshCtx;
    });

    // Patches are tied to old pixel dimensions — reset history
    resetHistory();
    layers.forEach((l) => baselines.set(l.id, layerSnapshot(l)));

    composite();
    notifyLayersChanged();
  }

  // ═══════════════════════════════════════════════════════════
  // Layer management
  // ═══════════════════════════════════════════════════════════

  function makeLayerCanvas() {
    const c = document.createElement('canvas');
    c.width = canvasWidth * dpr;
    c.height = canvasHeight * dpr;
    return c;
  }

  function createLayer(name, isBackground) {
    const canvas = makeLayerCanvas();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.imageSmoothingEnabled = true;

    if (isBackground) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    return {
      id: nextLayerId++,
      name: name || 'Layer',
      canvas,
      ctx,
      visible: true,
      opacity: 1,
      isBackground: !!isBackground
    };
  }

  function addLayer(name) {
    if (layers.length >= MAX_LAYERS) return null;
    const layer = createLayer(name || `Layer ${nextLayerId}`, false);
    layers.push(layer);
    activeLayerId = layer.id;
    baselines.set(layer.id, layerSnapshot(layer));
    composite();
    notifyLayersChanged();
    return layer;
  }

  function deleteLayer(id) {
    if (layers.length <= 1) return false;
    const idx = layers.findIndex((l) => l.id === id);
    if (idx === -1) return false;

    layers.splice(idx, 1);
    baselines.delete(id);
    purgeHistoryForLayer(id);

    if (activeLayerId === id) {
      activeLayerId = layers[Math.min(idx, layers.length - 1)].id;
    }
    composite();
    notifyLayersChanged();
    return true;
  }

  function getLayer(id) {
    return layers.find((l) => l.id === id) || null;
  }

  function getLayers() {
    return layers;
  }

  function getActiveLayer() {
    return getLayer(activeLayerId);
  }

  function getActiveLayerId() {
    return activeLayerId;
  }

  function setActiveLayer(id) {
    if (getLayer(id)) {
      activeLayerId = id;
      notifyLayersChanged();
    }
  }

  function setLayerVisible(id, visible) {
    const layer = getLayer(id);
    if (!layer) return;
    layer.visible = !!visible;
    composite();
    notifyLayersChanged();
  }

  function setLayerOpacity(id, opacity) {
    const layer = getLayer(id);
    if (!layer) return;
    layer.opacity = Math.max(0, Math.min(1, opacity));
    composite();
  }

  /** Move a layer one step up (towards front) or down. dir: +1 | -1 */
  function moveLayer(id, dir) {
    const idx = layers.findIndex((l) => l.id === id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= layers.length) return;
    [layers[idx], layers[target]] = [layers[target], layers[idx]];
    composite();
    notifyLayersChanged();
  }

  /** Merge all visible layers down into the bottom layer. Not undoable. */
  function mergeAll() {
    if (layers.length <= 1) return;
    const bottom = layers[0];
    const bctx = bottom.ctx;

    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 1; i < layers.length; i++) {
      if (layers[i].visible) {
        bctx.globalAlpha = layers[i].opacity;
        bctx.drawImage(layers[i].canvas, 0, 0);
      }
    }
    bctx.restore();

    for (let i = 1; i < layers.length; i++) {
      baselines.delete(layers[i].id);
      purgeHistoryForLayer(layers[i].id);
    }
    layers = [bottom];
    activeLayerId = bottom.id;
    // Bottom layer's pixels changed wholesale — history against the old
    // baseline is no longer meaningful
    purgeHistoryForLayer(bottom.id);
    baselines.set(bottom.id, layerSnapshot(bottom));

    composite();
    notifyLayersChanged();
  }

  /** Reset to a single white background layer (New Drawing / gallery load). */
  function resetToSingleLayer() {
    layers = [];
    baselines.clear();
    resetHistory();

    const bg = createLayer('Background', true);
    layers.push(bg);
    activeLayerId = bg.id;
    baselines.set(bg.id, layerSnapshot(bg));

    composite();
    notifyLayersChanged();
  }

  function onLayersChanged(cb) {
    layersChangedCb = cb;
  }

  function notifyLayersChanged() {
    if (layersChangedCb) layersChangedCb();
  }

  // ═══════════════════════════════════════════════════════════
  // Compositing
  // ═══════════════════════════════════════════════════════════

  function composite() {
    if (!displayCtx) return;
    displayCtx.save();
    displayCtx.setTransform(1, 0, 0, 1, 0, 0);
    displayCtx.fillStyle = '#FFFFFF';
    displayCtx.fillRect(0, 0, displayCanvas.width, displayCanvas.height);
    for (const layer of layers) {
      if (!layer.visible || layer.opacity === 0) continue;
      displayCtx.globalAlpha = layer.opacity;
      displayCtx.drawImage(layer.canvas, 0, 0);
      // Live mirror preview, drawn at the ACTIVE layer's z-position and
      // opacity so it matches exactly where/how the stroke will bake in.
      if (symStrokeActive && strokeBuffer && layer.id === activeLayerId) {
        drawSymmetricImages(displayCtx, (canvasWidth * dpr) / 2, (canvasHeight * dpr) / 2);
      }
    }
    displayCtx.restore();
  }

  /** Start live compositing for the duration of a stroke. */
  function beginStroke() {
    strokeActive = true;
    if (rafId === null) {
      const loop = () => {
        composite();
        rafId = strokeActive ? requestAnimationFrame(loop) : null;
      };
      rafId = requestAnimationFrame(loop);
    }
  }

  /** Stop live compositing (stroke finished or aborted). */
  function endStroke() {
    if (symStrokeActive) bakeSymmetricStroke();   // commit the mirrored stroke
    strokeActive = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    composite();
  }

  // ═══════════════════════════════════════════════════════════
  // Coordinates & pixel access
  // ═══════════════════════════════════════════════════════════

  function screenToCanvas(clientX, clientY) {
    const rect = displayCanvas.getBoundingClientRect();
    // Derive zoom from the live rect rather than Zoom.getZoom(): during an
    // animated zoom the rendered transform lags the target value, and the
    // rect always reflects what's actually on screen.
    const zoom = (rect.width > 0 && canvasWidth > 0) ? rect.width / canvasWidth : 1;
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom
    };
  }

  /** Sample the COMPOSITE color at logical coords (for the eyedropper). */
  function getPixel(x, y) {
    const px = Math.max(0, Math.min(displayCanvas.width - 1, Math.floor(x * dpr)));
    const py = Math.max(0, Math.min(displayCanvas.height - 1, Math.floor(y * dpr)));
    const d = displayCtx.getImageData(px, py, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  }

  // ═══════════════════════════════════════════════════════════
  // History (delta-based, layer-aware)
  // ═══════════════════════════════════════════════════════════

  function layerSnapshot(layer) {
    return layer.ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
  }

  function resetHistory() {
    undoStack.length = 0;
    redoStack.length = 0;
    historyBytes = 0;
  }

  function entryBytes(entry) {
    return entry.before.data.length + entry.after.data.length;
  }

  function purgeHistoryForLayer(layerId) {
    for (const stack of [undoStack, redoStack]) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].layerId === layerId) {
          historyBytes -= entryBytes(stack[i]);
          stack.splice(i, 1);
        }
      }
    }
  }

  function diffRect(a, b, width, height) {
    const pa = new Uint32Array(a.data.buffer);
    const pb = new Uint32Array(b.data.buffer);
    let minX = width, minY = -1, maxX = -1, maxY = -1;

    for (let y = 0; y < height; y++) {
      const row = y * width;
      let x = 0;
      while (x < width && pa[row + x] === pb[row + x]) x++;
      if (x === width) continue;

      let xEnd = width - 1;
      while (xEnd > x && pa[row + xEnd] === pb[row + xEnd]) xEnd--;

      if (x < minX) minX = x;
      if (xEnd > maxX) maxX = xEnd;
      if (minY === -1) minY = y;
      maxY = y;
    }

    if (maxY === -1) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function extractPatch(imageData, rect) {
    const width = imageData.width;
    const patch = new ImageData(rect.w, rect.h);
    const src = new Uint32Array(imageData.data.buffer);
    const dst = new Uint32Array(patch.data.buffer);
    for (let y = 0; y < rect.h; y++) {
      const start = (rect.y + y) * width + rect.x;
      dst.set(src.subarray(start, start + rect.w), y * rect.w);
    }
    return patch;
  }

  function applyPatch(imageData, patch, rect) {
    const width = imageData.width;
    const src = new Uint32Array(patch.data.buffer);
    const dst = new Uint32Array(imageData.data.buffer);
    for (let y = 0; y < rect.h; y++) {
      const start = (rect.y + y) * width + rect.x;
      dst.set(src.subarray(y * rect.w, (y + 1) * rect.w), start);
    }
  }

  /** Record the active layer's changes since its baseline as one undo step. */
  function saveState() {
    const layer = getActiveLayer();
    if (!layer) return;

    const current = layerSnapshot(layer);
    const baseline = baselines.get(layer.id);

    if (!baseline || baseline.width !== current.width || baseline.height !== current.height) {
      baselines.set(layer.id, current);
      return;
    }

    const rect = diffRect(baseline, current, current.width, current.height);
    if (!rect) return; // nothing changed — no phantom undo step

    const entry = {
      layerId: layer.id,
      rect,
      before: extractPatch(baseline, rect),
      after: extractPatch(current, rect)
    };

    undoStack.push(entry);
    historyBytes += entryBytes(entry);
    baselines.set(layer.id, current);

    redoStack.forEach((e) => { historyBytes -= entryBytes(e); });
    redoStack.length = 0;

    while (
      undoStack.length > MAX_UNDO ||
      (historyBytes > MAX_HISTORY_BYTES && undoStack.length > 1)
    ) {
      historyBytes -= entryBytes(undoStack.shift());
    }
  }

  function applyHistoryEntry(entry, patch) {
    const layer = getLayer(entry.layerId);
    if (!layer) return false;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(patch, entry.rect.x, entry.rect.y);
    layer.ctx.restore();
    const baseline = baselines.get(entry.layerId);
    if (baseline) applyPatch(baseline, patch, entry.rect);
    return true;
  }

  function undo() {
    while (undoStack.length > 0) {
      const entry = undoStack.pop();
      if (applyHistoryEntry(entry, entry.before)) {
        redoStack.push(entry);
        composite();
        return true;
      }
      // layer vanished (shouldn't happen — purged on delete) — drop & continue
      historyBytes -= entryBytes(entry);
    }
    return false;
  }

  function redo() {
    while (redoStack.length > 0) {
      const entry = redoStack.pop();
      if (applyHistoryEntry(entry, entry.after)) {
        undoStack.push(entry);
        composite();
        return true;
      }
      historyBytes -= entryBytes(entry);
    }
    return false;
  }

  function canUndo() {
    return undoStack.length > 0;
  }

  function canRedo() {
    return redoStack.length > 0;
  }

  /** Discard in-progress drawing on the active layer (pinch/cancel rescue). */
  function abortStroke() {
    if (symStrokeActive) clearStrokeBuffer();   // discard the in-progress mirror
    const layer = getActiveLayer();
    if (!layer) return;
    const baseline = baselines.get(layer.id);
    if (!baseline) return;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(baseline, 0, 0);
    layer.ctx.restore();
    composite();
  }

  // ═══════════════════════════════════════════════════════════
  // Symmetry
  // ═══════════════════════════════════════════════════════════

  function setSymmetry(mode, segments) {
    symmetry.mode = mode || 'off';
    if (segments) symmetry.segments = segments;
  }
  function getSymmetry() { return { mode: symmetry.mode, segments: symmetry.segments }; }
  function symmetryEnabled() { return symmetry.mode !== 'off'; }

  function ensureStrokeBuffer() {
    const dw = canvasWidth * dpr, dh = canvasHeight * dpr;
    if (!strokeBuffer || strokeBuffer.width !== dw || strokeBuffer.height !== dh) {
      strokeBuffer = document.createElement('canvas');
      strokeBuffer.width = dw;
      strokeBuffer.height = dh;
      strokeBufferCtx = strokeBuffer.getContext('2d', { willReadFrequently: true });
    }
    strokeBufferCtx.setTransform(1, 0, 0, 1, 0, 0);
    strokeBufferCtx.scale(dpr, dpr);
    strokeBufferCtx.lineCap = 'round';
    strokeBufferCtx.lineJoin = 'round';
    strokeBufferCtx.imageSmoothingEnabled = true;
  }

  function clearStrokeBuffer() {
    if (strokeBufferCtx) {
      strokeBufferCtx.save();
      strokeBufferCtx.setTransform(1, 0, 0, 1, 0, 0);
      strokeBufferCtx.clearRect(0, 0, strokeBuffer.width, strokeBuffer.height);
      strokeBufferCtx.restore();
    }
    symStrokeActive = false;
  }

  /** Start routing tool drawing into the symmetry buffer for this stroke. */
  function beginSymmetricStroke() {
    ensureStrokeBuffer();
    strokeBufferCtx.save();
    strokeBufferCtx.setTransform(1, 0, 0, 1, 0, 0);
    strokeBufferCtx.clearRect(0, 0, strokeBuffer.width, strokeBuffer.height);
    strokeBufferCtx.restore();
    symStrokeActive = true;
  }

  /** Draw the buffer + all its mirror images onto a target ctx (device px). */
  function drawSymmetricImages(tctx, cx, cy) {
    const place = (fn) => { tctx.save(); fn(); tctx.drawImage(strokeBuffer, 0, 0); tctx.restore(); };
    const m = symmetry.mode;
    if (m === 'radial') {
      const N = Math.max(2, symmetry.segments || 6);
      for (let i = 0; i < N; i++) {
        const a = (Math.PI * 2 * i) / N;
        place(() => { tctx.translate(cx, cy); tctx.rotate(a); tctx.translate(-cx, -cy); });
        place(() => { tctx.translate(cx, cy); tctx.rotate(a); tctx.scale(-1, 1); tctx.translate(-cx, -cy); });
      }
      return;
    }
    place(() => {});  // original
    if (m === 'vertical' || m === 'quad') place(() => { tctx.translate(cx, cy); tctx.scale(-1, 1); tctx.translate(-cx, -cy); });
    if (m === 'horizontal' || m === 'quad') place(() => { tctx.translate(cx, cy); tctx.scale(1, -1); tctx.translate(-cx, -cy); });
    if (m === 'quad') place(() => { tctx.translate(cx, cy); tctx.scale(-1, -1); tctx.translate(-cx, -cy); });
  }

  /** Bake the mirrored stroke into the active layer, then clear the buffer. */
  function bakeSymmetricStroke() {
    const layer = getActiveLayer();
    if (layer) {
      const lctx = layer.ctx;
      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);    // device px
      lctx.globalAlpha = 1;                   // don't inherit a stale sub-1 alpha
      lctx.globalCompositeOperation = 'source-over';
      drawSymmetricImages(lctx, (canvasWidth * dpr) / 2, (canvasHeight * dpr) / 2);
      lctx.restore();
    }
    clearStrokeBuffer();
  }

  // ═══════════════════════════════════════════════════════════
  // Canvas-wide operations
  // ═══════════════════════════════════════════════════════════

  /** Full reset: single white layer, empty history. */
  function clearCanvas() {
    resetToSingleLayer();
  }

  function flatten() {
    const flat = document.createElement('canvas');
    flat.width = canvasWidth * dpr;
    flat.height = canvasHeight * dpr;
    const fctx = flat.getContext('2d');
    fctx.fillStyle = '#FFFFFF';
    fctx.fillRect(0, 0, flat.width, flat.height);
    for (const layer of layers) {
      if (!layer.visible || layer.opacity === 0) continue;
      fctx.globalAlpha = layer.opacity;
      fctx.drawImage(layer.canvas, 0, 0);
    }
    fctx.globalAlpha = 1;
    return flat;
  }

  function exportPNG() {
    return new Promise((resolve) => {
      flatten().toBlob((blob) => resolve(blob), 'image/png');
    });
  }

  function exportDataURL() {
    return flatten().toDataURL('image/png');
  }

  function getThumbnail(maxSize) {
    maxSize = maxSize || 200;
    const flat = flatten();
    const thumb = document.createElement('canvas');
    const scale = Math.min(maxSize / canvasWidth, maxSize / canvasHeight);
    thumb.width = Math.max(1, Math.floor(canvasWidth * scale));
    thumb.height = Math.max(1, Math.floor(canvasHeight * scale));
    thumb.getContext('2d').drawImage(flat, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/png', 0.7);
  }

  /** Draw an image onto the ACTIVE layer (templates, gallery loads). */
  function drawImage(img, x, y, w, h) {
    const ctx = getCtx();
    if (!ctx) return;
    if (w && h) {
      ctx.drawImage(img, x || 0, y || 0, w, h);
    } else {
      ctx.drawImage(img, x || 0, y || 0);
    }
    composite();
  }

  // ═══════════════════════════════════════════════════════════
  // Accessors
  // ═══════════════════════════════════════════════════════════

  function getCanvas() { return displayCanvas; }

  /** The context tools draw on: the symmetry buffer mid-symmetric-stroke,
      otherwise the ACTIVE layer's context. */
  function getCtx() {
    if (symStrokeActive && strokeBufferCtx) return strokeBufferCtx;
    const layer = getActiveLayer();
    return layer ? layer.ctx : null;
  }

  function getDisplayCtx() { return displayCtx; }
  function getWidth() { return canvasWidth; }
  function getHeight() { return canvasHeight; }
  function getDPR() { return dpr; }

  /** Active layer pixel access (kept for API compatibility). */
  function getImageData() {
    const layer = getActiveLayer();
    return layer ? layerSnapshot(layer) : null;
  }

  function putImageData(imageData) {
    const layer = getActiveLayer();
    if (!layer) return;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(imageData, 0, 0);
    layer.ctx.restore();
    composite();
  }

  // ── Utility ────────────────────────────────────────────────

  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  // Public API
  return {
    init,
    resize,
    // canvas/coords
    getCanvas,
    getCtx,
    getDisplayCtx,
    getWidth,
    getHeight,
    getDPR,
    screenToCanvas,
    getPixel,
    // layers
    addLayer,
    deleteLayer,
    setActiveLayer,
    getActiveLayer,
    getActiveLayerId,
    getLayers,
    setLayerVisible,
    setLayerOpacity,
    moveLayer,
    mergeAll,
    resetToSingleLayer,
    onLayersChanged,
    // stroke lifecycle
    beginStroke,
    endStroke,
    abortStroke,
    composite,
    // symmetry
    setSymmetry,
    getSymmetry,
    symmetryEnabled,
    beginSymmetricStroke,
    // history
    saveState,
    undo,
    redo,
    canUndo,
    canRedo,
    // canvas ops
    clearCanvas,
    exportPNG,
    exportDataURL,
    getThumbnail,
    drawImage,
    getImageData,
    putImageData
  };
})();

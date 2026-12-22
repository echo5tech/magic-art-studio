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
  // Set once the user has drawn anything. Guards resize() from destroying
  // real artwork: viewport changes (mobile URL bar, keyboard, rotation)
  // must never rebuild layers or wipe history once content exists.
  let contentDirty = false;

  // ── Layers ─────────────────────────────────────────────────
  const MAX_LAYERS = 5;
  let layers = [];          // bottom → top
  let activeLayerId = null;
  let nextLayerId = 1;
  let layersChangedCb = null;

  // ── Editable projects ──────────────────────────────────────
  // Bumped by every change a saved project would record (pixels AND layer
  // metadata). Never reused or reset, so a saved revision identifies a picture.
  let revision = 0;
  let contentChangedCb = null;
  const PROJECT_VERSION = 1;
  const MAX_SIDE = 4000;                  // logical px, same cap as computeSize
  const MAX_LAYER_PIXELS = 36 * 1e6;      // one 8K screen
  const MAX_PROJECT_PIXELS = 100 * 1e6;   // all layers together
  const PNG_PREFIX = 'data:image/png;base64,';

  // ── Stickers ───────────────────────────────────────────────
  // Movable objects drawn above all layers: { id, emoji, x, y, size, opacity }
  // in logical px, bottom → top. Neither the list nor its objects are ever
  // mutated, so undo entries can simply keep references to old lists.
  const MAX_STICKERS = 200;
  const MIN_STICKER_SIZE = 4;
  const SHRINK_LIMIT = 24;                // "Smaller" stops while still easy to grab
  const MAX_STICKER_SIZE = 400;
  const MAX_EMOJI_LENGTH = 32;            // UTF-16 units; joined emoji are long
  let stickers = [];
  let heldSticker = null;                 // live preview under the finger, not yet part of the picture
  let selectedStickerId = null;
  let nextStickerId = 1;
  let stickersChangedCb = null;
  const stickerMetrics = new Map();       // emoji → ink box relative to size 1

  // ── History ────────────────────────────────────────────────
  // Entries are layer pixel patches ({ layerId, rect, before, after }) or
  // whole sticker lists ({ stickers: true, before, after }).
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
    // No willReadFrequently here: it forces the display canvas into software
    // rendering, making every composite (which runs per-frame during strokes)
    // CPU-bound. Only the eyedropper reads back, and only on a click.
    displayCtx = displayCanvas.getContext('2d');

    computeSize();
    applyDisplaySize();
    updateFitScale();

    // First layer: opaque white background
    const bg = createLayer('Background', true);
    layers.push(bg);
    activeLayerId = bg.id;
    baselines.set(bg.id, layerSnapshot(bg));

    composite();
    isInitialized = true;

    const debouncedResize = debounce(resize, 200);
    window.addEventListener('resize', debouncedResize);
    // The container also changes size WITHOUT a window resize: mode switch
    // (toolbar height), bottom bar appearing, panel rail width changes.
    // ResizeObserver fires after layout settles, which also covers rotations
    // where the final window resize lands before dimensions stabilize.
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(debouncedResize).observe(container);
    }

    return { canvas: displayCanvas, ctx: displayCtx };
  }

  /** Breathing room around the paper. Tight on small/short screens
      (landscape phones) — there the canvas must dominate. */
  function fitPadding() {
    return (canvasContainer.clientWidth < 560 || canvasContainer.clientHeight < 480) ? 12 : 24;
  }

  function computeSize() {
    // client metrics, NOT getBoundingClientRect: the container carries the
    // zoom/pan CSS transform, and a transformed rect would bake the current
    // zoom factor into the canvas dimensions.
    const padding = fitPadding();
    // Floor 220 (was 300): on short viewports a taller floor just forces
    // letterboxing that shrinks the visible paper instead of protecting it.
    canvasWidth = Math.max(220, Math.min(Math.floor(canvasContainer.clientWidth - padding * 2), 4000));
    canvasHeight = Math.max(220, Math.min(Math.floor(canvasContainer.clientHeight - padding * 2), 4000));
  }

  /**
   * Scale the VIEW so the canvas fits the available space (letterboxing
   * instead of rebuilding). screenToCanvas derives zoom from the live rect,
   * so input stays aligned under any fit factor.
   */
  function updateFitScale() {
    if (!window.Zoom || !window.Zoom.setBaseScale) return;
    const padding = fitPadding();
    const availW = canvasContainer.clientWidth - padding * 2;
    const availH = canvasContainer.clientHeight - padding * 2;
    if (availW <= 0 || availH <= 0 || !canvasWidth || !canvasHeight) return;
    const fit = Math.min(availW / canvasWidth, availH / canvasHeight, 1);
    window.Zoom.setBaseScale(fit);
  }

  function applyDisplaySize() {
    displayCanvas.style.width = canvasWidth + 'px';
    displayCanvas.style.height = canvasHeight + 'px';
    displayCanvas.width = canvasWidth * dpr;
    displayCanvas.height = canvasHeight * dpr;
  }

  function resize() {
    if (!canvasContainer || !displayCanvas) return;

    // Once the user has drawn, the artwork's logical size is FIXED for the
    // session: a viewport change (URL bar collapse, keyboard, rotation) only
    // re-fits the view. Rebuilding here used to wipe undo history, crop
    // content, and — worse — recreate layer contexts without their dpr
    // scale, landing every subsequent stroke at 1/dpr of the touch point.
    if (contentDirty || strokeActive || canUndo() || canRedo()) {
      updateFitScale();
      return;
    }

    const oldW = canvasWidth, oldH = canvasHeight;
    const oldDpr = dpr;
    computeSize();
    dpr = window.devicePixelRatio || 1;
    // Spurious resizes (mobile browser chrome show/hide) must not thrash
    if (isInitialized && canvasWidth === oldW && canvasHeight === oldH && dpr === oldDpr) {
      updateFitScale();
      return;
    }

    // The canvas is untouched — rebuild every layer blank at the ideal size.
    if (symStrokeActive) clearStrokeBuffer();
    applyDisplaySize();

    layers.forEach((layer) => {
      layer.canvas = makeLayerCanvas();
      layer.encoded = null;
      layer.ctx = layer.canvas.getContext('2d', { willReadFrequently: true });
      setupLayerCtx(layer.ctx);
      if (layer.isBackground) {
        layer.ctx.fillStyle = '#FFFFFF';
        layer.ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      }
    });

    resetHistory();
    layers.forEach((l) => baselines.set(l.id, layerSnapshot(l)));

    updateFitScale();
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

  /** Standard drawing state for a layer context — tools draw in logical px.
      MUST be applied to every context tools can receive; a context without
      the dpr scale renders strokes at 1/dpr of the touch position. */
  function setupLayerCtx(ctx, scale) {
    scale = scale || dpr;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.imageSmoothingEnabled = true;
  }

  function createLayer(name, isBackground) {
    const canvas = makeLayerCanvas();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    setupLayerCtx(ctx);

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
      isBackground: !!isBackground,
      encoded: null   // PNG data URL of the current pixels, once exported
    };
  }

  /** The picture changed in a way a saved project must record. */
  function markChanged() {
    contentDirty = true;
    revision += 1;
    if (contentChangedCb) contentChangedCb();
  }

  function markPixelsChanged(layer) {
    layer.encoded = null;
    markChanged();
  }

  function addLayer(name) {
    if (layers.length >= MAX_LAYERS) return null;
    // A reopened project may already use the next number
    let number = nextLayerId;
    while (layers.some((l) => l.name === `Layer ${number}`)) number += 1;
    const layer = createLayer(name || `Layer ${number}`, false);
    layers.push(layer);
    activeLayerId = layer.id;
    baselines.set(layer.id, layerSnapshot(layer));
    markChanged();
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
    markChanged();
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
      const changed = activeLayerId !== id;
      activeLayerId = id;
      if (changed) markChanged();
      notifyLayersChanged();
    }
  }

  function setLayerVisible(id, visible) {
    const layer = getLayer(id);
    if (!layer) return;
    const changed = layer.visible !== !!visible;
    layer.visible = !!visible;
    if (changed) markChanged();
    composite();
    notifyLayersChanged();
  }

  function setLayerOpacity(id, opacity) {
    const layer = getLayer(id);
    if (!layer) return;
    const next = Math.max(0, Math.min(1, opacity));
    const changed = layer.opacity !== next;
    layer.opacity = next;
    // No layers-changed notice: re-rendering would drop the slider mid-drag
    if (changed) markChanged();
    composite();
  }

  /** Move a layer one step up (towards front) or down. dir: +1 | -1 */
  function moveLayer(id, dir) {
    const idx = layers.findIndex((l) => l.id === id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= layers.length) return;
    [layers[idx], layers[target]] = [layers[target], layers[idx]];
    markChanged();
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

    markPixelsChanged(bottom);
    composite();
    notifyLayersChanged();
  }

  /** Reset to a single white background layer (New Drawing / gallery load). */
  function resetToSingleLayer() {
    layers = [];
    baselines.clear();
    resetHistory();
    replaceStickers([]);
    contentDirty = false;
    revision += 1;

    // The canvas is now provably untouched — re-establish the ideal geometry
    // for the current viewport. Resizes that happened while artwork existed
    // only fit-scaled the view; without this, a New Drawing after rotating
    // would inherit the stale pre-rotation size and dpr forever.
    if (isInitialized) {
      computeSize();
      dpr = window.devicePixelRatio || 1;
      applyDisplaySize();
      updateFitScale();
    }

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
  // Stickers
  // ═══════════════════════════════════════════════════════════

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  /** Screen px per logical px, read live so it is right under any zoom or fit. */
  function getViewScale() {
    const rect = displayCanvas.getBoundingClientRect();
    return (rect.width > 0 && canvasWidth > 0) ? rect.width / canvasWidth : 1;
  }

  /** cb runs when the sticker list or the selection may have changed. */
  function onStickersChanged(cb) { stickersChangedCb = cb; }

  function notifyStickersChanged() {
    if (stickersChangedCb) stickersChangedCb();
  }

  /** Swap in a whole new picture's stickers. */
  function replaceStickers(list) {
    stickers = list;
    heldSticker = null;
    selectedStickerId = null;
    notifyStickersChanged();
  }

  function withSticker(sticker) {
    return stickers.some((s) => s.id === sticker.id)
      ? stickers.map((s) => (s.id === sticker.id ? sticker : s))
      : [...stickers, sticker];
  }

  function setStickerFont(ctx, size) {
    ctx.font = `${size}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function drawStickers(ctx, list) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    for (const s of list) {
      ctx.globalAlpha = s.opacity;
      setStickerFont(ctx, s.size);
      ctx.fillText(s.emoji, s.x, s.y);
    }
    ctx.restore();
  }

  /** Painted bounds; reach is the least distance covered on every side. */
  function stickerBox(s, reach) {
    let m = stickerMetrics.get(s.emoji);
    if (!m) {
      displayCtx.save();
      setStickerFont(displayCtx, 100);
      const t = displayCtx.measureText(s.emoji);
      displayCtx.restore();
      m = {
        left: t.actualBoundingBoxLeft / 100, right: t.actualBoundingBoxRight / 100,
        top: t.actualBoundingBoxAscent / 100, bottom: t.actualBoundingBoxDescent / 100
      };
      stickerMetrics.set(s.emoji, m);
    }
    return {
      left: s.x - Math.max(m.left * s.size, reach), right: s.x + Math.max(m.right * s.size, reach),
      top: s.y - Math.max(m.top * s.size, reach), bottom: s.y + Math.max(m.bottom * s.size, reach)
    };
  }

  /** Topmost sticker at a point. Exact bounds win; reach helps with tiny ones. */
  function stickerAt(x, y, reach) {
    for (const slack of [0, reach || 0]) {
      for (let i = stickers.length - 1; i >= 0; i--) {
        const b = stickerBox(stickers[i], slack);
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return stickers[i];
      }
    }
    return null;
  }

  /** A sticker that is not in the picture yet. Null when the paper is full. */
  function newSticker(emoji, x, y, size, opacity) {
    if (stickers.length >= MAX_STICKERS) return null;
    return { id: nextStickerId++, emoji, x, y, size, opacity };
  }

  /** Preview a new or changed sticker. Its centre always stays on the paper. */
  function holdSticker(sticker) {
    heldSticker = {
      ...sticker,
      x: clamp(sticker.x, 0, canvasWidth),
      y: clamp(sticker.y, 0, canvasHeight),
      size: clamp(sticker.size, MIN_STICKER_SIZE, MAX_STICKER_SIZE)
    };
  }

  /** Let go of the preview: keep it (selected, one undo step) or drop it.
      Returns true only if the picture changed. */
  function releaseSticker(keep) {
    const held = heldSticker;
    heldSticker = null;
    if (!held) return false;
    let changed = false;
    if (keep) {
      const old = stickers.find((s) => s.id === held.id);
      changed = !old || old.x !== held.x || old.y !== held.y || old.size !== held.size;
      if (changed) {
        const before = stickers;
        stickers = withSticker(held);
        markChanged();
        pushHistory({ stickers: true, before, after: stickers });
      }
      selectedStickerId = held.id;
    }
    composite();
    notifyStickersChanged();
    return changed;
  }

  function getSelectedSticker() {
    return stickers.find((s) => s.id === selectedStickerId) || null;
  }

  function deselectSticker() {
    if (selectedStickerId === null) return;
    selectedStickerId = null;
    composite();
    notifyStickersChanged();
  }

  function resizedSticker(factor) {
    const s = getSelectedSticker();
    if (!s) return null;
    const size = factor > 1
      ? Math.min(MAX_STICKER_SIZE, s.size * factor)
      : Math.max(Math.min(s.size, SHRINK_LIMIT), s.size * factor);
    return size === s.size ? null : { ...s, size };
  }

  function canResizeSticker(factor) { return !!resizedSticker(factor); }

  function resizeSelectedSticker(factor) {
    const next = resizedSticker(factor);
    if (!next) return false;
    holdSticker(next);
    return releaseSticker(true);
  }

  /** Take the selected sticker out of the picture: one undo step. */
  function removeSelectedSticker() {
    const s = getSelectedSticker();
    if (!s || heldSticker) return false;
    const before = stickers;
    stickers = stickers.filter((other) => other.id !== s.id);
    selectedStickerId = null;
    markChanged();
    pushHistory({ stickers: true, before, after: stickers });
    composite();
    notifyStickersChanged();
    return true;
  }

  /** Selection outline: display canvas only, never part of an export. */
  function drawStickerSelection(ctx) {
    const s = heldSticker || getSelectedSticker();
    if (!s) return;
    const px = 1 / getViewScale();   // one screen px, whatever the zoom
    const b = stickerBox(s, 0);
    const pad = 6 * px;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = '#6A85BA';
    ctx.setLineDash([8 * px, 6 * px]);
    ctx.strokeRect(b.left - pad, b.top - pad, b.right - b.left + pad * 2, b.bottom - b.top + pad * 2);
    ctx.restore();
  }

  /** Validate a project's optional sticker list; absent in older projects. */
  function readStickers(stored, width, height) {
    if (stored === undefined) return [];
    const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
    if (!Array.isArray(stored) || stored.length > MAX_STICKERS) throw new Error('Project stickers are invalid');
    return stored.map((s) => {
      if (!s || typeof s.emoji !== 'string' || !s.emoji.trim() || s.emoji.length > MAX_EMOJI_LENGTH ||
          !within(s.x, 0, width) || !within(s.y, 0, height) ||
          !within(s.size, MIN_STICKER_SIZE, MAX_STICKER_SIZE) || !within(s.opacity, 0, 1)) {
        throw new Error('Project sticker is invalid');
      }
      return { id: nextStickerId++, emoji: s.emoji, x: s.x, y: s.y, size: s.size, opacity: s.opacity };
    });
  }

  // ═══════════════════════════════════════════════════════════
  // Editable projects
  // ═══════════════════════════════════════════════════════════

  /** cb runs after any pixel or layer-metadata change (not after a reset). */
  function onContentChanged(cb) {
    contentChangedCb = cb;
  }

  function getRevision() { return revision; }

  function assertProjectSize(width, height, count) {
    if (!(width > 0 && height > 0) || width * height > MAX_LAYER_PIXELS ||
        width * height * count > MAX_PROJECT_PIXELS) {
      throw new Error('Picture is too large for an editable project');
    }
  }

  /** PNG of one layer. Cached, so a save only re-encodes layers that changed. */
  function encodeLayer(layer) {
    if (layer.encoded && !strokeActive) return layer.encoded;
    const image = layer.canvas.toDataURL('image/png');
    if (!image.startsWith(PNG_PREFIX)) throw new Error('Layer could not be encoded');
    if (!strokeActive) layer.encoded = image;
    return image;
  }

  /** Storable copy of the whole layer stack. Synchronous, so it can never mix
      two states of the picture. Throws rather than return a partial project. */
  function snapshotProject() {
    const { width: pixelWidth, height: pixelHeight } = layers[0].canvas;
    assertProjectSize(pixelWidth, pixelHeight, layers.length);
    return {
      version: PROJECT_VERSION,
      width: canvasWidth,
      height: canvasHeight,
      dpr,
      pixelWidth,
      pixelHeight,
      activeLayer: layers.findIndex((l) => l.id === activeLayerId),
      layers: layers.map((layer) => ({   // bottom → top
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        background: layer.isBackground,
        image: encodeLayer(layer)
      })),
      // Optional field: left out when empty, like projects from before stickers
      ...(stickers.length ? {
        stickers: stickers.map(({ emoji, x, y, size, opacity }) => ({ emoji, x, y, size, opacity }))
      } : {})
    };
  }

  /** Load and fully decode an image; rejects instead of yielding a blank one. */
  function decodeImage(src) {
    return new Promise((resolve, reject) => {
      if (typeof src !== 'string' || !src.startsWith('data:image/')) {
        reject(new Error('Not a stored picture'));
        return;
      }
      const img = new Image();
      const timer = setTimeout(() => reject(new Error('Picture took too long to open')), 20000);
      const fail = (error) => { clearTimeout(timer); reject(error); };
      img.onerror = () => fail(new Error('Picture could not be decoded'));
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) { fail(new Error('Picture is empty')); return; }
        (img.decode ? img.decode() : Promise.resolve())
          .then(() => { clearTimeout(timer); resolve(img); }, fail);
      };
      img.src = src;
    });
  }

  /** Check a layer PNG's size from its header, before spending memory on it. */
  function assertLayerPNG(image, width, height) {
    if (typeof image !== 'string' || !image.startsWith(PNG_PREFIX) ||
        image.length > width * height * 6 + 4096 ||
        (image.length - PNG_PREFIX.length) % 4 !== 0) {
      throw new Error('Layer picture is invalid');
    }
    const head = atob(image.slice(PNG_PREFIX.length, PNG_PREFIX.length + 32));
    const uint32 = (at) => [0, 1, 2, 3].reduce((n, i) => n * 256 + head.charCodeAt(at + i), 0);
    if (head.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || uint32(16) !== width || uint32(20) !== height) {
      throw new Error('Layer picture has the wrong size');
    }
    if (!atob(image.slice(-16)).includes('IEND')) throw new Error('Layer picture is incomplete');
  }

  /**
   * Validate and decode a stored project WITHOUT touching the live picture.
   * Rejects if anything is off; pass the result to commitProject().
   */
  async function prepareProject(project) {
    if (!project || project.version !== PROJECT_VERSION) throw new Error('Unsupported project version');
    const { width, height, dpr: scale, pixelWidth, pixelHeight, activeLayer, layers: stored } = project;
    const validSide = (n) => Number.isInteger(n) && n > 0 && n <= MAX_SIDE;
    if (!validSide(width) || !validSide(height) || !Number.isFinite(scale) || scale <= 0 ||
        pixelWidth !== Math.floor(width * scale) || pixelHeight !== Math.floor(height * scale)) {
      throw new Error('Project size is invalid');
    }
    if (!Array.isArray(stored) || stored.length < 1 || stored.length > MAX_LAYERS ||
        !Number.isInteger(activeLayer) || activeLayer < 0 || activeLayer >= stored.length) {
      throw new Error('Project layers are invalid');
    }
    assertProjectSize(pixelWidth, pixelHeight, stored.length);
    for (const layer of stored) {
      if (!layer || typeof layer.name !== 'string' || typeof layer.visible !== 'boolean' ||
          !Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) {
        throw new Error('Project layer settings are invalid');
      }
      assertLayerPNG(layer.image, pixelWidth, pixelHeight);
    }
    const preparedStickers = readStickers(project.stickers, width, height);

    const prepared = [];
    for (const layer of stored) {   // one at a time keeps peak memory down
      const img = await decodeImage(layer.image);
      if (img.naturalWidth !== pixelWidth || img.naturalHeight !== pixelHeight) {
        throw new Error('Layer picture has the wrong size');
      }
      const canvas = document.createElement('canvas');
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Not enough memory for this project');
      ctx.drawImage(img, 0, 0);
      const baseline = ctx.getImageData(0, 0, pixelWidth, pixelHeight);
      setupLayerCtx(ctx, scale);
      prepared.push({
        baseline,
        layer: {
          name: layer.name, canvas, ctx, visible: layer.visible, opacity: layer.opacity,
          isBackground: layer.background === true, encoded: layer.image
        }
      });
    }
    return { width, height, dpr: scale, activeLayer, layers: prepared, stickers: preparedStickers };
  }

  /** Swap in a prepared project at its own geometry (the view is re-fitted). */
  function commitProject(prepared) {
    if (symStrokeActive) clearStrokeBuffer();
    canvasWidth = prepared.width;
    canvasHeight = prepared.height;
    dpr = prepared.dpr;
    resetHistory();
    baselines.clear();
    layers = prepared.layers.map(({ layer, baseline }) => {
      const restored = { id: nextLayerId++, ...layer };
      baselines.set(restored.id, baseline);
      return restored;
    });
    activeLayerId = layers[prepared.activeLayer].id;
    replaceStickers(prepared.stickers);
    applyDisplaySize();
    updateFitScale();
    markChanged();
    composite();
    notifyLayersChanged();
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
    drawStickers(displayCtx, heldSticker ? withSticker(heldSticker) : stickers);
    drawStickerSelection(displayCtx);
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

  /** Sample the COMPOSITE color at logical coords (for the eyedropper).
      Reads via a 1×1 CPU scratch canvas: getImageData directly on the
      display canvas would demote it to software rendering in Chromium
      after two readbacks, making every composite CPU-bound. */
  let pickCtx = null;
  function getPixel(x, y) {
    const px = Math.max(0, Math.min(displayCanvas.width - 1, Math.floor(x * dpr)));
    const py = Math.max(0, Math.min(displayCanvas.height - 1, Math.floor(y * dpr)));
    if (!pickCtx) {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      pickCtx = c.getContext('2d', { willReadFrequently: true });
    }
    pickCtx.clearRect(0, 0, 1, 1);
    pickCtx.drawImage(displayCanvas, px, py, 1, 1, 0, 0, 1, 1);
    const d = pickCtx.getImageData(0, 0, 1, 1).data;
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
    if (entry.stickers) return 0;   // a few shared references, bounded by MAX_UNDO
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
      markPixelsChanged(layer);
      return;
    }

    const rect = diffRect(baseline, current, current.width, current.height);
    if (!rect) return; // nothing changed — no phantom undo step

    markPixelsChanged(layer);
    const entry = {
      layerId: layer.id,
      rect,
      before: extractPatch(baseline, rect),
      after: extractPatch(current, rect)
    };
    baselines.set(layer.id, current);
    pushHistory(entry);
  }

  /** Add one undo step (pixels or stickers), dropping redo and old overflow. */
  function pushHistory(entry) {
    undoStack.push(entry);
    historyBytes += entryBytes(entry);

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
    if (entry.stickers) {
      stickers = patch;
      markChanged();
      notifyStickersChanged();
      return true;
    }
    const layer = getLayer(entry.layerId);
    if (!layer) return false;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(patch, entry.rect.x, entry.rect.y);
    layer.ctx.restore();
    const baseline = baselines.get(entry.layerId);
    if (baseline) applyPatch(baseline, patch, entry.rect);
    markPixelsChanged(layer);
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
    drawStickers(fctx, stickers);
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
    markPixelsChanged(getActiveLayer());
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

  /** True once real content has been committed (autosave's "non-blank" signal). */
  function isDirty() { return contentDirty; }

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
    markPixelsChanged(layer);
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
    // stickers
    getViewScale,
    onStickersChanged,
    stickerAt,
    newSticker,
    holdSticker,
    releaseSticker,
    getSelectedSticker,
    deselectSticker,
    canResizeSticker,
    resizeSelectedSticker,
    removeSelectedSticker,
    // editable projects
    onContentChanged,
    getRevision,
    snapshotProject,
    prepareProject,
    commitProject,
    decodeImage,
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
    isDirty,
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

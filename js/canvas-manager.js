/**
 * Canvas Manager — Core engine for Rainbow Attic
 *
 * v2: true layer engine.
 *  - The visible #mainCanvas is a *display* canvas: it receives pointer
 *    events and shows the composite of all layers. Tools never draw on it.
 *  - Each layer is an offscreen canvas at full device resolution. Tools draw
 *    onto the ACTIVE layer's context, then the engine composites layers
 *    (respecting visibility + opacity) onto the display canvas. During a
 *    stroke this runs on a requestAnimationFrame loop so interval-based
 *    tools (spray) stay live; otherwise composites happen on demand.
 *  - Undo/redo is delta-based and layer-aware: each entry stores only what
 *    changed in each 64×64 tile of one layer, as before/after pixel patches
 *    diffed against a per-layer baseline snapshot. Memory follows the ink, not
 *    its bounding box, so diagonal and mirrored strokes stay cheap. Capped by a
 *    byte budget. Layer structure ops (add/delete/merge) are not undoable;
 *    deleting a layer purges its history entries.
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
  const WHITE = 0xFFFFFFFF;               // one opaque white pixel

  // ── Outline layer ──────────────────────────────────────────
  // A coloring page's line art, kept apart from the paint layers so no tool can
  // smudge or erase it: { name, canvas, ctx, visible, encoded, mask }. The mask
  // has one byte per device px: 1 = line ("wall"), 0 = open paper.
  let outlineLayer = null;
  const WALL_MIN_ALPHA = 48;
  const WALL_MAX_BRIGHTNESS = 200;        // darkest channel below this = a line
  const WALL_NUDGE = 4;                   // device px a touch on a line may move to open paper

  // Magic Lines: a stroke stays inside the outlined region it started in.
  let magicLines = false;
  let activeRegionMask = null;            // Uint8Array, 1 = inside; null = not clipping
  let regionBaseline = null;              // that layer's pixels from before the stroke
  let regionLayerId = null;
  let reopenedInStroke = false;           // this stroke moves earlier ink; never clip it

  // ── Stickers ───────────────────────────────────────────────
  // Movable objects drawn above all layers: { id, emoji, x, y, size, opacity }
  // in logical px, bottom → top. Optional, left out when unused: svgId (one of
  // our own drawings, with the emoji as fallback) and rotation (radians).
  // Neither the list nor its objects are ever mutated, so undo entries can
  // simply keep references to old lists.
  const MAX_STICKERS = 200;
  const MIN_STICKER_SIZE = 4;
  const SHRINK_LIMIT = 24;                // "Smaller" stops while still easy to grab
  const MAX_STICKER_SIZE = 400;
  const MAX_EMOJI_LENGTH = 32;            // UTF-16 units; joined emoji are long
  const MAX_SVG_ID_LENGTH = 40;
  const DUPLICATE_OFFSET = 24;            // logical px, so a copy is never mistaken for the original
  let stickers = [];
  let heldSticker = null;                 // live preview under the finger, not yet part of the picture
  let selectedStickerId = null;
  let nextStickerId = 1;
  let stickersChangedCb = null;
  const stickerMetrics = new Map();       // emoji → ink box relative to size 1
  const SVG_METRICS = { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5 };   // drawings fill a square

  // ── History ────────────────────────────────────────────────
  // Entries are layer pixel patches ({ layerId, tiles, bytes }) or whole
  // sticker lists ({ stickers: true, before, after, bytes: 0 }). Each tile is
  // { tx, ty, tw, th, before, after }: the changed part of one grid tile, in
  // device px, with one Uint32 per pixel.
  const undoStack = [];
  const redoStack = [];
  const MAX_UNDO = 50;
  const TILE_SIZE = 64;
  const DIRTY_MARGIN = 2;      // device px, covers anti-aliased edges
  let historyBytes = 0;
  const baselines = new Map(); // layerId → full ImageData mirror, updated in place
  let tileScratch = null;      // reusable TILE_SIZE² ImageData (16 KB)
  // Where the active layer may differ from its baseline, as hinted by
  // markDirtyRect. Without a hint, or when a hint can't be trusted to cover all
  // unsaved ink (dirtyAnywhere), the whole layer is scanned.
  let dirtyHint = null;        // { left, top, right, bottom } in device px
  let dirtyAnywhere = false;

  // ── Compositing ────────────────────────────────────────────
  let rafId = null;
  let strokeActive = false;

  // The active tool's own guides (e.g. shape handles): display canvas only.
  let toolOverlay = null;
  let drawingOverlay = false;
  let guidesFrame = null;

  // ── Symmetry ───────────────────────────────────────────────
  // A symmetric stroke is drawn to an offscreen buffer; the buffer is mirrored
  // N ways live (composite) and baked into the active layer on stroke end. This
  // keeps it tool-agnostic — any brush "just works" mirrored.
  const symmetry = { mode: 'off', segments: 6 }; // off|vertical|horizontal|quad|radial
  let strokeBuffer = null, strokeBufferCtx = null;
  let symStrokeActive = false;

  // ── View fit ───────────────────────────────────────────────
  const MAX_FIT = 2;           // enlarging further only shows the pixels
  let fitScale = 1;            // the scale last handed to Zoom
  let refitFrame = null;
  let paperHeld = null;        // the space without the sticker tray while it is open: see holdPaper
  let beforeRefitCb = null;

  // ── Paper shape ────────────────────────────────────────────
  // The paper follows the screen, or keeps a chosen shape (width / height).
  const MIN_SIDE = 220;
  let paperShape = null;       // null = follows the screen
  // Turning the device adds blank paper around a picture that no longer fills
  // the screen. `home` is the picture without that addition: its corner in
  // device px, its size in logical px. Null when nothing was added. The addition
  // only becomes part of the picture (saved, shared) once something is on it.
  let home = null;
  // Where each sticker was when paper was added, so that it returns there without
  // rounding, and whether the picture's edge had already cut it off. Such a
  // sticker stays cut off, as drawn lines do. A changed sticker is a new object.
  let homeSpots = new WeakMap();   // sticker → { x, y, isCut }
  const WELL_FILLED = 0.85;    // share of the space a picture may leave as it is
  const MAX_GROWN_PIXELS = 8 * 1e6;    // device px; more makes strokes lag on tablets
  const MAX_GROWN_TOTAL = 24 * 1e6;    // the same for all layers together
  let settle = null;           // resize(), once the size has stopped changing
  let followLater = false;     // a stroke was in the way
  let followedWidth = 0;       // window width the paper last followed
  let paperMovedCb = null;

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
    followedWidth = window.innerWidth;

    // The view follows every size change at once, or an unfolding screen shows
    // the picture jumping. Rebuilding blank paper waits for the size to settle.
    settle = debounce(resize, 200);
    window.addEventListener('resize', () => {
      if (refitFrame === null) {
        refitFrame = requestAnimationFrame(() => { refitFrame = null; refitView(); });
      }
      settle();
    });
    // The container also changes size WITHOUT a window resize: mode switch
    // (toolbar height), bottom bar appearing, panel rail width changes.
    // ResizeObserver fires after layout settles, which also covers rotations
    // where the final window resize lands before dimensions stabilize. It runs
    // at most once a frame, before that frame is painted.
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        refitView();
        settle();
      }).observe(container);
    }
    // Handles are sized in screen px and depend on the mode, so zooming (inline
    // style, then the easing class) or switching modes must repaint them.
    const repaint = new MutationObserver(repaintGuides);
    repaint.observe(container, { attributes: true, attributeFilter: ['style', 'class'] });
    repaint.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return { canvas: displayCanvas, ctx: displayCtx };
  }

  /** Breathing room around the paper. Tight on small/short screens
      (landscape phones) — there the canvas must dominate. */
  function fitPadding() {
    return (canvasContainer.clientWidth < 560 || canvasContainer.clientHeight < 480) ? 12 : 24;
  }

  /** Whether the paper is held and the screen is still the one it was held on. */
  function isHeldHere() {
    return paperHeld?.screen === window.innerWidth + 'x' + window.innerHeight;
  }

  /** The space for the paper, not counting a tray that has borrowed some of it. */
  function paperSpace() {
    return isHeldHere() ? paperHeld : { width: canvasContainer.clientWidth, height: canvasContainer.clientHeight };
  }

  function computeSize() {
    home = null;
    // client metrics, NOT getBoundingClientRect: the container carries the
    // zoom/pan CSS transform, and a transformed rect would bake the current
    // zoom factor into the canvas dimensions.
    const padding = fitPadding();
    // The floor stays low: on short viewports a taller one just forces
    // letterboxing that shrinks the visible paper instead of protecting it.
    const side = (n) => Math.max(MIN_SIDE, Math.min(Math.floor(n), MAX_SIDE));
    // New paper made behind the tray gets the space it will have afterwards
    const space = paperSpace();
    const spaceW = space.width - padding * 2;
    const spaceH = space.height - padding * 2;
    // In a space lower than the floor both sides grow, so the paper still fills it
    const enlarge = clamp(MIN_SIDE / Math.max(1, Math.min(spaceW, spaceH)), 1, 2);
    let width = side(spaceW * enlarge);
    let height = side(spaceH * enlarge);
    if (paperShape !== null) {
      // As much paper as the screen would give, so a chosen shape has about the
      // same detail and brush size whichever way the device is held
      const tall = Math.sqrt(width * height / paperShape);
      const grow = Math.max(1, MIN_SIDE / Math.min(tall, tall * paperShape));
      width = side(tall * grow * paperShape);
      height = side(tall * grow);
    }
    canvasWidth = width;
    canvasHeight = height;
  }

  /** The view scale that fits the paper to its space, or 0 if there is none. */
  function measureFit() {
    const padding = fitPadding();
    const availW = canvasContainer.clientWidth - padding * 2;
    const availH = canvasContainer.clientHeight - padding * 2;
    if (availW <= 0 || availH <= 0 || !canvasWidth || !canvasHeight) return 0;
    return Math.min(availW / canvasWidth, availH / canvasHeight, MAX_FIT);
  }

  /**
   * Scale the VIEW so the canvas fits the available space (letterboxing
   * instead of rebuilding). screenToCanvas derives zoom from the live rect,
   * so input stays aligned under any fit factor.
   */
  function updateFitScale() {
    if (!window.Zoom || !window.Zoom.setBaseScale) return;
    const fit = measureFit();
    if (!fit) return;
    fitScale = fit;
    window.Zoom.setBaseScale(fit);
  }

  /** The space changed around the same picture: fit it again. */
  function refitView() {
    const fit = measureFit();
    if (!fit || Math.abs(fit - fitScale) < 1e-4) return;
    if (beforeRefitCb) beforeRefitCb();
    updateFitScale();
  }

  /** Register cb to run before the view scale changes around a picture, so a
      stroke can end where the paper still is. Swapping in another picture sets
      its scale without this: by then the old one is gone. */
  function onBeforeRefit(cb) {
    beforeRefitCb = cb;
  }

  function applyDisplaySize() {
    displayCanvas.style.width = canvasWidth + 'px';
    displayCanvas.style.height = canvasHeight + 'px';
    displayCanvas.width = canvasWidth * dpr;
    displayCanvas.height = canvasHeight * dpr;
  }

  /** While held, the paper keeps its size and only the view is fitted: a tray
      that borrows some of its space must not leave the child with less paper.
      Call it with true before the tray takes its space, with false once it is gone. */
  function holdPaper(on) {
    if (!!paperHeld === !!on || !canvasContainer) return;
    paperHeld = on ? {
      width: canvasContainer.clientWidth, height: canvasContainer.clientHeight,
      screen: window.innerWidth + 'x' + window.innerHeight
    } : null;
    if (!on) settle?.();
  }

  function resize() {
    if (!canvasContainer || !displayCanvas) return;
    if (paperHeld) {
      refitView();
      // Folding with the stickers open holds the paper before it has followed.
      // It still takes the shape it would have here without the tray.
      if (!isHeldHere() || window.innerWidth === followedWidth) return;
    }

    // Once the user has drawn, a viewport change (URL bar collapse, keyboard,
    // rotation) must never rebuild the paper: that would wipe the picture and
    // its undo history. The view is fitted again, and blank paper may be added.
    if (paperShape !== null || contentDirty || strokeActive || canUndo() || canRedo()) {
      refitView();
      followSpace();
      return;
    }
    followedWidth = window.innerWidth;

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
    releaseStrokeBuffer();
    clearRegionClip();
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
  // Paper that follows the screen
  // ═══════════════════════════════════════════════════════════

  /** Register cb(dx, dy, isStepGone, previousRevision) for when everything on the paper has moved by that many
      logical px, because paper was added or taken away on the left or top.
      isStepGone: the latest undo step went with that paper.
      previousRevision: the revision before an explicit paper change. */
  function onPaperMoved(cb) {
    paperMovedCb = cb;
  }

  function isTyping() {
    const field = document.activeElement;
    return !!field && (field.tagName === 'TEXTAREA' || (field.tagName === 'INPUT' &&
      !/^(range|checkbox|radio|color|file|button)$/.test(field.type)));
  }

  /** Give a picture that no longer suits the screen blank paper on the sides
      that stay empty, or take it away again. The picture itself is never
      cropped, stretched or changed. */
  function followSpace() {
    if (paperShape !== null) return;
    if (strokeActive || heldSticker) { followLater = true; return; }
    followLater = false;
    // A keyboard takes height only. The paper must not change behind it.
    if (isTyping() && window.innerWidth === followedWidth) return;
    followedWidth = window.innerWidth;
    settleHome();
    const next = paperForSpace();
    if (!next || (next.width === canvasWidth && next.height === canvasHeight)) return;
    try {
      reshapePaper(next.width, next.height);
    } catch (error) {
      console.warn('The paper keeps its shape:', error);   // e.g. out of memory
    }
  }

  /** The size the paper should have now, or null if there is no space. */
  function paperForSpace() {
    const padding = fitPadding();
    const space = paperSpace();
    const spaceW = space.width - padding * 2;
    const spaceH = space.height - padding * 2;
    if (spaceW <= 0 || spaceH <= 0) return null;
    const fit = (w, h) => Math.min(spaceW / w, spaceH / h, MAX_FIT);
    const share = (w, h) => (w * h * fit(w, h) ** 2) / (spaceW * spaceH);

    const { width, height } = home || { width: canvasWidth, height: canvasHeight };
    if (share(width, height) >= WELL_FILLED) return { width, height };
    // A browser bar that slides away is no reason to do it all again
    if (home && share(canvasWidth, canvasHeight) > 0.97) return { width: canvasWidth, height: canvasHeight };

    const scale = fit(width, height);
    let growX = Math.max(1, Math.min(spaceW / scale, MAX_SIDE) / width);
    let growY = Math.max(1, Math.min(spaceH / scale, MAX_SIDE) / height);
    const room = Math.max(1, paperBudget() / (width * height * dpr * dpr));
    if (growX * growY > room) {
      const part = Math.log(room) / Math.log(growX * growY);
      growX **= part;
      growY **= part;
    }
    return {
      width: Math.max(width, Math.floor(width * growX)),
      height: Math.max(height, Math.floor(height * growY))
    };
  }

  function paperBudget() {
    return Math.min(MAX_GROWN_PIXELS, MAX_GROWN_TOTAL / (layers.length + (outlineLayer ? 1 : 0)));
  }

  /** Size that will be saved, without the empty margins added on a turn. */
  function getPaperSize() {
    settleHome();
    const { width, height } = home || { width: canvasWidth, height: canvasHeight };
    return { width, height, followsScreen: paperShape === null };
  }

  /** A new size or shape is saved with the project. It isn't a new ink step. */
  function choosePaper(shape, dx = 0, dy = 0, isStepGone = false) {
    const previous = revision;
    paperShape = shape;
    if (contentDirty) markChanged();
    paperMovedCb?.(dx, dy, isStepGone, previous);
  }

  /** Explicit paper sizes are in drawing units, just like brushes and stickers.
      An empty request restores "My screen". Zoom never edits the paper. */
  function resizePaper(width, height) {
    if (strokeActive || heldSticker) throw new Error('Finish drawing first.');
    if (width === undefined && height === undefined) {
      if (paperShape !== null) {
        choosePaper(null);
        resize();
      }
    } else {
      const valid = (n) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE;
      if (!valid(width) || !valid(height)) {
        throw new Error(`Choose whole numbers from ${MIN_SIDE} to ${MAX_SIDE}.`);
      }
      const shape = readShape(width / height);
      if (shape === null) throw new Error('Keep the longer side within five times the shorter side.');
      const current = layers[0].canvas;
      const pixels = Math.floor(width * dpr) * Math.floor(height * dpr);
      if (pixels > Math.max(paperBudget(), current.width * current.height)) {
        throw new Error('That’s too much paper for this drawing. Try a smaller size.');
      }
      const changed = width !== canvasWidth || height !== canvasHeight;
      if (changed || home) reshapePaper(width, height, true);
      else if (paperShape !== shape) choosePaper(shape);
    }
    window.Zoom.resetZoom(false);
  }

  /** The picture without added paper, in device px. */
  function homeRect() {
    return home
      ? { x: home.x, y: home.y, width: Math.floor(home.width * dpr), height: Math.floor(home.height * dpr) }
      : { x: 0, y: 0, width: layers[0].canvas.width, height: layers[0].canvas.height };
  }

  /** Added paper that has been used belongs to the picture from then on. */
  function settleHome() {
    if (!home || !usedOutside(homeRect(), true)) return;
    home = null;
    for (const layer of [...layers, outlineLayer]) if (layer) layer.encoded = null;
    if (stickers.some((s) => homeSpots.get(s)?.isCut)) composite();   // whole again
  }

  /** Whether a sticker reaches more than `slack` past a rectangle in device px. */
  function reachesOut(s, { x, y, width, height }, slack) {
    const b = stickerBox(s, 0);
    const cos = Math.cos(s.rotation || 0), sin = Math.sin(s.rotation || 0);
    return [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].some(([cx, cy]) => {
      const px = (s.x + (cx - s.x) * cos - (cy - s.y) * sin) * dpr;
      const py = (s.y + (cx - s.x) * sin + (cy - s.y) * cos) * dpr;
      return px < x - slack || px > x + width + slack || py < y - slack || py > y + height + slack;
    });
  }

  /** Whether a pixel looks like paper: clear, or white however thin on the background. */
  function isBlank(pixel, isBackground) {
    const alpha = pixel >>> 24;
    return alpha === 0 || (isBackground &&
      [0, 8, 16].every((shift) => (255 - ((pixel >>> shift) & 255)) * alpha < 255));
  }

  /** The part of an undo patch that lies on the paper, or null. */
  function cropTile(tile, width, height) {
    const left = Math.max(0, -tile.tx), top = Math.max(0, -tile.ty);
    const tw = Math.min(tile.tw, width - tile.tx) - left, th = Math.min(tile.th, height - tile.ty) - top;
    if (tw <= 0 || th <= 0) return null;
    if (tw === tile.tw && th === tile.th) return tile;
    const crop = (patch) => {
      const part = new Uint32Array(tw * th);
      for (let row = 0; row < th; row++) {
        const from = (top + row) * tile.tw + left;
        part.set(patch.subarray(from, from + tw), row * tw);
      }
      return part;
    };
    return { tx: tile.tx + left, ty: tile.ty + top, tw, th, before: crop(tile.before), after: crop(tile.after) };
  }

  /** Check the layers and both history stacks before discarding any margin.
      Only automatic margins can ignore a sticker cut by the original edge. */
  function usedOutside({ x, y, width, height }, automatic) {
    const right = x + width, bottom = y + height;
    const { width: paperW, height: paperH } = layers[0].canvas;
    const strips = [
      [0, 0, paperW, y], [0, bottom, paperW, paperH - bottom],
      [0, y, x, height], [right, y, paperW - right, height]
    ].filter(([, , w, h]) => w > 0 && h > 0);
    const isUsed = ({ ctx, isBackground }) => strips.some((strip) => {
      const blank = isBackground ? WHITE : 0;
      return new Uint32Array(ctx.getImageData(...strip).data.buffer)
        .some((pixel) => pixel !== blank && !isBlank(pixel, isBackground));
    });
    const isTileOut = ({ tx, ty, tw, th, before, after }, isBackground) => {
      if (tx >= x && ty >= y && tx + tw <= right && ty + th <= bottom) return false;
      return [before, after].some((patch) => patch.some((pixel, i) => {
        const px = tx + i % tw, py = ty + Math.floor(i / tw);
        return (px < x || px >= right || py < y || py >= bottom) && !isBlank(pixel, isBackground);
      }));
    };
    const isOut = (s) => !(automatic && homeSpots.get(s)?.isCut) && reachesOut(s, { x, y, width, height }, .01);
    return stickers.some(isOut) ||
      [...undoStack, ...redoStack].some((entry) => (entry.stickers
        ? entry.before.some(isOut) || entry.after.some(isOut)
        : entry.tiles.some((tile) => isTileOut(tile, getLayer(entry.layerId)?.isBackground)))) ||
      layers.some(isUsed) || (!!outlineLayer && isUsed(outlineLayer));
  }

  /** The pixels on paper of another size, moved by (dx, dy) device px. */
  function movePixels(source, width, height, dx, dy, blank) {
    const moved = new ImageData(width, height);
    const to = new Uint32Array(moved.data.buffer);
    const from = new Uint32Array(source.data.buffer);
    if (blank) to.fill(blank);
    const left = Math.max(0, -dx), right = Math.min(source.width, width - dx);
    for (let y = Math.max(0, -dy); y < Math.min(source.height, height - dy); y++) {
      to.set(from.subarray(y * source.width + left, y * source.width + right), (y + dy) * width + left + dx);
    }
    return moved;
  }

  /** Centre the picture, its layers, stickers and undo steps. Automatic margins
      are temporary. An explicit resize includes them in the exported picture. */
  function reshapePaper(width, height, permanent = false) {
    const old = homeRect();
    const size = home || { width: canvasWidth, height: canvasHeight };
    const paperW = Math.floor(width * dpr), paperH = Math.floor(height * dpr);
    // Align the same centre pixel in both directions. Rounding the delta
    // down twice would shift the picture a pixel on each odd-sized round trip.
    const x = Math.floor(paperW / 2) - Math.floor(old.width / 2);
    const y = Math.floor(paperH / 2) - Math.floor(old.height / 2);
    const dx = x - old.x, dy = y - old.y;
    if (permanent && (width < canvasWidth || height < canvasHeight)) {
      const current = layers[0].canvas;
      const left = Math.max(0, -dx), top = Math.max(0, -dy);
      const kept = {
        x: left, y: top,
        width: Math.min(current.width, paperW - dx) - left,
        height: Math.min(current.height, paperH - dy) - top
      };
      if (usedOutside(kept, false)) {
        throw new Error('That would cut off part of your art or an undo step. Try a larger size.');
      }
    }

    const moveLayer = (layer, blank) => {
      const canvas = document.createElement('canvas');
      canvas.width = paperW;
      canvas.height = paperH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Not enough memory for more paper');
      ctx.putImageData(movePixels(layerSnapshot(layer), paperW, paperH, dx, dy, blank), 0, 0);
      return { canvas, ctx };
    };
    const moved = layers.map((layer) => {
      const blank = layer.isBackground ? WHITE : 0;
      const baseline = baselineFor(layer);
      return {
        layer, ...moveLayer(layer, blank),
        baseline: baseline && movePixels(baseline, paperW, paperH, dx, dy, blank)
      };
    });
    const movedOutline = outlineLayer && moveLayer(outlineLayer, 0);

    // Nothing below fails: the paper changes as a whole or not at all
    releaseStrokeBuffer();
    clearRegionClip();
    const hadHome = !!home;
    const isWhole = width === size.width && height === size.height;
    home = permanent || isWhole ? null : { x, y, width: size.width, height: size.height };
    canvasWidth = width;
    canvasHeight = height;
    for (const { layer, canvas, ctx, baseline } of moved) {
      setupLayerCtx(ctx);
      layer.canvas.width = layer.canvas.height = 0;   // frees its pixels now
      layer.canvas = canvas;
      layer.ctx = ctx;
      baselines.set(layer.id, baseline || layerSnapshot(layer));
    }
    if (outlineLayer) {
      outlineLayer = { ...outlineLayer, ...movedOutline, mask: wallMaskOf(movedOutline.ctx) };
    }
    if (dirtyHint) dirtyAnywhere = true;

    const lists = new Map();   // undo entries share sticker lists
    const spots = new WeakMap();
    const moveSticker = (s) => {
      const spot = hadHome ? homeSpots.get(s) : { x: s.x, y: s.y, isCut: reachesOut(s, old, 0) };
      if (isWhole && spot) return { ...s, x: spot.x, y: spot.y };
      const moved = { ...s, x: clamp(s.x + dx / dpr, 0, width), y: clamp(s.y + dy / dpr, 0, height) };
      if (spot) spots.set(moved, spot);
      return moved;
    };
    const moveList = (list) => {
      if (!lists.has(list)) lists.set(list, list.map(moveSticker));
      return lists.get(list);
    };
    stickers = moveList(stickers);
    const lastStep = undoStack[undoStack.length - 1];
    for (const stack of [undoStack, redoStack]) {
      const kept = stack.filter((entry) => {
        if (entry.stickers) {
          entry.before = moveList(entry.before);
          entry.after = moveList(entry.after);
          return true;
        }
        for (const tile of entry.tiles) { tile.tx += dx; tile.ty += dy; }
        // Paper that is taken away can take rubbed-out blank paper with it
        entry.tiles = entry.tiles.map((tile) => cropTile(tile, paperW, paperH)).filter(Boolean);
        historyBytes -= entry.bytes;
        entry.bytes = entry.tiles.reduce((sum, { before, after }) => sum + before.byteLength + after.byteLength, 0);
        historyBytes += entry.bytes;
        return entry.tiles.length > 0;
      });
      stack.splice(0, stack.length, ...kept);
    }
    homeSpots = spots;
    if (permanent) {
      for (const layer of [...layers, outlineLayer]) if (layer) layer.encoded = null;
    }

    applyDisplaySize();
    updateFitScale();
    const lostStep = lastStep !== undoStack[undoStack.length - 1];
    if (permanent) choosePaper(width / height, dx / dpr, dy / dpr, lostStep);
    else paperMovedCb?.(dx / dpr, dy / dpr, lostStep);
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
    resetDirty();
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
      dirtyAnywhere = true;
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
      if (changed) {
        dirtyAnywhere = true;   // this layer may hold unsaved ink from earlier
        markChanged();
        if (toolOverlay) composite();   // its guides belong to the other layer
      }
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
    clearRegionClip();   // its baseline would wipe what is merged in below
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
    resetDirty();
    baselines.set(bottom.id, layerSnapshot(bottom));

    markPixelsChanged(bottom);
    composite();
    notifyLayersChanged();
  }

  /** Reset to a single white background layer (New Drawing / gallery load).
      shape: width / height of the paper, or nothing for paper that follows the
      screen. */
  function resetToSingleLayer(shape) {
    paperShape = readShape(shape);
    layers = [];
    baselines.clear();
    resetHistory();
    releaseStrokeBuffer();
    outlineLayer = null;
    magicLines = false;
    clearRegionClip();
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
      window.Zoom.resetZoom(false);
    }

    const bg = createLayer('Background', true);
    layers.push(bg);
    activeLayerId = bg.id;
    baselines.set(bg.id, layerSnapshot(bg));

    composite();
    notifyLayersChanged();
  }

  /** A usable paper shape, or null. */
  function readShape(shape) {
    return Number.isFinite(shape) && shape >= 0.2 && shape <= 5 ? shape : null;
  }

  function onLayersChanged(cb) {
    layersChangedCb = cb;
  }

  function notifyLayersChanged() {
    if (layersChangedCb) layersChangedCb();
  }

  // ═══════════════════════════════════════════════════════════
  // On-canvas handles (stickers and shapes share them)
  // ═══════════════════════════════════════════════════════════

  const HANDLE_ZONE = { duplicate: 44, remove: 44, rotate: 44, resize: 48 };   // screen px
  const HANDLE_REACH = 34;    // screen px: keeps every handle clear of the centre
  const HANDLE_RADIUS = 14;   // screen px, painted size

  /**
   * Where the handles of a box centred on (cx, cy) go, in logical px.
   * kinds: which of duplicate | remove | resize | rotate to include.
   * A handle that would hang off the paper is pulled back onto it, unless that
   * would cover the centre, which must always stay free for select and move.
   */
  function layoutHandles(cx, cy, width, height, rotation, kinds) {
    const px = 1 / getViewScale();
    const halfW = Math.max(width / 2 + 6 * px, HANDLE_REACH * px);
    const halfH = Math.max(height / 2 + 6 * px, HANDLE_REACH * px);
    const cos = Math.cos(rotation || 0), sin = Math.sin(rotation || 0);
    const offsets = {
      duplicate: [-halfW, -halfH], remove: [halfW, -halfH],
      resize: [halfW, halfH], rotate: [0, -halfH - 26 * px]
    };
    const edge = HANDLE_RADIUS * px;
    const positions = {};
    for (const kind of kinds) {
      const [dx, dy] = offsets[kind];
      const exact = { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
      const pulled = {
        x: clamp(exact.x, edge, canvasWidth - edge),
        y: clamp(exact.y, edge, canvasHeight - edge)
      };
      const zone = (HANDLE_ZONE[kind] / 2 + 6) * px;
      const coversCentre = Math.abs(pulled.x - cx) < zone && Math.abs(pulled.y - cy) < zone;
      positions[kind] = coversCentre ? exact : pulled;
    }
    return positions;
  }

  /** The handle under a point, or null. Where zones overlap the nearest wins. */
  function hitHandle(positions, x, y) {
    const px = 1 / getViewScale();
    let hit = null, nearest = Infinity;
    for (const kind of Object.keys(positions || {})) {
      const dx = x - positions[kind].x, dy = y - positions[kind].y;
      const zone = HANDLE_ZONE[kind] / 2 * px;
      const distance = Math.hypot(dx, dy);
      if (Math.abs(dx) <= zone && Math.abs(dy) <= zone && distance < nearest) {
        hit = kind;
        nearest = distance;
      }
    }
    return hit;
  }

  /** Paint handles as round badges. ctx must be in logical px. */
  function drawHandles(ctx, positions, cx, cy) {
    const px = 1 / getViewScale();
    const line = (...points) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    // Icons are strokes, not text, so they look the same with any font
    const icons = {
      duplicate() { line([-6, 0], [6, 0]); line([0, -6], [0, 6]); },
      remove() { line([-5, -5], [5, 5]); line([5, -5], [-5, 5]); },
      resize() {
        line([-5, -5], [5, 5]);
        line([-5, 0], [-5, -5], [0, -5]);
        line([5, 0], [5, 5], [0, 5]);
      },
      rotate() {
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 1.65);
        ctx.stroke();
        line([1.1, -9.2], [2.5, -4.9], [-1.8, -3.5]);   // arrowhead on the end of the arc
      }
    };
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (positions.rotate) {
      // The stem stops short of the centre so it never crosses the artwork
      const { x, y } = positions.rotate;
      const length = Math.hypot(x - cx, y - cy) || 1;
      const stem = Math.min(length, 26 * px) / length;
      ctx.strokeStyle = '#6A85BA';
      ctx.lineWidth = 3 * px;
      line([x, y], [x + (cx - x) * stem, y + (cy - y) * stem]);
    }
    for (const kind of Object.keys(positions)) {
      ctx.save();
      ctx.translate(positions[kind].x, positions[kind].y);
      ctx.scale(px, px);   // icons are drawn in screen px
      ctx.beginPath();
      ctx.arc(0, 0, HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = kind === 'remove' ? '#C4505A' : '#6A85BA';
      ctx.stroke();
      icons[kind]();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Let the active tool paint guides over the display (never in an export).
      drawFn(ctx) runs after every composite, in logical px; null removes it. */
  function setToolOverlay(drawFn) {
    const next = typeof drawFn === 'function' ? drawFn : null;
    if (next === toolOverlay) return;
    toolOverlay = next;
    if (!drawingOverlay) composite();   // an overlay may remove itself while drawing
  }

  function drawToolOverlay(ctx) {
    if (!toolOverlay) return;
    drawingOverlay = true;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    try { toolOverlay(ctx); } finally {
      ctx.restore();
      drawingOverlay = false;
    }
  }

  /** Repaint handles, at most once a frame, if any are showing. */
  function repaintGuides() {
    if (guidesFrame !== null || strokeActive || (!toolOverlay && !getSelectedSticker())) return;
    guidesFrame = requestAnimationFrame(() => {
      guidesFrame = null;
      composite();
    });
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
      ctx.save();
      if (home && homeSpots.get(s)?.isCut) {
        const { x, y, width, height } = homeRect();
        ctx.beginPath();
        ctx.rect(x / dpr, y / dpr, width / dpr, height / dpr);
        ctx.clip();
      }
      ctx.translate(s.x, s.y);
      if (s.rotation) ctx.rotate(s.rotation);
      ctx.globalAlpha = s.opacity;
      // false means an unknown drawing, e.g. from a newer version of the app
      const drawn = s.svgId && window.Stickers?.drawOriginal
        && window.Stickers.drawOriginal(ctx, s.svgId, 0, 0, s.size) !== false;
      if (!drawn) {
        setStickerFont(ctx, s.size);
        ctx.fillText(s.emoji, 0, 0);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Painted bounds before rotation; reach is the least distance covered on
      every side. */
  function stickerBox(s, reach) {
    let m = s.svgId ? SVG_METRICS : stickerMetrics.get(s.emoji);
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
        const s = stickers[i];
        const b = stickerBox(s, slack);
        // Turn the point into the sticker's own unrotated frame
        const cos = Math.cos(s.rotation || 0), sin = Math.sin(s.rotation || 0);
        const px = s.x + (x - s.x) * cos + (y - s.y) * sin;
        const py = s.y + (y - s.y) * cos - (x - s.x) * sin;
        if (px >= b.left && px <= b.right && py >= b.top && py <= b.bottom) return s;
      }
    }
    return null;
  }

  function isSvgId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= MAX_SVG_ID_LENGTH;
  }

  /** The optional sticker fields, with unused ones left out entirely. */
  function stickerExtras(svgId, rotation) {
    return {
      ...(isSvgId(svgId) ? { svgId } : {}),
      ...(Number.isFinite(rotation) && rotation !== 0 ? { rotation } : {})
    };
  }

  /** Where the next sticker shows best: the free spot nearest the middle of the
      paper on screen, or the emptiest one when it is full. */
  function openSpot(size) {
    const paper = displayCanvas.getBoundingClientRect();
    const space = canvasContainer.parentElement.getBoundingClientRect();
    const span = (from, to, room) => {
      const inset = Math.min(size / 2, (to - from) / 2, room / 2);
      return [from + inset, to - inset];
    };
    const topLeft = screenToCanvas(Math.max(paper.left, space.left), Math.max(paper.top, space.top));
    const bottomRight = screenToCanvas(Math.min(paper.right, space.right), Math.min(paper.bottom, space.bottom));
    const [left, right] = span(clamp(topLeft.x, 0, canvasWidth), clamp(bottomRight.x, 0, canvasWidth), canvasWidth);
    const [top, bottom] = span(clamp(topLeft.y, 0, canvasHeight), clamp(bottomRight.y, 0, canvasHeight), canvasHeight);
    let best = null;
    const STEPS = 6;
    for (let row = 0; row <= STEPS; row++) {
      for (let col = 0; col <= STEPS; col++) {
        const x = left + (right - left) * col / STEPS, y = top + (bottom - top) * row / STEPS;
        // 1: touching no other sticker. A hill or a tree may be overlapped a little.
        const free = stickers.reduce((least, s) =>
          Math.min(least, Math.hypot(s.x - x, s.y - y) / ((s.size + size) / 2)), 1);
        const score = free - Math.hypot(col / STEPS - .5, row / STEPS - .5) * .1;
        if (!best || score > best.score) best = { x, y, score };
      }
    }
    return { x: best.x, y: best.y };
  }

  /** A sticker that is not in the picture yet. Null when the paper is full. */
  function newSticker(emoji, x, y, size, opacity, svgId) {
    if (stickers.length >= MAX_STICKERS) return null;
    return { id: nextStickerId++, emoji, x, y, size, opacity, ...stickerExtras(svgId) };
  }

  /** Preview a new or changed sticker. Its centre always stays on the paper. */
  function holdSticker(sticker) {
    const { svgId, rotation, ...rest } = sticker;
    heldSticker = {
      ...rest,
      x: clamp(sticker.x, 0, canvasWidth),
      y: clamp(sticker.y, 0, canvasHeight),
      size: clamp(sticker.size, MIN_STICKER_SIZE, MAX_STICKER_SIZE),
      ...stickerExtras(svgId, rotation)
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
      changed = !old || old.x !== held.x || old.y !== held.y || old.size !== held.size ||
        (old.rotation || 0) !== (held.rotation || 0) || old.svgId !== held.svgId;
      if (changed) {
        const before = stickers;
        stickers = withSticker(held);
        markChanged();
        pushHistory({ stickers: true, before, after: stickers, bytes: 0 });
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
    pushHistory({ stickers: true, before, after: stickers, bytes: 0 });
    composite();
    notifyStickersChanged();
    return true;
  }

  /** Add a copy of the selected sticker, a little lower and to the right, and
      select it: one undo step. Null when nothing was copied. */
  function duplicateSelectedSticker() {
    const s = getSelectedSticker();
    if (!s || heldSticker || stickers.length >= MAX_STICKERS) return null;
    holdSticker({ ...s, id: nextStickerId++, x: s.x + DUPLICATE_OFFSET, y: s.y + DUPLICATE_OFFSET });
    releaseSticker(true);
    return getSelectedSticker();
  }

  function handlesFor(s) {
    if (!s) return null;
    const b = stickerBox(s, 0);
    const kinds = ['duplicate', 'remove', 'resize'];
    // Turning is a Studio extra: fewer handles are easier for small children
    if (document.body.classList.contains('mode-studio')) kinds.push('rotate');
    return layoutHandles(s.x, s.y, b.right - b.left, b.bottom - b.top, s.rotation, kinds);
  }

  /** Handle centres of the held or selected sticker in logical px, or null. */
  function getStickerHandlePositions() { return handlesFor(heldSticker || getSelectedSticker()); }

  /** Which handle of the selected sticker is at a point, or null. */
  function stickerHandleAt(x, y) { return hitHandle(handlesFor(getSelectedSticker()), x, y); }

  /** Selection outline and handles: display canvas only, never part of an export. */
  function drawStickerSelection(ctx) {
    const s = heldSticker || getSelectedSticker();
    if (!s) return;
    const px = 1 / getViewScale();   // one screen px, whatever the zoom
    const b = stickerBox(s, 0);
    const pad = 6 * px;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rotation || 0);
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = '#6A85BA';
    ctx.setLineDash([8 * px, 6 * px]);
    ctx.strokeRect(b.left - s.x - pad, b.top - s.y - pad,
      b.right - b.left + pad * 2, b.bottom - b.top + pad * 2);
    ctx.restore();
    drawHandles(ctx, getStickerHandlePositions(), s.x, s.y);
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
          !within(s.size, MIN_STICKER_SIZE, MAX_STICKER_SIZE) || !within(s.opacity, 0, 1) ||
          (s.svgId !== undefined && !isSvgId(s.svgId)) ||
          (s.rotation !== undefined && !Number.isFinite(s.rotation))) {
        throw new Error('Project sticker is invalid');
      }
      return {
        id: nextStickerId++, emoji: s.emoji, x: s.x, y: s.y, size: s.size, opacity: s.opacity,
        ...stickerExtras(s.svgId, s.rotation)
      };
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

  /** PNG of one layer, without unused added paper. Cached, so a save only
      re-encodes layers that changed. */
  function encodeLayer(layer) {
    if (layer.encoded && !strokeActive) return layer.encoded;
    const image = (home ? cropToHome(layer.canvas) : layer.canvas).toDataURL('image/png');
    if (!image.startsWith(PNG_PREFIX)) throw new Error('Layer could not be encoded');
    if (!strokeActive) layer.encoded = image;
    return image;
  }

  /** Storable copy of the whole layer stack. Synchronous, so it can never mix
      two states of the picture. Throws rather than return a partial project. */
  function snapshotProject() {
    const { width, height } = getPaperSize();
    const { x: homeX, y: homeY, width: pixelWidth, height: pixelHeight } = homeRect();
    assertProjectSize(pixelWidth, pixelHeight, layers.length + (outlineLayer ? 1 : 0));
    return {
      version: PROJECT_VERSION,
      width,
      height,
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
      // Optional field: left out without an outline, like older projects
      ...(outlineLayer ? {
        outline: {
          name: outlineLayer.name,
          visible: outlineLayer.visible,
          magicLines: !!magicLines,
          image: encodeLayer(outlineLayer)
        }
      } : {}),
      // Optional field: left out when empty, like projects from before stickers
      ...(stickers.length ? {
        stickers: stickers.map((s) => {
          const spot = home && (homeSpots.get(s) || { x: s.x - homeX / dpr, y: s.y - homeY / dpr });
          return {
            emoji: s.emoji,
            x: clamp((spot || s).x, 0, width),
            y: clamp((spot || s).y, 0, height),
            size: s.size, opacity: s.opacity, ...stickerExtras(s.svgId, s.rotation)
          };
        })
      } : {}),
      // Optional field: left out for paper that follows the screen
      ...(paperShape !== null ? { paperShape } : {})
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

  /** Decode a checked layer PNG onto its own canvas (device px, no scale set). */
  async function decodeLayerCtx(image, width, height) {
    const img = await decodeImage(image);
    if (img.naturalWidth !== width || img.naturalHeight !== height) {
      throw new Error('Layer picture has the wrong size');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Not enough memory for this project');
    ctx.drawImage(img, 0, 0);
    return ctx;
  }

  /**
   * Validate and decode a stored project WITHOUT touching the live picture.
   * Rejects if anything is off; pass the result to commitProject().
   */
  async function prepareProject(project) {
    if (!project || project.version !== PROJECT_VERSION) throw new Error('Unsupported project version');
    const { width, height, dpr: scale, pixelWidth, pixelHeight, activeLayer, layers: stored, outline } = project;
    const validSide = (n) => Number.isInteger(n) && n > 0 && n <= MAX_SIDE;
    if (!validSide(width) || !validSide(height) || !Number.isFinite(scale) || scale <= 0 ||
        pixelWidth !== Math.floor(width * scale) || pixelHeight !== Math.floor(height * scale)) {
      throw new Error('Project size is invalid');
    }
    if (!Array.isArray(stored) || stored.length < 1 || stored.length > MAX_LAYERS ||
        !Number.isInteger(activeLayer) || activeLayer < 0 || activeLayer >= stored.length) {
      throw new Error('Project layers are invalid');
    }
    assertProjectSize(pixelWidth, pixelHeight, stored.length + (outline === undefined ? 0 : 1));
    for (const layer of stored) {
      if (!layer || typeof layer.name !== 'string' || typeof layer.visible !== 'boolean' ||
          !Number.isFinite(layer.opacity) || layer.opacity < 0 || layer.opacity > 1) {
        throw new Error('Project layer settings are invalid');
      }
      assertLayerPNG(layer.image, pixelWidth, pixelHeight);
    }
    if (outline !== undefined) {
      if (!outline || typeof outline.name !== 'string' || typeof outline.visible !== 'boolean' ||
          (outline.magicLines !== undefined && typeof outline.magicLines !== 'boolean')) {
        throw new Error('Project outline settings are invalid');
      }
      assertLayerPNG(outline.image, pixelWidth, pixelHeight);
    }
    const preparedStickers = readStickers(project.stickers, width, height);

    const prepared = [];
    for (const layer of stored) {   // one at a time keeps peak memory down
      const ctx = await decodeLayerCtx(layer.image, pixelWidth, pixelHeight);
      const baseline = ctx.getImageData(0, 0, pixelWidth, pixelHeight);
      setupLayerCtx(ctx, scale);
      prepared.push({
        baseline,
        layer: {
          name: layer.name, canvas: ctx.canvas, ctx, visible: layer.visible, opacity: layer.opacity,
          isBackground: layer.background === true, encoded: layer.image
        }
      });
    }
    let preparedOutline = null;
    if (outline) {
      const ctx = await decodeLayerCtx(outline.image, pixelWidth, pixelHeight);
      preparedOutline = {
        name: outline.name, canvas: ctx.canvas, ctx, visible: outline.visible,
        encoded: outline.image, mask: wallMaskOf(ctx)
      };
    }
    return {
      width, height, dpr: scale, activeLayer, layers: prepared, stickers: preparedStickers,
      outline: preparedOutline, magicLines: !!outline && outline.magicLines === true,
      paperShape: readShape(project.paperShape)
    };
  }

  /** Swap in a prepared project at its own geometry (the view is re-fitted). */
  function commitProject(prepared) {
    releaseStrokeBuffer();
    clearRegionClip();
    outlineLayer = prepared.outline || null;
    magicLines = !!prepared.magicLines;
    paperShape = prepared.paperShape;
    home = null;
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
    window.Zoom.resetZoom(false);
    markChanged();
    composite();
    notifyLayersChanged();
    followSpace();
  }

  // ═══════════════════════════════════════════════════════════
  // Compositing
  // ═══════════════════════════════════════════════════════════

  function composite() {
    if (!displayCtx) return;
    if (strokeActive && activeRegionMask) applyActiveRegionClip();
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
    drawOutline(displayCtx);
    drawStickers(displayCtx, heldSticker ? withSticker(heldSticker) : stickers);
    drawStickerSelection(displayCtx);
    drawToolOverlay(displayCtx);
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
    // Ink since the last frame must be clipped before saveState() records it
    if (activeRegionMask) applyActiveRegionClip();
    clearRegionClip();
    if (symStrokeActive) bakeSymmetricStroke();   // commit the mirrored stroke
    reopenedInStroke = false;
    strokeActive = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    composite();
    if (followLater) settle();   // after the caller has recorded the stroke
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

  /** The layer's baseline, or null when it is missing or the wrong size. */
  function baselineFor(layer) {
    const baseline = baselines.get(layer.id);
    return baseline && baseline.width === layer.canvas.width && baseline.height === layer.canvas.height
      ? baseline : null;
  }

  function resetHistory() {
    undoStack.length = 0;
    redoStack.length = 0;
    historyBytes = 0;
    resetDirty();
  }

  /** Undo memory allowed on this device. Safari/iPadOS omits
      navigator.deviceMemory, so cap iOS/iPadOS devices at 32 MiB to protect
      older iPads while keeping plenty of room for sparse-tile undo steps. */
  function maxHistoryBytes() {
    const memory = navigator.deviceMemory;   // GB
    if (memory > 0 && memory <= 2) return 24 * 1024 * 1024;
    if (memory > 0 && memory <= 4) return 32 * 1024 * 1024;
    if (!(memory > 0)) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isIOS) return 32 * 1024 * 1024;
    }
    return 48 * 1024 * 1024;
  }

  function purgeHistoryForLayer(layerId) {
    for (const stack of [undoStack, redoStack]) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].layerId === layerId) {
          historyBytes -= stack[i].bytes;
          stack.splice(i, 1);
        }
      }
    }
  }

  function resetDirty() {
    dirtyHint = null;
    dirtyAnywhere = false;
  }

  /**
   * Optional hint: the active layer was painted inside this rect (logical px).
   * Rects add up until the next saveState(), which then only scans their union.
   * A caller that hints must cover EVERYTHING it paints before that saveState;
   * callers that never hint get a full scan.
   */
  function markDirtyRect(x, y, w, h) {
    if (![x, y, w, h].every(Number.isFinite)) {
      dirtyAnywhere = true;   // unusable hint: scan everything rather than miss ink
      return;
    }
    const left = Math.floor(Math.min(x, x + w) * dpr) - DIRTY_MARGIN;
    const top = Math.floor(Math.min(y, y + h) * dpr) - DIRTY_MARGIN;
    const right = Math.ceil(Math.max(x, x + w) * dpr) + DIRTY_MARGIN;
    const bottom = Math.ceil(Math.max(y, y + h) * dpr) + DIRTY_MARGIN;
    dirtyHint = dirtyHint ? {
      left: Math.min(dirtyHint.left, left), top: Math.min(dirtyHint.top, top),
      right: Math.max(dirtyHint.right, right), bottom: Math.max(dirtyHint.bottom, bottom)
    } : { left, top, right, bottom };
  }

  /** Tile-aligned part of a layer that may have changed: the hint, else all of it. */
  function dirtyRegion(width, height) {
    if (dirtyHint && !dirtyAnywhere) {
      const left = Math.floor(Math.max(0, dirtyHint.left) / TILE_SIZE) * TILE_SIZE;
      const top = Math.floor(Math.max(0, dirtyHint.top) / TILE_SIZE) * TILE_SIZE;
      const right = Math.min(width, Math.ceil(dirtyHint.right / TILE_SIZE) * TILE_SIZE);
      const bottom = Math.min(height, Math.ceil(dirtyHint.bottom / TILE_SIZE) * TILE_SIZE);
      if (right > left && bottom > top) return { left, top, right, bottom };
    }
    return { left: 0, top: 0, right: width, bottom: height };
  }

  /** Every place the layer differs from its baseline, tile by tile. Each patch is
      trimmed to the changed pixels, so thin lines don't store whole tiles.
      Changes neither the layer nor the baseline. */
  function changedTiles(layer, baseline) {
    const { left, top, right, bottom } = dirtyRegion(baseline.width, baseline.height);
    const oldStride = baseline.width;
    const old = new Uint32Array(baseline.data.buffer);
    const nowStride = right - left;
    const now = new Uint32Array(layer.ctx.getImageData(left, top, nowStride, bottom - top).data.buffer);
    const tiles = [];

    const changedPart = (x0, y0, x1, y1) => {
      let minX = x1, maxX = -1, minY = -1, maxY = -1;
      for (let y = y0; y < y1; y++) {
        const i = y * oldStride;
        const j = (y - top) * nowStride - left;
        let x = x0;
        while (x < x1 && old[i + x] === now[j + x]) x++;
        if (x === x1) continue;
        let end = x1 - 1;
        while (old[i + end] === now[j + end]) end--;
        if (x < minX) minX = x;
        if (end > maxX) maxX = end;
        if (minY === -1) minY = y;
        maxY = y;
      }
      if (maxY === -1) return null;

      const tw = maxX - minX + 1, th = maxY - minY + 1;
      const before = new Uint32Array(tw * th), after = new Uint32Array(tw * th);
      for (let row = 0; row < th; row++) {
        const i = (minY + row) * oldStride + minX;
        const j = (minY + row - top) * nowStride + minX - left;
        before.set(old.subarray(i, i + tw), row * tw);
        after.set(now.subarray(j, j + tw), row * tw);
      }
      return { tx: minX, ty: minY, tw, th, before, after };
    };

    for (let y = top; y < bottom; y += TILE_SIZE) {
      for (let x = left; x < right; x += TILE_SIZE) {
        const tile = changedPart(x, y, Math.min(x + TILE_SIZE, right), Math.min(y + TILE_SIZE, bottom));
        if (tile) tiles.push(tile);
      }
    }
    return tiles;
  }

  /** Copy a tile's patch into a pixel array, with the tile's corner at (x, y). */
  function writeTile(pixels, stride, x, y, { tw, th }, patch) {
    for (let row = 0; row < th; row++) {
      pixels.set(patch.subarray(row * tw, (row + 1) * tw), (y + row) * stride + x);
    }
  }

  /** Record the active layer's changes since its baseline as one undo step. */
  function saveState() {
    const layer = getActiveLayer();
    if (!layer) return;

    const baseline = baselineFor(layer);
    if (!baseline) {
      baselines.set(layer.id, layerSnapshot(layer));
      resetDirty();
      markPixelsChanged(layer);
      return;
    }

    const tiles = changedTiles(layer, baseline);
    resetDirty();
    if (!tiles.length) return; // nothing changed — no phantom undo step

    const pixels = new Uint32Array(baseline.data.buffer);
    let bytes = 0;
    for (const tile of tiles) {
      writeTile(pixels, baseline.width, tile.tx, tile.ty, tile, tile.after);
      bytes += tile.before.byteLength + tile.after.byteLength;
    }
    markPixelsChanged(layer);
    pushHistory({ layerId: layer.id, tiles, bytes });
  }

  /** Add one undo step (pixels or stickers), dropping redo and old overflow. */
  function pushHistory(entry) {
    undoStack.push(entry);
    historyBytes += entry.bytes;

    redoStack.forEach((e) => { historyBytes -= e.bytes; });
    redoStack.length = 0;

    const budget = maxHistoryBytes();
    while (
      undoStack.length > MAX_UNDO ||
      (historyBytes > budget && undoStack.length > 1)
    ) {
      historyBytes -= undoStack.shift().bytes;
    }
  }

  /** Put an entry's "after" (redo) or "before" (undo) state back in place. */
  function applyHistoryEntry(entry, useAfter) {
    if (entry.stickers) {
      stickers = useAfter ? entry.after : entry.before;
      markChanged();
      notifyStickersChanged();
      return true;
    }
    const layer = getLayer(entry.layerId);
    if (!layer) return false;
    const baseline = baselineFor(layer);
    const pixels = baseline && new Uint32Array(baseline.data.buffer);
    if (!tileScratch) tileScratch = new ImageData(TILE_SIZE, TILE_SIZE);
    const scratch = new Uint32Array(tileScratch.data.buffer);

    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const tile of entry.tiles) {
      const patch = useAfter ? tile.after : tile.before;
      writeTile(scratch, TILE_SIZE, 0, 0, tile, patch);
      layer.ctx.putImageData(tileScratch, tile.tx, tile.ty, 0, 0, tile.tw, tile.th);
      if (pixels) writeTile(pixels, baseline.width, tile.tx, tile.ty, tile, patch);
    }
    layer.ctx.restore();
    if (!baseline) baselines.set(layer.id, layerSnapshot(layer));
    markPixelsChanged(layer);
    return true;
  }

  function undo() {
    while (undoStack.length > 0) {
      const entry = undoStack.pop();
      if (applyHistoryEntry(entry, false)) {
        redoStack.push(entry);
        composite();
        return true;
      }
      // layer vanished (shouldn't happen — purged on delete) — drop & continue
      historyBytes -= entry.bytes;
    }
    return false;
  }

  function redo() {
    while (redoStack.length > 0) {
      const entry = redoStack.pop();
      if (applyHistoryEntry(entry, true)) {
        undoStack.push(entry);
        composite();
        return true;
      }
      historyBytes -= entry.bytes;
    }
    return false;
  }

  /**
   * Take back the latest undo step so it can be drawn again differently: the
   * layer and its baseline return to how they were before it, and the next
   * saveState() records the replacement. Unlike undo() nothing is left to redo.
   * Only works when that step is pixels on the given layer.
   */
  function reopenTopHistoryStep(layerId) {
    const top = undoStack[undoStack.length - 1];
    if (!top || top.stickers || top.layerId !== layerId || !getLayer(layerId)) return false;
    // A handle can lie in another region than the ink it moves, so clipping to
    // where this touch began would cut that ink away
    clearRegionClip();
    reopenedInStroke = strokeActive;
    undoStack.pop();
    historyBytes -= top.bytes;
    applyHistoryEntry(top, false);
    composite();
    return true;
  }

  function canUndo() {
    return undoStack.length > 0;
  }

  function canRedo() {
    return redoStack.length > 0;
  }

  /** Undo memory figures, for tests and diagnostics. */
  function getHistoryStats() {
    const last = undoStack[undoStack.length - 1];
    return {
      undoCount: undoStack.length,
      redoCount: redoStack.length,
      historyBytes,
      maxHistoryBytes: maxHistoryBytes(),
      tileSize: TILE_SIZE,
      lastEntryTiles: last && last.tiles ? last.tiles.length : 0,
      lastEntryBytes: last ? last.bytes : 0,
      fullFrameBytes: Math.floor(canvasWidth * dpr) * Math.floor(canvasHeight * dpr) * 4
    };
  }

  /** True while a pointer stroke is actively in progress. */
  function isStrokeActive() { return strokeActive; }

  /** Discard in-progress drawing on the active layer (pinch/cancel rescue). */
  function abortStroke() {
    if (symStrokeActive) clearStrokeBuffer();   // discard the in-progress mirror
    clearRegionClip();
    resetDirty();
    const layer = getActiveLayer();
    if (!layer) return;
    const baseline = baselineFor(layer);
    if (!baseline) return;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(baseline, 0, 0);
    layer.ctx.restore();
    layer.encoded = null;
    composite();
  }

  // ═══════════════════════════════════════════════════════════
  // Symmetry
  // ═══════════════════════════════════════════════════════════

  function setSymmetry(mode, segments) {
    symmetry.mode = mode || 'off';
    if (segments) symmetry.segments = segments;
    if (symmetry.mode === 'off' && !symStrokeActive) releaseStrokeBuffer();
    if (toolOverlay) composite();   // guides may not apply to mirrored drawing
  }
  function getSymmetry() { return { mode: symmetry.mode, segments: symmetry.segments }; }
  function symmetryEnabled() { return symmetry.mode !== 'off'; }

  function ensureStrokeBuffer() {
    // Whole px, like canvas.width: a fractional size would never match below
    // and allocate a new buffer for every stroke.
    const dw = Math.floor(canvasWidth * dpr), dh = Math.floor(canvasHeight * dpr);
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
    if (symmetry.mode === 'off') releaseStrokeBuffer();   // switched off mid-stroke
  }

  /** Drop the mirror buffer (one full-size canvas) and any stroke still in it.
      Zeroing the size frees its pixels now; iPad Safari is slow to collect them. */
  function releaseStrokeBuffer() {
    symStrokeActive = false;
    if (!strokeBuffer) return;
    strokeBuffer.width = 0;
    strokeBuffer.height = 0;
    strokeBuffer = null;
    strokeBufferCtx = null;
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
      layer.encoded = null;
      dirtyAnywhere = true;   // hints only describe the unmirrored original
    }
    clearStrokeBuffer();
  }

  // ═══════════════════════════════════════════════════════════
  // Outline layer
  // ═══════════════════════════════════════════════════════════

  /**
   * Put line art on top of all layers, replacing any outline already there.
   * source: a canvas or a loaded <img>. opts.fit: 'contain' (default) uses the
   * centred square that coloring pages are drawn in, 'stretch' fills the paper,
   * 'raw' copies device px 1:1. Returns false if the source can't be drawn.
   */
  function setOutlineLayer(source, opts = {}) {
    const isImage = !!source && 'naturalWidth' in source;
    const sourceWidth = source ? (isImage ? source.naturalWidth : source.width) : 0;
    const sourceHeight = source ? (isImage ? source.naturalHeight : source.height) : 0;
    if (!(sourceWidth > 0 && sourceHeight > 0)) return false;

    const canvas = makeLayerCanvas();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';   // thin lines must not break up when scaled
    if (opts.fit === 'raw') {
      ctx.drawImage(source, 0, 0);
    } else if (opts.fit === 'stretch') {
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    } else {
      const scale = Math.min(canvasWidth, canvasHeight) / Math.max(sourceWidth, sourceHeight);
      const w = sourceWidth * scale, h = sourceHeight * scale;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(source, (canvasWidth - w) / 2, (canvasHeight - h) / 2, w, h);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    clearRegionClip();
    outlineLayer = {
      name: opts.name || 'Outline', canvas, ctx, visible: true, encoded: null, mask: wallMaskOf(ctx)
    };
    markChanged();
    notifyLayersChanged();
    composite();
    return true;
  }

  function getOutlineLayer() {
    return outlineLayer && {
      name: outlineLayer.name, canvas: outlineLayer.canvas, visible: outlineLayer.visible, magicLines
    };
  }

  function setOutlineVisible(visible) {
    if (!outlineLayer) return;
    const changed = outlineLayer.visible !== !!visible;
    outlineLayer.visible = !!visible;
    if (changed) markChanged();
    composite();
    notifyLayersChanged();
  }

  function removeOutlineLayer() {
    if (!outlineLayer) return;
    outlineLayer = null;
    clearRegionClip();
    markChanged();
    composite();
    notifyLayersChanged();
  }

  function setMagicLines(enabled) {
    const changed = magicLines !== !!enabled;
    magicLines = !!enabled;
    if (changed && outlineLayer) markChanged();   // only stored along with an outline
  }

  function getMagicLines() { return magicLines; }

  /** Multiplied, so the white of an opaque page lets the paint show through. */
  function drawOutline(ctx) {
    if (!outlineLayer || !outlineLayer.visible) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(outlineLayer.canvas, 0, 0);
    ctx.restore();
  }

  /** Where the lines are: 1 = wall, 0 = open. Walls grow by 1 px on each side so
      paint can't slip through a faint spot in an anti-aliased line. */
  function wallMaskOf(ctx) {
    const { width, height } = ctx.canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    const mask = new Uint8Array(width * height);
    let i = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const p = i * 4;
        if (data[p + 3] < WALL_MIN_ALPHA ||
            Math.min(data[p], data[p + 1], data[p + 2]) >= WALL_MAX_BRIGHTNESS) continue;
        mask[i] = 1;
        if (x > 0) mask[i - 1] = 1;
        if (x < width - 1) mask[i + 1] = 1;
        if (y > 0) mask[i - width] = 1;
        if (y < height - 1) mask[i + width] = 1;
      }
    }
    return mask;
  }

  /** The visible outline's walls, one byte per device px, or null. Read only. */
  function getOutlineMask() {
    return outlineLayer && outlineLayer.visible ? outlineLayer.mask : null;
  }

  /** Index of the open pixel nearest to (x, y), or -1 if a touch there is too deep
      in a line. Shared with Fill, so both always pick the same side of a line. */
  function nearestOpenPixel(mask, width, height, x, y) {
    let best = -1, bestDistance = WALL_NUDGE * WALL_NUDGE + 1;
    for (let dy = -WALL_NUDGE; dy <= WALL_NUDGE; dy++) {
      for (let dx = -WALL_NUDGE; dx <= WALL_NUDGE; dx++) {
        const nx = x + dx, ny = y + dy, distance = dx * dx + dy * dy;
        if (distance >= bestDistance || nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (mask[ny * width + nx]) continue;
        best = ny * width + nx;
        bestDistance = distance;
      }
    }
    return best;
  }

  // ── Magic Lines ────────────────────────────────────────────

  function clearRegionClip() {
    activeRegionMask = null;
    regionBaseline = null;
    regionLayerId = null;
  }

  /**
   * Keep the stroke starting at this point (logical px) inside its outlined
   * region until endStroke() or abortStroke(). Returns whether it is clipped.
   */
  function beginRegionClip(logicalX, logicalY) {
    clearRegionClip();
    if (!outlineLayer || !outlineLayer.visible || !magicLines || symStrokeActive || reopenedInStroke) return false;
    const layer = getActiveLayer();
    if (!layer) return false;
    const { width, height } = layer.canvas;
    const walls = outlineLayer.mask;
    if (walls.length !== width * height) return false;

    const start = nearestOpenPixel(walls, width, height,
      clamp(Math.floor(logicalX * dpr), 0, width - 1), clamp(Math.floor(logicalY * dpr), 0, height - 1));
    if (start === -1) return false;
    activeRegionMask = regionAround(walls, width, height, start);
    regionBaseline = baselineFor(layer) || layerSnapshot(layer);
    regionLayerId = layer.id;
    return true;
  }

  /** Scanline flood fill over open pixels, 4-connected: 1 = same region as start. */
  function regionAround(walls, width, height, start) {
    const region = new Uint8Array(width * height);
    const stack = [start];
    while (stack.length) {
      const seed = stack.pop();
      if (region[seed]) continue;
      const rowStart = seed - seed % width, rowEnd = rowStart + width - 1;
      let left = seed, right = seed;
      while (left > rowStart && !walls[left - 1]) left--;
      while (right < rowEnd && !walls[right + 1]) right++;
      region.fill(1, left, right + 1);
      // One seed per open run in the rows above and below
      for (const step of [-width, width]) {
        const from = left + step, to = right + step;
        if (from < 0 || to >= region.length) continue;
        let inRun = false;
        for (let i = from; i <= to; i++) {
          const open = !walls[i] && !region[i];
          if (open && !inRun) stack.push(i);
          inRun = open;
        }
      }
    }
    return region;
  }

  /** Put everything the stroke painted outside its region back as it was. Runs
      every frame of a stroke, so it only writes when there is something to undo. */
  function applyActiveRegionClip() {
    const layer = getLayer(regionLayerId);
    if (!layer) return;
    const { width, height } = layer.canvas;
    if (regionBaseline.width !== width || regionBaseline.height !== height ||
        activeRegionMask.length !== width * height) return;

    // Dirty hints describe the active layer only
    const { left, top, right, bottom } = regionLayerId === activeLayerId
      ? dirtyRegion(width, height) : { left: 0, top: 0, right: width, bottom: height };
    const stride = right - left;
    const image = layer.ctx.getImageData(left, top, stride, bottom - top);
    const now = new Uint32Array(image.data.buffer);
    const old = new Uint32Array(regionBaseline.data.buffer);
    let minX = stride, maxX = -1, minY = -1, maxY = -1;
    for (let y = top; y < bottom; y++) {
      let i = y * width + left;
      let j = (y - top) * stride;
      for (let x = 0; x < stride; x++, i++, j++) {
        if (now[j] === old[i] || activeRegionMask[i]) continue;
        now[j] = old[i];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (minY === -1) minY = y - top;
        maxY = y - top;
      }
    }
    if (maxY === -1) return;

    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.putImageData(image, left, top, minX, minY, maxX - minX + 1, maxY - minY + 1);
    layer.ctx.restore();
  }

  // ═══════════════════════════════════════════════════════════
  // Canvas-wide operations
  // ═══════════════════════════════════════════════════════════

  /** Full reset: single white layer, empty history. */
  function clearCanvas(shape) {
    resetToSingleLayer(shape);
  }

  /** Everything visible on one canvas, without unused added paper. */
  function flatten() {
    settleHome();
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
    drawOutline(fctx);
    drawStickers(fctx, stickers);
    return home ? cropToHome(flat) : flat;
  }

  function cropToHome(canvas) {
    const { x, y, width, height } = homeRect();
    const cropped = document.createElement('canvas');
    cropped.width = width;
    cropped.height = height;
    cropped.getContext('2d').drawImage(canvas, -x, -y);
    return cropped;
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
    const { width, height } = home || { width: canvasWidth, height: canvasHeight };
    const scale = Math.min(maxSize / width, maxSize / height);
    thumb.width = Math.max(1, Math.floor(width * scale));
    thumb.height = Math.max(1, Math.floor(height * scale));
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
    dirtyAnywhere = true;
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
    dirtyAnywhere = true;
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
    resizePaper,
    holdPaper,
    refitView,
    getPaperSize,
    onBeforeRefit,
    onPaperMoved,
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
    openSpot,
    newSticker,
    holdSticker,
    releaseSticker,
    getSelectedSticker,
    deselectSticker,
    canResizeSticker,
    resizeSelectedSticker,
    removeSelectedSticker,
    duplicateSelectedSticker,
    getStickerHandlePositions,
    stickerHandleAt,
    // outline layer
    setOutlineLayer,
    getOutlineLayer,
    setOutlineVisible,
    removeOutlineLayer,
    setMagicLines,
    getMagicLines,
    getOutlineMask,
    nearestOpenPixel,
    beginRegionClip,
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
    isStrokeActive,
    composite,
    // on-canvas handles and tool guides
    layoutHandles,
    hitHandle,
    drawHandles,
    setToolOverlay,
    // symmetry
    setSymmetry,
    getSymmetry,
    symmetryEnabled,
    beginSymmetricStroke,
    // history
    markDirtyRect,
    saveState,
    undo,
    redo,
    reopenTopHistoryStep,
    canUndo,
    canRedo,
    getHistoryStats,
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

/**
 * Stamp / Sticker Tool — Rainbow Attic
 *
 * Tapping a sticker in the tray adds it (addToPaper). Tap empty paper to place
 * another one there, scaled by `state.size`. Tap a sticker on the paper to
 * select it, or drag it to move it. The selected sticker has handles to copy,
 * remove, resize and (Studio) turn it. Stickers are objects owned by
 * CanvasManager, so nothing here draws on the layer context.
 */
window.Tools = window.Tools || {};

window.Tools.Stamp = (() => {
  'use strict';

  const DRAG_THRESHOLD = 6;   // screen px a finger may wobble during a tap
  const TOUCH_REACH = 22;     // screen px: tiny stickers get a 44px target
  const SHRINK_LIMIT = 24;    // logical px: same floor as the "Smaller" button

  // ── Configurable properties ───────────────────────────────────────
  let currentSticker = '⭐';
  let currentSvgId = null;    // set when the sticker is one of our own drawings
  let currentScale = 1;       // starting size compared with other stickers

  // { kind, sticker, x, y, dragging }: kind is move | resize | rotate, and
  // sticker is how it was when the finger landed
  let gesture = null;

  function cm() {
    return window.CanvasManager;
  }

  function follow(x, y) {
    if (!gesture) return;
    const dx = x - gesture.x, dy = y - gesture.y;
    if (!gesture.dragging && Math.hypot(dx, dy) * cm().getViewScale() < DRAG_THRESHOLD) return;
    gesture.dragging = true;
    const { kind, sticker } = gesture;
    if (kind === 'resize') cm().holdSticker({ ...sticker, size: resizedTo(x, y) });
    else if (kind === 'rotate') cm().holdSticker({ ...sticker, rotation: turnedTo(x, y) });
    else cm().holdSticker({ ...sticker, x: sticker.x + dx, y: sticker.y + dy });
  }

  /** Size follows the finger's distance from the centre. Handles are never on
      the centre, so the starting distance is never 0. */
  function resizedTo(x, y) {
    const { sticker, x: startX, y: startY } = gesture;
    const factor = Math.hypot(x - sticker.x, y - sticker.y)
      / Math.hypot(startX - sticker.x, startY - sticker.y);
    return Math.max(Math.min(sticker.size, SHRINK_LIMIT), sticker.size * factor);
  }

  /** Rotation follows the finger around the centre, kept in (-PI, PI]. */
  function turnedTo(x, y) {
    const { sticker, x: startX, y: startY } = gesture;
    const angle = (sticker.rotation || 0)
      + Math.atan2(y - sticker.y, x - sticker.x)
      - Math.atan2(startY - sticker.y, startX - sticker.x);
    const turn = Math.PI * 2;
    return angle - turn * Math.ceil((angle - Math.PI) / turn);
  }

  function choose(emoji, svgId, scale) {
    if (typeof emoji !== 'string' || !emoji.trim()) return;
    currentSticker = emoji.trim();
    currentSvgId = svgId || null;
    currentScale = scale > 0 ? scale : 1;
  }

  function begin(kind, sticker, x, y) {
    gesture = { kind, sticker, x, y, dragging: false };
    cm().holdSticker(sticker);
  }

  function sayFull() {
    window.showToast && window.showToast('That’s a lot of stickers! Try moving one.', 2000);
  }

  // ── Public API ────────────────────────────────────────────────────
  return {
    /** Get the active sticker emoji. */
    get currentSticker() {
      return currentSticker;
    },

    /** Get the active sticker's drawing id, or null for a plain emoji. */
    get currentSvgId() {
      return currentSvgId;
    },

    /**
     * Change the active sticker to a plain emoji.
     * @param {string} emoji  A single emoji character or short string
     */
    setSticker(emoji) {
      choose(emoji);
    },

    /**
     * Change the active sticker to a tray item.
     * @param {{emoji: string, svgId?: string, scale?: number}} item  svgId picks
     *   one of our own drawings; the emoji stands in where that drawing is
     *   unavailable. scale makes it start bigger or smaller than other stickers
     */
    setStickerItem(item) {
      if (item) choose(item.emoji, item.svgId, item.scale);
    },

    /** Put the active sticker in a free spot, selected. False when there are too many. */
    addToPaper(state) {
      if (gesture) return false;
      const size = state.size * 3 * currentScale;
      const { x, y } = cm().openSpot(size);
      const sticker = cm().newSticker(currentSticker, x, y, size, state.opacity, currentSvgId);
      if (!sticker) { sayFull(); return false; }
      cm().holdSticker(sticker);
      return cm().releaseSticker(true);
    },

    getCursor() {
      return 'pointer';
    },

    /** Stickers can only be selected while this tool is active. */
    onDeactivate() {
      cm().deselectSticker();
    },

    // ── Pointer handlers ──────────────────────────────────────────

    onPointerDown(ctx, x, y, state) {
      const handle = cm().stickerHandleAt(x, y);
      // These two act at once and leave no gesture for the rest of the touch
      if (handle === 'remove') { cm().removeSelectedSticker(); return; }
      if (handle === 'duplicate') {
        if (!cm().duplicateSelectedSticker()) sayFull();
        return;
      }
      if (handle) { begin(handle, cm().getSelectedSticker(), x, y); return; }

      const sticker = cm().stickerAt(x, y, TOUCH_REACH / cm().getViewScale())
        || cm().newSticker(currentSticker, x, y, state.size * 3 * currentScale, state.opacity, currentSvgId);
      if (sticker) begin('move', sticker, x, y);
      else sayFull();
    },

    onPointerMove(ctx, x, y) {
      follow(x, y);
    },

    onPointerUp(ctx, x, y) {
      follow(x, y);
      gesture = null;
      cm().releaseSticker(true);
    },

    /** The gesture was interrupted: put everything back as it was. */
    onPointerCancel() {
      gesture = null;
      cm().releaseSticker(false);
    },
  };
})();

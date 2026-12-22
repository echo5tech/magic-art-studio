/**
 * Stamp / Sticker Tool — Magic Art Studio
 *
 * Tap empty paper to place an emoji sticker, scaled by `state.size`. Tap a
 * sticker to select it, or drag it to move it. Stickers are objects owned by
 * CanvasManager, so nothing here draws on the layer context.
 */
window.Tools = window.Tools || {};

window.Tools.Stamp = (() => {
  'use strict';

  const DRAG_THRESHOLD = 6;   // screen px a finger may wobble during a tap
  const TOUCH_REACH = 22;     // screen px: tiny stickers get a 44px target

  // ── Configurable properties ───────────────────────────────────────
  let currentSticker = '⭐';

  // { sticker, x, y, dragging }: the sticker as it was when the finger landed
  let gesture = null;

  function cm() {
    return window.CanvasManager;
  }

  function follow(x, y) {
    if (!gesture) return;
    const dx = x - gesture.x, dy = y - gesture.y;
    if (!gesture.dragging && Math.hypot(dx, dy) * cm().getViewScale() < DRAG_THRESHOLD) return;
    gesture.dragging = true;
    const { sticker } = gesture;
    cm().holdSticker({ ...sticker, x: sticker.x + dx, y: sticker.y + dy });
  }

  // ── Public API ────────────────────────────────────────────────────
  return {
    /** Get the active sticker emoji. */
    get currentSticker() {
      return currentSticker;
    },

    /**
     * Change the active sticker emoji.
     * @param {string} emoji  A single emoji character or short string
     */
    setSticker(emoji) {
      if (typeof emoji === 'string' && emoji.trim().length > 0) {
        currentSticker = emoji.trim();
      }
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
      const sticker = cm().stickerAt(x, y, TOUCH_REACH / cm().getViewScale())
        || cm().newSticker(currentSticker, x, y, state.size * 3, state.opacity);
      if (!sticker) {
        window.showToast && window.showToast('That’s a lot of stickers! Try moving one.', 2000);
        return;
      }
      gesture = { sticker, x, y, dragging: false };
      cm().holdSticker(sticker);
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

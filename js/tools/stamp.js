/**
 * Stamp / Sticker Tool — Magic Art Studio
 *
 * Tap the canvas to place an emoji sticker.  The sticker is rendered
 * at the tap point, centred horizontally and vertically, and scaled
 * according to `state.size`.
 */
window.Tools = window.Tools || {};

window.Tools.Stamp = (() => {
  'use strict';

  // ── Configurable properties ───────────────────────────────────────
  let currentSticker = '⭐';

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

    // ── Pointer handlers ──────────────────────────────────────────

    onPointerDown(ctx, x, y, state) {
      const fontSize = state.size * 3;

      ctx.save();
      ctx.font = `${fontSize}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(currentSticker, x, y);
      ctx.restore();
    },

    onPointerMove(ctx, x, y, state) {
      // No action on move — stickers are placed on tap.
    },

    onPointerUp(ctx, x, y, state) {
      // No action on pointer up.
    },
  };
})();

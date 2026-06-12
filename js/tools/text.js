/**
 * Text Tool — Magic Art Studio
 *
 * Tapping the canvas dispatches a custom 'text-tool-click' event that
 * the host UI can listen for to show a text-input dialog.  The host
 * then calls `placeText(ctx, x, y, text, state)` to stamp the text
 * onto the canvas.
 */
window.Tools = window.Tools || {};

window.Tools.Text = (() => {
  'use strict';

  // ── Configurable properties ───────────────────────────────────────
  let fontFamily = 'Nunito';

  // ── Public API ────────────────────────────────────────────────────
  return {
    getCursor() {
      return 'text';
    },

    /**
     * Change the font used for subsequent placeText calls.
     * @param {string} family  CSS font-family string (e.g. 'Comic Sans MS')
     */
    setFont(family) {
      if (typeof family === 'string' && family.trim().length > 0) {
        fontFamily = family.trim();
      }
    },

    /** Return the current font family. */
    get fontFamily() {
      return fontFamily;
    },

    // ── Pointer handlers ──────────────────────────────────────────

    onPointerDown(ctx, x, y, state) {
      // Dispatch a custom event so the host UI can show a text input
      const event = new CustomEvent('text-tool-click', {
        bubbles: true,
        detail: { x, y },
      });
      ctx.canvas.dispatchEvent(event);
    },

    onPointerMove(ctx, x, y, state) {
      // No action while moving — text is placed on tap.
    },

    onPointerUp(ctx, x, y, state) {
      // No action on pointer up.
    },

    // ── Text rendering ────────────────────────────────────────────

    /**
     * Render a string onto the canvas at the given position.
     *
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x        Horizontal position (center-aligned)
     * @param {number} y        Vertical position (middle baseline)
     * @param {string} text     The text to render
     * @param {object} state    Tool state ({ color, size, … })
     */
    placeText(ctx, x, y, text, state) {
      if (!text || text.length === 0) return;

      const fontSize = state.size * 3;

      ctx.save();
      ctx.font = `${fontSize}px '${fontFamily}', sans-serif`;
      ctx.fillStyle = state.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
      ctx.restore();
    },
  };
})();

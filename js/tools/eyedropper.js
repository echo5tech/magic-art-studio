/**
 * Eyedropper Tool — Magic Art Studio
 *
 * Samples the composite canvas color under the pointer. The host app
 * registers an onPick callback; it receives the sampled hex color with a
 * phase of 'move' (live preview while dragging) or 'end' (pointer released —
 * commit the color and switch back to the previous tool).
 */
window.Tools = window.Tools || {};

window.Tools.Eyedropper = (() => {
  'use strict';

  let onPickCb = null;
  let sampling = false;
  let startColor = null;   // Brush color before the live preview changed it

  function toHex(n) {
    return n.toString(16).padStart(2, '0');
  }

  function sample(x, y) {
    const cm = window.CanvasManager;
    if (!cm || !cm.getPixel) return null;
    const p = cm.getPixel(x, y);
    // Fully transparent reads as the white canvas backdrop
    if (p.a === 0) return '#FFFFFF';
    return ('#' + toHex(p.r) + toHex(p.g) + toHex(p.b)).toUpperCase();
  }

  return {
    name: 'Eyedropper',

    /** Host app registers the color-picked handler. */
    setOnPick(cb) {
      onPickCb = cb;
    },

    onPointerDown(ctx, x, y, state) {
      sampling = true;
      startColor = state.color;
      const color = sample(x, y);
      if (color && onPickCb) onPickCb(color, 'move');
    },

    onPointerMove(ctx, x, y, state) {
      if (!sampling) return;
      const color = sample(x, y);
      if (color && onPickCb) onPickCb(color, 'move');
    },

    onPointerUp(ctx, x, y, state) {
      if (!sampling) return;
      sampling = false;
      startColor = null;
      const color = sample(x, y);
      if (color && onPickCb) onPickCb(color, 'end');
    },

    /** Interrupted drag: undo the live preview, never commit a pick. */
    onPointerCancel() {
      const color = sampling ? startColor : null;
      sampling = false;
      startColor = null;
      if (color && onPickCb) onPickCb(color, 'move');
    },

    onDeactivate() {
      sampling = false;
      startColor = null;
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

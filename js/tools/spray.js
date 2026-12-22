/**
 * Spray Paint Tool — Magic Art Studio
 *
 * Airbrush-style tool that scatters tiny randomised dots within a
 * circular radius.  Density naturally increases the longer the pointer
 * is held in one spot because the interval keeps firing while the
 * position stays the same.
 */
window.Tools = window.Tools || {};

window.Tools.Spray = (() => {
  'use strict';

  // ── Internal state ────────────────────────────────────────────────
  let spraying = false;
  let intervalId = null;
  let lastX = 0;
  let lastY = 0;
  let lastState = null;
  let lastCtx = null;

  // Spray interval in milliseconds (≈60 fps feel)
  const SPRAY_INTERVAL = 16;

  /**
   * Scatter a burst of tiny dots around (cx, cy).
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx  Center X
   * @param {number} cy  Center Y
   * @param {object} state  Tool state ({ color, size, … })
   */
  function sprayDots(ctx, cx, cy, state) {
    const radius = state.size * 2;
    // Random dot count between 15 and 30 per frame
    const count = Math.floor(Math.random() * 16) + 15;

    ctx.save();
    for (let i = 0; i < count; i++) {
      // Random angle & distance within a circle (uniform distribution)
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius; // sqrt for uniform area
      const dx = cx + Math.cos(angle) * dist;
      const dy = cy + Math.sin(angle) * dist;

      // Random dot size between 1px and 3px
      const dotSize = Math.random() * 2 + 1;

      // Random opacity between 0.2 and 0.7
      const opacity = Math.random() * 0.5 + 0.2;

      ctx.globalAlpha = opacity;
      ctx.fillStyle = state.color;
      ctx.beginPath();
      ctx.arc(dx, dy, dotSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Start the continuous spray interval. */
  function startSpraying() {
    if (intervalId !== null) return;
    intervalId = setInterval(() => {
      if (spraying && lastCtx && lastState) {
        sprayDots(lastCtx, lastX, lastY, lastState);
      }
    }, SPRAY_INTERVAL);
  }

  /** Stop the continuous spray interval and drop the stroke's references. */
  function stopSpraying() {
    spraying = false;
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    lastCtx = null;
    lastState = null;
  }

  // ── Public API ────────────────────────────────────────────────────
  return {
    getCursor() {
      return 'crosshair';
    },

    onPointerDown(ctx, x, y, state) {
      spraying = true;
      lastX = x;
      lastY = y;
      lastState = state;
      lastCtx = ctx;

      // Immediate burst so the user sees feedback instantly
      sprayDots(ctx, x, y, state);
      startSpraying();
    },

    onPointerMove(ctx, x, y, state) {
      if (!spraying) return;
      // Update tracked position — the interval will pick up the change
      lastX = x;
      lastY = y;
      lastState = state;
      lastCtx = ctx;

      // Also spray immediately on move for responsive feel
      sprayDots(ctx, x, y, state);
    },

    onPointerUp(ctx, x, y, state) {
      stopSpraying();
    },

    onPointerCancel() {
      stopSpraying();
    },

    /** Clean up if tool is deactivated while spraying. */
    onDeactivate(ctx, state) {
      stopSpraying();
    },
  };
})();

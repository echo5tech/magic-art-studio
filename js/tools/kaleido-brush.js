/**
 * Kaleidoscope Brush Tool — Magic Art Studio
 *
 * Mandala-style symmetric drawing: every stroke is repeated rotated around
 * the canvas center in N wedges, each with a mirrored twin — so one wiggle
 * becomes a snowflake. Hugely satisfying for kids; a staple of pro apps
 * (Procreate's Drawing Guide > Radial symmetry).
 */
window.Tools = window.Tools || {};

window.Tools.KaleidoBrush = (() => {
  'use strict';

  // Wedge count; with mirroring → 2x-fold symmetry.
  // 2=butterfly, 4=clover, 6=snowflake, 8=star, 12=mandala
  let segments = 6;

  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  let currentX = 0;
  let currentY = 0;

  function center() {
    const cm = window.CanvasManager;
    return {
      x: cm ? cm.getWidth() / 2 : 0,
      y: cm ? cm.getHeight() / 2 : 0
    };
  }

  /** All symmetric images of point (x, y): N rotations × {plain, mirrored}. */
  function symmetricPoints(x, y) {
    const c = center();
    const dx = x - c.x;
    const dy = y - c.y;
    const points = [];

    for (let i = 0; i < segments; i++) {
      const angle = (Math.PI * 2 * i) / segments;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // rotated
      points.push({
        x: c.x + dx * cos - dy * sin,
        y: c.y + dx * sin + dy * cos
      });
      // mirrored (reflect across x-axis through center), then rotated
      points.push({
        x: c.x + dx * cos + dy * sin,
        y: c.y + dx * sin - dy * cos
      });
    }
    return points;
  }

  function applyStyle(ctx, state) {
    ctx.strokeStyle = state.color;
    ctx.fillStyle = state.color;
    ctx.lineWidth = Math.max(1, state.size * 0.8);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function drawSymmetricSegment(ctx, x0, y0, x1, y1, state) {
    const from = symmetricPoints(x0, y0);
    const to = symmetricPoints(x1, y1);

    applyStyle(ctx, state);
    ctx.beginPath();
    for (let i = 0; i < from.length; i++) {
      ctx.moveTo(from[i].x, from[i].y);
      ctx.lineTo(to[i].x, to[i].y);
    }
    ctx.stroke();
  }

  function drawSymmetricDot(ctx, x, y, state) {
    const pts = symmetricPoints(x, y);
    applyStyle(ctx, state);
    const r = Math.max(0.5, state.size * 0.4);
    ctx.beginPath();
    for (const p of pts) {
      ctx.moveTo(p.x + r, p.y);
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  return {
    name: 'KaleidoBrush',

    /** Change the symmetry (wedge count). */
    setSegments(n) {
      const valid = [2, 4, 6, 8, 12];
      if (valid.includes(n)) segments = n;
    },

    get segments() { return segments; },

    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      lastX = currentX = x;
      lastY = currentY = y;
      drawSymmetricDot(ctx, x, y, state);
    },

    onPointerMove(ctx, x, y, state) {
      if (!isDrawing) return;

      let drawX = x;
      let drawY = y;
      if (state.smoothing) {
        currentX += (x - currentX) * 0.3;
        currentY += (y - currentY) * 0.3;
        drawX = currentX;
        drawY = currentY;
      } else {
        currentX = x;
        currentY = y;
      }

      drawSymmetricSegment(ctx, lastX, lastY, drawX, drawY, state);
      lastX = drawX;
      lastY = drawY;
    },

    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;
      drawSymmetricSegment(ctx, lastX, lastY, x, y, state);
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

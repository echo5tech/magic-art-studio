/**
 * Eraser Tool
 * -----------
 * Erases drawn content to TRANSPARENT using destination-out compositing,
 * so it works correctly on stacked layers (erasing an upper layer reveals
 * the layers below instead of painting white over them). The background
 * layer is opaque white, so the end result on a single layer looks
 * identical to the old white-paint approach.
 *
 * Uses Catmull-Rom spline interpolation for smooth eraser strokes,
 * matching the Paintbrush quality.
 */
window.Tools = window.Tools || {};

window.Tools.Eraser = (() => {
  'use strict';

  let points = [];
  let isErasing = false;
  let currentX = 0;
  let currentY = 0;

  function catmullRom(t, p0, p1, p2, p3) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  function dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function drawSplineSegment(ctx, p0, p1, p2, p3, lineWidth) {
    const steps = Math.max(6, Math.ceil(dist(p1, p2) / 2));
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = catmullRom(t, p0.x, p1.x, p2.x, p3.x);
      const y = catmullRom(t, p0.y, p1.y, p2.y, p3.y);
      ctx.lineTo(x, y);
    }

    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  /**
   * Configure the context for erasing. Must be paired with restoreStyle —
   * leaking destination-out would make every later tool erase instead of draw.
   */
  function applyStyle(ctx, size) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0, 0, 0, 1)';
    ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function restoreStyle(ctx) {
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    name: 'Eraser',

    /**
     * Start erasing.
     */
    onPointerDown(ctx, x, y, state) {
      isErasing = true;
      currentX = x;
      currentY = y;
      points = [{ x, y }];

      const size = state.size * (state.pressure || 1) * 3;
      applyStyle(ctx, size);

      // Erase a dot at the click point
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fill();

      restoreStyle(ctx);
    },

    /**
     * Continue erasing with smooth interpolation.
     */
    onPointerMove(ctx, x, y, state) {
      if (!isErasing) return;

      const size = state.size * (state.pressure || 1) * 3;

      let drawX = x;
      let drawY = y;
      if (state.smoothing) {
        currentX += (x - currentX) * 0.25;
        currentY += (y - currentY) * 0.25;
        drawX = currentX;
        drawY = currentY;
      } else {
        currentX = x;
        currentY = y;
      }

      points.push({ x: drawX, y: drawY });
      applyStyle(ctx, size);

      const n = points.length;
      if (n < 4) {
        const prev = points[n - 2];
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(drawX, drawY);
        ctx.stroke();
      } else {
        drawSplineSegment(
          ctx,
          points[n - 4],
          points[n - 3],
          points[n - 2],
          points[n - 1],
          size
        );
      }

      restoreStyle(ctx);
    },

    /**
     * Finish erasing.
     */
    onPointerUp(ctx, x, y, state) {
      if (!isErasing) return;
      isErasing = false;

      const size = state.size * (state.pressure || 1) * 3;
      points.push({ x, y });

      const n = points.length;
      if (n >= 4) {
        applyStyle(ctx, size);
        drawSplineSegment(
          ctx,
          points[n - 4],
          points[n - 3],
          points[n - 2],
          points[n - 1],
          size
        );
        restoreStyle(ctx);
      }

      if (n >= 3) {
        // Render the final segment so the erased path reaches the lift point
        applyStyle(ctx, size);
        drawSplineSegment(
          ctx,
          points[n - 3],
          points[n - 2],
          points[n - 1],
          points[n - 1],
          size
        );
        restoreStyle(ctx);
      } else if (n === 2) {
        // Short stroke — erase a straight line to the lift point
        applyStyle(ctx, size);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        ctx.stroke();
        restoreStyle(ctx);
      }

      points = [];
    },

    getCursor() {
      return 'cell';
    }
  };
})();

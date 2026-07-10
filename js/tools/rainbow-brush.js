/**
 * Rainbow Brush Tool
 * ------------------
 * Draws smooth strokes that cycle through the full HSL hue spectrum.
 * Uses the same Catmull-Rom spline interpolation as the Paintbrush
 * for silky-smooth curves.
 */
window.Tools = window.Tools || {};

window.Tools.RainbowBrush = (() => {
  'use strict';

  let points = [];
  let isDrawing = false;
  let hue = 0; // Current hue value (0–360)

  /**
   * Catmull-Rom spline interpolation for a single axis.
   */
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

  /**
   * Distance between two {x, y} points.
   */
  function dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Draw a Catmull-Rom spline segment with per-step hue cycling.
   * Each subdivision step gets its own hue so the rainbow effect is
   * visible even along a single curve segment.
   */
  function drawSplineSegment(ctx, p0, p1, p2, p3, lineWidth) {
    const steps = Math.max(6, Math.ceil(dist(p1, p2) / 2));

    let prevX = p1.x;
    let prevY = p1.y;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = catmullRom(t, p0.x, p1.x, p2.x, p3.x);
      const y = catmullRom(t, p0.y, p1.y, p2.y, p3.y);

      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.strokeStyle = `hsl(${hue}, 80%, 55%)`;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      hue = (hue + 2) % 360;
      prevX = x;
      prevY = y;
    }
  }

  /**
   * Draw a simple straight segment (used when < 4 points collected).
   */
  function drawLineTo(ctx, fromX, fromY, toX, toY, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.strokeStyle = `hsl(${hue}, 80%, 55%)`;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    hue = (hue + 2) % 360;
  }

  let currentX = 0;
  let currentY = 0;

  return {
    name: 'RainbowBrush',

    /**
     * Start a new rainbow stroke — reset hue to 0.
     */
    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      hue = 0;
      currentX = x;
      currentY = y;
      points = [{ x, y }];

      const size = state.size * (state.pressure || 1);

      // Draw an initial dot
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 80%, 55%)`;
      ctx.fill();
      hue = (hue + 2) % 360;
    },

    /**
     * Continue the rainbow stroke.
     */
    onPointerMove(ctx, x, y, state) {
      if (!isDrawing) return;

      const size = state.size * (state.pressure || 1);
      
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
      const n = points.length;

      if (n < 4) {
        const prev = points[n - 2];
        drawLineTo(ctx, prev.x, prev.y, drawX, drawY, size);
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
    },

    /**
     * Finish the rainbow stroke.
     */
    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;

      const size = state.size * (state.pressure || 1);
      points.push({ x, y });
      const n = points.length;

      if (n >= 4) {
        drawSplineSegment(
          ctx,
          points[n - 4],
          points[n - 3],
          points[n - 2],
          points[n - 1],
          size
        );
      }

      if (n >= 3) {
        // Render the final segment so the stroke reaches the lift point
        drawSplineSegment(
          ctx,
          points[n - 3],
          points[n - 2],
          points[n - 1],
          points[n - 1],
          size
        );
      } else if (n === 2) {
        // Short stroke — draw a straight line to the lift point
        drawLineTo(ctx, points[0].x, points[0].y, points[1].x, points[1].y, size);
      }

      points = [];
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

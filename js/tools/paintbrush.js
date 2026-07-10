/**
 * Magic Paintbrush Tool
 * ---------------------
 * Smooth freehand drawing with Catmull-Rom spline interpolation,
 * pressure sensitivity, and configurable color/size.
 */
window.Tools = window.Tools || {};

window.Tools.Paintbrush = (() => {
  'use strict';

  // Collected points for the current stroke (used for Catmull-Rom interpolation)
  let points = [];
  let isDrawing = false;

  /**
   * Compute a point on a Catmull-Rom spline segment.
   * @param {number} t  - Parameter in [0, 1]
   * @param {number} p0 - Control point before the segment start
   * @param {number} p1 - Segment start
   * @param {number} p2 - Segment end
   * @param {number} p3 - Control point after the segment end
   * @returns {number} Interpolated value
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
   * Draw a Catmull-Rom spline through the last 4 collected points.
   * Subdivides the curve into small line segments for smoothness.
   */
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
   * Euclidean distance between two points.
   */
  function dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Configure the canvas context for brush rendering.
   */
  function applyStyle(ctx, color, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  let currentX = 0;
  let currentY = 0;

  return {
    name: 'Paintbrush',

    /**
     * Called when the pointer is pressed down — start a new stroke.
     */
    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      const size = state.size * (state.pressure || 1);
      currentX = x;
      currentY = y;
      points = [{ x, y }];

      applyStyle(ctx, state.color, size);

      // Draw a single dot so a click without movement is visible
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fillStyle = state.color;
      ctx.fill();
    },

    /**
     * Called as the pointer moves — extend the stroke with smooth curves.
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

      applyStyle(ctx, state.color, size);

      const n = points.length;

      if (n < 4) {
        // Not enough points for a spline yet — draw a simple line segment
        const prev = points[n - 2];
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(drawX, drawY);
        ctx.stroke();
      } else {
        // Use the last four points for Catmull-Rom interpolation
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
     * Called when the pointer is released — finish the stroke.
     */
    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;

      // Draw any remaining spline segment to the final point
      const size = state.size * (state.pressure || 1);
      points.push({ x, y });

      const n = points.length;
      if (n >= 4) {
        applyStyle(ctx, state.color, size);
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
        // Render the final segment (points[n-2] → points[n-1]) so the
        // stroke reaches the lift point; the last point is duplicated
        // as the trailing control point.
        applyStyle(ctx, state.color, size);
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
        applyStyle(ctx, state.color, size);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        ctx.stroke();
      }

      // Reset state
      points = [];
    },

    /**
     * Returns the CSS cursor to display when this tool is active.
     */
    getCursor() {
      return 'crosshair';
    }
  };
})();

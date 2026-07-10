/**
 * Highlighter Tool
 * ---------------------
 * A thick, translucent stroke that mimics a highlighter pen.
 */
window.Tools = window.Tools || {};

window.Tools.Highlighter = (() => {
  'use strict';

  let points = [];
  let isDrawing = false;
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

  function drawSplineSegment(ctx, p0, p1, p2, p3, lineWidth) {
    const steps = 8;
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

  function applyStyle(ctx, color, baseSize) {
    ctx.strokeStyle = color;
    ctx.lineWidth = baseSize * 2;
    // Square cap gives a more 'highlighter' marker feel and reduces joint overlap
    ctx.lineCap = 'square';
    ctx.lineJoin = 'round';
    // Use multiply to darken underlying content like a real highlighter
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.4;
  }

  function restoreStyle(ctx) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
  }

  return {
    name: 'Highlighter',

    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      currentX = x;
      currentY = y;
      points = [{ x, y }];

      applyStyle(ctx, state.color, state.size);
      
      // We don't draw a dot for a highlighter click since it's flat
      // but we can draw a small line
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1, y);
      ctx.stroke();
      
      restoreStyle(ctx);
    },

    onPointerMove(ctx, x, y, state) {
      if (!isDrawing) return;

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
      applyStyle(ctx, state.color, state.size);

      const n = points.length;
      if (n < 4) {
        const prev = points[n - 2];
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(drawX, drawY);
        ctx.stroke();
      } else {
        drawSplineSegment(ctx, points[n - 4], points[n - 3], points[n - 2], points[n - 1], state.size * 2);
      }
      
      restoreStyle(ctx);
    },

    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;
      points.push({ x, y });

      const n = points.length;
      if (n >= 4) {
        applyStyle(ctx, state.color, state.size);
        drawSplineSegment(ctx, points[n - 4], points[n - 3], points[n - 2], points[n - 1], state.size * 2);
        restoreStyle(ctx);
      }

      if (n >= 3) {
        // Render the final segment so the stroke reaches the lift point
        applyStyle(ctx, state.color, state.size);
        drawSplineSegment(ctx, points[n - 3], points[n - 2], points[n - 1], points[n - 1], state.size * 2);
        restoreStyle(ctx);
      } else if (n === 2) {
        // Short stroke — draw a straight line to the lift point
        applyStyle(ctx, state.color, state.size);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        ctx.stroke();
        restoreStyle(ctx);
      }
      points = [];
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

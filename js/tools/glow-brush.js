/**
 * Glow Brush Tool — Magic Art Studio
 *
 * Produces neon / glowing strokes by rendering three layered passes
 * with increasing brightness and decreasing width, combined with
 * canvas shadowBlur for the bloom effect.
 *
 * Uses Catmull-Rom spline interpolation for silky-smooth curves.
 */
window.Tools = window.Tools || {};

window.Tools.GlowBrush = (() => {
  'use strict';

  // ── Internal state ────────────────────────────────────────────────
  let drawing = false;
  /** @type {{ x: number, y: number }[]} Collected points for the current stroke */
  let points = [];

  // ── Catmull-Rom interpolation helpers ─────────────────────────────

  /**
   * Evaluate a Catmull-Rom spline at parameter t ∈ [0,1] given four
   * control values (p0, p1, p2, p3).  The curve passes through p1→p2.
   */
  function catmullRom(p0, p1, p2, p3, t) {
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
   * Build a smooth path on `ctx` through the collected points using
   * Catmull-Rom interpolation.
   */
  function buildSmoothPath(ctx) {
    if (points.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    if (points.length === 2) {
      // Only two points — straight line
      ctx.lineTo(points[1].x, points[1].y);
      return;
    }

    // Segments between each pair of interior points
    const segments = 8; // sub-steps per segment
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(i - 1, 0)];
      const p1 = points[i];
      const p2 = points[Math.min(i + 1, points.length - 1)];
      const p3 = points[Math.min(i + 2, points.length - 1)];

      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const px = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
        const py = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
        ctx.lineTo(px, py);
      }
    }
  }

  /**
   * Draw a single glow layer.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {object}  state
   * @param {number}  lineWidth
   * @param {number}  alpha   globalAlpha for this layer
   * @param {boolean} useShadow  whether to enable shadowBlur
   */
  function drawLayer(ctx, state, lineWidth, alpha, useShadow) {
    ctx.save();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = state.color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (useShadow) {
      ctx.shadowBlur = state.size * 2;
      ctx.shadowColor = state.color;
    }

    buildSmoothPath(ctx);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Render all three glow layers (outer → middle → core).
   */
  function renderGlow(ctx, state) {
    // 1. Outer glow — wide & faint
    drawLayer(ctx, state, state.size * 3, 0.1, true);
    // 2. Middle glow
    drawLayer(ctx, state, state.size * 1.5, 0.3, true);
    // 3. Inner core — bright & thin
    drawLayer(ctx, state, state.size, 1.0, false);
  }

  let currentX = 0;
  let currentY = 0;

  // ── Public API ────────────────────────────────────────────────────
  return {
    getCursor() {
      return 'crosshair';
    },

    onPointerDown(ctx, x, y, state) {
      drawing = true;
      currentX = x;
      currentY = y;
      points = [{ x, y }];
    },

    onPointerMove(ctx, x, y, state) {
      if (!drawing) return;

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

      // Incremental render: draw from the latest few points so we
      // don't re-render the entire stroke every frame (which would
      // compound the glow).  We draw a short tail of the most recent
      // points each move event.
      const tail = points.slice(-4);
      const tempPoints = points;
      points = tail;
      renderGlow(ctx, state);
      points = tempPoints;
    },

    onPointerUp(ctx, x, y, state) {
      if (!drawing) return;
      points.push({ x, y });
      drawing = false;

      // Final full-stroke render is intentionally skipped here because
      // we've been rendering incrementally.  This avoids double-glow
      // artefacts.  Reset points for the next stroke.
      points = [];
    },
  };
})();

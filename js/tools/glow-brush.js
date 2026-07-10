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
  /** Number of spline segments (points[i] → points[i+1]) already rendered */
  let drawnSegments = 0;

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
   * Build the smooth sub-path on `ctx` for a single spline segment
   * p1→p2, using p0 and p3 as the neighbouring control points.
   */
  function buildSegmentPath(ctx, p0, p1, p2, p3) {
    const segments = 8; // sub-steps per segment
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    for (let s = 1; s <= segments; s++) {
      const t = s / segments;
      const px = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
      const py = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
      ctx.lineTo(px, py);
    }
  }

  /**
   * Stroke a single glow layer for one spline segment.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {object}  state
   * @param {number}  lineWidth
   * @param {number}  alpha   globalAlpha for this layer
   * @param {boolean} useShadow  whether to enable shadowBlur
   */
  function drawLayer(ctx, state, lineWidth, alpha, useShadow, p0, p1, p2, p3) {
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

    buildSegmentPath(ctx, p0, p1, p2, p3);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Render all three glow layers (outer → middle → core) for one
   * spline segment.
   */
  function renderGlowSegment(ctx, state, p0, p1, p2, p3) {
    // 1. Outer glow — wide & faint
    drawLayer(ctx, state, state.size * 3, 0.1, true, p0, p1, p2, p3);
    // 2. Middle glow
    drawLayer(ctx, state, state.size * 1.5, 0.3, true, p0, p1, p2, p3);
    // 3. Inner core — bright & thin
    drawLayer(ctx, state, state.size, 1.0, false, p0, p1, p2, p3);
  }

  /**
   * Fill a single glow layer of a dot (same widths/alphas/shadow as
   * the stroke layers, so a tap matches the stroke's look).
   */
  function drawDotLayer(ctx, state, x, y, diameter, alpha, useShadow) {
    ctx.save();

    ctx.globalAlpha = alpha;
    ctx.fillStyle = state.color;

    if (useShadow) {
      ctx.shadowBlur = state.size * 2;
      ctx.shadowColor = state.color;
    }

    ctx.beginPath();
    ctx.arc(x, y, diameter / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Render a three-layer glow dot so a tap without movement is visible.
   */
  function renderGlowDot(ctx, state, x, y) {
    drawDotLayer(ctx, state, x, y, state.size * 3, 0.1, true);
    drawDotLayer(ctx, state, x, y, state.size * 1.5, 0.3, true);
    drawDotLayer(ctx, state, x, y, state.size, 1.0, false);
  }

  /**
   * Render every spline segment that hasn't been drawn yet — each
   * exactly once, so earlier parts of the stroke are never re-stroked
   * (re-stroking compounds the translucent glow layers and shadowBlur).
   *
   * During the stroke (`includeTail === false`) a segment is rendered
   * only once its trailing control point (points[i + 2]) exists, so
   * its geometry is final.  On pointer-up (`includeTail === true`) the
   * remaining segments are flushed through the last point, clamping
   * the trailing control point exactly like a full-path render would.
   */
  function renderPendingSegments(ctx, state, includeTail) {
    const n = points.length;
    const lastSegment = includeTail ? n - 2 : n - 3;
    while (drawnSegments <= lastSegment) {
      const i = drawnSegments;
      const p0 = points[Math.max(i - 1, 0)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(i + 2, n - 1)];
      renderGlowSegment(ctx, state, p0, p1, p2, p3);
      drawnSegments++;
    }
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
      drawnSegments = 0;

      // Draw a glow dot so a click without movement is visible
      renderGlowDot(ctx, state, x, y);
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

      // Incremental render: stroke only the newly-completed segment(s),
      // each exactly once — no re-rendering of earlier segments.
      renderPendingSegments(ctx, state, false);
    },

    onPointerUp(ctx, x, y, state) {
      if (!drawing) return;
      points.push({ x, y });
      drawing = false;

      // Flush the remaining segment(s) through the lift point so the
      // stroke doesn't stop short of where the pointer was released.
      renderPendingSegments(ctx, state, true);

      // Reset for the next stroke.
      points = [];
      drawnSegments = 0;
    },
  };
})();

/**
 * Sparkle / Glitter Brush Tool
 * ----------------------------
 * Spawns randomized 4-pointed star particles along the stroke path.
 * Each point emits 3–6 sparkle particles with random offset, size,
 * opacity, and rotation for a magical glitter trail effect.
 */
window.Tools = window.Tools || {};

window.Tools.SparkleBrush = (() => {
  'use strict';

  let points = [];
  let isDrawing = false;

  /**
   * Catmull-Rom interpolation on a single axis.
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
   * Random number in [min, max].
   */
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  /**
   * Parse a CSS color string to extract its RGB components.
   * Supports hex (#RGB, #RRGGBB), rgb(), and named colors via an
   * off-screen canvas for resolution.
   */
  function parseColor(color) {
    // Quick hex parse
    if (color.startsWith('#')) {
      let hex = color.slice(1);
      if (hex.length === 3) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      }
      return {
        r: parseInt(hex.substring(0, 2), 16),
        g: parseInt(hex.substring(2, 4), 16),
        b: parseInt(hex.substring(4, 6), 16)
      };
    }

    // Fallback: use a tiny canvas to resolve any CSS color string
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = tempCanvas.height = 1;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.fillStyle = color;
    tempCtx.fillRect(0, 0, 1, 1);
    const [r, g, b] = tempCtx.getImageData(0, 0, 1, 1).data;
    return { r, g, b };
  }

  /**
   * Draw a 4-pointed star at (cx, cy).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx       - Center X
   * @param {number} cy       - Center Y
   * @param {number} outerR   - Outer radius (tip of the points)
   * @param {number} rotation - Rotation in radians
   */
  function drawStar(ctx, cx, cy, outerR, rotation) {
    const innerR = outerR * 0.35; // Inner radius for the indents
    const spikes = 4;
    const step = Math.PI / spikes; // Half-angle per spike

    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = rotation + i * step - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Spawn sparkle particles at (x, y).
   */
  function spawnSparkles(ctx, x, y, state) {
    const { r, g, b } = parseColor(state.color);
    const spread = state.size * 2; // Scatter radius
    const count = Math.floor(rand(3, 7)); // 3–6 particles

    for (let i = 0; i < count; i++) {
      // Random offset within the spread radius (circular distribution)
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * spread;
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance;

      const size = rand(2, 6);
      const opacity = rand(0.3, 1.0);
      const rotation = Math.random() * Math.PI; // Random rotation

      // Vary lightness slightly for visual depth
      const lightnessShift = Math.floor(rand(-30, 30));
      const cr = Math.min(255, Math.max(0, r + lightnessShift));
      const cg = Math.min(255, Math.max(0, g + lightnessShift));
      const cb = Math.min(255, Math.max(0, b + lightnessShift));

      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      drawStar(ctx, px, py, size, rotation);
      ctx.restore();
    }
  }

  /**
   * Interpolate sparkle particles along a Catmull-Rom spline segment.
   */
  function sparkleAlongSpline(ctx, p0, p1, p2, p3, state) {
    // Fewer steps than the paintbrush — we want distinct sparkle clusters
    const steps = Math.max(4, Math.ceil(dist(p1, p2) / 6));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = catmullRom(t, p0.x, p1.x, p2.x, p3.x);
      const y = catmullRom(t, p0.y, p1.y, p2.y, p3.y);
      spawnSparkles(ctx, x, y, state);
    }
  }

  let currentX = 0;
  let currentY = 0;

  return {
    name: 'SparkleBrush',

    /**
     * Start a new sparkle stroke.
     */
    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      currentX = x;
      currentY = y;
      points = [{ x, y }];

      // Emit sparkles at the initial tap point
      spawnSparkles(ctx, x, y, state);
    },

    /**
     * Continue the sparkle stroke.
     */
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
      const n = points.length;

      if (n < 4) {
        // Not enough points for spline — just sparkle at current position
        spawnSparkles(ctx, drawX, drawY, state);
      } else {
        sparkleAlongSpline(
          ctx,
          points[n - 4],
          points[n - 3],
          points[n - 2],
          points[n - 1],
          state
        );
      }
    },

    /**
     * End the sparkle stroke.
     */
    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;

      // Final burst at the lift-off point
      spawnSparkles(ctx, x, y, state);
      points = [];
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

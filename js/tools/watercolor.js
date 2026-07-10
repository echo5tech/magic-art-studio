/**
 * Watercolor Brush Tool — Magic Art Studio
 *
 * Soft, translucent strokes that build up like wet paint. Renders
 * low-alpha radial-gradient stamps with slight positional jitter along the
 * stroke path; overlapping passes deepen the color naturally.
 */
window.Tools = window.Tools || {};

window.Tools.Watercolor = (() => {
  'use strict';

  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  let currentX = 0;
  let currentY = 0;

  function parseColor(color) {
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
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const tctx = c.getContext('2d');
    tctx.fillStyle = color;
    tctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = tctx.getImageData(0, 0, 1, 1).data;
    return { r, g, b };
  }

  // Gradient cache: allocating a radial gradient (and re-parsing the color)
  // for every stamp costs ~100 allocations per pointermove. Instead we build
  // one gradient centered at (0,0) and translate the context to each stamp
  // position — visually identical, one allocation per stroke (or per
  // color/size change within a stroke).
  let cachedGrad = null;
  let cachedColor = null;
  let cachedRadius = 0;

  function invalidateGradient() {
    cachedGrad = null;
    cachedColor = null;
    cachedRadius = 0;
  }

  function getGradient(ctx, state, radius) {
    if (!cachedGrad || cachedColor !== state.color || cachedRadius !== radius) {
      const { r, g, b } = parseColor(state.color);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.10)`);
      grad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, 0.06)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      cachedGrad = grad;
      cachedColor = state.color;
      cachedRadius = radius;
    }
    return cachedGrad;
  }

  function stamp(ctx, x, y, state) {
    const radius = Math.max(2, state.size * 1.6);
    const grad = getGradient(ctx, state, radius);
    // Slight jitter makes edges organic instead of mechanical
    const jx = x + (Math.random() - 0.5) * state.size * 0.3;
    const jy = y + (Math.random() - 0.5) * state.size * 0.3;

    ctx.save();
    ctx.translate(jx, jy);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function stampAlong(ctx, x0, y0, x1, y1, state) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const spacing = Math.max(1, state.size * 0.35);
    const steps = Math.max(1, Math.ceil(distance / spacing));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      stamp(ctx, x0 + dx * t, y0 + dy * t, state);
    }
  }

  return {
    name: 'Watercolor',

    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      lastX = currentX = x;
      lastY = currentY = y;
      // Rebuild the gradient at stroke start (fresh context/state)
      invalidateGradient();
      stamp(ctx, x, y, state);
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

      stampAlong(ctx, lastX, lastY, drawX, drawY, state);
      lastX = drawX;
      lastY = drawY;
    },

    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;
      stampAlong(ctx, lastX, lastY, x, y, state);
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

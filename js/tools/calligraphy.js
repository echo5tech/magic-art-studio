/**
 * Calligraphy Pen Tool — Magic Art Studio
 *
 * A flat ink nib held at a fixed 45° angle. Each movement fills the
 * parallelogram swept by the nib between the previous and current point,
 * so stroke width varies with direction — thick on diagonal pulls, thin on
 * perpendicular ones — like a real calligraphy pen. Fast movement thins
 * the line slightly, mimicking ink flow.
 */
window.Tools = window.Tools || {};

window.Tools.Calligraphy = (() => {
  'use strict';

  const NIB_ANGLE = Math.PI / 4; // 45°

  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  let currentX = 0;
  let currentY = 0;
  let lastTime = 0;

  function nibVector(size, speed) {
    // Thin out at high speed (ink flow), clamp so it never vanishes
    const flow = Math.max(0.4, 1 - speed / 50);
    const half = (size * 1.6 * flow) / 2;
    return {
      x: Math.cos(NIB_ANGLE) * half,
      y: Math.sin(NIB_ANGLE) * half
    };
  }

  function drawSegment(ctx, x0, y0, x1, y1, state, speed) {
    const nib = nibVector(state.size, speed);

    ctx.fillStyle = state.color;
    ctx.strokeStyle = state.color;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(x0 - nib.x, y0 - nib.y);
    ctx.lineTo(x0 + nib.x, y0 + nib.y);
    ctx.lineTo(x1 + nib.x, y1 + nib.y);
    ctx.lineTo(x1 - nib.x, y1 - nib.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke(); // hairline stroke smooths parallelogram seams
  }

  function drawNibDot(ctx, x, y, state) {
    const nib = nibVector(state.size, 0);
    ctx.strokeStyle = state.color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - nib.x, y - nib.y);
    ctx.lineTo(x + nib.x, y + nib.y);
    ctx.stroke();
  }

  return {
    name: 'Calligraphy',

    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      lastX = currentX = x;
      lastY = currentY = y;
      lastTime = performance.now();
      drawNibDot(ctx, x, y, state);
    },

    onPointerMove(ctx, x, y, state) {
      if (!isDrawing) return;

      let drawX = x;
      let drawY = y;
      if (state.smoothing) {
        currentX += (x - currentX) * 0.35;
        currentY += (y - currentY) * 0.35;
        drawX = currentX;
        drawY = currentY;
      } else {
        currentX = x;
        currentY = y;
      }

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const dx = drawX - lastX;
      const dy = drawY - lastY;
      const speed = (Math.sqrt(dx * dx + dy * dy) / dt) * 16; // px per frame-ish
      lastTime = now;

      drawSegment(ctx, lastX, lastY, drawX, drawY, state, speed);
      lastX = drawX;
      lastY = drawY;
    },

    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;
      drawSegment(ctx, lastX, lastY, x, y, state, 0);
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

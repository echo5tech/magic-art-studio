/**
 * Crayon Tool
 * ---------------------
 * A textured, rough stroke that mimics a wax crayon or chalk.
 */
window.Tools = window.Tools || {};

window.Tools.Crayon = (() => {
  'use strict';

  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;

  function dist(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  }

  function drawCrayonStamp(ctx, x, y, size, color) {
    ctx.fillStyle = color;
    const radius = size / 2;
    // The larger the brush, the more dots we need to fill it
    const dots = Math.floor(size * 1.5); 
    
    for (let i = 0; i < dots; i++) {
      // Random position within the circle
      const r = Math.random() * radius;
      const theta = Math.random() * 2 * Math.PI;
      const dotX = x + r * Math.cos(theta);
      const dotY = y + r * Math.sin(theta);
      
      // Random size for the "grain"
      const dotSize = Math.random() * (size / 6) + 0.5;
      
      // Random opacity for texture
      ctx.globalAlpha = Math.random() * 0.5 + 0.3;
      
      ctx.fillRect(dotX, dotY, dotSize, dotSize);
    }
    ctx.globalAlpha = 1.0;
  }

  return {
    name: 'Crayon',

    onPointerDown(ctx, x, y, state) {
      isDrawing = true;
      lastX = x;
      lastY = y;
      
      // Draw initial stamp
      const size = state.size * 1.5; // Crayon is naturally a bit thicker
      drawCrayonStamp(ctx, x, y, size, state.color);
    },

    onPointerMove(ctx, x, y, state) {
      if (!isDrawing) return;

      const size = state.size * 1.5;
      const distance = dist(lastX, lastY, x, y);
      
      // Step size based on brush size to ensure continuous texture without huge gaps
      // but not so small that it lags the browser.
      const step = Math.max(1, size / 4);

      if (distance >= step) {
        const steps = Math.floor(distance / step);
        const dx = (x - lastX) / steps;
        const dy = (y - lastY) / steps;

        for (let i = 0; i < steps; i++) {
          lastX += dx;
          lastY += dy;
          drawCrayonStamp(ctx, lastX, lastY, size, state.color);
        }
      }
    },

    onPointerUp(ctx, x, y, state) {
      if (!isDrawing) return;
      isDrawing = false;
      
      // Draw final stamp
      const size = state.size * 1.5;
      drawCrayonStamp(ctx, x, y, size, state.color);
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

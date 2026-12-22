/**
 * Fill / Paint Bucket Tool
 * ------------------------
 * Stack-based scanline flood fill on raw ImageData.
 * Handles anti-aliased edges with configurable color tolerance,
 * and accounts for devicePixelRatio when accessing pixel data.
 */
window.Tools = window.Tools || {};

window.Tools.Fill = (() => {
  'use strict';

  /** Color tolerance for matching anti-aliased edge pixels (0–255 per channel). */
  const TOLERANCE = 32;

  /**
   * Convert a hex color string to an RGBA array.
   * Supports #RGB, #RRGGBB, and #RRGGBBAA formats.
   * @param {string} hex
   * @returns {number[]} [r, g, b, a]
   */
  function hexToRGBA(hex) {
    let h = hex.replace('#', '');

    // Expand shorthand (#RGB → #RRGGBB)
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    // Handle 4-char shorthand (#RGBA → #RRGGBBAA)
    if (h.length === 4) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    }

    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    const a = h.length >= 8 ? parseInt(h.substring(6, 8), 16) : 255;

    return [r, g, b, a];
  }

  /**
   * Parse any CSS color string to RGBA by rendering it on a tiny canvas.
   * Falls back from hex parsing to this method for rgb(), hsl(), named colors, etc.
   * @param {string} color
   * @returns {number[]} [r, g, b, a]
   */
  function colorToRGBA(color) {
    // Try hex first (fast path)
    if (color.startsWith('#')) {
      return hexToRGBA(color);
    }

    // Use a 1×1 canvas to resolve any CSS color
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const tempCtx = c.getContext('2d');
    tempCtx.fillStyle = color;
    tempCtx.fillRect(0, 0, 1, 1);
    const d = tempCtx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  }

  /**
   * Get the RGBA values of a pixel at (x, y) from the ImageData buffer.
   * @param {Uint8ClampedArray} data - Pixel data
   * @param {number} x
   * @param {number} y
   * @param {number} width - Image width in pixels
   * @returns {number[]} [r, g, b, a]
   */
  function getPixel(data, x, y, width) {
    const idx = (y * width + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
  }

  /**
   * Set the RGBA values of a pixel at (x, y) in the ImageData buffer.
   */
  function setPixel(data, x, y, width, rgba) {
    const idx = (y * width + x) * 4;
    data[idx]     = rgba[0];
    data[idx + 1] = rgba[1];
    data[idx + 2] = rgba[2];
    data[idx + 3] = rgba[3];
  }

  /**
   * Check whether two RGBA colors match within the tolerance threshold.
   */
  function colorsMatch(a, b) {
    return (
      Math.abs(a[0] - b[0]) <= TOLERANCE &&
      Math.abs(a[1] - b[1]) <= TOLERANCE &&
      Math.abs(a[2] - b[2]) <= TOLERANCE &&
      Math.abs(a[3] - b[3]) <= TOLERANCE
    );
  }

  /**
   * Check whether two RGBA colors are exactly equal.
   */
  function colorsEqual(a, b) {
    return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
  }

  /**
   * Stack-based scanline flood fill.
   *
   * Algorithm:
   * 1. Get the target color from the clicked pixel.
   * 2. If it already matches the fill color, bail out (nothing to do).
   * 3. Push the initial (x, y) onto a stack.
   * 4. For each position popped from the stack:
   *    a. Scan left and right to find the full horizontal span of matching pixels.
   *    b. Fill that span with the fill color.
   *    c. For the row above and below, scan the span for contiguous regions of
   *       matching pixels and push one seed per region onto the stack.
   *
   * @param {Uint8ClampedArray} data  - Pixel data buffer
   * @param {number} width            - Image width
   * @param {number} height           - Image height
   * @param {number} startX           - Start X (pixel coords)
   * @param {number} startY           - Start Y (pixel coords)
   * @param {number[]} fillColor      - [r, g, b, a] fill color
   * @param {Uint8Array|null} wallMask - 1 = outline pixel the fill must not enter
   * @returns {boolean} true if at least one pixel was filled
   */
  function floodFill(data, width, height, startX, startY, fillColor, wallMask) {
    const targetColor = getPixel(data, startX, startY, width);

    // Don't fill if the target is already the fill color
    if (colorsEqual(targetColor, fillColor)) return false;

    // Visited mask: every pixel is filled at most once. Without this, a fill
    // color that is within TOLERANCE of the target (but not exactly equal)
    // would keep "matching" after being filled and spans would re-seed each
    // other forever, freezing the tab. Outline walls start out as visited, so
    // they never match and cost nothing extra to test.
    const visited = wallMask ? wallMask.slice() : new Uint8Array(width * height);

    const stack = [{ x: startX, y: startY }];
    let filledCount = 0;

    while (stack.length > 0) {
      const { x, y } = stack.pop();

      // Skip pixels that were already filled
      if (visited[y * width + x]) continue;

      // Verify this pixel still matches the target
      if (!colorsMatch(getPixel(data, x, y, width), targetColor)) continue;

      const rowOffset = y * width;

      // --- Scan left to find the start of this span ---
      let left = x;
      while (
        left > 0 &&
        !visited[rowOffset + left - 1] &&
        colorsMatch(getPixel(data, left - 1, y, width), targetColor)
      ) {
        left--;
      }

      // --- Scan right to find the end of this span ---
      let right = x;
      while (
        right < width - 1 &&
        !visited[rowOffset + right + 1] &&
        colorsMatch(getPixel(data, right + 1, y, width), targetColor)
      ) {
        right++;
      }

      // --- Fill the entire span and mark it visited ---
      for (let i = left; i <= right; i++) {
        setPixel(data, i, y, width, fillColor);
        visited[rowOffset + i] = 1;
      }
      filledCount += right - left + 1;

      // --- Seed adjacent rows (above and below) ---
      for (const dy of [-1, 1]) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;

        const nRowOffset = ny * width;
        let inSpan = false;
        for (let i = left; i <= right; i++) {
          const matches =
            !visited[nRowOffset + i] &&
            colorsMatch(getPixel(data, i, ny, width), targetColor);
          if (matches && !inSpan) {
            // Start of a new span — push one seed
            stack.push({ x: i, y: ny });
            inSpan = true;
          } else if (!matches) {
            inSpan = false;
          }
        }
      }
    }

    return filledCount > 0;
  }

  return {
    name: 'Fill',

    /**
     * Perform a flood fill from the clicked position.
     */
    onPointerDown(ctx, x, y, state) {
      const canvas = ctx.canvas;
      // Use the DPR the engine captured at init (the layer's backing store was
      // sized with it) — window.devicePixelRatio is live and can diverge after
      // browser zoom or monitor changes, seeding the wrong pixel.
      const dpr = (window.CanvasManager && window.CanvasManager.getDPR)
        ? window.CanvasManager.getDPR()
        : (window.devicePixelRatio || 1);

      // Convert logical coordinates to physical pixel coordinates
      let px = Math.floor(x * dpr);
      let py = Math.floor(y * dpr);

      const width = canvas.width;   // Physical pixel width
      const height = canvas.height; // Physical pixel height

      // Bounds check
      if (px < 0 || px >= width || py < 0 || py >= height) return;

      // A coloring page's lines are on their own layer, not in these pixels, so
      // the fill has to be told where they are
      const rawMask = window.CanvasManager?.getOutlineMask?.() || null;
      const wallMask = (rawMask && rawMask.length === width * height) ? rawMask : null;
      if (wallMask) {
        // A tap on a line means the space right next to it
        const open = window.CanvasManager.nearestOpenPixel(wallMask, width, height, px, py);
        if (open === -1) return;
        px = open % width;
        py = Math.floor(open / width);
      }

      // Read the full canvas pixel data
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Parse the fill color
      const fillColor = colorToRGBA(state.color);

      // Execute flood fill, writing back only if it changed something
      if (floodFill(data, width, height, px, py, fillColor, wallMask)) {
        ctx.putImageData(imageData, 0, 0);
      }
    },

    /**
     * No-op — fill happens entirely on pointer down.
     */
    onPointerMove(ctx, x, y, state) {
      // Intentionally empty
    },

    /**
     * No-op — fill happens entirely on pointer down.
     */
    onPointerUp(ctx, x, y, state) {
      // Intentionally empty
    },

    getCursor() {
      return 'crosshair';
    }
  };
})();

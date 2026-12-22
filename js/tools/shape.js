/**
 * Shape Tool — Magic Art Studio
 *
 * Draw geometric shapes (circle, square, triangle, star, heart) by
 * click-dragging on the canvas.  Supports filled and stroked modes,
 * rubber-band preview while dragging, and shift-key 1:1 aspect-ratio
 * constraining.
 */
window.Tools = window.Tools || {};

window.Tools.Shape = (() => {
  'use strict';

  // ── Internal state ────────────────────────────────────────────────
  let startX = 0;
  let startY = 0;
  let snapshot = null;   // ImageData captured on pointerDown
  let drawing = false;
  let prevRect = null;   // Logical-px bbox of the last drawn preview

  // ── Configurable properties ───────────────────────────────────────
  let currentShape = 'circle';  // circle | square | triangle | star | heart
  let filled = true;

  // ── Helper: compute the bounding rect, optionally constrained ────
  function getBounds(x, y, state) {
    let w = x - startX;
    let h = y - startY;

    if (state.shiftKey) {
      const side = Math.max(Math.abs(w), Math.abs(h));
      w = side * Math.sign(w || 1);
      h = side * Math.sign(h || 1);
    }

    return { w, h };
  }

  // ── Shape renderers ──────────────────────────────────────────────

  /** Circle (or ellipse when not constrained). */
  function drawCircle(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const cx = startX + w / 2;
    const cy = startY + h / 2;
    const rx = Math.abs(w / 2);
    const ry = Math.abs(h / 2);

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    applyStyle(ctx, state);
  }

  /** Square / rectangle. */
  function drawSquare(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);

    ctx.beginPath();
    ctx.rect(startX, startY, w, h);
    applyStyle(ctx, state);
  }

  /** Equilateral-ish triangle that fits the drag rectangle. */
  function drawTriangle(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);

    ctx.beginPath();
    // Top-center
    ctx.moveTo(startX + w / 2, startY);
    // Bottom-right
    ctx.lineTo(startX + w, startY + h);
    // Bottom-left
    ctx.lineTo(startX, startY + h);
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** 5-pointed star using alternating outer/inner radii. */
  function drawStar(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const cx = startX + w / 2;
    const cy = startY + h / 2;
    const outerR = Math.min(Math.abs(w), Math.abs(h)) / 2;
    const innerR = outerR * 0.4;
    const points = 5;
    const step = Math.PI / points;
    const rotation = -Math.PI / 2; // point up

    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = rotation + i * step;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Heart shape built from bezier curves. */
  function drawHeart(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const cx = startX + w / 2;
    const top = startY;
    const bottom = startY + h;
    const left = startX;
    const right = startX + w;

    ctx.beginPath();
    // Start at bottom tip
    ctx.moveTo(cx, bottom);

    // Left half
    ctx.bezierCurveTo(
      left,          top + h * 0.65,   // cp1
      left - w * 0.1, top + h * 0.05,  // cp2
      cx,            top + h * 0.3     // end (top-center dip)
    );

    // Right half (mirror)
    ctx.bezierCurveTo(
      right + w * 0.1, top + h * 0.05, // cp1
      right,           top + h * 0.65, // cp2
      cx,              bottom           // end (bottom tip)
    );
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Regular polygon with n sides fitting the drag rect. */
  function drawPolygon(ctx, state, x, y, sides, rotation) {
    const { w, h } = getBounds(x, y, state);
    const cx = startX + w / 2;
    const cy = startY + h / 2;
    const rx = Math.abs(w / 2);
    const ry = Math.abs(h / 2);

    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotation + (Math.PI * 2 * i) / sides;
      const px = cx + Math.cos(angle) * rx;
      const py = cy + Math.sin(angle) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Right-pointing arrow fitting the drag rect. */
  function drawArrow(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const x0 = startX, y0 = startY;
    // Arrow points in the drag direction (left/right)
    const dir = Math.sign(w || 1);
    const aw = Math.abs(w), ah = Math.abs(h);
    const shaftH = ah * 0.4;
    const headW = aw * 0.4;
    const midY = y0 + h / 2;

    ctx.beginPath();
    ctx.moveTo(x0, midY - shaftH / 2 * Math.sign(h || 1));
    ctx.lineTo(x0 + dir * (aw - headW), midY - shaftH / 2 * Math.sign(h || 1));
    ctx.lineTo(x0 + dir * (aw - headW), y0);
    ctx.lineTo(x0 + dir * aw, midY);
    ctx.lineTo(x0 + dir * (aw - headW), y0 + h);
    ctx.lineTo(x0 + dir * (aw - headW), midY + shaftH / 2 * Math.sign(h || 1));
    ctx.lineTo(x0, midY + shaftH / 2 * Math.sign(h || 1));
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Lightning bolt fitting the drag rect. */
  function drawLightning(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const x0 = startX, y0 = startY;

    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.6, y0);
    ctx.lineTo(x0 + w * 0.15, y0 + h * 0.55);
    ctx.lineTo(x0 + w * 0.45, y0 + h * 0.55);
    ctx.lineTo(x0 + w * 0.35, y0 + h);
    ctx.lineTo(x0 + w * 0.85, y0 + h * 0.4);
    ctx.lineTo(x0 + w * 0.5, y0 + h * 0.4);
    ctx.lineTo(x0 + w * 0.9, y0);
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Crescent moon fitting the drag rect. */
  function drawCrescent(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const cx = startX + w / 2;
    const cy = startY + h / 2;
    const r = Math.min(Math.abs(w), Math.abs(h)) / 2;

    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.5, Math.PI * 1.5, false);
    // Inner arc carved by an offset circle creates the crescent
    ctx.arc(cx - r * 0.45, cy, r * 0.78, Math.PI * 1.4, Math.PI * 0.6, true);
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Speech bubble fitting the drag rect. */
  function drawBubble(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const x0 = startX, y0 = startY;
    const bw = w, bh = h * 0.78;
    const r = Math.min(Math.abs(bw), Math.abs(bh)) * 0.25;

    ctx.beginPath();
    // roundRect is available in all modern browsers; fall back to rect
    if (ctx.roundRect) {
      ctx.roundRect(Math.min(x0, x0 + bw), Math.min(y0, y0 + bh), Math.abs(bw), Math.abs(bh), r);
    } else {
      ctx.rect(Math.min(x0, x0 + bw), Math.min(y0, y0 + bh), Math.abs(bw), Math.abs(bh));
    }
    // Tail
    ctx.moveTo(x0 + bw * 0.25, y0 + bh);
    ctx.lineTo(x0 + bw * 0.25, y0 + h);
    ctx.lineTo(x0 + bw * 0.45, y0 + bh);
    ctx.closePath();
    applyStyle(ctx, state);
  }

  /** Apply fill or stroke to the current path. */
  function applyStyle(ctx, state) {
    if (filled) {
      ctx.fillStyle = state.color;
      ctx.fill();
    } else {
      ctx.strokeStyle = state.color;
      ctx.lineWidth = state.size;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  /**
   * Compute a generously padded logical-px bounding box for the preview
   * about to be drawn at (x, y). Covers every shape renderer: the drag
   * rect, the heart's bezier control-point overshoot (~10% of the width),
   * stroke line width, any shadow blur, plus a few px of slack.
   */
  function computePreviewRect(ctx, state, x, y) {
    const { w, h } = getBounds(x, y, state);
    const endX = startX + w;
    const endY = startY + h;

    let x0 = Math.min(startX, endX);
    let x1 = Math.max(startX, endX);
    let y0 = Math.min(startY, endY);
    let y1 = Math.max(startY, endY);

    // Heart control points reach beyond the drag rect horizontally
    const overshoot = Math.abs(w) * 0.15;
    x0 -= overshoot;
    x1 += overshoot;

    // Line width (outline mode), shadow blur, and slack
    const pad = (filled ? 0 : state.size) + (ctx.shadowBlur || 0) + 4;

    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }

  /**
   * Restore only `rect` (logical px) from the snapshot using putImageData's
   * dirty-rect form — far cheaper than a full-canvas restore per pointermove.
   * The snapshot is in DEVICE px, so the rect is scaled by the actual
   * device/logical ratio of this canvas (correct even for the symmetry
   * stroke buffer), rounded outward, and clamped to the canvas bounds.
   */
  function restoreRect(ctx, rect) {
    if (!rect || !snapshot) return;

    const canvas = ctx.canvas;
    const dpr = (window.CanvasManager && window.CanvasManager.getWidth)
      ? canvas.width / window.CanvasManager.getWidth()
      : (window.devicePixelRatio || 1);

    const dx = Math.max(0, Math.floor(rect.x0 * dpr));
    const dy = Math.max(0, Math.floor(rect.y0 * dpr));
    const dx2 = Math.min(canvas.width, Math.ceil(rect.x1 * dpr));
    const dy2 = Math.min(canvas.height, Math.ceil(rect.y1 * dpr));

    const dw = dx2 - dx;
    const dh = dy2 - dy;
    if (dw <= 0 || dh <= 0) return;

    ctx.putImageData(snapshot, 0, 0, dx, dy, dw, dh);
  }

  /** Dispatch to the correct shape renderer. */
  function renderShape(ctx, state, x, y) {
    switch (currentShape) {
      case 'circle':    drawCircle(ctx, state, x, y);   break;
      case 'square':    drawSquare(ctx, state, x, y);   break;
      case 'triangle':  drawTriangle(ctx, state, x, y); break;
      case 'star':      drawStar(ctx, state, x, y);     break;
      case 'heart':     drawHeart(ctx, state, x, y);    break;
      case 'hexagon':   drawPolygon(ctx, state, x, y, 6, -Math.PI / 2); break;
      case 'diamond':   drawPolygon(ctx, state, x, y, 4, -Math.PI / 2); break;
      case 'arrow':     drawArrow(ctx, state, x, y);     break;
      case 'lightning': drawLightning(ctx, state, x, y); break;
      case 'crescent':  drawCrescent(ctx, state, x, y);  break;
      case 'bubble':    drawBubble(ctx, state, x, y);    break;
      default:          drawCircle(ctx, state, x, y);    break;
    }
  }

  /** End the drag and release the multi-MB snapshot. */
  function resetDrag() {
    drawing = false;
    snapshot = null;
    prevRect = null;
  }

  // ── Public API ────────────────────────────────────────────────────
  return {
    /** Change the active shape type. */
    setShape(shapeName) {
      const valid = [
        'circle', 'square', 'triangle', 'star', 'heart',
        'hexagon', 'diamond', 'arrow', 'lightning', 'crescent', 'bubble'
      ];
      if (valid.includes(shapeName)) currentShape = shapeName;
    },

    /** Toggle filled vs. stroked rendering. */
    setFilled(bool) {
      filled = !!bool;
    },

    get currentShape() { return currentShape; },
    get filled() { return filled; },

    getCursor() {
      return 'crosshair';
    },

    // ── Pointer handlers ──────────────────────────────────────────

    onPointerDown(ctx, x, y, state) {
      drawing = true;
      startX = x;
      startY = y;
      prevRect = null; // Nothing previewed yet
      // Snapshot the canvas so we can rubber-band
      snapshot = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    },

    onPointerMove(ctx, x, y, state) {
      if (!drawing || !snapshot) return;
      // Erase only the previous preview (dirty-rect restore), then draw
      // the new preview on top. First move restores nothing.
      if (prevRect) restoreRect(ctx, prevRect);
      prevRect = computePreviewRect(ctx, state, x, y);
      renderShape(ctx, state, x, y);
    },

    onPointerUp(ctx, x, y, state) {
      if (!drawing) return;
      // Full restore + final render — runs once, guarantees a clean base
      if (snapshot) ctx.putImageData(snapshot, 0, 0);
      renderShape(ctx, state, x, y);
      resetDrag();
    },

    /** Draws nothing: the app restores the layer's pixels itself. */
    onPointerCancel() {
      resetDrag();
    },

    onDeactivate() {
      resetDrag();
    },
  };
})();

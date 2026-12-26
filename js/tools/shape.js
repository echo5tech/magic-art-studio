/**
 * Shape Tool — Rainbow Attic
 *
 * Draw geometric shapes (circle, square, triangle, star, heart) by
 * click-dragging on the canvas.  Supports filled and stroked modes,
 * rubber-band preview while dragging, and shift-key 1:1 aspect-ratio
 * constraining.
 *
 * A finished shape is ordinary ink on the layer, but until something else
 * changes the picture it can still be moved, resized, rotated (studio mode)
 * or removed with on-canvas handles.
 */
window.Tools = window.Tools || {};

window.Tools.Shape = (() => {
  'use strict';

  const MIN_SIZE = 8;     // logical px: resizing never makes a shape smaller
  const WOBBLE = 6;       // screen px a finger may slip before a tap is a drag
  const GRAB_REACH = 22;  // screen px around the centre that always grab
  const BOX_PAD = 6;      // screen px between a shape and its dashed box

  // ── Internal state ────────────────────────────────────────────────
  let startX = 0;
  let startY = 0;
  let snapshot = null;   // ImageData without the shape being dragged
  let drawing = false;
  let prevRect = null;   // Logical-px bbox of the last drawn preview

  // The just-drawn shape while it is still adjustable: { type, filled, color,
  // size, opacity, cx, cy, w, h, rotation, layerId, baseRevision,
  // committedRevision }. w and h are signed: arrows and triangles depend on it.
  let pendingShape = null;
  // The drag adjusting it: { ctx, action, from, original, moved }
  let adjusting = null;

  // ── Configurable properties ───────────────────────────────────────
  let currentShape = 'circle';  // any key of TRACE
  let filled = true;

  const manager = () => window.CanvasManager;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  // ── Shape renderers ──────────────────────────────────────────────

  /** Regular polygon with n sides fitting the box, first corner on top. */
  function tracePolygon(ctx, { cx, cy, w, h }, sides) {
    const rx = Math.abs(w / 2);
    const ry = Math.abs(h / 2);

    for (let i = 0; i < sides; i++) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * i) / sides;
      const px = cx + Math.cos(angle) * rx;
      const py = cy + Math.sin(angle) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /**
   * One path per shape type. Each gets the unrotated box: centre (cx, cy),
   * the corner the drag started from (x0, y0), and signed w and h from there.
   */
  const TRACE = {
    /** Circle (or ellipse when not constrained). */
    circle(ctx, { cx, cy, w, h }) {
      ctx.ellipse(cx, cy, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
    },

    /** Square / rectangle. */
    square(ctx, { x0, y0, w, h }) {
      ctx.rect(x0, y0, w, h);
    },

    /** Equilateral-ish triangle that fits the box. */
    triangle(ctx, { x0, y0, w, h }) {
      // Top-center
      ctx.moveTo(x0 + w / 2, y0);
      // Bottom-right
      ctx.lineTo(x0 + w, y0 + h);
      // Bottom-left
      ctx.lineTo(x0, y0 + h);
      ctx.closePath();
    },

    /** 5-pointed star using alternating outer/inner radii. */
    star(ctx, { cx, cy, w, h }) {
      const outerR = Math.min(Math.abs(w), Math.abs(h)) / 2;
      const innerR = outerR * 0.4;
      const points = 5;
      const step = Math.PI / points;

      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = -Math.PI / 2 + i * step; // point up
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    },

    /** Heart shape built from bezier curves. */
    heart(ctx, { cx, x0, y0, w, h }) {
      const right = x0 + w;
      const bottom = y0 + h;

      // Start at bottom tip
      ctx.moveTo(cx, bottom);

      // Left half
      ctx.bezierCurveTo(
        x0,           y0 + h * 0.65,  // cp1
        x0 - w * 0.1, y0 + h * 0.05,  // cp2
        cx,           y0 + h * 0.3    // end (top-center dip)
      );

      // Right half (mirror)
      ctx.bezierCurveTo(
        right + w * 0.1, y0 + h * 0.05, // cp1
        right,           y0 + h * 0.65, // cp2
        cx,              bottom         // end (bottom tip)
      );
      ctx.closePath();
    },

    hexagon(ctx, box) { tracePolygon(ctx, box, 6); },
    diamond(ctx, box) { tracePolygon(ctx, box, 4); },

    /** Arrow pointing in the drag direction (left/right). */
    arrow(ctx, { x0, y0, w, h }) {
      const dir = Math.sign(w || 1);
      const aw = Math.abs(w), ah = Math.abs(h);
      const shaftH = ah * 0.4;
      const headW = aw * 0.4;
      const midY = y0 + h / 2;

      ctx.moveTo(x0, midY - shaftH / 2 * Math.sign(h || 1));
      ctx.lineTo(x0 + dir * (aw - headW), midY - shaftH / 2 * Math.sign(h || 1));
      ctx.lineTo(x0 + dir * (aw - headW), y0);
      ctx.lineTo(x0 + dir * aw, midY);
      ctx.lineTo(x0 + dir * (aw - headW), y0 + h);
      ctx.lineTo(x0 + dir * (aw - headW), midY + shaftH / 2 * Math.sign(h || 1));
      ctx.lineTo(x0, midY + shaftH / 2 * Math.sign(h || 1));
      ctx.closePath();
    },

    /** Lightning bolt fitting the box. */
    lightning(ctx, { x0, y0, w, h }) {
      ctx.moveTo(x0 + w * 0.6, y0);
      ctx.lineTo(x0 + w * 0.15, y0 + h * 0.55);
      ctx.lineTo(x0 + w * 0.45, y0 + h * 0.55);
      ctx.lineTo(x0 + w * 0.35, y0 + h);
      ctx.lineTo(x0 + w * 0.85, y0 + h * 0.4);
      ctx.lineTo(x0 + w * 0.5, y0 + h * 0.4);
      ctx.lineTo(x0 + w * 0.9, y0);
      ctx.closePath();
    },

    /** Crescent moon fitting the box. */
    crescent(ctx, { cx, cy, w, h }) {
      const r = Math.min(Math.abs(w), Math.abs(h)) / 2;

      ctx.arc(cx, cy, r, Math.PI * 0.5, Math.PI * 1.5, false);
      // Inner arc carved by an offset circle creates the crescent
      ctx.arc(cx - r * 0.45, cy, r * 0.78, Math.PI * 1.4, Math.PI * 0.6, true);
      ctx.closePath();
    },

    /** Speech bubble fitting the box. */
    bubble(ctx, { x0, y0, w, h }) {
      const bw = w, bh = h * 0.78;
      const r = Math.min(Math.abs(bw), Math.abs(bh)) * 0.25;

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
    }
  };

  /** Draw a shape in its own recorded style, never the current settings. */
  function renderShape(ctx, shape) {
    const { type, cx, cy, w, h, rotation } = shape;
    ctx.save();
    ctx.globalAlpha = shape.opacity;
    // Unrotated shapes skip the transform, which could shift their edges
    if (rotation) {
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.translate(-cx, -cy);
    }
    ctx.beginPath();
    TRACE[type](ctx, { cx, cy, x0: cx - w / 2, y0: cy - h / 2, w, h });
    if (shape.filled) {
      ctx.fillStyle = shape.color;
      ctx.fill();
    } else {
      ctx.strokeStyle = shape.color;
      ctx.lineWidth = shape.size;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The shape a new drag from the start point to (x, y) makes. */
  function shapeFromDrag(ctx, x, y, state) {
    let w = x - startX;
    let h = y - startY;

    if (state.shiftKey) {
      const side = Math.max(Math.abs(w), Math.abs(h));
      w = side * Math.sign(w || 1);
      h = side * Math.sign(h || 1);
    }

    return {
      type: currentShape, filled, color: state.color, size: state.size,
      opacity: ctx.globalAlpha,   // the app sets it for every pointer event
      cx: startX + w / 2, cy: startY + h / 2, w, h, rotation: 0
    };
  }

  // ── Previews ─────────────────────────────────────────────────────

  function capture(ctx) {
    return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /**
   * Compute a generously padded logical-px bounding box for a shape's
   * preview. Covers every shape renderer at any rotation: the drag rect, the
   * heart's bezier control-point overshoot (~10% of the width), stroke line
   * width, any shadow blur, plus a few px of slack.
   */
  function computePreviewRect(ctx, shape) {
    // Heart and crescent reach beyond the drag rect horizontally
    const halfW = Math.abs(shape.w) * 0.65;
    const halfH = Math.abs(shape.h) / 2;
    const cos = Math.abs(Math.cos(shape.rotation));
    const sin = Math.abs(Math.sin(shape.rotation));

    // Line width (outline mode), shadow blur, and slack
    const pad = (shape.filled ? 0 : shape.size) + (ctx.shadowBlur || 0) + 4;
    const reachX = halfW * cos + halfH * sin + pad;
    const reachY = halfW * sin + halfH * cos + pad;

    return {
      x0: shape.cx - reachX, y0: shape.cy - reachY,
      x1: shape.cx + reachX, y1: shape.cy + reachY
    };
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

  /** Swap the previous preview for this one; the first restores nothing. */
  function previewShape(ctx, shape) {
    restoreRect(ctx, prevRect);
    prevRect = computePreviewRect(ctx, shape);
    renderShape(ctx, shape);
  }

  /** End the drag and release the multi-MB snapshots. */
  function resetDrag() {
    drawing = false;
    snapshot = null;
    prevRect = null;
    adjusting = null;
  }

  // ── The adjustable shape ─────────────────────────────────────────

  /**
   * Keep a shape adjustable. It is not an undo step yet: the app calls
   * saveState() right after this pointer event, which bumps the revision by
   * one, or not at all when the shape changed no pixels (white on white).
   */
  function holdShape(shape) {
    const cm = manager();
    pendingShape = {
      ...shape,
      layerId: cm.getActiveLayerId(),
      baseRevision: cm.getRevision(),
      committedRevision: null
    };
    cm.setToolOverlay(drawOverlay);
    // Nothing composites after a shape that changed nothing, so look again
    queueMicrotask(() => { if (!isAdjustable()) forgetShape(); });
  }

  /** Leave the shape as plain ink and take its handles away. */
  function forgetShape() {
    if (!pendingShape) return;
    pendingShape = null;
    manager().setToolOverlay(null);
  }

  /** Forget the shape once anything but its own undo step changed the picture. */
  function checkShape() {
    if (!pendingShape || adjusting) return;   // its own drag bumps the revision
    const cm = manager();
    const revision = cm.getRevision();
    if (pendingShape.committedRevision === null && revision === pendingShape.baseRevision + 1) {
      pendingShape.committedRevision = revision;
    }
    const expected = pendingShape.committedRevision ?? pendingShape.baseRevision;
    if (revision !== expected || cm.getActiveLayerId() !== pendingShape.layerId || cm.symmetryEnabled()) {
      forgetShape();
    }
  }

  /** True once the shape is the top undo step. Before that, reopening the top
      step would take back something older instead. */
  function isAdjustable() {
    checkShape();
    return !!pendingShape && (!!adjusting || pendingShape.committedRevision !== null);
  }

  function handlePositions() {
    const { cx, cy, w, h, rotation } = pendingShape;
    const kinds = ['remove', 'resize'];
    if (document.body.classList.contains('mode-studio')) kinds.push('rotate');
    return manager().layoutHandles(cx, cy, Math.abs(w), Math.abs(h), rotation, kinds);
  }

  /** Dashed box and handles, painted on the display only. */
  function drawOverlay(ctx) {
    checkShape();
    if (!pendingShape) return;
    const { cx, cy, w, h, rotation } = pendingShape;
    const px = 1 / manager().getViewScale();   // one screen px, whatever the zoom
    const halfW = Math.abs(w) / 2 + BOX_PAD * px;
    const halfH = Math.abs(h) / 2 + BOX_PAD * px;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = '#6A85BA';
    ctx.setLineDash([8 * px, 6 * px]);
    ctx.strokeRect(-halfW, -halfH, halfW * 2, halfH * 2);
    ctx.restore();
    manager().drawHandles(ctx, handlePositions(), cx, cy);
  }

  /** What pressing at (x, y) does to the shape: a handle, 'move', or null. */
  function actionAt(x, y) {
    const handle = manager().hitHandle(handlePositions(), x, y);
    if (handle) return handle;
    const { cx, cy, w, h, rotation } = pendingShape;
    const px = 1 / manager().getViewScale();
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const dx = x - cx, dy = y - cy;
    // Turned into the shape's own frame; tiny shapes stay big enough to grab
    const inside = (offset, size) =>
      Math.abs(offset) <= Math.max(Math.abs(size) / 2 + BOX_PAD * px, GRAB_REACH * px);
    return inside(dx * cos + dy * sin, w) && inside(dy * cos - dx * sin, h) ? 'move' : null;
  }

  /** Take the shape's undo step back so this drag can redo it. False when it
      is no longer the top step. */
  function beginAdjust(ctx, action, x, y) {
    const original = action === 'remove' ? null : capture(ctx);
    adjusting = { ctx, action, from: pendingShape, original, moved: false };
    if (!manager().reopenTopHistoryStep(pendingShape.layerId)) {
      adjusting = null;
      return false;
    }
    if (action === 'remove') {
      adjusting = null;
      forgetShape();
      return true;
    }
    drawing = true;
    startX = x;
    startY = y;
    prevRect = null;
    snapshot = capture(ctx);
    ctx.putImageData(original, 0, 0);   // still in place until it really moves
    return true;
  }

  /** Where the drag puts the shape when the pointer is at (x, y). */
  function adjustedShape(x, y) {
    const { action, from } = adjusting;
    const { cx, cy, w, h } = from;
    if (action === 'move') {
      return {
        ...from,
        cx: clamp(cx + x - startX, 0, manager().getWidth()),
        cy: clamp(cy + y - startY, 0, manager().getHeight())
      };
    }
    if (action === 'rotate') {
      const turn = Math.atan2(y - cy, x - cx) - Math.atan2(startY - cy, startX - cx);
      return { ...from, rotation: from.rotation + turn };
    }
    const largest = Math.max(Math.abs(w), Math.abs(h));
    const reach = Math.hypot(startX - cx, startY - cy);
    if (!largest || !reach) return from;   // no size or distance to scale by
    const scale = Math.max(Math.hypot(x - cx, y - cy) / reach, Math.min(largest, MIN_SIZE) / largest);
    return { ...from, w: w * scale, h: h * scale };
  }

  /** Follow the pointer. False while it has only wobbled. */
  function moveAdjust(ctx, x, y) {
    if (!adjusting.moved) {
      if (Math.hypot(x - startX, y - startY) * manager().getViewScale() < WOBBLE) return false;
      adjusting.moved = true;
      ctx.putImageData(snapshot, 0, 0);   // lift the original off the paper
    }
    pendingShape = adjustedShape(x, y);
    return true;
  }

  /** Put the shape and its undo step back as they were before the drag. */
  function cancelAdjust() {
    const { ctx, from, original } = adjusting;
    resetDrag();
    ctx.putImageData(original, 0, 0);
    holdShape(from);
    // The app restores the layer from its baseline next, which has no shape
    // in it since the step was reopened. This puts it back there too.
    manager().saveState();
  }

  function cancelDrag() {
    if (adjusting) cancelAdjust();
    else resetDrag();
  }

  // ── Public API ────────────────────────────────────────────────────
  return {
    /** Change the active shape type. */
    setShape(shapeName) {
      if (Object.keys(TRACE).includes(shapeName)) currentShape = shapeName;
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

    /** Is the last drawn shape still adjustable? */
    hasPendingShape() {
      return isAdjustable();
    },

    /** Its unrotated bounds, centre and handles in logical px, or null. */
    getPendingHandles() {
      if (!isAdjustable()) return null;
      const { cx, cy, w, h } = pendingShape;
      const halfW = Math.abs(w) / 2, halfH = Math.abs(h) / 2;
      return {
        box: { left: cx - halfW, top: cy - halfH, right: cx + halfW, bottom: cy + halfH },
        center: { x: cx, y: cy },
        ...handlePositions()
      };
    },

    /** Everything on the paper moved by (dx, dy) logical px, this shape too. */
    /** isStepGone: the latest undo step went with the paper it was on. The handles
        must go too, or they would take back an older step. */
    movePaper(dx, dy, isStepGone, previousRevision) {
      if (isStepGone) forgetShape();
      if (!pendingShape) return;
      // An explicit resize gets saved, but the same shape is still on top.
      if (previousRevision !== undefined) {
        const committed = pendingShape.committedRevision ?? pendingShape.baseRevision + 1;
        if (committed !== previousRevision) return forgetShape();
        pendingShape.committedRevision = manager().getRevision();
      }
      pendingShape.cx += dx;
      pendingShape.cy += dy;
    },

    // ── Pointer handlers ──────────────────────────────────────────

    onPointerDown(ctx, x, y, state) {
      const action = isAdjustable() ? actionAt(x, y) : null;
      if (action && beginAdjust(ctx, action, x, y)) return;
      forgetShape();   // pressing anywhere else leaves it as it is

      drawing = true;
      startX = x;
      startY = y;
      prevRect = null; // Nothing previewed yet
      // Snapshot the canvas so we can rubber-band
      snapshot = capture(ctx);
    },

    onPointerMove(ctx, x, y, state) {
      if (!drawing || !snapshot) return;
      if (!adjusting) previewShape(ctx, shapeFromDrag(ctx, x, y, state));
      else if (moveAdjust(ctx, x, y)) previewShape(ctx, pendingShape);
    },

    onPointerUp(ctx, x, y, state) {
      if (!drawing) return;
      let shape;
      if (!adjusting) shape = shapeFromDrag(ctx, x, y, state);
      else if (moveAdjust(ctx, x, y)) shape = pendingShape;
      else shape = adjusting.from;

      if (adjusting && !adjusting.moved) {
        // Only a tap: the exact pixels it had, not a redraw of them
        ctx.putImageData(adjusting.original, 0, 0);
      } else {
        // Full restore + final render — runs once, guarantees a clean base
        ctx.putImageData(snapshot, 0, 0);
        renderShape(ctx, shape);
      }
      resetDrag();
      // Mirrored drawing has no single shape to put handles on
      if (!manager().symmetryEnabled()) holdShape(shape);
    },

    /** A new shape draws nothing: the app restores the layer's pixels itself. */
    onPointerCancel() {
      cancelDrag();
    },

    onDeactivate() {
      cancelDrag();
      forgetShape();
    },
  };
})();

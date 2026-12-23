/**
 * Zoom — Zoom & Pan controls for the canvas
 * Supports pinch-to-zoom, scroll wheel, and button controls, and reports
 * two- and three-finger taps.
 */
window.Zoom = (function () {
  'use strict';

  let currentZoom = 1;
  let panX = 0;
  let panY = 0;
  // View-fit factor set by CanvasManager when the canvas is larger or smaller
  // than the available space (e.g. after rotating or unfolding a phone); it may
  // exceed 1. The rendered scale is baseScale * currentZoom; currentZoom stays
  // the user-facing "100%".
  let baseScale = 1;
  let enabled = true;
  let pinchStartCb = null;
  let canvasContainer = null;
  let canvasArea = null;
  let zoomLevelEl = null;

  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 5;
  const ZOOM_STEP = 0.25;

  // Pinch-to-zoom / two-finger-pan state. The gesture is anchored at the
  // finger midpoint: zoom happens around the fingers, and moving both
  // fingers pans. centerX/Y is the transform-origin (the container box
  // centre) in viewport coords, measured from the UNtransformed .canvas-area.
  let initialPinchDistance = 0;
  let initialPinchZoom = 1;
  let isPinching = false;
  let lastMidX = 0;
  let lastMidY = 0;
  let lastZoom = 1;
  let lastTransform = '';
  let zoomAnimTimer = null;
  let centerX = 0;
  let centerY = 0;

  // Two-/three-finger tap. Tracked whether or not zoom is enabled, so it works
  // in both modes. `tap` is the gesture in progress, null between gestures.
  const TAP_MAX_MS = 280;    // down to the last finger up
  const TAP_JOIN_MS = 120;   // a finger landing later than this is no tap
  const TAP_SLOP = 14;       // screen px a finger may wobble
  let multiTapCb = null;
  let tapMissedCb = null;
  let tap = null;
  let tapTimer = null;

  /**
   * Initialize zoom controls.
   */
  function init(container, area) {
    canvasContainer = container;
    canvasArea = area;
    zoomLevelEl = document.getElementById('zoomLevel');

    // Button controls
    document.getElementById('zoomIn')?.addEventListener('click', zoomIn);
    document.getElementById('zoomOut')?.addEventListener('click', zoomOut);
    document.getElementById('zoomReset')?.addEventListener('click', resetZoom);

    // Mouse wheel zoom
    canvasArea.addEventListener('wheel', handleWheel, { passive: false });

    // Touch events for pinch-to-zoom
    canvasArea.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvasArea.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvasArea.addEventListener('touchend', handleTouchEnd);
    canvasArea.addEventListener('touchcancel', handleTouchEnd);

    // CanvasManager.init runs before Zoom.init and may already have set a
    // base fit scale (e.g. landscape phones) — render it now
    applyTransform();
    updateDisplay();
  }

  /**
   * Zoom in by one step.
   */
  function zoomIn() {
    setZoom(currentZoom + ZOOM_STEP, true);
  }

  /**
   * Zoom out by one step.
   */
  function zoomOut() {
    setZoom(currentZoom - ZOOM_STEP, true);
  }

  /**
   * Reset zoom to 100%.
   */
  function resetZoom() {
    panX = 0;
    panY = 0;
    setZoom(1, true);
  }

  /** Stop easing: drop the class together with its listeners. */
  function endZoomAnimation() {
    if (zoomAnimTimer !== null) {
      clearTimeout(zoomAnimTimer);
      zoomAnimTimer = null;
    }
    if (!canvasContainer) return;
    canvasContainer.removeEventListener('transitionend', handleZoomTransition);
    canvasContainer.removeEventListener('transitioncancel', handleZoomTransition);
    canvasContainer.classList.remove('zoom-animated');
  }

  function handleZoomTransition(e) {
    // These events bubble — ignore children and other properties
    if (e.target !== canvasContainer || e.propertyName !== 'transform') return;
    // Zooming again mid-flight queues a transitioncancel for the replaced
    // transition; it arrives once the new one is already running
    if (e.type === 'transitioncancel' && canvasContainer.getAnimations?.().some(
      (a) => a.transitionProperty === 'transform' && a.playState === 'running')) return;
    endZoomAnimation();
  }

  /**
   * Set zoom level.
   * @param {boolean} animated - ease the transform (button/reset zoom only;
   *   pinch and wheel stay direct-manipulation)
   */
  function setZoom(level, animated) {
    currentZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, level));
    const nextTransform = `translate(${panX}px, ${panY}px) scale(${baseScale * currentZoom})`;

    // Compare against the raw string we wrote rather than style.transform:
    // WebKit normalizes translate(0px, 0px) to translate(0px), which would
    // trigger .zoom-animated with no real transition and leave it stuck.
    if (animated && canvasContainer && lastTransform !== nextTransform &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      canvasContainer.classList.add('zoom-animated');
      // Same function reference every time, so re-adding is a no-op
      canvasContainer.addEventListener('transitionend', handleZoomTransition);
      canvasContainer.addEventListener('transitioncancel', handleZoomTransition);
      if (zoomAnimTimer !== null) clearTimeout(zoomAnimTimer);
      zoomAnimTimer = setTimeout(endZoomAnimation, 450);
    } else {
      endZoomAnimation();
    }
    applyTransform();
    updateDisplay();
  }

  /**
   * Get current zoom level.
   */
  function getZoom() {
    return currentZoom;
  }

  /**
   * Set the view-fit factor (CanvasManager owns this). Direct, unanimated.
   * It may exceed 1.
   */
  function setBaseScale(scale) {
    const next = scale > 0 ? scale : 1;
    // Pan is in screen px: scale it too, so the same bit of art stays centred
    panX *= next / baseScale;
    panY *= next / baseScale;
    baseScale = next;
    endZoomAnimation();
    applyTransform();
    if (isPinching) measureCentre();
  }

  /**
   * Enable/disable pinch-zoom & pan (kids mode disables them so a stray
   * pinch can't strand the canvas zoomed/panned with no visible recovery).
   */
  function setEnabled(on) {
    enabled = !!on;
    if (!enabled) {
      isPinching = false;
      resetZoom();
    }
  }

  /** Drop the gesture in progress: these fingers are a hand resting by a pen. */
  function cancelPinch() {
    isPinching = false;
    missTap();
  }

  /** The fingers now down are no tap, whatever they do next. */
  function missTap() {
    clearTimeout(tapTimer);
    if (tap) tap.cancelled = true;
    tapMissedCb?.();
  }

  /** True while the fingers now down could still turn out to be a tap. */
  function isMultiFingerTapPending() {
    return !!tap && tap.fingers > 1 && !tap.moved && !tap.cancelled &&
      performance.now() - tap.start < TAP_MAX_MS;
  }

  /** True while a finger landing now would still belong to the same tap. */
  function canJoinTap() {
    return !!tap && !tap.moved && !tap.cancelled && performance.now() - tap.start <= TAP_JOIN_MS;
  }

  /** Register a callback fired when a two-finger gesture begins. It returns
      false to say these are not gesture fingers. */
  function onPinchStart(cb) {
    pinchStartCb = cb;
  }

  /** Register cb(fingerCount) for a quick tap with 2 or 3 fingers. */
  function onMultiFingerTap(cb) {
    multiTapCb = cb;
  }

  /** Register cb() for fingers that turned out to be no tap. It can run more
      than once for the same fingers. */
  function onTapMissed(cb) {
    tapMissedCb = cb;
  }

  /**
   * Apply the current transform to the canvas container.
   */
  function applyTransform() {
    if (!canvasContainer) return;
    lastTransform = `translate(${panX}px, ${panY}px) scale(${baseScale * currentZoom})`;
    canvasContainer.style.transform = lastTransform;
  }

  /**
   * Update the zoom level display and clamp-state of the buttons.
   */
  function updateDisplay() {
    if (zoomLevelEl) {
      zoomLevelEl.textContent = Math.round(currentZoom * 100) + '%';
    }
    const inBtn = document.getElementById('zoomIn');
    const outBtn = document.getElementById('zoomOut');
    if (inBtn) inBtn.disabled = currentZoom >= MAX_ZOOM;
    if (outBtn) outBtn.disabled = currentZoom <= MIN_ZOOM;
  }

  /**
   * Handle mouse wheel zoom.
   */
  function handleWheel(e) {
    // Only zoom if ctrl/meta is held, otherwise let normal scroll happen
    if (!e.ctrlKey && !e.metaKey) return;

    // Swallow the gesture even when zoom is disabled (kids mode), so a
    // trackpad pinch doesn't fall through to the browser's page zoom
    e.preventDefault();
    if (!enabled) return;
    const delta = -e.deltaY * 0.002;
    setZoom(currentZoom + delta);
  }

  /** Touches that began inside the canvas area (Touch.target is where the
      touch STARTED) — excludes fingers/palms resting on other chrome. */
  function canvasTouches(e) {
    return Array.from(e.touches || []).filter((t) => canvasArea.contains(t.target));
  }

  /** Where each finger is now, to measure its wobble from. */
  function originsOf(touches) {
    return touches.map((t) => ({ id: t.identifier, x: t.clientX, y: t.clientY }));
  }

  function trackTapStart(e, touches) {
    const count = touches.length;
    if (!count) return;
    const now = performance.now();
    // A touchend is lost if the touched element leaves the DOM, so don't rely
    // on one to clear the last gesture: nothing but new fingers starts afresh
    const changed = e.changedTouches ? Array.from(e.changedTouches) : null;
    const allNew = !!changed && touches.every((t) => changed.some((c) => c.identifier === t.identifier));
    if (!tap || count === 1 || allNew) {
      missTap();
      tapTimer = setTimeout(missTap, TAP_MAX_MS);
      tap = { start: now, fingers: count, moved: false, cancelled: false, origins: originsOf(touches) };
    } else if (now - tap.start > TAP_JOIN_MS) {
      missTap();   // e.g. a resting finger, then another
    } else {
      // Rolled across the paper, the first finger may lift before the last lands
      const landed = touches.filter((t) => !tap.origins.some((o) => o.id === t.identifier)).length;
      tap.fingers = Math.max(tap.fingers + landed, count);
      tap.origins = originsOf(touches);
    }
  }

  function trackTapMove(touches) {
    if (!tap || tap.moved) return;
    tap.moved = touches.some((t, i) => {
      // Lifting one finger reindexes the list, so match by ID where there is one
      const origin = t.identifier !== undefined
        ? tap.origins.find((o) => o.id === t.identifier) : tap.origins[i];
      return !origin || Math.hypot(t.clientX - origin.x, t.clientY - origin.y) >= TAP_SLOP;
    });
    if (tap.moved) missTap();
  }

  function trackTapEnd(e, touches) {
    if (!tap) return;
    if (e.type === 'touchcancel') missTap();
    // The next finger to land may be given the same ID
    tap.origins = tap.origins.filter((o) => touches.some((t) => t.identifier === o.id));
    if (touches.length) return;
    const { start, fingers, moved, cancelled } = tap;
    tap = null;
    if (e.type === 'touchend' && !moved && !cancelled && (fingers === 2 || fingers === 3) &&
        performance.now() - start < TAP_MAX_MS) {
      clearTimeout(tapTimer);
      multiTapCb?.(fingers);
    } else {
      missTap();
    }
  }

  /** (Re)baseline the gesture from the two current touches. */
  function beginPinch(touch1, touch2) {
    initialPinchDistance = getDistance(touch1, touch2);
    initialPinchZoom = currentZoom;
    lastZoom = currentZoom;
    lastMidX = (touch1.clientX + touch2.clientX) / 2;
    lastMidY = (touch1.clientY + touch2.clientY) / 2;
    measureCentre();
    isPinching = true;
  }

  function measureCentre() {
    // Transform-origin (50% 50%) of the container box, in viewport coords.
    // .canvas-area is never transformed and shares the container's box.
    const areaRect = canvasArea.getBoundingClientRect();
    centerX = areaRect.left + areaRect.width / 2;
    centerY = areaRect.top + areaRect.height / 2;
  }

  /**
   * Handle touch start for pinch-to-zoom.
   */
  function handleTouchStart(e) {
    // Count only fingers on the canvas — a palm resting on the toolbar must
    // not read as a two-finger pinch (which would cancel the stroke).
    const touches = canvasTouches(e);
    trackTapStart(e, touches);
    if (touches.length >= 3) {
      // The third finger's pointerdown began a new stroke: abort that too
      e.preventDefault();
      if (pinchStartCb && pinchStartCb() === false) cancelPinch();
    } else if (touches.length === 2) {
      e.preventDefault();
      // A stroke may be in progress with the first finger — let the app
      // end it before the canvas starts moving under the ink.
      if (pinchStartCb && pinchStartCb() === false) { cancelPinch(); return; }
      if (!enabled) return;
      // Pinch is direct manipulation — never animated
      endZoomAnimation();
      beginPinch(touches[0], touches[1]);
    }
  }

  /**
   * Handle touch move for pinch-to-zoom & pan, anchored at the fingers:
   * the canvas point under the finger midpoint stays under it while
   * zooming, and moving both fingers pans.
   */
  function handleTouchMove(e) {
    const touches = canvasTouches(e);
    trackTapMove(touches);
    if (touches.length === 2 && isPinching && enabled) {
      e.preventDefault();
      // Both fingers on one point: no ratio to scale by (NaN/Infinity)
      if (!(initialPinchDistance > 0)) return;

      const touch1 = touches[0];
      const touch2 = touches[1];

      const currentDistance = getDistance(touch1, touch2);
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM,
        initialPinchZoom * (currentDistance / initialPinchDistance)));

      const midX = (touch1.clientX + touch2.clientX) / 2;
      const midY = (touch1.clientY + touch2.clientY) / 2;

      // Keep the canvas point that was under the previous midpoint under the
      // new midpoint: pan' = mid - C - (lastMid - C - pan) * (zoom'/zoom)
      const ratio = nextZoom / lastZoom;
      panX = midX - centerX - (lastMidX - centerX - panX) * ratio;
      panY = midY - centerY - (lastMidY - centerY - panY) * ratio;

      lastZoom = nextZoom;
      lastMidX = midX;
      lastMidY = midY;

      currentZoom = nextZoom;
      applyTransform();
      updateDisplay();
    }
  }

  /**
   * Handle touch end. A 3rd finger lifting back to 2 re-baselines the
   * gesture so the zoom/pan doesn't jump.
   */
  function handleTouchEnd(e) {
    const touches = canvasTouches(e);
    if (touches.length < 2) {
      isPinching = false;
    } else if (isPinching) {
      beginPinch(touches[0], touches[1]);
    }
    trackTapEnd(e, touches);
  }

  /**
   * Get distance between two touch points.
   */
  function getDistance(touch1, touch2) {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  return {
    init,
    zoomIn,
    zoomOut,
    resetZoom,
    setZoom,
    getZoom,
    setBaseScale,
    setEnabled,
    cancelPinch,
    isMultiFingerTapPending,
    canJoinTap,
    onPinchStart,
    onMultiFingerTap,
    onTapMissed
  };
})();

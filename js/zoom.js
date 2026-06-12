/**
 * Zoom — Zoom & Pan controls for the canvas
 * Supports pinch-to-zoom, scroll wheel, and button controls.
 */
window.Zoom = (function () {
  'use strict';

  let currentZoom = 1;
  let panX = 0;
  let panY = 0;
  let canvasContainer = null;
  let canvasArea = null;
  let zoomLevelEl = null;

  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 5;
  const ZOOM_STEP = 0.25;

  // Pinch-to-zoom state
  let initialPinchDistance = 0;
  let initialPinchZoom = 1;
  let isPinching = false;
  let pinchMidpoint = { x: 0, y: 0 };

  // Pan state
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let lastPanX = 0;
  let lastPanY = 0;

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

  /**
   * Set zoom level.
   * @param {boolean} animated - ease the transform (button/reset zoom only;
   *   pinch and wheel stay direct-manipulation)
   */
  function setZoom(level, animated) {
    currentZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, level));
    const nextTransform = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;

    if (animated && canvasContainer && canvasContainer.style.transform !== nextTransform) {
      canvasContainer.classList.add('zoom-animated');
      const cleanup = () => canvasContainer.classList.remove('zoom-animated');
      // transitioncancel covers interruption (e.g. a pinch landing mid-flight)
      canvasContainer.addEventListener('transitionend', cleanup, { once: true });
      canvasContainer.addEventListener('transitioncancel', cleanup, { once: true });
    } else if (canvasContainer) {
      canvasContainer.classList.remove('zoom-animated');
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
   * Apply the current transform to the canvas container.
   */
  function applyTransform() {
    if (!canvasContainer) return;
    canvasContainer.style.transform =
      `translate(${panX}px, ${panY}px) scale(${currentZoom})`;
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

    e.preventDefault();
    const delta = -e.deltaY * 0.002;
    setZoom(currentZoom + delta);
  }

  /**
   * Handle touch start for pinch-to-zoom.
   */
  function handleTouchStart(e) {
    if (e.touches.length === 2) {
      e.preventDefault();
      // Pinch is direct manipulation — never animated
      if (canvasContainer) canvasContainer.classList.remove('zoom-animated');
      isPinching = true;
      isPanning = true;

      const touch1 = e.touches[0];
      const touch2 = e.touches[1];

      initialPinchDistance = getDistance(touch1, touch2);
      initialPinchZoom = currentZoom;

      pinchMidpoint = {
        x: (touch1.clientX + touch2.clientX) / 2,
        y: (touch1.clientY + touch2.clientY) / 2
      };

      panStartX = pinchMidpoint.x;
      panStartY = pinchMidpoint.y;
      lastPanX = panX;
      lastPanY = panY;
    }
  }

  /**
   * Handle touch move for pinch-to-zoom & pan.
   */
  function handleTouchMove(e) {
    if (e.touches.length === 2 && isPinching) {
      e.preventDefault();

      const touch1 = e.touches[0];
      const touch2 = e.touches[1];

      // Pinch zoom
      const currentDistance = getDistance(touch1, touch2);
      const scale = currentDistance / initialPinchDistance;
      setZoom(initialPinchZoom * scale);

      // Pan
      const midX = (touch1.clientX + touch2.clientX) / 2;
      const midY = (touch1.clientY + touch2.clientY) / 2;
      panX = lastPanX + (midX - panStartX);
      panY = lastPanY + (midY - panStartY);
      applyTransform();
    }
  }

  /**
   * Handle touch end.
   */
  function handleTouchEnd(e) {
    if (e.touches.length < 2) {
      isPinching = false;
      isPanning = false;
    }
  }

  /**
   * Get distance between two touch points.
   */
  function getDistance(touch1, touch2) {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Convert screen coordinates accounting for zoom/pan.
   */
  function screenToCanvas(clientX, clientY, canvasRect) {
    return {
      x: (clientX - canvasRect.left) / currentZoom,
      y: (clientY - canvasRect.top) / currentZoom
    };
  }

  return {
    init,
    zoomIn,
    zoomOut,
    resetZoom,
    setZoom,
    getZoom,
    screenToCanvas
  };
})();

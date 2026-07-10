/**
 * App.js — Main entry point for Magic Art Studio
 * Wires up tools, modes, panels, modals, layers, and event handling.
 *
 * v2 highlights:
 *  - Two experience modes: 'kids' (ages 3–6, curated big-button toolkit) and
 *    'studio' (full pro-style toolkit with layers, opacity, more brushes).
 *    First run shows a friendly mode picker; switchable any time.
 *  - Robust pointer handling: pointer capture, pointercancel recovery, and
 *    multi-touch detection (a second finger aborts the stroke so pinch-zoom
 *    never leaves paint blobs).
 *  - Tools draw on the active LAYER via CanvasManager; live compositing runs
 *    during strokes.
 */
(function () {
  'use strict';

  // ─── State ───────────────────────────────────────────────
  const state = {
    currentTool: 'paintbrush',
    color: '#3D3A35',
    size: 8,
    opacity: 1.0,
    smoothing: true,
    isDrawing: false,
    activePointerId: null,
    pressure: 1.0,
    shiftKey: false,
    mode: 'kids',
    // Rail (open) unless the overlay-panel regime applies — must mirror
    // overlayPanelMq below (narrow OR short viewport)
    panelOpen: !window.matchMedia('(max-width: 767px), (max-height: 500px)').matches,
    toolBeforeEyedropper: 'paintbrush'
  };

  const MODE_KEY = 'magicart_mode';

  // ─── Color Palette (kid-friendly pastels + bold) ─────────
  const COLORS = [
    '#3D3A35', // Dark charcoal (pencil-like)
    '#E74C3C', // Red
    '#E67E22', // Orange
    '#F1C40F', // Yellow
    '#2ECC71', // Green
    '#1ABC9C', // Teal
    '#3498DB', // Blue
    '#9B59B6', // Purple
    '#E91E9F', // Pink
    '#8D6E63', // Brown
    '#ECF0F1', // Light gray
    '#FFFFFF', // White
    '#FF6B9D', // Rose
    '#C39BD3', // Lavender
    '#85C1E9', // Sky blue
    '#82E0AA', // Mint
  ];

  const COLOR_NAMES = [
    'Charcoal', 'Red', 'Orange', 'Yellow',
    'Green', 'Teal', 'Blue', 'Purple',
    'Pink', 'Brown', 'Light gray', 'White',
    'Rose', 'Lavender', 'Sky blue', 'Mint'
  ];

  // ─── Tool map ────────────────────────────────────────────
  const toolMap = {
    paintbrush:  () => window.Tools?.Paintbrush,
    rainbow:     () => window.Tools?.RainbowBrush,
    sparkle:     () => window.Tools?.SparkleBrush,
    glow:        () => window.Tools?.GlowBrush,
    kaleido:     () => window.Tools?.KaleidoBrush,
    spray:       () => window.Tools?.Spray,
    pencil:      () => window.Tools?.Pencil,
    marker:      () => window.Tools?.Marker,
    highlighter: () => window.Tools?.Highlighter,
    crayon:      () => window.Tools?.Crayon,
    calligraphy: () => window.Tools?.Calligraphy,
    watercolor:  () => window.Tools?.Watercolor,
    fill:        () => window.Tools?.Fill,
    eyedropper:  () => window.Tools?.Eyedropper,
    shape:       () => window.Tools?.Shape,
    text:        () => window.Tools?.Text,
    stamp:       () => window.Tools?.Stamp,
    eraser:      () => window.Tools?.Eraser
  };

  // Tools available in kids mode (everything else is Studio-only)
  const KIDS_TOOLS = [
    'paintbrush', 'crayon', 'rainbow', 'sparkle', 'glow', 'kaleido',
    'spray', 'fill', 'shape', 'stamp', 'eraser'
  ];

  // Free-stroke brushes that symmetry mirroring applies to. Tools whose
  // effect reads the destination pixels can't survive the offscreen-buffer
  // bake, so they opt out: kaleido (own symmetry), watercolor + highlighter
  // (read/blend with what's underneath), fill/eyedropper/shape/text/stamp/eraser.
  const SYMMETRY_TOOLS = new Set([
    'paintbrush', 'pencil', 'marker', 'crayon',
    'calligraphy', 'rainbow', 'sparkle', 'glow', 'spray'
  ]);

  // Tools that deposit density (particles/stamps) per pointermove call, so
  // replaying coalesced samples would multiply their output — see onPointerMove
  const BURST_TOOLS = new Set(['spray', 'sparkle', 'watercolor']);

  // Tool families — the toolbar shows one button per family (no horizontal
  // scrolling); the specific variant is chosen in the panel's "Tool" section.
  const TOOL_FAMILIES = [
    { id: 'draw',   label: 'Brush',       tools: ['paintbrush', 'pencil', 'marker', 'highlighter', 'crayon', 'calligraphy', 'watercolor'] },
    { id: 'magic',  label: 'Magic Brush', tools: ['rainbow', 'sparkle', 'glow', 'kaleido', 'spray'] },
    { id: 'fill',   label: 'Color Tools', tools: ['fill', 'eyedropper'] },
    { id: 'make',   label: 'Create',      tools: ['shape', 'text', 'stamp'] },
    { id: 'eraser', label: 'Eraser',      tools: ['eraser'] }
  ];

  // Glyph shown on each family button (= its currently-selected tool).
  // Eraser uses the inline SVG already in its button, so it's omitted here.
  const TOOL_EMOJI = {
    paintbrush: '🖌️', pencil: '✏️', marker: '🖊️', highlighter: '🟨',
    crayon: '🖍️', calligraphy: '🖋️', watercolor: '💧',
    rainbow: '🌈', sparkle: '✨', glow: '🔆', kaleido: '❄️', spray: '💨',
    fill: '🪣', eyedropper: '🎯', shape: '⬟', text: '🔤', stamp: '😃'
  };

  // Last-used tool per family (sensible first-run defaults)
  const familyCurrent = { draw: 'paintbrush', magic: 'sparkle', fill: 'fill', make: 'shape', eraser: 'eraser' };

  function familyOf(toolName) {
    return TOOL_FAMILIES.find((f) => f.tools.includes(toolName)) || null;
  }

  // The tool a family button should activate: its last-used tool if that's
  // allowed in the current mode, else the first allowed tool in the family.
  function familyTargetTool(familyId) {
    const fam = TOOL_FAMILIES.find((f) => f.id === familyId);
    if (!fam) return null;
    const cur = familyCurrent[familyId];
    if (cur && isToolAllowed(cur)) return cur;
    return fam.tools.find((t) => isToolAllowed(t)) || cur;
  }

  // SFX map per tool
  const toolSFX = {
    paintbrush:  'brush',
    rainbow:     'rainbow',
    sparkle:     'sparkle',
    glow:        'glow',
    kaleido:     'sparkle',
    spray:       'spray',
    pencil:      'brush',
    marker:      'brush',
    highlighter: 'brush',
    crayon:      'brush',
    calligraphy: 'brush',
    watercolor:  'brush',
    fill:        'fill',
    eyedropper:  'click',
    shape:       'shape',
    text:        'stamp',
    stamp:       'stamp',
    eraser:      'erase'
  };

  // Panel size-section titles per tool
  const SIZE_TITLES = {
    stamp: 'Sticker Size',
    text: 'Text Size',
    eraser: 'Eraser Size',
    pencil: 'Pencil Size',
    marker: 'Marker Size',
    highlighter: 'Highlighter Size',
    spray: 'Spray Size',
    calligraphy: 'Pen Size',
    shape: 'Outline Size',
    sparkle: 'Sparkle Size'
  };

  // The eraser gets double the size range (it's already 3x-scaled per
  // stroke, so max 100 → a ~300px wipe for clearing big areas fast)
  const SIZE_MAX = { eraser: 100 };
  const SIZE_MAX_DEFAULT = 50;

  // ─── DOM references ──────────────────────────────────────
  let canvasContainer, canvasArea, mainCanvas;
  let sidePanel, panelOverlay, panelTitle;

  function activeCtx() {
    return window.CanvasManager.getCtx();
  }

  // ─── Initialize ──────────────────────────────────────────
  function init() {
    canvasContainer = document.getElementById('canvasContainer');
    canvasArea = document.getElementById('canvasArea');
    sidePanel = document.getElementById('sidePanel');
    panelOverlay = document.getElementById('panelOverlay');
    panelTitle = document.getElementById('panelTitle');

    // Initialize the layered canvas engine
    const cm = window.CanvasManager.init(canvasContainer);
    mainCanvas = cm.canvas;

    window.Gallery.init().then(maybeOfferRestore);
    window.Zoom.init(canvasContainer, canvasArea);
    // A second finger landing ANYWHERE (not just on the canvas) starts a
    // pinch — abort the in-progress stroke before the canvas moves under it
    window.Zoom.onPinchStart(() => {
      if (state.isDrawing) cancelActiveStroke();
    });
    window.Layers.init(document.getElementById('layerList'), showConfirmDialog);
    window.CanvasManager.onLayersChanged(() => {
      window.Layers.render();
      updateUndoRedoState();
    });

    // Build UI
    buildColorPicker();
    buildStickerPicker();
    updateSizePreview();

    window.Templates.renderBrowser(
      document.getElementById('templateGrid'),
      onTemplateSelect
    );

    // Wire up events
    setupCanvasEvents();
    setupToolbarEvents();
    setupPanelEvents();
    setupSizeSlider();
    setupModalEvents();
    setupKeyboardShortcuts();
    setupTextTool();
    setupEyedropper();
    setupCursorPreview();
    setupOpacitySlider();
    setupSmoothingToggle();
    setupSoundToggles();
    setupBackgroundPattern();
    setupPanelToggle();
    setupFullscreen();
    setupTooltips();
    setupActionOverflow();
    setupVariantPopover();
    setupToolbarScrollAffordance();
    setupGrownups();

    // Initialize audio on first interaction
    document.addEventListener('pointerdown', initAudioOnce, { once: true });

    // Mode: URL override (?mode=kids|studio) > stored > first-run picker
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    const storedMode = localStorage.getItem(MODE_KEY);
    if (urlMode === 'kids' || urlMode === 'studio') {
      applyMode(urlMode, { persist: false });
    } else if (storedMode === 'kids' || storedMode === 'studio') {
      applyMode(storedMode);
    } else {
      applyMode('kids', { persist: false });
      showWelcomeOverlay();
    }
    setupModeButton();
    setupWelcomeOverlay();

    setTool('paintbrush');

    if (isOverlayPanel()) {
      closePanel();
    }

    // Reflect persisted master-mute on the toolbar button
    if (localStorage.getItem('magicart_master_muted') === 'true') {
      const audioBtn = document.getElementById('btn-audio');
      if (audioBtn) {
        audioBtn.textContent = '🔇';
        audioBtn.setAttribute('aria-pressed', 'false');
        audioBtn.setAttribute('aria-label', 'Sound off');
      }
    }

    setTimeout(() => window.showToast && window.showToast('✨ Welcome to Magic Art Studio!', 2500), 800);
    updateUndoRedoState();

    // The bottom action bar (phones) shrinks the canvas area after the
    // canvas was first sized — re-fit so it isn't clipped.
    requestAnimationFrame(() => window.CanvasManager.resize());

    console.log('✨ Magic Art Studio v2 initialized!');
  }

  function initAudioOnce() {
    window.AudioManager.init();
  }

  // ─── Experience Modes ────────────────────────────────────
  /**
   * @param {object} [opts]
   * @param {boolean} [opts.persist=true] - false for transient applications
   *   (?mode= URL override, pre-welcome default) so a shared link or first
   *   paint never clobbers the stored preference or suppresses the picker.
   */
  function applyMode(mode, opts) {
    state.mode = mode;
    if (!opts || opts.persist !== false) {
      localStorage.setItem(MODE_KEY, mode);
    }

    document.body.classList.toggle('mode-kids', mode === 'kids');
    document.body.classList.toggle('mode-studio', mode === 'studio');

    // Tool visibility
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.hidden = mode === 'kids' && !KIDS_TOOLS.includes(btn.dataset.tool);
    });

    // Studio-only chrome
    const kids = mode === 'kids';
    const layersBtn = document.getElementById('btn-layers');
    if (layersBtn) layersBtn.hidden = kids;
    const zoomControls = document.getElementById('zoomControls');
    if (zoomControls) zoomControls.hidden = kids;
    const opacityRow = document.getElementById('opacityRow');
    if (opacityRow) opacityRow.hidden = kids;
    const smoothingRow = document.getElementById('smoothingRow');
    if (smoothingRow) smoothingRow.hidden = kids;
    const bgSection = document.getElementById('section-bg-pattern');
    if (bgSection) bgSection.hidden = kids;

    // Kids mode always draws at full opacity
    if (kids) {
      state.opacity = 1.0;
      const slider = document.getElementById('opacitySlider');
      const label = document.getElementById('opacityLabel');
      if (slider) slider.value = '100';
      if (label) label.textContent = '100%';
    }
    // Kids mode has no zoom UI, so a stray pinch would strand the canvas
    // zoomed/panned with no way back — disable the gesture entirely
    // (setEnabled(false) also resets zoom/pan).
    if (window.Zoom && window.Zoom.setEnabled) window.Zoom.setEnabled(!kids);

    // If the current tool is no longer available, fall back
    if (kids && !KIDS_TOOLS.includes(state.currentTool)) {
      setTool('paintbrush');
    } else {
      // Re-apply section visibility (e.g. leaving layers view)
      updatePanelSections(state.currentTool);
    }

    // Refresh family-button glyphs (a family's last tool may now be
    // disallowed and should fall back to an allowed one)
    updateFamilyBar(state.currentTool);
    closeVariantPopover();

    updateModeButton();
    // Tool widths changed — re-evaluate the scroller fade mask
    requestAnimationFrame(updateToolbarScrollAffordance);
  }

  function updateModeButton() {
    const btn = document.getElementById('btn-mode');
    if (!btn) return;
    if (state.mode === 'kids') {
      btn.textContent = '🧸';
      btn.setAttribute('aria-label', 'Little Artists mode — tap for Studio mode');
      btn.setAttribute('data-tooltip', 'Little Artists');
    } else {
      btn.textContent = '🎛️';
      btn.setAttribute('aria-label', 'Studio mode — tap for Little Artists mode');
      btn.setAttribute('data-tooltip', 'Studio');
    }
  }

  let modeSwitchInFlight = false;

  function setupModeButton() {
    document.getElementById('btn-mode')?.addEventListener('click', () => {
      // Kids mash buttons: ignore taps while a switch is animating so a
      // double-tap can't compute `next` from stale state
      if (modeSwitchInFlight) return;
      modeSwitchInFlight = true;

      const next = state.mode === 'kids' ? 'studio' : 'kids';
      // Crossfade the chrome so the big reflow reads as a scene change
      document.body.classList.add('mode-switching');
      setTimeout(() => {
        applyMode(next);
        requestAnimationFrame(() => {
          document.body.classList.remove('mode-switching');
          modeSwitchInFlight = false;
        });
      }, 150);
      window.AudioManager.play('click');
      buzz(10);
      window.showToast && window.showToast(
        next === 'kids' ? '🧸 Little Artists mode!' : '🎛️ Studio mode — all tools unlocked!',
        2200
      );
    });
  }

  function showWelcomeOverlay() {
    document.getElementById('welcomeOverlay')?.classList.add('visible');
  }

  // ─── Grown-ups Corner ────────────────────────────────────
  // Parent-facing info screen (modes explainer + privacy + contact).
  // The toolbar entry is press-and-hold gated so little fingers can't
  // wander into it; the welcome-card entry opens directly (first-run,
  // an adult is setting up). Keyboard/AT activation also opens directly —
  // the gate targets little fingers, not screen-reader users.
  function setupGrownups() {
    const HOLD_MS = 2000;
    const modal = document.getElementById('grownupsModal');
    if (!modal) return;

    function open() {
      openModal('grownupsModal');
      window.AudioManager.play('click');
    }

    document.getElementById('welcomeGrownups')?.addEventListener('click', open);

    const btn = document.getElementById('btn-grownups');
    if (btn) {
      let holdTimer = null;
      let heldOpen = false;

      function cancelHold() {
        btn.classList.remove('holding');
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      }

      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        heldOpen = false;
        btn.classList.add('holding');
        holdTimer = setTimeout(() => {
          heldOpen = true;
          cancelHold();
          open();
        }, HOLD_MS);
      });
      btn.addEventListener('pointerup', cancelHold);
      btn.addEventListener('pointercancel', cancelHold);
      btn.addEventListener('pointerleave', cancelHold);

      btn.addEventListener('click', (e) => {
        if (e.detail === 0) { open(); return; }   // keyboard/AT activation
        if (!heldOpen) {
          window.showToast && window.showToast('👋 Grown-ups: press and hold to open', 2000);
        }
        heldOpen = false;
      });
    }

    document.getElementById('grownupsClose')?.addEventListener('click', () => {
      closeModal('grownupsModal');
    });
    modal.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal('grownupsModal');
    });

    // "Choose who's drawing again" re-opens the first-run mode picker
    document.getElementById('grownupsPickMode')?.addEventListener('click', () => {
      closeModal('grownupsModal');
      showWelcomeOverlay();
      window.AudioManager.play('click');
    });
  }

  function setupWelcomeOverlay() {
    const overlay = document.getElementById('welcomeOverlay');
    if (!overlay) return;
    overlay.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyMode(btn.dataset.pickMode);
        // Choreographed exit: fade + card scale, then remove
        overlay.classList.remove('visible');
        overlay.classList.add('exiting');
        overlay.addEventListener('animationend', function onEnd(e) {
          if (e.target !== overlay) return; // ignore the card's animation
          overlay.classList.remove('exiting');
          overlay.removeEventListener('animationend', onEnd);
        });
        window.AudioManager.play('save');
        window.showToast && window.showToast(
          btn.dataset.pickMode === 'kids' ? '🧸 Have fun, little artist!' : '🎛️ Welcome to the Studio!',
          2200
        );
      });
    });
  }

  function isToolAllowed(toolName) {
    if (!toolMap[toolName]) return false;
    return state.mode === 'studio' || KIDS_TOOLS.includes(toolName);
  }

  // ─── Canvas Events ───────────────────────────────────────
  function setupCanvasEvents() {
    mainCanvas.addEventListener('pointerdown', onPointerDown);
    mainCanvas.addEventListener('pointermove', onPointerMove);
    mainCanvas.addEventListener('pointerup', onPointerUp);
    mainCanvas.addEventListener('pointercancel', onPointerCancel);

    // Prevent context menu on long press (mobile)
    mainCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function onPointerDown(e) {
    // A second finger landing while drawing means the kid is pinching to
    // zoom — abort the in-progress stroke so it doesn't leave a blob.
    if (state.isDrawing) {
      if (e.pointerId !== state.activePointerId) {
        cancelActiveStroke();
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();

    // If a button-zoom animation is mid-flight, land it instantly so the
    // canvas isn't moving underneath the stroke
    canvasContainer.classList.remove('zoom-animated');

    const pos = window.CanvasManager.screenToCanvas(e.clientX, e.clientY);

    // Text tool opens the input popup instead of stroking
    if (state.currentTool === 'text') {
      showTextPopup(pos.x, pos.y);
      return;
    }

    state.isDrawing = true;
    state.activePointerId = e.pointerId;
    state.pressure = e.pressure || 0.5;
    state.shiftKey = e.shiftKey;

    // Capture so strokes keep tracking outside the canvas and release
    // reliably even if the pointer lifts elsewhere
    try { mainCanvas.setPointerCapture(e.pointerId); } catch (err) { /* no-op */ }

    // Symmetry routes this stroke through the mirror buffer (brush tools only).
    // Must run before activeCtx() so the tool draws into the buffer.
    if (window.CanvasManager.symmetryEnabled() && SYMMETRY_TOOLS.has(state.currentTool)) {
      window.CanvasManager.beginSymmetricStroke();
    }

    window.CanvasManager.beginStroke();

    const ctx = activeCtx();
    if (ctx) ctx.globalAlpha = state.opacity;

    const tool = getActiveTool();
    if (tool && tool.onPointerDown) {
      tool.onPointerDown(ctx, pos.x, pos.y, { ...state });
    }

    const sfx = toolSFX[state.currentTool];
    if (sfx) window.AudioManager.play(sfx);

    // A sticker landing deserves a tiny thump (discrete action, not a stroke)
    if (state.currentTool === 'stamp') buzz(10);
  }

  function onPointerMove(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    e.preventDefault();

    state.shiftKey = e.shiftKey;

    const ctx = activeCtx();
    if (ctx) ctx.globalAlpha = state.opacity;

    const tool = getActiveTool();
    if (!tool || !tool.onPointerMove) return;

    // Browsers coalesce high-rate touch samples into one event per frame —
    // feed every sample to line tools so fast strokes don't cut corners.
    // Burst tools (spray/sparkle/watercolor) emit density PER call, so
    // replaying every sample would over-deposit — give them the primary
    // event only (its coords equal the latest coalesced sample).
    const samples = (!BURST_TOOLS.has(state.currentTool) && typeof e.getCoalescedEvents === 'function')
      ? e.getCoalescedEvents() : null;
    const events = (samples && samples.length) ? samples : [e];

    for (const ev of events) {
      state.pressure = ev.pressure || 0.5;
      const pos = window.CanvasManager.screenToCanvas(ev.clientX, ev.clientY);
      tool.onPointerMove(ctx, pos.x, pos.y, { ...state });
    }
  }

  function onPointerUp(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;

    state.isDrawing = false;
    state.activePointerId = null;
    try { mainCanvas.releasePointerCapture(e.pointerId); } catch (err) { /* no-op */ }

    const pos = window.CanvasManager.screenToCanvas(e.clientX, e.clientY);
    const ctx = activeCtx();
    const tool = getActiveTool();

    if (tool && tool.onPointerUp) {
      tool.onPointerUp(ctx, pos.x, pos.y, { ...state });
    }

    if (ctx) ctx.globalAlpha = 1.0;

    window.CanvasManager.endStroke();
    window.CanvasManager.saveState();
    updateUndoRedoState();
    refreshLayersIfVisible();
  }

  /** OS interrupted the pointer (palm rejection, gesture, alert). */
  function onPointerCancel(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    cancelActiveStroke();
  }

  /** Abort the in-progress stroke and restore the layer to pre-stroke state. */
  function cancelActiveStroke() {
    const ctx = activeCtx();
    const tool = getActiveTool();
    // Let the tool reset its internal stroke state (any pixels it draws are
    // wiped by abortStroke right after)
    if (tool && tool.onPointerUp && ctx) {
      tool.onPointerUp(ctx, 0, 0, { ...state });
    }
    if (ctx) ctx.globalAlpha = 1.0;

    state.isDrawing = false;
    state.activePointerId = null;

    window.CanvasManager.abortStroke();
    window.CanvasManager.endStroke();
    updateUndoRedoState();
  }

  function getActiveTool() {
    const getter = toolMap[state.currentTool];
    return getter ? getter() : null;
  }

  // ─── Tool Selection ──────────────────────────────────────
  function setTool(toolName) {
    if (!isToolAllowed(toolName)) return;

    closeVariantPopover();

    // Never switch tools mid-stroke
    if (state.isDrawing) cancelActiveStroke();

    const prevTool = getActiveTool();
    if (prevTool && prevTool.onDeactivate) {
      prevTool.onDeactivate(activeCtx(), state);
    }

    if (toolName === 'eyedropper' && state.currentTool !== 'eyedropper') {
      state.toolBeforeEyedropper = state.currentTool;
    }

    state.currentTool = toolName;

    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      const isActive = btn.dataset.tool === toolName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    // Remember this as the family's current tool and refresh the family bar
    const fam = familyOf(toolName);
    if (fam) familyCurrent[fam.id] = toolName;
    updateFamilyBar(toolName);

    const tool = getActiveTool();
    mainCanvas.style.cursor = (tool && tool.getCursor) ? tool.getCursor() : 'crosshair';

    if (tool && tool.onActivate) {
      tool.onActivate(activeCtx(), state);
    }

    updatePanelSections(toolName);
    updateSizePreview();
    wiggleTool(toolName);
    window.AudioManager.play('click');
    buzz(10);
  }

  /**
   * Reflect the active tool on the family bar: highlight its family, and
   * show each family button's current tool glyph. Eraser keeps its inline SVG.
   */
  function updateFamilyBar(activeTool) {
    const activeFamily = familyOf(activeTool);
    document.querySelectorAll('.family-btn[data-family]').forEach((btn) => {
      const id = btn.dataset.family;
      const isActive = !!activeFamily && activeFamily.id === id;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
      if (id !== 'eraser') {
        const iconEl = btn.querySelector('.family-btn__icon');
        if (iconEl) {
          const glyph = TOOL_EMOJI[familyTargetTool(id)];
          if (glyph) iconEl.textContent = glyph;
        }
      }
    });
  }

  // ─── Tool variant popover ────────────────────────────────
  let closeVariantPopover = () => {};

  /** Show only the given family's variant group (mode-allowed ones). */
  function populateVariantPopover(familyId) {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop) return 0;
    let allowed = 0;
    pop.querySelectorAll('.tool-variant-group').forEach((group) => {
      const isActive = group.dataset.family === familyId;
      group.style.display = isActive ? 'grid' : 'none';
      group.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
        const ok = isActive && isToolAllowed(btn.dataset.tool);
        btn.hidden = !ok;
        if (ok) allowed += 1;
      });
    });
    return allowed;
  }

  /** Open the variant popover anchored under a family button. */
  function openVariantPopover(familyId, anchorBtn) {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop || !anchorBtn) return;
    const count = populateVariantPopover(familyId);
    if (count < 2) { closeVariantPopover(); return; }

    // Lay the variants in a tidy grid (the popover is shrink-to-fit, so the
    // columns + width are set explicitly rather than via auto-fit). Shrink
    // the cell to the available width so it never overflows tiny phones.
    const margin = 8;
    const gap = 8;   // var(--space-sm)
    const pad = 16;  // popover padding (8 each side)
    const cols = Math.min(count, 5);
    const ideal = (state.mode === 'kids') ? 58 : 52;
    const avail = (window.innerWidth - margin * 2) - pad - gap * (cols - 1);
    const cell = Math.max(40, Math.min(ideal, Math.floor(avail / cols)));
    const group = pop.querySelector(`.tool-variant-group[data-family="${familyId}"]`);
    if (group) group.style.gridTemplateColumns = `repeat(${cols}, ${cell}px)`;
    pop.style.maxWidth = (window.innerWidth - margin * 2) + 'px';

    pop.classList.add('visible');
    anchorBtn.setAttribute('aria-expanded', 'true');

    // Position: centred under the button, clamped within the viewport.
    // offsetWidth is the untransformed width (popIn animates scale).
    const r = anchorBtn.getBoundingClientRect();
    const pw = pop.offsetWidth;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - pw - margin));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(r.bottom + 6) + 'px';

    // Move focus into the popover for keyboard/AT users (preventScroll:
    // the popover is position:fixed, so a plain focus could scroll the page)
    if (group) {
      const first = group.querySelector('.tool-btn[data-tool]:not([hidden]).active')
        || group.querySelector('.tool-btn[data-tool]:not([hidden])');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function setupVariantPopover() {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop) return;

    closeVariantPopover = function close() {
      if (!pop.classList.contains('visible')) return;
      const refocusFamily = pop.contains(document.activeElement);
      pop.classList.remove('visible');
      document.querySelectorAll('.family-btn[aria-expanded]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      if (refocusFamily) {
        const fam = familyOf(state.currentTool);
        const fb = fam && document.getElementById('family-' + fam.id);
        if (fb) fb.focus();
      }
    };

    // Picking a variant dismisses the popover (setTool already does too)
    pop.addEventListener('click', (e) => {
      if (e.target.closest('.tool-btn[data-tool]')) closeVariantPopover();
    });

    // An outside tap dismisses and is consumed so it can't paint on the
    // canvas; taps on a family button are left for its own handler.
    // (No resize/scroll auto-close — those fire spuriously on mobile when
    // the URL bar shows/hides and would make the popover flaky.)
    document.addEventListener('pointerdown', (e) => {
      if (!pop.classList.contains('visible')) return;
      if (pop.contains(e.target) || e.target.closest('.family-btn[data-family]')) return;
      e.preventDefault();
      e.stopPropagation();
      closeVariantPopover();
    }, { capture: true });

    document.addEventListener('keydown', (e) => {
      if (!pop.classList.contains('visible')) return;
      if (e.key === 'Escape') { closeVariantPopover(); return; }
      if (e.key !== 'Tab') return;
      // Trap Tab within the visible variants so keyboard users stay in the popover
      const items = [...pop.querySelectorAll('.tool-btn[data-tool]:not([hidden])')]
        .filter((b) => b.offsetParent !== null);
      if (!items.length) return;
      const firstEl = items[0], lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault(); lastEl.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault(); firstEl.focus({ preventScroll: true });
      }
    });
  }

  /** Show a panel section with a soft entrance if it was hidden. */
  function revealSection(el) {
    if (!el) return;
    if (el.style.display === 'none') {
      el.classList.add('section-enter');
      el.addEventListener('animationend', () => el.classList.remove('section-enter'), { once: true });
    }
    el.style.display = '';
  }

  function updatePanelSections(toolName) {
    const sectionColors = document.getElementById('section-colors');
    const sectionSize = document.getElementById('section-size');
    const sectionStickers = document.getElementById('section-stickers');
    const sectionShapes = document.getElementById('section-shapes');
    const sectionLayers = document.getElementById('section-layers');
    const sectionSparkle = document.getElementById('section-sparkle');
    const sectionKaleido = document.getElementById('section-kaleido');
    const sectionSymmetry = document.getElementById('section-symmetry');

    revealSection(sectionColors);
    revealSection(sectionSize);
    sectionStickers.style.display = 'none';
    sectionShapes.style.display = 'none';
    sectionLayers.style.display = 'none';
    if (sectionSparkle) sectionSparkle.style.display = 'none';
    if (sectionKaleido) sectionKaleido.style.display = 'none';
    // Magic Mirror is offered for every free-stroke brush
    if (sectionSymmetry) {
      const showSym = SYMMETRY_TOOLS.has(toolName);
      sectionSymmetry.style.display = showSym ? '' : 'none';
      if (showSym) {
        const mode = window.CanvasManager.getSymmetry().mode;
        sectionSymmetry.querySelectorAll('.shape-btn[data-symmetry]').forEach((b) =>
          b.classList.toggle('active', b.dataset.symmetry === mode));
      }
    }

    panelTitle.textContent = 'Colors & Options';

    const sizeSectionTitle = document.getElementById('sizeSectionTitle');
    if (sizeSectionTitle) {
      sizeSectionTitle.textContent = SIZE_TITLES[toolName] || 'Brush Size';
    }

    // Per-tool size range (eraser gets a larger one); clamp the live value
    // when the range shrinks so the stroke width matches the slider
    const slider = document.getElementById('sizeSlider');
    if (slider) {
      const max = SIZE_MAX[toolName] || SIZE_MAX_DEFAULT;
      if (slider.max !== String(max)) {
        slider.max = String(max);
        if (state.size > max) {
          state.size = max;
          slider.value = String(max);
          updateSizePreview();
        }
      }
    }

    if (toolName === 'stamp') {
      revealSection(sectionStickers);
      panelTitle.textContent = 'Stickers & Options';
      if (isOverlayPanel() && !state.panelOpen) openPanel();
    } else if (toolName === 'shape') {
      revealSection(sectionShapes);
      panelTitle.textContent = 'Shapes & Options';
      if (isOverlayPanel() && !state.panelOpen) openPanel();
    } else if (toolName === 'sparkle') {
      revealSection(sectionSparkle);
      panelTitle.textContent = 'Sparkle Magic';
      if (isOverlayPanel() && !state.panelOpen) openPanel();
    } else if (toolName === 'kaleido') {
      revealSection(sectionKaleido);
      panelTitle.textContent = 'Kaleidoscope';
      if (isOverlayPanel() && !state.panelOpen) openPanel();
    } else if (toolName === 'eraser') {
      sectionColors.style.display = 'none';
      panelTitle.textContent = 'Eraser Options';
    } else if (toolName === 'fill') {
      sectionSize.style.display = 'none';
      panelTitle.textContent = 'Fill Color';
    } else if (toolName === 'eyedropper') {
      sectionSize.style.display = 'none';
      panelTitle.textContent = 'Color Picker';
    }
  }

  // ─── Toolbar Events ──────────────────────────────────────
  function setupToolbarEvents() {
    // Variant buttons (in the panel) select a specific tool
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTool(btn.dataset.tool);
      });
    });

    // Family buttons (in the toolbar) select that family's current tool,
    // then drop down a popover to pick a specific variant
    document.querySelectorAll('.family-btn[data-family]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.family;
        const target = familyTargetTool(id);
        if (target) setTool(target);     // also closes any open popover
        openVariantPopover(id, btn);     // no-op for single-variant families
      });
    });

    document.getElementById('currentColorDot')?.addEventListener('click', () => {
      openPanel();
      window.AudioManager.play('click');
    });

    document.getElementById('btn-undo')?.addEventListener('click', () => {
      if (window.CanvasManager.undo()) {
        window.AudioManager.play('undo');
        pulseButton('btn-undo');
        buzz(10);
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    document.getElementById('btn-redo')?.addEventListener('click', () => {
      if (window.CanvasManager.redo()) {
        window.AudioManager.play('redo');
        pulseButton('btn-redo');
        buzz(10);
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    document.getElementById('btn-new')?.addEventListener('click', () => {
      showConfirmDialog('🗑️', 'Start a new drawing?', () => {
        window.CanvasManager.clearCanvas();
        window.Gallery.clearAutosave && window.Gallery.clearAutosave().catch(() => {});
        window.AudioManager.play('clear');
        window.showToast && window.showToast('🎨 New canvas ready!', 1800);
        updateUndoRedoState();
      });
    });

    document.getElementById('btn-save')?.addEventListener('click', saveArtwork);
    document.getElementById('btn-share')?.addEventListener('click', shareArtwork);

    document.getElementById('btn-gallery')?.addEventListener('click', () => {
      openModal('galleryModal');
      window.Gallery.renderGallery(
        document.getElementById('galleryGrid'),
        onGalleryLoad,
        onGalleryDeleteRequest
      );
    });

    document.getElementById('btn-templates')?.addEventListener('click', () => {
      openModal('templateModal');
    });

    document.getElementById('btn-photo')?.addEventListener('click', () => {
      document.getElementById('photoInput')?.click();
    });
    document.getElementById('photoInput')?.addEventListener('change', onPhotoChosen);

    document.getElementById('btn-print')?.addEventListener('click', printArtwork);

    document.getElementById('btn-surprise')?.addEventListener('click', loadRandomTemplate);

    document.getElementById('btn-layers')?.addEventListener('click', () => {
      toggleLayerPanel();
    });

    document.getElementById('btn-audio')?.addEventListener('click', () => {
      window.AudioManager.init();
      const muted = window.AudioManager.toggleMute();
      const audioBtn = document.getElementById('btn-audio');
      audioBtn.textContent = muted ? '🔇' : '🔊';
      audioBtn.setAttribute('aria-pressed', String(!muted));
      audioBtn.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
      window.AudioManager.play('click');
    });
  }

  // ─── Panel Events ────────────────────────────────────────
  // Overlay-panel regime: narrow (portrait phones) OR short (landscape
  // phones). Must mirror the CSS rail gate at
  // `@media (min-width: 768px) and (min-height: 501px)`.
  const overlayPanelMq = window.matchMedia('(max-width: 767px), (max-height: 500px)');
  const shortViewportMq = window.matchMedia('(max-height: 500px)');

  // Older iPad WebViews (iOS ≤14) throw on MediaQueryList.addEventListener —
  // exactly the hand-me-down devices kids inherit. Shim to addListener.
  function onMQChange(mql, fn) {
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', fn);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(fn);
    }
  }

  function isOverlayPanel() {
    return overlayPanelMq.matches;
  }

  function setupPanelEvents() {
    document.getElementById('panelClose')?.addEventListener('click', closePanel);
    panelOverlay?.addEventListener('click', closePanel);

    // Rotation crosses the rail/overlay boundary — reconcile the panel:
    // entering overlay mode (landscape phone) tucks it away so the canvas
    // gets the screen; entering rail mode (tablet/portrait) restores it.
    onMQChange(overlayPanelMq, (e) => {
      if (e.matches) {
        closePanel();
      } else {
        openPanel();
      }
    });

    // A portrait phone rotating to landscape stays inside the overlay
    // regime (width arm → height arm), so the listener above never fires.
    // Crossing INTO a short viewport with the sheet open would leave it
    // covering most of the screen — tuck it away; landscape is canvas-first.
    onMQChange(shortViewportMq, (e) => {
      if (e.matches && state.panelOpen && isOverlayPanel()) {
        closePanel();
      }
    });
  }

  function updateToggleVisibility() {
    const toggleBtn = document.getElementById('panelToggleBtn');
    if (!toggleBtn) return;
    if (isOverlayPanel()) {
      toggleBtn.classList.toggle('visible', !state.panelOpen);
    } else {
      toggleBtn.classList.remove('visible');
    }
  }

  function openPanel() {
    state.panelOpen = true;
    sidePanel.classList.add('open');
    if (isOverlayPanel()) {
      panelOverlay.classList.add('visible');
    }
    updateToggleVisibility();
  }

  function closePanel() {
    state.panelOpen = false;
    sidePanel.classList.remove('open');
    panelOverlay.classList.remove('visible');
    updateToggleVisibility();
  }

  // ─── Color History ────────────────────────────────────────
  const colorHistory = [];
  const MAX_COLOR_HISTORY = 6;

  function addToColorHistory(color) {
    const idx = colorHistory.indexOf(color);
    if (idx !== -1) colorHistory.splice(idx, 1);
    colorHistory.unshift(color);
    if (colorHistory.length > MAX_COLOR_HISTORY) colorHistory.pop();
    renderColorHistory();
  }

  function renderColorHistory() {
    const row = document.getElementById('colorHistoryRow');
    if (!row) return;
    row.innerHTML = '';
    colorHistory.forEach((color) => {
      const btn = document.createElement('button');
      btn.className = 'color-history-dot';
      btn.style.backgroundColor = color;
      btn.title = color;
      btn.setAttribute('aria-label', `Recent color ${color}`);
      btn.addEventListener('click', () => {
        setColor(color);
        document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      });
      row.appendChild(btn);
    });
    row.style.display = colorHistory.length ? '' : 'none';
  }

  // ─── Color Picker ────────────────────────────────────────
  function buildColorPicker() {
    const grid = document.getElementById('colorGrid');
    if (!grid) return;

    grid.innerHTML = '';

    COLORS.forEach((color, i) => {
      const swatch = document.createElement('button');
      swatch.className = 'color-swatch' + (color === state.color ? ' active' : '');
      // Light swatches get a dark selection ring/check via CSS
      if (colorLuminance(color) > 0.6) swatch.classList.add('light-swatch');
      swatch.style.backgroundColor = color;
      swatch.style.color = color;
      swatch.dataset.color = color;
      swatch.title = COLOR_NAMES[i] || `Color ${i + 1}`;
      swatch.setAttribute('aria-label', COLOR_NAMES[i] || `Color ${i + 1}`);
      swatch.id = `color-${i}`;

      swatch.addEventListener('click', () => {
        setColor(color);
        grid.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
        swatch.classList.add('active');
      });

      grid.appendChild(swatch);
    });

    const moreBtn = document.getElementById('colorMoreBtn');
    const inputWrapper = document.getElementById('colorInputWrapper');
    const picker = document.getElementById('colorPicker');

    moreBtn?.addEventListener('click', () => {
      inputWrapper.classList.toggle('visible');
    });

    picker?.addEventListener('input', (e) => {
      setColor(e.target.value);
      grid.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    });

    renderColorHistory();
  }

  /** Relative luminance (0–1) of a #RRGGBB color. */
  function colorLuminance(hex) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16) / 255;
    const g = parseInt(h.substring(2, 4), 16) / 255;
    const b = parseInt(h.substring(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function setColor(color, opts) {
    state.color = color;
    const picker = document.getElementById('colorPicker');
    if (picker) picker.value = color;
    const dot = document.getElementById('currentColorDot');
    if (dot) dot.style.background = color;
    if (!opts || opts.recordHistory !== false) {
      addToColorHistory(color);
    }
    updateSizePreview();
  }

  // ─── Eyedropper ──────────────────────────────────────────
  function setupEyedropper() {
    const dropper = window.Tools?.Eyedropper;
    if (!dropper || !dropper.setOnPick) return;

    dropper.setOnPick((color, phase) => {
      if (phase === 'move') {
        // Live preview while dragging — don't spam the recent-colors row
        setColor(color, { recordHistory: false });
      } else {
        setColor(color);
        document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
        window.showToast && window.showToast(`🎯 Picked ${color}`, 1500);
        // Hop back to the tool the artist was using
        const back = state.toolBeforeEyedropper;
        if (back && back !== 'eyedropper' && isToolAllowed(back)) {
          setTool(back);
        }
      }
    });
  }

  // ─── Brush Size Slider ───────────────────────────────────
  function setupSizeSlider() {
    const slider = document.getElementById('sizeSlider');
    if (!slider) return;

    slider.addEventListener('input', (e) => {
      state.size = parseInt(e.target.value, 10);
      updateSizePreview();
    });
  }

  function updateSizePreview() {
    const dot = document.getElementById('sizePreviewDot');
    if (!dot) return;

    const size = Math.max(4, Math.min(state.size, 36));
    dot.style.width = size + 'px';
    dot.style.height = size + 'px';
    if (state.currentTool === 'eraser') {
      dot.style.background = '#FFFFFF';
      dot.style.border = '2px solid rgba(0,0,0,0.3)';
      dot.style.boxSizing = 'border-box';
    } else {
      dot.style.background = state.color || 'var(--text-primary)';
      dot.style.border = '';
    }
  }

  // ─── Sticker Picker ──────────────────────────────────────
  function buildStickerPicker() {
    const tabs = document.getElementById('stickerTabs');
    const grid = document.getElementById('stickerGrid');
    if (!tabs || !grid) return;

    const categories = window.Stickers.getCategories();
    const categoryNames = window.Stickers.getCategoryNames();

    tabs.innerHTML = '';
    categoryNames.forEach((catName, i) => {
      const cat = categories[catName];
      const tab = document.createElement('button');
      tab.className = 'sticker-tab' + (i === 0 ? ' active' : '');
      tab.textContent = cat.label;
      tab.dataset.category = catName;

      tab.addEventListener('click', () => {
        tabs.querySelectorAll('.sticker-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderStickerCategory(catName);
      });

      tabs.appendChild(tab);
    });

    renderStickerCategory(categoryNames[0]);
  }

  function renderStickerCategory(categoryName) {
    const grid = document.getElementById('stickerGrid');
    if (!grid) return;

    const cat = window.Stickers.getCategory(categoryName);
    if (!cat) return;

    grid.innerHTML = '';

    cat.items.forEach((item, i) => {
      const btn = document.createElement('button');
      btn.className = 'sticker-item';
      btn.textContent = item.emoji;
      btn.title = item.name;
      btn.setAttribute('aria-label', `${item.name} sticker`);
      btn.style.setProperty('--i', i); // entrance stagger

      btn.addEventListener('click', () => {
        const stamp = window.Tools?.Stamp;
        if (stamp) stamp.setSticker(item.emoji);

        grid.querySelectorAll('.sticker-item').forEach(s => s.classList.remove('active'));
        btn.classList.add('active');

        if (state.currentTool !== 'stamp') setTool('stamp');

        window.AudioManager.play('click');
      });

      grid.appendChild(btn);
    });
  }

  // ─── Shape Tool Panel ────────────────────────────────────
  function setupShapePanel() {
    document.querySelectorAll('.shape-btn[data-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const shape = window.Tools?.Shape;
        if (shape) shape.setShape(btn.dataset.shape);

        // Scope to shape buttons — sparkle/kaleido pickers share the class
        document.querySelectorAll('.shape-btn[data-shape]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        window.AudioManager.play('click');
      });
    });

    document.getElementById('shapeFilled')?.addEventListener('change', (e) => {
      const shape = window.Tools?.Shape;
      if (shape) shape.setFilled(e.target.checked);
    });
  }

  // ─── Sparkle Style Panel ─────────────────────────────────
  function setupSparklePanel() {
    document.querySelectorAll('.shape-btn[data-sparkle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sparkle = window.Tools?.SparkleBrush;
        if (sparkle) sparkle.setStyle(btn.dataset.sparkle);

        document.querySelectorAll('.shape-btn[data-sparkle]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Picking a style means they want to use it
        if (state.currentTool !== 'sparkle') setTool('sparkle');

        window.AudioManager.play('sparkle');
      });
    });
  }

  // ─── Kaleidoscope Pattern Panel ──────────────────────────
  function setupKaleidoPanel() {
    document.querySelectorAll('.shape-btn[data-segments]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kaleido = window.Tools?.KaleidoBrush;
        if (kaleido) kaleido.setSegments(parseInt(btn.dataset.segments, 10));

        document.querySelectorAll('.shape-btn[data-segments]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        if (state.currentTool !== 'kaleido') setTool('kaleido');

        window.AudioManager.play('sparkle');
      });
    });
  }

  // ─── Text Tool ───────────────────────────────────────────
  let textPlacement = { x: 0, y: 0 };

  function showTextPopup(x, y) {
    const popup = document.getElementById('textPopup');
    const input = document.getElementById('textInput');
    if (!popup || !input) return;

    textPlacement = { x, y };

    const rect = mainCanvas.getBoundingClientRect();
    // Live zoom from the rect (correct even mid zoom animation)
    const zoom = (rect.width > 0) ? rect.width / window.CanvasManager.getWidth() : 1;
    let popupX = rect.left + (x * zoom) + 10;
    let popupY = rect.top + (y * zoom) - 10;

    popupX = Math.min(popupX, window.innerWidth - 260);
    // Keep the popup above the software keyboard: visualViewport reports
    // the actually-visible height once the keyboard is up
    const visibleH = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    popupY = Math.min(popupY, visibleH - 200);
    popupY = Math.max(popupY, 10);

    popup.style.left = popupX + 'px';
    popup.style.top = popupY + 'px';
    popup.classList.add('visible');

    input.value = '';
    input.focus();
  }

  function setupTextTool() {
    const popup = document.getElementById('textPopup');
    const input = document.getElementById('textInput');
    const submitBtn = document.getElementById('textSubmit');

    document.querySelectorAll('.text-font-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.text-font-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const text = window.Tools?.Text;
        if (text) text.setFont(btn.dataset.font);
      });
    });

    function placeText() {
      const text = input.value.trim();
      if (!text) return;

      const textTool = window.Tools?.Text;
      if (textTool) {
        textTool.placeText(activeCtx(), textPlacement.x, textPlacement.y, text, { ...state });
        window.CanvasManager.composite();
        window.CanvasManager.saveState();
        updateUndoRedoState();
        refreshLayersIfVisible();
        window.AudioManager.play('text');
      }

      popup.classList.remove('visible');
    }

    submitBtn?.addEventListener('click', placeText);
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') placeText();
      if (e.key === 'Escape') popup.classList.remove('visible');
    });

    document.addEventListener('pointerdown', (e) => {
      if (!popup.classList.contains('visible') || popup.contains(e.target)) return;
      // The canvas tap that OPENS (or repositions) the popup bubbles up to
      // this listener too — without this guard the popup closes the same
      // instant it appears and the text tool never works.
      if (e.target === mainCanvas && state.currentTool === 'text') return;
      popup.classList.remove('visible');
    });
  }

  // ─── Layer Panel ─────────────────────────────────────────
  function toggleLayerPanel() {
    const sectionLayers = document.getElementById('section-layers');
    const isShowingLayers = sectionLayers.style.display !== 'none';

    if (isShowingLayers) {
      updatePanelSections(state.currentTool);
    } else {
      document.getElementById('section-colors').style.display = 'none';
      document.getElementById('section-size').style.display = 'none';
      document.getElementById('section-stickers').style.display = 'none';
      document.getElementById('section-shapes').style.display = 'none';
      const sparkleSection = document.getElementById('section-sparkle');
      if (sparkleSection) sparkleSection.style.display = 'none';
      const kaleidoSection = document.getElementById('section-kaleido');
      if (kaleidoSection) kaleidoSection.style.display = 'none';
      const symmetrySection = document.getElementById('section-symmetry');
      if (symmetrySection) symmetrySection.style.display = 'none';
      sectionLayers.style.display = '';
      panelTitle.textContent = 'Layers';
      window.Layers.render();
    }

    if (!state.panelOpen) openPanel();
  }

  function refreshLayersIfVisible() {
    const sectionLayers = document.getElementById('section-layers');
    if (sectionLayers && sectionLayers.style.display !== 'none') {
      window.Layers.refresh();
    }
  }

  // ─── Modal Events ────────────────────────────────────────
  function setupModalEvents() {
    document.getElementById('galleryClose')?.addEventListener('click', () => {
      closeModal('galleryModal');
    });

    document.getElementById('galleryModal')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal('galleryModal');
    });

    document.getElementById('templateClose')?.addEventListener('click', () => {
      closeModal('templateModal');
    });

    document.getElementById('templateModal')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal('templateModal');
    });

    setupShapePanel();
    setupSparklePanel();
    setupKaleidoPanel();
    setupSymmetryPanel();
  }

  // ─── Symmetry (Magic Mirror) Panel ───────────────────────
  const SYMMETRY_LABELS = {
    off: '🪞 Mirror off',
    vertical: '🪞 Left–right mirror on!',
    horizontal: '🪞 Top–bottom mirror on!',
    quad: '🪞 4-way mirror on!',
    radial: '🪞 Mandala mode on!'
  };
  function setupSymmetryPanel() {
    document.querySelectorAll('.shape-btn[data-symmetry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.symmetry;
        window.CanvasManager.setSymmetry(mode);
        document.querySelectorAll('.shape-btn[data-symmetry]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        window.AudioManager.play('click');
        // Make the (otherwise silent, persistent) mode change perceivable
        window.showToast && window.showToast(SYMMETRY_LABELS[mode] || '🪞 Mirror', 1600);
      });
    });
  }

  // Remember who opened the modal so closing returns focus to them
  let modalOpener = null;

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modalOpener = document.activeElement;
    modal.classList.add('visible');
    modal.querySelector('.modal__close')?.focus();
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal || !modal.classList.contains('visible')) return;
    modal.classList.remove('visible');
    if (modalOpener && modalOpener.isConnected && typeof modalOpener.focus === 'function') {
      modalOpener.focus();
    }
    modalOpener = null;
  }

  // ─── Confirm Dialog ──────────────────────────────────────
  /**
   * @param {object} [opts]
   * @param {string} [opts.okLabel]      - custom confirm label ("Keep drawing!")
   * @param {string} [opts.cancelLabel]  - custom cancel label ("Start fresh")
   * @param {function} [opts.onCancel]   - called when dismissed without confirming
   */
  function showConfirmDialog(icon, message, onConfirm, opts) {
    opts = opts || {};
    const dialog = document.getElementById('confirmDialog');
    document.getElementById('confirmIcon').textContent = icon;
    document.getElementById('confirmMessage').textContent = message;

    const cancelBtn = document.getElementById('confirmCancel');
    const okBtn = document.getElementById('confirmOk');
    cancelBtn.textContent = opts.cancelLabel || 'Cancel';
    okBtn.textContent = opts.okLabel || 'Yes!';

    const opener = document.activeElement;
    dialog.classList.add('visible');

    // Capture phase + stopPropagation: Escape must close ONLY this dialog,
    // never the modal that may be open underneath (e.g. delete-confirm
    // over the gallery); Tab cycles between the two buttons.
    function onKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        (document.activeElement === cancelBtn ? okBtn : cancelBtn).focus();
      }
    }

    function cleanup() {
      dialog.classList.remove('visible');
      cancelBtn.removeEventListener('click', onCancel);
      okBtn.removeEventListener('click', onOk);
      document.removeEventListener('keydown', onKeydown, true);
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        opener.focus();
      }
    }

    function onCancel() {
      cleanup();
      if (opts.onCancel) opts.onCancel();
    }
    function onOk() {
      cleanup();
      onConfirm();
    }

    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', onOk);
    document.addEventListener('keydown', onKeydown, true);

    // Destructive confirms keep the safe default focused
    cancelBtn.focus();
  }

  // ─── Save / Share ────────────────────────────────────────
  async function saveArtwork() {
    try {
      const thumbnail = window.CanvasManager.getThumbnail(200);
      const fullImage = window.CanvasManager.exportDataURL();
      const name = 'Artwork ' + new Date().toLocaleDateString();

      await window.Gallery.save(thumbnail, fullImage, name);
      window.AudioManager.play('save');
      buzz([15, 40, 15]);
      celebrate();
      window.showToast && window.showToast('💾 Drawing saved to gallery!', 2000);

      const btn = document.getElementById('btn-save');
      const original = btn.textContent;
      btn.textContent = '✅';
      btn.classList.add('glyph-swap');
      btn.addEventListener('animationend', () => btn.classList.remove('glyph-swap'), { once: true });
      setTimeout(() => { btn.textContent = original; }, 1500);
    } catch (err) {
      console.error('Failed to save:', err);
      window.showToast && window.showToast('😢 Could not save — try again?', 2200);
    }
  }

  async function shareArtwork() {
    try {
      const blob = await window.CanvasManager.exportPNG();

      if (navigator.share) {
        const file = new File([blob], 'magic-art-studio.png', { type: 'image/png' });
        await navigator.share({
          title: 'My Magic Art Studio Drawing!',
          files: [file]
        });
      } else {
        downloadArtwork(blob);
      }

      window.AudioManager.play('save');
    } catch (err) {
      if (err.name !== 'AbortError') {
        const blob = await window.CanvasManager.exportPNG();
        downloadArtwork(blob);
      }
    }
  }

  function downloadArtwork(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magic-art-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Gallery Load ────────────────────────────────────────
  function onGalleryLoad(artwork) {
    showConfirmDialog('🖼️', 'Load this drawing? Current work will be replaced.', () => {
      const img = new Image();
      img.onload = () => {
        window.CanvasManager.clearCanvas();
        // Contain-fit, centred — stretching to the canvas distorts artwork
        // saved on a device/orientation with a different aspect ratio
        const cw = window.CanvasManager.getWidth();
        const ch = window.CanvasManager.getHeight();
        const scale = Math.min(cw / img.width, ch / img.height);
        const w = img.width * scale, h = img.height * scale;
        window.CanvasManager.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
        window.CanvasManager.saveState();
        updateUndoRedoState();
        closeModal('galleryModal');
        window.AudioManager.play('save');
        window.showToast && window.showToast('🖼️ Drawing loaded — keep creating!', 1800);
      };
      img.src = artwork.fullImage;
    });
  }

  // Deleting a kid's artwork must never be a single accidental tap
  function onGalleryDeleteRequest(art, doDelete) {
    showConfirmDialog('🗑️', 'Delete this drawing forever?', async () => {
      await doDelete();
      window.AudioManager.play('erase');
      buzz(10);
      window.showToast && window.showToast('🗑️ Drawing deleted', 1600);
    }, { okLabel: 'Delete' });
  }

  // ─── Add a Photo ─────────────────────────────────────────
  function onPhotoChosen(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';   // let the same file be re-picked later
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // A hidden active layer would swallow the photo silently — show it
      const active = window.CanvasManager.getActiveLayer && window.CanvasManager.getActiveLayer();
      if (active && active.visible === false) window.CanvasManager.setLayerVisible(active.id, true);
      const cw = window.CanvasManager.getWidth();
      const ch = window.CanvasManager.getHeight();
      // contain-fit, centred, with a little margin
      const scale = Math.min((cw * 0.94) / img.width, (ch * 0.94) / img.height);
      const w = img.width * scale, h = img.height * scale;
      window.CanvasManager.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      window.CanvasManager.saveState();
      updateUndoRedoState();
      window.AudioManager.play('save');
      window.showToast && window.showToast('📷 Photo added — draw on it!', 2200);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      window.showToast && window.showToast("😕 Couldn't open that photo", 2200);
    };
    img.src = url;
  }

  // ─── Print ───────────────────────────────────────────────
  function printArtwork() {
    const area = document.getElementById('printArea');
    if (!area) return;
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      area.innerHTML = '';                 // free the full-res data-URL <img>
      window.removeEventListener('afterprint', cleanup);
    };
    const img = new Image();
    img.alt = 'My drawing';
    img.onload = () => {
      area.innerHTML = '';
      area.appendChild(img);
      window.addEventListener('afterprint', cleanup);
      window.print();
      // iOS Safari never fires afterprint — free resources on a fallback timer
      setTimeout(cleanup, 60000);
    };
    img.onerror = () => {
      cleanup();
      window.showToast && window.showToast("😕 Couldn't prepare the print", 2000);
    };
    img.src = window.CanvasManager.exportDataURL();
    window.AudioManager.play('click');
  }

  // ─── Surprise me (random coloring page) ──────────────────
  function loadRandomTemplate() {
    const all = window.Templates.getAll ? window.Templates.getAll() : [];
    if (!all.length) return;
    const pick = all[Math.floor(Math.random() * all.length)];
    onTemplateSelect(pick);
  }

  // ─── Template Load ───────────────────────────────────────
  function onTemplateSelect(template) {
    showConfirmDialog('📋', `Load "${template.name}" template? Current work will be replaced.`, async () => {
      window.CanvasManager.clearCanvas();
      try {
        await window.Templates.renderToCanvas(
          template.id,
          activeCtx(),
          window.CanvasManager.getWidth(),
          window.CanvasManager.getHeight()
        );
        window.CanvasManager.composite();
        window.CanvasManager.saveState();
        updateUndoRedoState();
        window.showToast && window.showToast(`🖍️ "${template.name}" ready to color!`, 1800);
      } catch (err) {
        console.error('Failed to load template:', err);
        window.showToast && window.showToast('😢 That template got lost — try another?', 2200);
      }
      closeModal('templateModal');
      window.AudioManager.play('save');
    });
  }

  // ─── Keyboard Shortcuts ──────────────────────────────────
  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      // Ctrl/Cmd + Z = Undo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (window.CanvasManager.undo()) {
          window.AudioManager.play('undo');
          pulseButton('btn-undo');
        }
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Shift + Z = Redo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault();
        if (window.CanvasManager.redo()) {
          window.AudioManager.play('redo');
          pulseButton('btn-redo');
        }
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Y = Redo (alternate)
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        if (window.CanvasManager.redo()) {
          window.AudioManager.play('redo');
          pulseButton('btn-redo');
        }
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + S = Save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveArtwork();
      }

      if (e.ctrlKey || e.metaKey) return;

      // Tool shortcuts
      switch (e.key) {
        case 'b': setTool('paintbrush'); break;
        case 'p': setTool('pencil'); break;
        case 'm': setTool('marker'); break;
        case 'h': setTool('highlighter'); break;
        case 'c': setTool('crayon'); break;
        case 'l': setTool('calligraphy'); break;
        case 'w': setTool('watercolor'); break;
        case 'r': setTool('rainbow'); break;
        case 'k': setTool('sparkle'); break;
        case 'g': setTool('glow'); break;
        case 'o': setTool('kaleido'); break;
        case 'y': setTool('spray'); break;
        case 'f': setTool('fill'); break;
        case 'i': setTool('eyedropper'); break;
        case 'u': setTool('shape'); break;
        case 't': setTool('text'); break;
        case 's': setTool('stamp'); break;
        case 'e': setTool('eraser'); break;
        case 'Escape':
          document.getElementById('textPopup')?.classList.remove('visible');
          closeModal('galleryModal');
          closeModal('templateModal');
          closeModal('grownupsModal');
          if (closeActionPopover) closeActionPopover();
          break;
      }

      state.shiftKey = e.shiftKey;
    });

    document.addEventListener('keyup', (e) => {
      state.shiftKey = e.shiftKey;
    });
  }

  // ─── Cursor Preview ──────────────────────────────────────
  function setupCursorPreview() {
    const preview = document.getElementById('cursorPreview');
    if (!preview) return;

    const HIDE_TOOLS = ['fill', 'text', 'stamp', 'eyedropper'];
    // Stroke width per tool ≠ state.size for some brushes — mirror their
    // multipliers so the ring matches the ink that will appear
    const WIDTH_MULT = {
      eraser: 3, marker: 1.5, highlighter: 2, pencil: 0.25,
      watercolor: 3.2, spray: 4, crayon: 1.5, sparkle: 4,
      calligraphy: 1.6, glow: 3, kaleido: 0.8
    };

    canvasArea.addEventListener('pointermove', (e) => {
      const toolName = state.currentTool;
      // On touch the ring sits under the finger — pure noise, hide it
      if (e.pointerType === 'touch' || HIDE_TOOLS.includes(toolName)) {
        preview.style.display = 'none';
        return;
      }

      // Match the on-screen ink: logical stroke width × the live zoom factor
      const rect = mainCanvas.getBoundingClientRect();
      const zoom = (rect.width > 0) ? rect.width / window.CanvasManager.getWidth() : 1;
      const size = Math.max(4, state.size * (WIDTH_MULT[toolName] || 1) * zoom);
      preview.style.display = 'block';
      preview.style.width  = size + 'px';
      preview.style.height = size + 'px';
      // Compositor-only movement — left/top would relayout at pointer rate
      preview.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;

      if (toolName === 'eraser') {
        preview.style.borderColor = 'rgba(100,100,100,0.6)';
        preview.style.background  = 'rgba(255,255,255,0.3)';
      } else {
        preview.style.borderColor = state.color;
        preview.style.background  = state.color + '22';
      }
    });

    canvasArea.addEventListener('pointerleave', () => {
      preview.style.display = 'none';
    });
  }

  // ─── Opacity Slider ──────────────────────────────────────
  function setupOpacitySlider() {
    const slider = document.getElementById('opacitySlider');
    const label  = document.getElementById('opacityLabel');
    if (!slider) return;

    slider.addEventListener('input', () => {
      const val = parseInt(slider.value, 10);
      state.opacity = val / 100;
      if (label) label.textContent = val + '%';
    });

    state.opacity = 1.0;
  }

  // ─── Smoothing Toggle ─────────────────────────────────────
  function setupSmoothingToggle() {
    const toggle = document.getElementById('smoothingToggle');
    if (!toggle) return;

    state.smoothing = true;
    toggle.addEventListener('change', () => {
      state.smoothing = toggle.checked;
    });
  }

  // ─── Sound Toggles (SFX / Music) ──────────────────────────
  function setupSoundToggles() {
    const sfxToggle = document.getElementById('sfxToggle');
    const musicToggle = document.getElementById('musicToggle');

    if (sfxToggle) {
      sfxToggle.checked = localStorage.getItem('magicart_sfx_muted') !== 'true';
      sfxToggle.addEventListener('change', () => {
        window.AudioManager.init();
        const muted = window.AudioManager.toggleSfx();
        sfxToggle.checked = !muted;
        if (!muted) window.AudioManager.play('click');
      });
    }

    if (musicToggle) {
      musicToggle.checked = localStorage.getItem('magicart_bgm_muted') !== 'true';
      musicToggle.addEventListener('change', () => {
        window.AudioManager.init();
        const muted = window.AudioManager.toggleBgm();
        musicToggle.checked = !muted;
      });
    }
  }

  // ─── Toast Notifications ──────────────────────────────────
  window.showToast = function(message, duration) {
    duration = duration || 2000;
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('exit');
      toast.addEventListener('animationend', () => toast.remove());
    }, duration);
  };

  // ─── Undo/Redo State ─────────────────────────────────────
  function updateUndoRedoState() {
    const undoBtn = document.getElementById('btn-undo');
    const redoBtn = document.getElementById('btn-redo');
    if (undoBtn) undoBtn.disabled = !window.CanvasManager.canUndo();
    if (redoBtn) redoBtn.disabled = !window.CanvasManager.canRedo();
    // Every content commit funnels through here — ideal autosave trigger
    scheduleAutosave();
  }

  // ─── Autosave (crash recovery) ───────────────────────────
  // Best-effort snapshot of the flattened canvas ~3s after each commit,
  // flushed when the tab hides. Restored (with consent) on next launch.
  const AUTOSAVE_DELAY = 3000;
  let autosaveTimer = null;

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(writeAutosave, AUTOSAVE_DELAY);
  }

  function writeAutosave() {
    if (state.isDrawing) { scheduleAutosave(); return; }  // stay off the stroke path
    if (!window.CanvasManager.isDirty()) return;          // never snapshot a blank canvas
    try {
      const fullImage = window.CanvasManager.exportDataURL();
      window.Gallery.putAutosave({ fullImage, savedAt: new Date().toISOString() })
        .catch(() => {});   // storage full / private mode — autosave is best-effort
    } catch (err) { /* best-effort */ }
  }

  function flushAutosave() {
    clearTimeout(autosaveTimer);
    writeAutosave();
  }

  // The tab hiding is the last reliable moment to persist on mobile
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAutosave();
  });
  window.addEventListener('pagehide', flushAutosave);

  /** Offer to restore the autosaved drawing on launch (skipped on first
      run while the welcome picker is up, or if drawing already started). */
  function maybeOfferRestore() {
    if (!window.Gallery.getAutosave) return;
    window.Gallery.getAutosave().then((snap) => {
      if (!snap || !snap.fullImage) return;
      if (window.CanvasManager.isDirty()) return;
      const welcome = document.getElementById('welcomeOverlay');
      if (welcome && welcome.classList.contains('visible')) return;
      showConfirmDialog(
        '🎨',
        'Keep working on your last drawing?',
        () => {
          const img = new Image();
          img.onload = () => {
            window.CanvasManager.clearCanvas();
            const cw = window.CanvasManager.getWidth();
            const ch = window.CanvasManager.getHeight();
            const scale = Math.min(cw / img.width, ch / img.height);
            const w = img.width * scale, h = img.height * scale;
            window.CanvasManager.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
            window.CanvasManager.saveState();
            updateUndoRedoState();
            window.AudioManager.play('save');
            window.showToast && window.showToast('🖌️ Back to your masterpiece!', 2000);
          };
          img.src = snap.fullImage;
        },
        {
          okLabel: 'Keep drawing!',
          cancelLabel: 'Start fresh',
          onCancel: () => { window.Gallery.clearAutosave().catch(() => {}); }
        }
      );
    }).catch(() => {});
  }

  // ─── Haptics ─────────────────────────────────────────────
  // Subtle vibration on discrete actions (Android; iOS no-ops). Never
  // per-stroke-move, and silenced with reduced motion.
  function buzz(pattern) {
    if (prefersReducedMotion.matches) return;
    if (!('vibrate' in navigator)) return;
    // Browsers block vibration before the first user gesture (init-time
    // setTool would just log a console warning) — skip until then
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try { navigator.vibrate(pattern); } catch (err) { /* ignore */ }
  }

  /** Re-trigger the popIn pulse on a toolbar button (undo/redo feedback). */
  function pulseButton(id) {
    if (prefersReducedMotion.matches) return;
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.remove('glyph-swap');
    void btn.offsetWidth;   // force reflow so the animation re-triggers
    btn.classList.add('glyph-swap');
    btn.addEventListener('animationend', () => btn.classList.remove('glyph-swap'), { once: true });
  }

  // ─── Save Celebration ────────────────────────────────────
  // A short star burst from the save button. Pointer-events: none, so it
  // never blocks drawing; skipped entirely under reduced motion (the toast,
  // check glyph and save arpeggio remain as feedback).
  let celebrationRunning = false;

  function celebrate() {
    if (prefersReducedMotion.matches || celebrationRunning) return;
    celebrationRunning = true;

    const layer = document.createElement('div');
    layer.className = 'celebration';
    layer.setAttribute('aria-hidden', 'true');

    // Radiate from the save button; if it lives in the More popover
    // (or is hidden), burst from the top-center of the canvas instead
    let cx = window.innerWidth / 2, cy = window.innerHeight / 3;
    const btn = document.getElementById('btn-save');
    if (btn) {
      const r = btn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
      }
    }

    const GLYPHS = ['⭐', '✨', '🌟', '💫'];
    for (let i = 0; i < 12; i++) {
      const star = document.createElement('span');
      star.className = 'celebration__star';
      star.textContent = GLYPHS[i % GLYPHS.length];
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const dist = 70 + Math.random() * 70;
      star.style.left = cx + 'px';
      star.style.top = cy + 'px';
      star.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      star.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      star.style.setProperty('--rot', (Math.random() * 240 - 120) + 'deg');
      star.style.setProperty('--delay', (Math.random() * 120) + 'ms');
      layer.appendChild(star);
    }

    document.body.appendChild(layer);
    setTimeout(() => {
      layer.remove();
      celebrationRunning = false;
    }, 1100);
  }

  // ─── Tool Wiggle ─────────────────────────────────────────
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function wiggleTool(toolName) {
    if (prefersReducedMotion.matches) return;
    // Wiggle the family button in the toolbar (always visible) so tool
    // selection gives feedback even when the panel is closed
    const fam = familyOf(toolName);
    const btn = fam
      ? document.getElementById('family-' + fam.id)
      : document.querySelector(`.tool-btn[data-tool="${toolName}"]`);
    if (!btn) return;
    btn.classList.remove('wiggle');
    // Force reflow so animation re-triggers
    void btn.offsetWidth;
    btn.classList.add('wiggle');
    btn.addEventListener('animationend', () => btn.classList.remove('wiggle'), { once: true });
  }

  // ─── Background Pattern ───────────────────────────────────
  function setupBackgroundPattern() {
    const btns = document.querySelectorAll('.bg-pattern-btn[data-pattern]');
    if (!btns.length) return;

    const PATTERNS = ['plain', 'dots', 'grid', 'lines', 'checkers'];

    btns.forEach(btn => {
      btn.addEventListener('click', () => {
        const pattern = btn.dataset.pattern;

        PATTERNS.forEach(p => canvasArea.classList.remove('bg-' + p));
        if (pattern !== 'plain') canvasArea.classList.add('bg-' + pattern);

        btns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        window.AudioManager.play('click');
      });
    });
  }

  // ─── Panel Toggle Button (mobile) ────────────────────────
  function setupPanelToggle() {
    const toggleBtn = document.getElementById('panelToggleBtn');
    if (!toggleBtn) return;

    toggleBtn.addEventListener('click', () => {
      openPanel();
      window.AudioManager.play('click');
    });

    window.addEventListener('resize', updateToggleVisibility);
    updateToggleVisibility();
  }

  // ─── Fullscreen ───────────────────────────────────────────
  function setupFullscreen() {
    const btn = document.getElementById('fullscreenBtn');
    if (!btn) return;

    btn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
        window.showToast('🖼️ Fullscreen mode!');
      } else {
        document.exitFullscreen();
      }
      window.AudioManager.play('click');
    });

    document.addEventListener('fullscreenchange', () => {
      btn.textContent = document.fullscreenElement ? '✕' : '⛶';
    });
  }

  // ─── Toolbar scroll affordance ────────────────────────────
  // Fade-edge mask only appears when tools actually overflow
  function updateToolbarScrollAffordance() {
    const strip = document.querySelector('.toolbar__tools');
    if (!strip) return;
    strip.classList.toggle('is-scrollable', strip.scrollWidth > strip.clientWidth + 2);
  }

  function setupToolbarScrollAffordance() {
    window.addEventListener('resize', updateToolbarScrollAffordance);
    updateToolbarScrollAffordance();
  }

  // ─── Tooltips — single fixed element, macOS-style 500ms delay ────
  function setupTooltips() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const tip = document.createElement('div');
    tip.className = 'app-tooltip';
    tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);

    let showTimer = null;
    let currentTarget = null;
    let lastTouchAt = 0;

    function hide() {
      clearTimeout(showTimer);
      currentTarget = null;
      tip.classList.remove('visible');
    }

    document.addEventListener('mouseover', (e) => {
      // Touch taps on hybrid devices fire compatibility mouseover AFTER
      // pointerup — without this guard the tooltip appears and sticks
      if (Date.now() - lastTouchAt < 1000) return;
      const target = e.target.closest('[data-tooltip]');
      if (!target || target.closest('.action-popover')) {
        hide();
        return;
      }
      if (target === currentTarget) return;
      hide();
      currentTarget = target;
      showTimer = setTimeout(() => {
        tip.textContent = target.dataset.tooltip;
        const r = target.getBoundingClientRect();
        // Measure after setting content, then clamp inside the viewport
        const tw = tip.offsetWidth;
        const x = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, window.innerWidth - tw - 8));
        tip.style.left = x + 'px';
        tip.style.top = (r.bottom + 8) + 'px';
        tip.classList.add('visible');
      }, 500);
    });

    document.addEventListener('mouseout', (e) => {
      if (currentTarget && !currentTarget.contains(e.relatedTarget)) hide();
    });
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') lastTouchAt = Date.now();
      hide();
    });
  }

  // ─── Action overflow (phones): secondary actions in a popover ────
  let closeActionPopover = null;

  function setupActionOverflow() {
    const moreBtn = document.getElementById('btn-more');
    const popover = document.getElementById('actionPopover');
    const actionsRow = document.querySelector('.toolbar__actions');
    const secondary = document.getElementById('actionsSecondary');
    const primary = document.getElementById('primaryActions');
    const bottomBar = document.getElementById('bottomBar');
    if (!moreBtn || !popover || !actionsRow || !secondary) return;

    // Below 1200px the secondary actions live in the More popover so the
    // toolbar has room for the tool families without horizontal scrolling.
    const mq = window.matchMedia('(max-width: 1199px)');
    // On PORTRAIT phones the primary actions (New/Templates/Gallery/Share)
    // move to a bottom bar so they stay one tap away while the top bar holds
    // the tools. Landscape phones skip the bar — height is precious and the
    // wide toolbar has room (mirrors the --bottom-bar-h CSS gate).
    const mqPhone = window.matchMedia('(max-width: 767px) and (min-height: 501px)');

    function close() {
      // Don't strand keyboard/AT focus inside the now-hidden popover
      if (popover.contains(document.activeElement)) {
        moreBtn.focus();
      }
      popover.classList.remove('visible');
      moreBtn.setAttribute('aria-expanded', 'false');
    }
    closeActionPopover = close;

    // Moving the wrapper preserves button order and all listeners;
    // display:contents lets children join either flex row, popover grid or
    // the bottom bar. Place secondary first so primary can anchor to it.
    function place() {
      if (mq.matches) {
        popover.appendChild(secondary);
      } else {
        actionsRow.insertBefore(secondary, moreBtn);
        close();
      }
      if (primary && bottomBar) {
        if (mqPhone.matches) {
          bottomBar.appendChild(primary);
        } else {
          const ref = actionsRow.contains(secondary) ? secondary : moreBtn;
          actionsRow.insertBefore(primary, ref);
        }
      }
    }

    moreBtn.addEventListener('click', () => {
      const open = !popover.classList.contains('visible');
      popover.classList.toggle('visible', open);
      moreBtn.setAttribute('aria-expanded', String(open));
      window.AudioManager.play('click');
    });

    // Capture phase: an outside tap dismisses the popover and is fully
    // consumed — otherwise a dismissal tap on the canvas would paint a dot
    document.addEventListener('pointerdown', (e) => {
      if (!popover.classList.contains('visible')) return;
      if (popover.contains(e.target) || moreBtn.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    }, { capture: true });

    // Choosing an action dismisses the popover. Audio toggle stays open;
    // so does the hold-gated Grown-ups button, or its "press and hold"
    // hint tap would boot the parent out of the popover mid-attempt.
    popover.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn && btn.id !== 'btn-audio' && btn.id !== 'btn-grownups') close();
    });

    onMQChange(mq, place);
    onMQChange(mqPhone, place);
    place();
  }

  // ─── Start the app ──────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();

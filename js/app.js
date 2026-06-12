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
    panelOpen: window.innerWidth >= 768,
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
    shape: 'Outline Size'
  };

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

    window.Gallery.init();
    window.Zoom.init(canvasContainer, canvasArea);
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

    // Initialize audio on first interaction
    document.addEventListener('pointerdown', initAudioOnce, { once: true });

    // Mode: restore, or show the first-run picker
    const storedMode = localStorage.getItem(MODE_KEY);
    if (storedMode === 'kids' || storedMode === 'studio') {
      applyMode(storedMode);
    } else {
      applyMode('kids');
      showWelcomeOverlay();
    }
    setupModeButton();
    setupWelcomeOverlay();

    setTool('paintbrush');

    if (window.innerWidth < 768) {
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

    console.log('✨ Magic Art Studio v2 initialized!');
  }

  function initAudioOnce() {
    window.AudioManager.init();
  }

  // ─── Experience Modes ────────────────────────────────────
  function applyMode(mode) {
    state.mode = mode;
    localStorage.setItem(MODE_KEY, mode);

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
      if (window.Zoom) window.Zoom.resetZoom();
    }

    // If the current tool is no longer available, fall back
    if (kids && !KIDS_TOOLS.includes(state.currentTool)) {
      setTool('paintbrush');
    } else {
      // Re-apply section visibility (e.g. leaving layers view)
      updatePanelSections(state.currentTool);
    }

    updateModeButton();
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

  function setupModeButton() {
    document.getElementById('btn-mode')?.addEventListener('click', () => {
      const next = state.mode === 'kids' ? 'studio' : 'kids';
      applyMode(next);
      window.AudioManager.play('click');
      window.showToast && window.showToast(
        next === 'kids' ? '🧸 Little Artists mode!' : '🎛️ Studio mode — all tools unlocked!',
        2200
      );
    });
  }

  function showWelcomeOverlay() {
    document.getElementById('welcomeOverlay')?.classList.add('visible');
  }

  function setupWelcomeOverlay() {
    const overlay = document.getElementById('welcomeOverlay');
    if (!overlay) return;
    overlay.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyMode(btn.dataset.pickMode);
        overlay.classList.remove('visible');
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

    window.CanvasManager.beginStroke();

    const ctx = activeCtx();
    if (ctx) ctx.globalAlpha = state.opacity;

    const tool = getActiveTool();
    if (tool && tool.onPointerDown) {
      tool.onPointerDown(ctx, pos.x, pos.y, { ...state });
    }

    const sfx = toolSFX[state.currentTool];
    if (sfx) window.AudioManager.play(sfx);
  }

  function onPointerMove(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    e.preventDefault();

    state.pressure = e.pressure || 0.5;
    state.shiftKey = e.shiftKey;

    const ctx = activeCtx();
    if (ctx) ctx.globalAlpha = state.opacity;

    const pos = window.CanvasManager.screenToCanvas(e.clientX, e.clientY);
    const tool = getActiveTool();

    if (tool && tool.onPointerMove) {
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

    const tool = getActiveTool();
    mainCanvas.style.cursor = (tool && tool.getCursor) ? tool.getCursor() : 'crosshair';

    if (tool && tool.onActivate) {
      tool.onActivate(activeCtx(), state);
    }

    updatePanelSections(toolName);
    updateSizePreview();
    wiggleTool(toolName);
    window.AudioManager.play('click');
  }

  function updatePanelSections(toolName) {
    const sectionColors = document.getElementById('section-colors');
    const sectionSize = document.getElementById('section-size');
    const sectionStickers = document.getElementById('section-stickers');
    const sectionShapes = document.getElementById('section-shapes');
    const sectionLayers = document.getElementById('section-layers');

    sectionColors.style.display = '';
    sectionSize.style.display = '';
    sectionStickers.style.display = 'none';
    sectionShapes.style.display = 'none';
    sectionLayers.style.display = 'none';

    panelTitle.textContent = 'Colors & Options';

    const sizeSectionTitle = document.getElementById('sizeSectionTitle');
    if (sizeSectionTitle) {
      sizeSectionTitle.textContent = SIZE_TITLES[toolName] || 'Brush Size';
    }

    if (toolName === 'stamp') {
      sectionStickers.style.display = '';
      panelTitle.textContent = 'Stickers & Options';
      if (window.innerWidth < 768 && !state.panelOpen) openPanel();
    } else if (toolName === 'shape') {
      sectionShapes.style.display = '';
      panelTitle.textContent = 'Shapes & Options';
      if (window.innerWidth < 768 && !state.panelOpen) openPanel();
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
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTool(btn.dataset.tool);
      });
    });

    document.getElementById('currentColorDot')?.addEventListener('click', () => {
      openPanel();
      window.AudioManager.play('click');
    });

    document.getElementById('btn-undo')?.addEventListener('click', () => {
      if (window.CanvasManager.undo()) {
        window.AudioManager.play('undo');
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    document.getElementById('btn-redo')?.addEventListener('click', () => {
      if (window.CanvasManager.redo()) {
        window.AudioManager.play('redo');
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    document.getElementById('btn-new')?.addEventListener('click', () => {
      showConfirmDialog('🗑️', 'Start a new drawing?', () => {
        window.CanvasManager.clearCanvas();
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
        onGalleryLoad
      );
    });

    document.getElementById('btn-templates')?.addEventListener('click', () => {
      openModal('templateModal');
    });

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
  function setupPanelEvents() {
    document.getElementById('panelClose')?.addEventListener('click', closePanel);
    panelOverlay?.addEventListener('click', closePanel);
  }

  function updateToggleVisibility() {
    const toggleBtn = document.getElementById('panelToggleBtn');
    if (!toggleBtn) return;
    if (window.innerWidth < 768) {
      toggleBtn.classList.toggle('visible', !state.panelOpen);
    } else {
      toggleBtn.classList.remove('visible');
    }
  }

  function openPanel() {
    state.panelOpen = true;
    sidePanel.classList.add('open');
    if (window.innerWidth < 768) {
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
      if (color === '#FFFFFF') btn.style.border = '1.5px solid rgba(0,0,0,0.15)';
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
      swatch.style.backgroundColor = color;
      swatch.style.color = color;
      swatch.dataset.color = color;
      swatch.title = COLOR_NAMES[i] || `Color ${i + 1}`;
      swatch.setAttribute('aria-label', COLOR_NAMES[i] || `Color ${i + 1}`);
      swatch.id = `color-${i}`;

      if (color === '#FFFFFF') {
        swatch.style.border = '1.5px solid rgba(0,0,0,0.12)';
      }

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

    cat.items.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'sticker-item';
      btn.textContent = item.emoji;
      btn.title = item.name;
      btn.setAttribute('aria-label', `${item.name} sticker`);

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

        document.querySelectorAll('.shape-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        window.AudioManager.play('click');
      });
    });

    document.getElementById('shapeFilled')?.addEventListener('change', (e) => {
      const shape = window.Tools?.Shape;
      if (shape) shape.setFilled(e.target.checked);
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
    const zoom = (window.Zoom && window.Zoom.getZoom) ? window.Zoom.getZoom() : 1;
    let popupX = rect.left + (x * zoom) + 10;
    let popupY = rect.top + (y * zoom) - 10;

    popupX = Math.min(popupX, window.innerWidth - 260);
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
      if (popup.classList.contains('visible') && !popup.contains(e.target)) {
        popup.classList.remove('visible');
      }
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
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('visible');
    modal.querySelector('.modal__close')?.focus();
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('visible');
  }

  // ─── Confirm Dialog ──────────────────────────────────────
  function showConfirmDialog(icon, message, onConfirm) {
    const dialog = document.getElementById('confirmDialog');
    document.getElementById('confirmIcon').textContent = icon;
    document.getElementById('confirmMessage').textContent = message;
    dialog.classList.add('visible');

    const cancelBtn = document.getElementById('confirmCancel');
    const okBtn = document.getElementById('confirmOk');

    function cleanup() {
      dialog.classList.remove('visible');
      cancelBtn.removeEventListener('click', onCancel);
      okBtn.removeEventListener('click', onOk);
    }

    function onCancel() { cleanup(); }
    function onOk() {
      cleanup();
      onConfirm();
    }

    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', onOk);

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
      window.showToast && window.showToast('💾 Drawing saved to gallery!', 2000);

      const btn = document.getElementById('btn-save');
      const original = btn.textContent;
      btn.textContent = '✅';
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
        window.CanvasManager.drawImage(img, 0, 0,
          window.CanvasManager.getWidth(),
          window.CanvasManager.getHeight()
        );
        window.CanvasManager.saveState();
        updateUndoRedoState();
        closeModal('galleryModal');
        window.AudioManager.play('save');
      };
      img.src = artwork.fullImage;
    });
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
      } catch (err) {
        console.error('Failed to load template:', err);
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
        if (window.CanvasManager.undo()) window.AudioManager.play('undo');
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Shift + Z = Redo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault();
        if (window.CanvasManager.redo()) window.AudioManager.play('redo');
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Y = Redo (alternate)
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        if (window.CanvasManager.redo()) window.AudioManager.play('redo');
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

    canvasArea.addEventListener('pointermove', (e) => {
      const toolName = state.currentTool;
      if (HIDE_TOOLS.includes(toolName)) {
        preview.style.display = 'none';
        return;
      }

      const size = state.size * 2;
      preview.style.display = 'block';
      preview.style.width  = size + 'px';
      preview.style.height = size + 'px';
      preview.style.left   = e.clientX + 'px';
      preview.style.top    = e.clientY + 'px';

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
  }

  // ─── Tool Wiggle ─────────────────────────────────────────
  function wiggleTool(toolName) {
    const btn = document.querySelector(`.tool-btn[data-tool="${toolName}"]`);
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

  // ─── Start the app ──────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();

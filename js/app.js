/**
 * App.js — Main entry point for Rainbow Attic
 * Wires up tools, modes, panels, modals, layers, and event handling.
 *
 * v2 highlights:
 *  - Two experience modes: 'kids' (ages 3–6, curated big-button toolkit) and
 *    'studio' (full pro-style toolkit with layers, opacity, more brushes).
 *    Defaults to Little Artist; switchable in More.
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
    color: '#9173C9',
    size: 12,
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
  const THEME_KEY = 'magicart_studio_theme';
  let paperChangeInFlight = false;

  function safeStorageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function safeStorageSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* restricted storage */ }
  }

  // ─── Color Palette (kid-friendly pastels + bold) ─────────
  const PALETTES = {
    bright: [
      ['#E98283', 'Red'], ['#EDAC6A', 'Orange'], ['#EDCE6A', 'Yellow'], ['#89B58B', 'Green'],
      ['#78BBB5', 'Teal'], ['#7BA9D2', 'Blue'], ['#9173C9', 'Purple'], ['#DF9AC2', 'Pink'],
      ['#A68570', 'Brown'], ['#4E514C', 'Charcoal'], ['#C6CAC5', 'Gray'], ['#FFFFFF', 'White']
    ],
    soft: [
      ['#F3BAB5', 'Peach'], ['#F3D0AA', 'Apricot'], ['#F3E5AB', 'Butter'], ['#C5DCAD', 'Mint'],
      ['#B6DAD4', 'Seafoam'], ['#B6D4EC', 'Sky'], ['#C8B8E1', 'Lavender'], ['#F0C2D9', 'Rose'],
      ['#CCB7A5', 'Sand'], ['#8A8E86', 'Pebble'], ['#E6E7DF', 'Cloud'], ['#FFFFFF', 'White']
    ]
  };
  let currentPalette = 'bright';
  let currentStickerCat = 'animals';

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
  const familyCurrent = { draw: 'paintbrush', magic: 'rainbow', fill: 'fill', make: 'stamp', eraser: 'eraser' };

  function familyOf(toolName) {
    return TOOL_FAMILIES.find((f) => f.tools.includes(toolName)) || null;
  }

  // The tool a family button should activate: its last-used tool if that's
  // allowed in the current mode, else the first allowed tool in the family.
  function familyTargetTool(familyId) {
    const fam = TOOL_FAMILIES.find((f) => f.id === familyId);
    if (!fam) return null;
    const cur = familyCurrent[familyId];
    // Tools with their own dock button must not take over another button.
    if (familyId === 'draw' && cur === 'crayon') return 'paintbrush';
    if (familyId === 'make' && cur === 'shape') return 'stamp';
    if (familyId === 'fill') return 'fill';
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
  const SIZE_MAX_DEFAULT = 60;

  // ─── DOM references ──────────────────────────────────────
  let canvasContainer, canvasArea, mainCanvas;
  let sidePanel, panelOverlay, panelTitle;

  function activeCtx() {
    return window.CanvasManager.getCtx();
  }

  /** Mark the chosen button(s) of a group, for eyes and screen readers alike. */
  function syncPressed(selector, isChosen) {
    document.querySelectorAll(selector).forEach((btn) => {
      const chosen = isChosen(btn);
      btn.classList.toggle('active', chosen);
      btn.setAttribute('aria-pressed', String(chosen));
    });
  }

  /** The mirror can be set from the panel or the kids' switch: keep both true. */
  function syncSymmetryUI() {
    const mode = window.CanvasManager.getSymmetry().mode;
    syncPressed('.shape-btn[data-symmetry]', (b) => b.dataset.symmetry === mode);
    document.getElementById('mirrorToggle')?.setAttribute('aria-pressed', String(mode !== 'off'));
  }

  function syncColoringControls() {
    const section = document.getElementById('section-coloring');
    if (!section) return;
    section.style.display = window.CanvasManager.getOutlineLayer?.() ? '' : 'none';
    const enabled = Boolean(window.CanvasManager.getMagicLines?.());
    syncPressed('#magicLinesToggle', () => enabled);
  }

  // ─── Initialize ──────────────────────────────────────────
  function init() {
    canvasContainer = document.getElementById('canvasContainer');
    canvasArea = document.getElementById('canvasArea');
    sidePanel = document.getElementById('sidePanel');
    panelOverlay = document.getElementById('panelOverlay');
    panelTitle = document.getElementById('panelTitle');

    // Before the first paper is cut, so that it fits the space beside the tools
    setupScreenEdges();

    // Initialize the layered canvas engine
    const cm = window.CanvasManager.init(canvasContainer);
    mainCanvas = cm.canvas;

    // The app keeps every picture as a file too: iOS may empty web storage
    const native = window.NativeBridge;
    if (native?.fs) window.Gallery.setFiles(window.ArtFiles.create(native.fs));
    native?.checkAgeRange();
    deskRecovery = window.Gallery.init().then(() => {
      window.Gallery.setDeskBridge?.({ saveDesk, loadDesk });
      window.Gallery.onBooksChanged?.(syncActiveBookUI);
      syncActiveBookUI();
      return recoverDesk();
    }).catch((error) => {
      console.error('Failed to look for the last drawing:', error);
    }).then(() => {
      deskReady = true;
      if (!state.isDrawing) syncInvitation();
      flushAutosave();   // drawing may have started without waiting
      keepEarlyArt().catch((error) => console.error('Failed to look for early drawings:', error));
    });
    window.Zoom.init(canvasContainer, canvasArea);
    window.Zoom.onPinchStart((firstMoved) => {
      textTouch = null;
      if (!state.isDrawing) return true;
      if (stroke.pen) return false;   // a hand resting beside the pen
      // A child already drawing a line can rest a second hand on the paper.
      // When two fingers land together, wait for movement before dropping a
      // tentative dot. Lifting one finger early could still be a tap to undo.
      if (state.mode === 'kids') return !firstMoved;
      interruptForPinch();
      return true;
    }, () => {
      if (state.isDrawing) cancelActiveStroke();
    });
    window.CanvasManager.onBeforeRefit(() => interruptStroke(true));
    window.CanvasManager.onPaperMoved((dx, dy, isStepGone, previousRevision) => {
      window.Tools?.Shape?.movePaper(dx, dy, isStepGone, previousRevision);
      moveTextPlacement(dx, dy);
    });
    window.Zoom.onMultiFingerTap?.(onMultiFingerTap);
    window.Zoom.onTapMissed?.(onTapMissed);
    window.Layers.init(document.getElementById('layerList'), showConfirmDialog);
    window.CanvasManager.onLayersChanged(() => {
      window.Layers.render();
      syncColoringControls();
      updateUndoRedoState();
    });
    // Also covers changes that don't re-render the panel, like layer opacity
    window.CanvasManager.onContentChanged(() => {
      setSaveStatus('Saving…', 'saving');
      scheduleAutosave();
    });

    // Build UI
    window.PaintMixer?.init?.();
    buildColorPicker();
    buildStickerPicker();
    syncColoringControls();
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
    setupStickerSize();
    setupEyedropper();
    setupCursorPreview();
    setupOpacitySlider();
    setupSmoothingToggle();
    setupSoundToggles();
    setupBackgroundPattern();
    setupPanelToggle();
    setupToolsToggle();
    setupFullscreen();
    setupTooltips();
    setupActionOverflow();
    setupVariantPopover();
    setupToolbarScrollAffordance();
    setupGrownups();
    setupArtDesk();
    setupStudioTheme();
    setupPanelCollapse();
    setupScrubRail();
    document.getElementById('activeBookBtn')?.addEventListener('click', openGallery);
    window.StarterCards?.init?.();
    document.querySelector('[data-starter="draw"]')?.addEventListener('click', () => {
      paper.freeDraw = true;
    });
    document.querySelector('[data-starter="garden"]')?.addEventListener('click', () => {
      paper.freeDraw = true;
      syncInvitation();
      showStickerCategory('garden');
      setTool('stamp');
      if (isOverlayPanel()) openPanel();
      else setPanelCollapsed(false);
      // The card is gone, so the keyboard continues in the tray it opened
      document.querySelector('#stickerGrid .sticker-item')?.focus({ preventScroll: true });
    });

    // Initialize audio on first interaction
    document.addEventListener('pointerdown', initAudioOnce, { once: true });

    // Start drawing immediately: URL override > stored preference > Little Artist.
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    const storedMode = safeStorageGet(MODE_KEY);
    if (urlMode === 'kids' || urlMode === 'studio') {
      applyMode(urlMode, { persist: false });
    } else if (storedMode === 'kids' || storedMode === 'studio') {
      applyMode(storedMode);
    } else {
      applyMode('kids');
    }
    setupModeButton();
    setupWelcomeOverlay();

    setTool('paintbrush');

    if (isOverlayPanel()) {
      closePanel();
    }

    // Reflect persisted master-mute on the toolbar button
    if (safeStorageGet('magicart_master_muted') === 'true') {
      const audioBtn = document.getElementById('btn-audio');
      if (audioBtn) {
        audioBtn.textContent = '🔇';
        audioBtn.setAttribute('aria-pressed', 'false');
        audioBtn.setAttribute('aria-label', 'Sound off');
      }
    }

    // The paper itself welcomes first-time artists; no interrupting toast.
    updateUndoRedoState();

    // The bottom action bar (phones) shrinks the canvas area after the
    // canvas was first sized — re-fit so it isn't clipped.
    requestAnimationFrame(() => window.CanvasManager.resize());

    console.log('✨ Rainbow Attic v2 initialized!');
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
      safeStorageSet(MODE_KEY, mode);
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
      syncScrubRail();
    }
    applyStudioTheme();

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
    syncSymmetryUI();
    syncColoringControls();
    // Tool widths changed — re-evaluate the scroller fade mask
    requestAnimationFrame(updateToolbarScrollAffordance);
  }

  // ─── Studio theme ────────────────────────────────────────
  let studioTheme = safeStorageGet(THEME_KEY) === 'slate' ? 'slate' : 'warm';

  /** The preference is kept in both modes but only Studio wears it. */
  function applyStudioTheme() {
    const slate = state.mode === 'studio' && studioTheme === 'slate';
    document.body.classList.toggle('theme-slate', slate);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', slate ? '#1E2024' : '#F8F7F3');
    window.NativeBridge?.setDarkChrome(slate);
    const section = document.getElementById('section-studio-theme');
    if (section) section.hidden = state.mode === 'kids';
    syncPressed('#studioThemeToggle', () => studioTheme === 'slate');
  }

  function setupStudioTheme() {
    document.getElementById('studioThemeToggle')?.addEventListener('click', () => {
      studioTheme = studioTheme === 'slate' ? 'warm' : 'slate';
      safeStorageSet(THEME_KEY, studioTheme);
      applyStudioTheme();
      window.AudioManager.play('click');
    });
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

  // Remember who opened the picker so closing returns focus to them
  let welcomeOpener = null;

  function showWelcomeOverlay() {
    const overlay = document.getElementById('welcomeOverlay');
    if (!overlay) return;
    if (!overlay.classList.contains('visible')) welcomeOpener = document.activeElement;
    overlay.classList.add('visible');
    overlay.querySelector('[data-pick-mode]')?.focus();
  }

  function closeWelcomeOverlay() {
    const overlay = document.getElementById('welcomeOverlay');
    overlay.classList.remove('visible');
    // Never leave focus stranded on a button inside the hidden picker
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
    const opener = welcomeOpener;
    welcomeOpener = null;
    if (!opener || opener === document.body) return;
    // The opener may sit in a popover or modal that has since closed
    if (opener.isConnected && !opener.closest('.action-popover:not(.visible), .modal-overlay:not(.visible)')) {
      opener.focus();
      if (document.activeElement === opener) return;
    }
    document.getElementById('btn-more')?.focus();
  }

  // ─── Grown-ups Corner ────────────────────────────────────
  // Parent-facing info screen (modes explainer + privacy + contact). Every way
  // in goes through the grown-ups check, including keyboard and assistive use.
  function setupGrownups() {
    // The iPhone and iPad app prints and shares through its own sheets
    document.body.classList.toggle('native-app', !!window.NativeBridge?.isNative);

    const modal = document.getElementById('grownupsModal');
    if (!modal) return;

    const info = modal.querySelector('.modal__body.grownups');
    const policy = document.getElementById('grownupsPolicy');
    const policyText = document.getElementById('grownupsPolicyText');
    const policyLink = document.getElementById('grownupsPolicyOpen');
    const policyBack = document.getElementById('grownupsPolicyBack');

    async function open() {
      if (!await window.ParentGate.request('open the grown-ups corner')) return;
      showPolicy(false);
      openModal('grownupsModal');
    }

    document.getElementById('welcomeGrownups')?.addEventListener('click', open);
    document.getElementById('btn-grownups')?.addEventListener('click', open);

    // The policy opens here, not in a new page: the app's web view has no tabs,
    // and leaving the page would leave the drawing.
    function showPolicy(show) {
      info.hidden = show;
      policy.hidden = !show;
    }

    async function loadPolicy() {
      if (policyText.childElementCount) return;
      try {
        const response = await fetch('./privacy.html');
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const main = page.querySelector('main');
        main.querySelectorAll('h1, .back, footer').forEach((el) => el.remove());
        // One level down: the dialog's own title is the h2 here
        main.querySelectorAll('h2').forEach((el) => {
          const heading = document.createElement('h3');
          heading.textContent = el.textContent;
          el.replaceWith(heading);
        });
        policyText.replaceChildren(...main.children);
      } catch (error) {
        console.error('Failed to load the privacy policy:', error);
        policyText.textContent = 'The privacy policy could not open just now. Please try again.';
      }
    }

    policyLink?.addEventListener('click', () => {
      showPolicy(true);
      policy.scrollTop = 0;
      policyBack.focus();
      loadPolicy();
    });
    policyBack?.addEventListener('click', () => {
      showPolicy(false);
      policyLink.focus();
    });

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
        closeWelcomeOverlay();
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

    // Capture phase: Escape and Tab belong to the picker alone, unless a
    // modal or confirm dialog is open on top of it
    document.addEventListener('keydown', (e) => {
      if (!overlay.classList.contains('visible')) return;
      if (document.querySelector('.modal-overlay.visible, .confirm-dialog.visible')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeWelcomeOverlay();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const items = [...overlay.querySelectorAll('[data-pick-mode], #welcomeGrownups')];
        const at = items.indexOf(document.activeElement);
        const step = e.shiftKey ? -1 : 1;
        // Focus from outside enters at the matching end
        const next = at === -1 ? (e.shiftKey ? items.length - 1 : 0) : (at + step + items.length) % items.length;
        items[next]?.focus();
      }
    }, true);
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

    // Whatever comes next (a new stroke, a tool, a color, undo, New) must find
    // the last stroke finished. On window: other listeners stop some of these.
    for (const type of ['pointerdown', 'click', 'keydown']) {
      window.addEventListener(type, (e) => { if (!joinsTap(e)) finishHeldStroke(); }, true);
    }
  }

  // The stroke under the finger: when it began, whether a pen draws it, its
  // last true point on the paper, and where the paper was on screen. It is
  // `held` once its finger has lifted while a second one is still down: only
  // that one shows whether they were a tap to undo.
  let stroke = null;
  let textTouch = null;   // wait for a tap before opening the keyboard
  // An interrupted stroke older than this was meant; a younger one is a palm
  // or the first finger of a gesture
  const KEEP_STROKE_MS = 150;

  /** Whether a touch lands so soon after the finger that lifted that the two
      may be one tap: three fingers rolled across the paper mean redo. */
  function joinsTap(e) {
    return e.type === 'pointerdown' && e.pointerType === 'touch' && state.isDrawing && stroke.held &&
      canvasArea.contains(e.target) && Boolean(window.Zoom.canJoinTap?.());
  }

  // Such a touch, as { down, up }, in case it turns out to be drawing after all
  let joined = null;

  function onTapMissed() {
    const touch = joined;
    finishHeldStroke();
    if (!touch) return;
    onPointerDown(touch.down);
    if (touch.up) onPointerUp(touch.up);
  }

  function onPointerDown(e) {
    if (paperChangeInFlight) return;
    if (e.pointerType === 'touch' && !e.isPrimary && window.Zoom.isNavigating()) return;
    if (joinsTap(e)) {
      joined = joined || { down: e, up: null };
      return;
    }
    if (state.isDrawing) {
      if (e.pointerId === state.activePointerId) return;
      const pen = e.pointerType === 'pen';
      if (stroke.pen && !pen) return;   // a hand resting beside the pen
      if (pen && !stroke.pen) {
        cancelActiveStroke();   // that touch was the hand: the pen takes over
      } else if (e.isPrimary && e.pointerType === stroke.pointerType) {
        // Primary means no other finger is down, so the last one was lost
        interruptStroke(false, e.timeStamp);
      } else {
        if (state.mode !== 'kids') interruptForPinch(e.timeStamp);
        return;
      }
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'pen') {
      textTouch = null;
      window.Zoom.cancelPinch?.();
    }

    e.preventDefault();

    // If a button-zoom animation is mid-flight, land it instantly so the
    // canvas isn't moving underneath the stroke
    canvasContainer.classList.remove('zoom-animated');
    document.getElementById('paperInvitation').hidden = true;

    const pos = window.CanvasManager.screenToCanvas(e.clientX, e.clientY);

    // Text tool opens the input popup instead of stroking
    if (state.currentTool === 'text') {
      if (e.pointerType === 'touch') textTouch = { id: e.pointerId, ...pos };
      else showTextPopup(pos.x, pos.y);
      return;
    }

    state.isDrawing = true;
    state.activePointerId = e.pointerId;
    stroke = {
      startedAt: e.timeStamp,
      pointerType: e.pointerType,
      pen: e.pointerType === 'pen',
      startX: e.clientX, startY: e.clientY,
      x: pos.x,
      y: pos.y,
      view: mainCanvas.getBoundingClientRect()
    };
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
    if (!['stamp', 'eyedropper', 'text', 'fill', 'shape'].includes(state.currentTool)
        && window.CanvasManager.getOutlineLayer?.()?.visible && window.CanvasManager.getMagicLines?.()) {
      window.CanvasManager.beginRegionClip?.(pos.x, pos.y);
    }

    // A tap on a handle can delete or duplicate the object immediately.
    // Don't do that, or flood the paper, with the first finger of a pinch.
    if (e.pointerType === 'touch' && ['stamp', 'shape', 'fill'].includes(state.currentTool)) {
      stroke.deferred = pos;
    }
    if (!stroke.deferred) startTool();
  }

  function startTool() {
    const { x, y } = stroke.deferred || stroke;
    stroke.deferred = null;
    const ctx = activeCtx();
    if (ctx) ctx.globalAlpha = state.opacity;
    getActiveTool()?.onPointerDown?.(ctx, x, y, { ...state });

    const sfx = toolSFX[state.currentTool];
    if (sfx) window.AudioManager.play(sfx);

    // A sticker landing deserves a tiny thump (discrete action, not a stroke)
    if (state.currentTool === 'stamp') buzz(10);
  }

  function onPointerMove(e) {
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    e.preventDefault();
    if (paperMoved()) { finishActiveStroke(); return; }

    if (Math.hypot(e.clientX - stroke.startX, e.clientY - stroke.startY) >= 6) stroke.moved = true;
    if (stroke.deferred) {
      if (!stroke.moved || window.Zoom.isPinchPending()) return;
      startTool();
    }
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
      stroke.x = pos.x;
      stroke.y = pos.y;
    }
  }

  /** The layout can move the paper before the view is refitted. A finger that
      stayed still would then draw a line across the picture. */
  function paperMoved() {
    const now = mainCanvas.getBoundingClientRect();
    const { view } = stroke;
    return Math.abs(now.left - view.left) > 0.5 || Math.abs(now.top - view.top) > 0.5 ||
      Math.abs(now.width - view.width) > 0.5;
  }

  function onPointerUp(e) {
    if (textTouch?.id === e.pointerId) {
      if (state.currentTool === 'text') showTextPopup(textTouch.x, textTouch.y);
      textTouch = null;
      return;
    }
    if (joined && e.pointerId === joined.down.pointerId) { joined.up = e; return; }
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    if (!paperMoved()) {
      const pos = window.CanvasManager.screenToCanvas(e.clientX, e.clientY);
      stroke.x = pos.x;
      stroke.y = pos.y;
    }
    if (window.Zoom.isMultiFingerTapPending?.()) {
      stroke.held = true;
      state.activePointerId = null;
      // Spray paints on a timer until it is told the finger is up
      if (state.currentTool === 'spray') getActiveTool().onPointerUp();
    } else {
      finishActiveStroke();
    }
  }

  /** Its fingers were no tap, or something else needs the paper: keep it. */
  function finishHeldStroke() {
    joined = null;
    if (!state.isDrawing || !stroke.held) return;
    finishActiveStroke();
    window.Zoom.cancelPinch?.();   // the finger still down must not undo it
  }

  /** Lift the brush at the stroke's last true point. */
  function finishActiveStroke() {
    if (stroke.deferred) startTool();
    const { x, y } = stroke;
    const pointerId = state.activePointerId;
    state.isDrawing = false;
    state.activePointerId = null;
    try { mainCanvas.releasePointerCapture(pointerId); } catch (err) { /* no-op */ }

    const ctx = activeCtx();
    const tool = getActiveTool();

    if (tool && tool.onPointerUp) {
      tool.onPointerUp(ctx, x, y, { ...state });
    }

    if (ctx) ctx.globalAlpha = 1.0;

    window.CanvasManager.endStroke();
    window.CanvasManager.saveState();
    updateUndoRedoState();
    refreshLayersIfVisible();
  }

  /** The OS took the pointer (palm rejection, gesture, alert). */
  function onPointerCancel(e) {
    if (e.pointerId === textTouch?.id) textTouch = null;
    if (e.pointerId === joined?.down.pointerId) joined = null;
    if (!state.isDrawing || e.pointerId !== state.activePointerId) return;
    interruptStroke(false, e.timeStamp);
  }

  function interruptForPinch(now) {
    // Even a long pause before the second finger lands shouldn't stamp a dot.
    if (stroke.moved) interruptStroke(false, now);
    else cancelActiveStroke();
  }

  /** End a stroke the child didn't end. What they meant to draw is kept. */
  function interruptStroke(keep, now = performance.now()) {
    if (!state.isDrawing) return;
    if (stroke.held) { finishHeldStroke(); return; }
    // The eyedropper draws nothing; finishing it would pick a color unasked
    const wanted = state.currentTool !== 'eyedropper' &&
      (keep || now - stroke.startedAt >= KEEP_STROKE_MS);
    if (wanted) finishActiveStroke();
    else cancelActiveStroke();
  }

  /** Abort the in-progress stroke and restore the layer to pre-stroke state. */
  function cancelActiveStroke() {
    joined = null;
    const ctx = activeCtx();
    const tool = getActiveTool();
    // Let the tool reset its internal stroke state (any pixels it draws are
    // wiped by abortStroke right after). Tools whose pointer-up commits
    // something other than pixels provide onPointerCancel instead.
    if (tool && tool.onPointerCancel) {
      tool.onPointerCancel();
    } else if (tool && tool.onPointerUp && ctx) {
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
    interruptStroke();

    const prevTool = getActiveTool();
    if (prevTool && prevTool.onDeactivate) {
      prevTool.onDeactivate(activeCtx(), state);
    }

    if (toolName === 'eyedropper' && state.currentTool !== 'eyedropper') {
      state.toolBeforeEyedropper = state.currentTool;
    }

    const switched = state.currentTool !== toolName;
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
    // These tools are chosen from the panel; a re-tap leaves it tucked away
    if (switched && ['stamp', 'shape', 'sparkle', 'kaleido'].includes(toolName)) setPanelCollapsed(false);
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
      const isActive = !!activeFamily && activeFamily.id === id
        && activeTool !== 'crayon' && activeTool !== 'shape';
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

  // ─── Inline brush choices ────────────────────────────────
  function createSubbrushButton(tool) {
    const variant = document.getElementById('tool-' + tool);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'subbrush-btn';
    button.dataset.subtool = tool;
    button.setAttribute('aria-label', variant?.getAttribute('aria-label') || tool);

    const svgNS = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(svgNS, 'svg');
    icon.setAttribute('class', 'studio-icon');
    icon.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svgNS, 'use');
    use.setAttribute('href', '#icon-sub-' + tool);
    icon.appendChild(use);

    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    label.textContent = variant?.querySelector('.variant-label')?.textContent || tool;
    button.append(icon, label);
    button.addEventListener('click', () => setTool(tool));
    return button;
  }

  function renderSubbrushStrip() {
    const section = document.getElementById('section-subbrushes');
    const grid = document.getElementById('subbrushGrid');
    if (!section || !grid) return;

    const family = familyOf(state.currentTool);
    const tools = family?.id === 'draw' || family?.id === 'magic'
      ? family.tools.filter(isToolAllowed) : [];
    if (tools.length < 2) {
      section.style.display = 'none';
      grid.replaceChildren();
      return;
    }

    // Keep the focused button in place when only the selection changes.
    if (grid.childElementCount !== tools.length ||
        tools.some((tool, i) => grid.children[i].dataset.subtool !== tool)) {
      const title = document.getElementById('subbrushesTitle');
      if (title) title.textContent = family.id === 'magic' ? 'Magic brush' : 'Brush style';
      grid.replaceChildren(...tools.map(createSubbrushButton));
    }
    syncPressed('#subbrushGrid .subbrush-btn', (btn) => btn.dataset.subtool === state.currentTool);
    revealSection(section);
  }

  // ─── Tool variant popover ────────────────────────────────
  let closeVariantPopover = () => {};
  let variantAnchor = null;   // { familyId, button, count } of the open popover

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

  /** A device edge to keep clear, in px. CSS owns the values (see --safe-top). */
  function safeInset(side) {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-' + side)) || 0;
  }

  // ─── Screen edges ────────────────────────────────────────
  // Folded, or open on its side, an iPhone Duo has its clock and camera in a
  // column down one edge, with room for an app's tools in the rest of it. Open
  // and upright, the clock leaves most of the top row free. CSS knows only how
  // wide such an edge is; iOS tells the app which part of it is taken.
  const EDGE_MIN = 70;        // px; every other device has narrower edges, or two alike
  const DOCK_MIN = 7 * 44;    // seven tools a small finger can hit

  /** The longest part of 0..length that none of the [start, end] spans touch. */
  function longestGap(spans, length) {
    let best = [0, 0], from = 0;
    for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0]).concat([[length, length]])) {
      if (start - from > best[1] - best[0]) best = [from, start];
      from = Math.max(from, end);
    }
    return best;
  }

  /** @param {Array<{x,y,width,height}>} taken what iOS says it covers, in page px */
  function layoutScreenEdges(taken) {
    const [top, right, bottom, left] = ['top', 'right', 'bottom', 'left'].map(safeInset);
    const width = window.innerWidth, height = window.innerHeight;
    const { classList, style } = document.body;

    let side = right >= EDGE_MIN && left < 20 ? 'right' : left >= EDGE_MIN && right < 20 ? 'left' : '';
    let gap = [0, 0];
    if (side) {
      const from = side === 'right' ? width - right : 0, to = side === 'right' ? width : left;
      // Only what stands in the column: a bar across the whole screen says nothing about it
      const told = taken.filter((r) => r.width < 2 * (to - from) && r.x < to && r.x + r.width > from)
        .map((r) => [r.y - 4, r.y + r.height + 4]);
      // Folded and on its side the camera is at the top or the bottom of the column,
      // depending on the way it was turned. Upright, the clock is always below it.
      const known = height > 500 ? [[0, 178]] : told.length ? [] : [[0, 64], [height - 64, height]];
      gap = longestGap([[0, 8], ...known, ...told, [height - Math.max(bottom, 8), height]], height);
      if (gap[1] - gap[0] < DOCK_MIN) side = '';   // no room, as with a big Live Activity
    }
    classList.toggle('rail', !!side);
    classList.toggle('rail-left', side === 'left');
    classList.toggle('rail-right', side === 'right');
    style.setProperty('--rail-top', Math.ceil(gap[0]) + 'px');
    style.setProperty('--rail-bottom', Math.ceil(height - gap[1]) + 'px');

    const inTopRow = taken.filter((r) => r.width < width / 2 && r.y < top && r.y + r.height > 0);
    const clock = Math.min(width - 150, ...inTopRow.map((r) => r.x - 8));
    const topline = top >= EDGE_MIN && left < 20 && right < 20 && clock >= 450;
    classList.toggle('topline', topline);
    style.setProperty('--clock-w', Math.ceil(width - clock) + 'px');

    // A phone on its side can be too short for one column of tools
    const dock = document.querySelector('.tool-dock');
    const isShort = window.matchMedia('(max-height: 500px) and (min-width: 560px)').matches;
    classList.toggle('dock-double', isShort && !side && dock.clientHeight < DOCK_MIN);
    layoutVariantPopover();
  }

  function setupScreenEdges() {
    let asked = 0;
    let known = [], knownFor = '';   // the last answer, and the page it was for
    const update = () => {
      const ask = ++asked;
      // Turned to its other side, a phone has the same size but other edges
      const page = [window.innerWidth, window.innerHeight, ...['top', 'right', 'bottom', 'left'].map(safeInset)].join();
      // Until iOS answers, its last answer beats a guess: the tools stay in place
      layoutScreenEdges(page === knownFor ? known : []);
      window.NativeBridge?.takenAreas?.().then((areas) => {
        if (ask !== asked) return;
        [known, knownFor] = [areas, page];
        layoutScreenEdges(areas);
      });
    };
    // The edges can change without the size of the page, and later than it
    for (const axis of ['x', 'y']) {
      const probe = document.createElement('div');
      probe.className = 'edge-probe edge-probe--' + axis;
      document.body.appendChild(probe);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(probe);
    }
    window.addEventListener('resize', update);
    window.addEventListener('takenareaschange', update);
    update();
  }

  /** Open the variant popover anchored under a family button. */
  function openVariantPopover(familyId, anchorBtn) {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop || !anchorBtn) return;
    const count = populateVariantPopover(familyId);
    if (count < 2) { closeVariantPopover(); return; }

    pop.classList.add('visible');
    anchorBtn.setAttribute('aria-expanded', 'true');
    variantAnchor = { familyId, button: anchorBtn, count };
    layoutVariantPopover();

    // Move focus into the popover for keyboard/AT users (preventScroll:
    // the popover is position:fixed, so a plain focus could scroll the page)
    const group = pop.querySelector(`.tool-variant-group[data-family="${familyId}"]`);
    if (group) {
      const first = group.querySelector('.tool-btn[data-tool]:not([hidden]).active')
        || group.querySelector('.tool-btn[data-tool]:not([hidden])');
      if (first) first.focus({ preventScroll: true });
    }
  }

  /** Size the open popover for the screen and place it by its button. */
  function layoutVariantPopover() {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop?.classList.contains('visible') || !variantAnchor) return;
    const { familyId, button: anchorBtn, count } = variantAnchor;
    if (!anchorBtn.getClientRects().length) { closeVariantPopover(); return; }

    // Lay the variants in a tidy grid (the popover is shrink-to-fit, so the
    // columns + width are set explicitly rather than via auto-fit). Shrink
    // the cell to the available width so it never overflows tiny phones.
    const margin = 8;
    const minLeft = margin + safeInset('left');
    const maxRight = window.innerWidth - margin - safeInset('right');
    const gap = 8;   // var(--space-sm)
    const pad = 16;  // popover padding (8 each side)
    const cols = Math.min(count, 5);
    const ideal = 66;
    const avail = (maxRight - minLeft) - pad - gap * (cols - 1);
    const cell = Math.max(40, Math.min(ideal, Math.floor(avail / cols)));
    const group = pop.querySelector(`.tool-variant-group[data-family="${familyId}"]`);
    if (group) group.style.gridTemplateColumns = `repeat(${cols}, ${cell}px)`;
    pop.style.maxWidth = (maxRight - minLeft) + 'px';

    // Position: centred under the button, clamped within the viewport.
    // offsetWidth is the untransformed width (popIn animates scale).
    const r = anchorBtn.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const horizontalDock = !document.body.classList.contains('rail')
      && window.matchMedia('(max-width: 767px) and (min-height: 501px)').matches;
    // Beside both columns of tools, where there are two
    const beside = document.body.classList.contains('dock-double') ? anchorBtn.closest('.tool-dock').getBoundingClientRect() : r;
    let left = horizontalDock ? r.left + r.width / 2 - pw / 2
      : document.body.classList.contains('rail-right') ? r.left - 12 - pw : beside.right + 12;
    left = Math.max(minLeft, Math.min(left, maxRight - pw));
    const top = horizontalDock ? r.top - pop.offsetHeight - 12 : Math.min(r.top, window.innerHeight - safeInset('bottom') - pop.offsetHeight - margin);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.max(margin + safeInset('top'), Math.round(top)) + 'px';
  }

  function setupVariantPopover() {
    const pop = document.getElementById('toolVariantPopover');
    if (!pop) return;

    pop.querySelectorAll('.tool-btn[data-tool]').forEach((button) => {
      if (button.querySelector('.variant-label')) return;
      const name = button.dataset.tooltip || button.getAttribute('aria-label') || button.dataset.tool;
      const label = document.createElement('span');
      label.className = 'variant-label';
      label.textContent = button.dataset.tool === 'paintbrush' ? 'Brush' : name.replace(' Brush', '').replace(' Pen', '');
      button.appendChild(label);
    });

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
    // (A resize moves the popover rather than closing it: those also fire
    // when a mobile URL bar shows or hides, which would make it flaky.)
    window.addEventListener('resize', layoutVariantPopover);
    document.addEventListener('pointerdown', (e) => {
      if (!pop.classList.contains('visible')) return;
      if (pop.contains(e.target) || e.target.closest('.dock-tool')) return;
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
    const trayWasOpen = stickerTrayOpen();
    const sectionColors = document.getElementById('section-colors');
    const sectionSize = document.getElementById('section-size');
    const sectionStickers = document.getElementById('section-stickers');
    const sectionShapes = document.getElementById('section-shapes');
    const sectionLayers = document.getElementById('section-layers');
    const sectionSparkle = document.getElementById('section-sparkle');
    const sectionKaleido = document.getElementById('section-kaleido');
    const sectionSymmetry = document.getElementById('section-symmetry');

    renderSubbrushStrip();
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
      if (showSym) syncSymmetryUI();
    }

    panelTitle.textContent = 'Make it yours';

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
    syncScrubRail();

    if (toolName === 'stamp') {
      revealSection(sectionStickers);
      panelTitle.textContent = 'Pick a sticker';
      sectionColors.style.display = 'none';
      if (isOverlayPanel() && !state.panelOpen) openPanel();
    } else if (toolName === 'shape') {
      revealSection(sectionShapes);
      panelTitle.textContent = 'Pick a shape';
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
    // The tray belongs to the stickers. Tools with choices of their own keep the panel.
    if (trayWasOpen && !['stamp', 'shape', 'sparkle', 'kaleido'].includes(toolName)) closePanel();
    else syncStickerTray();
  }

  // ─── Toolbar Events ──────────────────────────────────────
  function setupToolbarEvents() {
    // Variant buttons (in the panel) select a specific tool
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTool(btn.dataset.tool);
      });
    });

    // One tap activates a familiar tool. A second tap reveals its variants.
    document.querySelectorAll('.family-btn[data-family]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.family;
        const wasActive = btn.classList.contains('active');
        const wasOpen = btn.getAttribute('aria-expanded') === 'true';
        const target = id === 'make' && state.mode === 'kids' ? 'stamp' : familyTargetTool(id);
        if (target) setTool(target);
        // The strip lives in the options panel, which starts closed on phones.
        const strip = document.getElementById('section-subbrushes');
        if (!wasActive && strip && strip.style.display !== 'none') {
          if (isOverlayPanel() && !state.panelOpen) openPanel();
          strip.scrollIntoView({ block: 'nearest' });
        }
        if (wasActive && !wasOpen && (id !== 'make' || state.mode === 'studio')) {
          openVariantPopover(id, btn);
        }
      });
    });

    document.getElementById('currentColorDot')?.addEventListener('click', openColorPicker);

    document.getElementById('btn-undo')?.addEventListener('click', () => {
      if (state.isDrawing) return;
      if (window.CanvasManager.undo()) {
        window.AudioManager.play('undo');
        pulseButton('btn-undo');
        buzz(10);
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    document.getElementById('btn-redo')?.addEventListener('click', () => {
      if (state.isDrawing) return;
      if (window.CanvasManager.redo()) {
        window.AudioManager.play('redo');
        pulseButton('btn-redo');
        buzz(10);
      }
      updateUndoRedoState();
      refreshLayersIfVisible();
    });

    setupPaperChoices();

    document.getElementById('btn-save')?.addEventListener('click', saveArtwork);
    document.getElementById('btn-share')?.addEventListener('click', shareArtwork);

    document.getElementById('btn-gallery')?.addEventListener('click', openGallery);

    document.getElementById('btn-templates')?.addEventListener('click', () => {
      openModal('templateModal');
    });

    document.getElementById('btn-photo')?.addEventListener('click', choosePhoto);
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

  function openGallery() {
    openModal('galleryModal');
    window.Gallery.renderGallery(
      document.getElementById('galleryGrid'),
      onGalleryLoad,
      onGalleryDeleteRequest
    );
  }

  /** The badge only appears once siblings have books of their own. */
  async function syncActiveBookUI() {
    const button = document.getElementById('activeBookBtn');
    if (!button) return;
    try {
      const books = await window.Gallery.getBooks?.();
      const book = await window.Gallery.getActiveBook?.();
      button.hidden = !book || !(books?.length > 1);
      if (button.hidden) return;
      const avatar = button.querySelector('.active-book-btn__avatar');
      if (avatar) avatar.textContent = book.avatar || '';
      const name = button.querySelector('.active-book-btn__name');
      if (name) name.textContent = book.name;
      button.style.setProperty('--book-color', book.color || '');
      button.setAttribute('aria-label', 'Switch art book: ' + book.name);
    } catch (error) {
      console.warn('Art books could not be read:', error);
      button.hidden = true;
    }
  }

  /** Two fingers tap to undo, three to redo. */
  function onMultiFingerTap(fingers) {
    if (paperChangeInFlight ||
        document.querySelector('.modal-overlay.visible, #confirmDialog.visible, #welcomeOverlay.visible')) {
      finishHeldStroke();
      return;
    }
    if (state.isDrawing) {
      if (stroke.pen) return;
      cancelActiveStroke();   // two fingers tapping to undo leave no dot
    }
    const cm = window.CanvasManager;
    if (fingers === 2 && cm.canUndo()) {
      document.getElementById('btn-undo')?.click();
      window.showToast('↩️ Undo', 1000);
    } else if (fingers === 3 && cm.canRedo()) {
      document.getElementById('btn-redo')?.click();
      window.showToast('↪️ Redo', 1000);
    }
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
    document.getElementById('trayDone')?.addEventListener('click', () => {
      closePanel();
      document.getElementById('family-make')?.focus({ preventScroll: true });
      window.AudioManager.play('click');
    });
    panelOverlay?.addEventListener('click', closePanel);
    document.getElementById('magicLinesToggle')?.addEventListener('click', () => {
      window.CanvasManager.setMagicLines(!window.CanvasManager.getMagicLines?.());
      syncColoringControls();
      window.AudioManager.play('click');
    });

    // Rotation crosses the rail/overlay boundary — reconcile the panel:
    // entering overlay mode (landscape phone) tucks it away so the canvas
    // gets the screen; entering rail mode (tablet/portrait) restores it.
    onMQChange(overlayPanelMq, (e) => {
      if (e.matches) {
        // Folding in the middle of a sticker picture keeps the stickers at hand
        const keep = state.panelOpen && !isPanelCollapsed() && stickersShown();
        setPanelCollapsed(false);
        if (keep) syncStickerTray();
        else closePanel();
      } else {
        openPanel();
      }
    });

    // Folding or turning with the tray open. Its height alone changes when a
    // browser bar slides away, and that is no reason to measure again.
    let trayWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === trayWidth) return;
      trayWidth = window.innerWidth;
      moveStickerTray();
    });

    // A portrait phone rotating to landscape stays inside the overlay
    // regime (width arm → height arm), so the listener above never fires.
    // Crossing INTO a short viewport with the sheet open would leave it
    // covering most of the screen — tuck it away; landscape is canvas-first.
    onMQChange(shortViewportMq, (e) => {
      if (e.matches && state.panelOpen && isOverlayPanel() && !stickerTrayOpen()) {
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

  // ─── Sticker tray ────────────────────────────────────────
  // Where the panel would cover the paper, the stickers get a tray beside or
  // under it instead (studio.css, body.sticker-tray). It stays open until Done.
  function stickersShown() {
    return document.getElementById('section-stickers').style.display !== 'none';
  }

  function stickerTrayOpen() {
    return document.body.classList.contains('sticker-tray');
  }

  function syncStickerTray() {
    const open = isOverlayPanel() && state.panelOpen && stickersShown();
    const changed = open !== stickerTrayOpen();
    panelOverlay.classList.toggle('visible', isOverlayPanel() && state.panelOpen && !open);
    if (!changed) return;
    const cm = window.CanvasManager;
    if (open) cm.holdPaper(true);
    document.body.classList.toggle('sticker-tray', open);
    if (!open) cm.holdPaper(false);
    cm.refitView();   // now, so that no touch lands on paper that is about to move
    if (open) showCurrentTab();
  }

  /** The tray is open on another screen size: measure the space without it again,
      so that the paper suits this one. Nothing is painted in between. */
  function moveStickerTray() {
    if (!stickerTrayOpen()) return;
    const grid = document.getElementById('stickerGrid'), scrolled = grid.scrollTop;
    const cm = window.CanvasManager;
    document.body.classList.remove('sticker-tray');
    cm.holdPaper(false);
    cm.holdPaper(true);
    document.body.classList.add('sticker-tray');
    cm.refitView();
    showCurrentTab();
    grid.scrollTop = scrolled;
  }

  function openPanel() {
    if (isOverlayPanel() && toolsHidden()) return;
    state.panelOpen = true;
    syncStickerTray();   // first, so that a tray is there at once and can take the focus
    sidePanel.classList.add('open');
    updateToggleVisibility();
  }

  function closePanel() {
    state.panelOpen = false;
    sidePanel.classList.remove('open');
    syncStickerTray();
    updateToggleVisibility();
  }

  // ─── Collapsible panel (rail layout) ─────────────────────
  function isPanelCollapsed() {
    return document.body.classList.contains('panel-collapsed');
  }

  function setPanelCollapsed(collapsed) {
    const next = !!collapsed && !isOverlayPanel();
    if (next === isPanelCollapsed()) return;
    const held = document.activeElement;
    const button = document.getElementById('panelCollapseBtn');
    document.body.classList.toggle('panel-collapsed', next);
    button?.setAttribute('aria-expanded', String(!next));
    button?.setAttribute('aria-label', next ? 'Show colors and options' : 'Hide colors and options');

    // Never leave focus inside whichever of the panel and rail just went away
    if (next && sidePanel.contains(held)) {
      document.getElementById('scrubExpandBtn')?.focus();
      if (sidePanel.contains(document.activeElement)) button?.focus();
    }
    requestAnimationFrame(() => {
      window.CanvasManager.resize();
      if (!next && document.getElementById('studioScrubRail')?.contains(held) &&
          (document.activeElement === held || document.activeElement === document.body) &&
          !held.getClientRects().length) {
        button?.focus();
      }
    });
  }

  function setupPanelCollapse() {
    document.getElementById('panelCollapseBtn')?.addEventListener('click', () => {
      setPanelCollapsed(!isPanelCollapsed());
      window.AudioManager.play('click');
    });
  }

  // ─── Scrub rail (size, opacity and color while collapsed) ─
  /** Mirror the live brush onto the rail. Its size range follows the tool. */
  function syncScrubRail() {
    const size = document.getElementById('scrubSizeSlider');
    if (size) {
      size.max = String(SIZE_MAX[state.currentTool] || SIZE_MAX_DEFAULT);
      size.value = String(state.size);
    }
    const opacity = document.getElementById('scrubOpacitySlider');
    if (opacity) opacity.value = String(Math.round(state.opacity * 100));
  }

  function setupScrubRail() {
    document.getElementById('scrubSizeSlider')?.addEventListener('input', (e) => {
      state.size = parseInt(e.target.value, 10);
      const slider = document.getElementById('sizeSlider');
      if (slider) slider.value = String(state.size);
      updateSizePreview();
    });
    document.getElementById('scrubOpacitySlider')?.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      state.opacity = val / 100;
      const slider = document.getElementById('opacitySlider');
      if (slider) slider.value = String(val);
      const label = document.getElementById('opacityLabel');
      if (label) label.textContent = val + '%';
    });
    document.getElementById('scrubExpandBtn')?.addEventListener('click', () => {
      setPanelCollapsed(false);
      window.AudioManager.play('click');
    });
    document.getElementById('scrubColorBtn')?.addEventListener('click', () => {
      setPanelCollapsed(false);
      // The layers view hides the colors, so go back to the tool's own options
      const layers = document.getElementById('section-layers');
      if (layers && layers.style.display !== 'none') updatePanelSections(state.currentTool);
      const focusSwatch = () => (document.querySelector('#colorGrid .color-swatch.active')
        || document.querySelector('#colorGrid .color-swatch'))?.focus();
      focusSwatch();
      // Again once the panel has had a frame to become visible
      requestAnimationFrame(() => requestAnimationFrame(focusSwatch));
      window.AudioManager.play('click');
    });
    syncScrubRail();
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
      // setColor marks the matching swatch, if the palette has this color
      btn.addEventListener('click', () => setColor(color));
      row.appendChild(btn);
    });
    row.style.display = colorHistory.length ? '' : 'none';
  }

  // ─── Color Picker ────────────────────────────────────────
  function openColorPicker() {
    const picker = document.getElementById('colorPicker');
    if (!picker) return;
    picker.value = state.color;
    document.getElementById('colorInputWrapper')?.classList.add('visible');
    // Lay out the newly revealed input before opening its native popup,
    // otherwise its first position can be the top-left of the window.
    picker.getBoundingClientRect();
    // Keep this synchronous with the user's tap so mobile browsers allow
    // the native chooser. The visible input remains a direct-tap fallback.
    picker.click();
  }

  function buildColorPicker() {
    const grid = document.getElementById('colorGrid');
    if (!grid) return;

    grid.innerHTML = '';

    PALETTES[currentPalette].forEach(([color, name], i) => {
      const swatch = document.createElement('button');
      const chosen = color.toLowerCase() === state.color.toLowerCase();
      swatch.className = 'color-swatch' + (chosen ? ' active' : '');
      // Light swatches get a dark selection ring/check via CSS
      if (colorLuminance(color) > 0.6) swatch.classList.add('light-swatch');
      swatch.style.backgroundColor = color;
      swatch.style.color = color;
      swatch.dataset.color = color;
      swatch.title = name;
      swatch.setAttribute('aria-label', name);
      swatch.id = `color-${i}`;
      swatch.setAttribute('aria-pressed', String(chosen));

      swatch.addEventListener('click', () => setColor(color));

      grid.appendChild(swatch);
    });

    const moreBtn = document.getElementById('colorMoreBtn');
    const picker = document.getElementById('colorPicker');

    if (moreBtn) moreBtn.onclick = () => {
      if (window.PaintMixer?.open) window.PaintMixer.open(state.color, (hex) => setColor(hex));
      else openColorPicker();
    };

    if (picker) {
      picker.value = state.color;
      picker.oninput = picker.onchange = (e) => setColor(e.target.value);
    }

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
    document.documentElement.style.setProperty('--brush-color', color);
    syncPressed('[data-color]', (b) => b.dataset.color.toLowerCase() === color.toLowerCase());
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
    syncScrubRail();   // every size change comes through here
    const dot = document.getElementById('sizePreviewDot');
    if (!dot) return;

    document.querySelectorAll('[data-size]').forEach((button) => {
      const active = Number(button.dataset.size) === state.size;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    // The dot is a fixed CSS box scaled by transform, so resizing never
    // triggers layout. The preview tops out at 36 (the eraser goes to 100).
    const scale = Math.max(4, Math.min(state.size, 36)) / 36;
    dot.style.setProperty('--dot-scale', scale.toFixed(4));
    if (state.currentTool === 'eraser') {
      dot.style.background = '#FFFFFF';
      // Ring is counter-scaled so it stays about 2px on screen
      dot.style.boxShadow = `inset 0 0 0 ${(2 / scale).toFixed(2)}px rgba(0,0,0,0.3)`;
    } else {
      dot.style.background = state.color || 'var(--text-primary)';
      dot.style.boxShadow = '';
    }
  }

  // ─── Sticker Picker ──────────────────────────────────────
  function buildStickerPicker() {
    const tabs = document.getElementById('stickerTabs');
    const grid = document.getElementById('stickerGrid');
    if (!tabs || !grid) return;

    const categories = window.Stickers.getCategories();
    const categoryNames = window.Stickers.getCategoryNames();

    const categoryList = document.createElement('div');
    categoryList.id = 'stickerCategories';
    tabs.replaceChildren(categoryList);
    categoryNames.forEach((catName) => {
      const cat = categories[catName];
      const tab = document.createElement('button');
      tab.type = 'button';
      const chosen = catName === currentStickerCat;
      tab.className = 'sticker-tab' + (chosen ? ' active' : '');
      tab.setAttribute('aria-pressed', String(chosen));
      const picture = document.createElement('span');
      picture.className = 'sticker-tab__picture';
      picture.innerHTML = cat.picture; // Inline artwork from the built-in registry.
      tab.append(picture, cat.label);
      tab.dataset.category = catName;
      tab.dataset.cat = catName;

      tab.addEventListener('click', () => {
        showStickerCategory(catName);
      });

      categoryList.appendChild(tab);
    });

    renderStickerCategory(currentStickerCat);
  }

  function showStickerCategory(catName) {
    currentStickerCat = catName;
    syncPressed('.sticker-tab', (t) => t.dataset.category === catName);
    showCurrentTab();
    renderStickerCategory(catName);
  }

  /** The tabs can scroll: bring the chosen one into view. */
  function showCurrentTab() {
    const list = document.getElementById('stickerCategories');
    const tab = list?.querySelector('.sticker-tab.active');
    if (!tab) return;
    list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
    list.scrollTop = tab.offsetTop - (list.clientHeight - tab.offsetHeight) / 2;
  }

  function renderStickerCategory(categoryName) {
    const grid = document.getElementById('stickerGrid');
    if (!grid) return;

    const cat = window.Stickers.getCategory(categoryName);
    if (!cat) return;

    grid.innerHTML = '';
    grid.scrollTop = 0;

    cat.items.forEach((item, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sticker-item';
      if (item.svgId && item.svg) {
        btn.innerHTML = item.svg; // Inline artwork from the built-in Originals registry.
        btn.querySelector('svg')?.setAttribute('aria-hidden', 'true');
      } else {
        btn.textContent = item.emoji;
      }
      btn.title = item.name;
      btn.setAttribute('aria-label', `${item.name} sticker`);
      btn.setAttribute('aria-pressed', 'false');
      btn.style.setProperty('--i', i); // entrance stagger

      btn.addEventListener('click', () => {
        const stamp = window.Tools?.Stamp;
        if (stamp?.setStickerItem) stamp.setStickerItem(item);
        else if (stamp) stamp.setSticker(item.emoji);

        syncPressed('.sticker-item', (s) => s === btn);

        if (state.currentTool !== 'stamp') setTool('stamp');

        if (!state.isDrawing && stamp?.addToPaper?.(state)) updateUndoRedoState();
        window.AudioManager.play('click');
      });

      grid.appendChild(btn);
    });
  }

  // ─── Selected sticker: Smaller / Bigger ──────────────────
  function setupStickerSize() {
    const cm = window.CanvasManager;
    const controls = document.getElementById('stickerSize');
    const buttons = [
      [document.getElementById('stickerSmaller'), 0.8],
      [document.getElementById('stickerBigger'), 1.25]
    ];
    if (!controls) return;

    buttons.forEach(([button, factor]) => {
      button.addEventListener('click', () => {
        if (paperChangeInFlight || state.isDrawing) return;
        if (!cm.resizeSelectedSticker(factor)) return;
        window.AudioManager.play('click');
        buzz(10);
        updateUndoRedoState();
      });
    });

    document.getElementById('stickerRemove')?.addEventListener('click', () => {
      if (paperChangeInFlight || state.isDrawing) return;
      if (!cm.removeSelectedSticker()) return;
      window.AudioManager.play('click');
      buzz(10);
      updateUndoRedoState();
    });

    // The controls borrow the footer's place, so the paper never moves
    cm.onStickersChanged(() => {
      const selected = !!cm.getSelectedSticker();
      controls.hidden = !selected;
      controls.parentElement.classList.toggle('has-sticker', selected);
      buttons.forEach(([button, factor]) => { button.disabled = !cm.canResizeSticker(factor); });
    });
  }

  // ─── Shape Tool Panel ────────────────────────────────────
  function setupShapePanel() {
    document.querySelectorAll('.shape-btn[data-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const shape = window.Tools?.Shape;
        if (shape) shape.setShape(btn.dataset.shape);

        // Scope to shape buttons — sparkle/kaleido pickers share the class
        syncPressed('.shape-btn[data-shape]', (b) => b === btn);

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

        syncPressed('.shape-btn[data-sparkle]', (b) => b === btn);

        // Picking a style means they want to use it
        if (state.currentTool !== 'sparkle') setTool('sparkle');

        window.AudioManager.play('sparkle');
        if (isOverlayPanel()) closePanel();
      });
    });
  }

  // ─── Kaleidoscope Pattern Panel ──────────────────────────
  function setupKaleidoPanel() {
    document.querySelectorAll('.shape-btn[data-segments]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kaleido = window.Tools?.KaleidoBrush;
        if (kaleido) kaleido.setSegments(parseInt(btn.dataset.segments, 10));

        syncPressed('.shape-btn[data-segments]', (b) => b === btn);

        if (state.currentTool !== 'kaleido') setTool('kaleido');

        window.AudioManager.play('sparkle');
        if (isOverlayPanel()) closePanel();
      });
    });
  }

  /** New starts a fresh picture immediately. Resize previews the dimensions
      on the same presets and never replaces the current picture. */
  function setupPaperChoices() {
    const cm = window.CanvasManager;
    const form = document.getElementById('paperResize');
    const width = document.getElementById('paperWidth');
    const height = document.getElementById('paperHeight');
    const hint = document.getElementById('paperSizeHint');
    const choices = document.querySelectorAll('#paperModal [data-paper]');
    let original;
    let followScreen = false;

    function preview(choice) {
      followScreen = choice === 'screen';
      for (const button of choices) {
        if (form.hidden) button.removeAttribute('aria-pressed');
        else {
          const [w, h] = button.dataset.paper.split(':').map(Number);
          const selected = followScreen ? button.dataset.paper === 'screen' : width.valueAsNumber * h === height.valueAsNumber * w;
          button.setAttribute('aria-pressed', String(selected));
        }
      }
      hint.classList.remove('error');
      const pixels = (field) => Math.floor(field.valueAsNumber * cm.getDPR());
      if (followScreen) {
        width.value = original.width;
        height.value = original.height;
        hint.textContent = 'Paper follows your screen. Type a size to keep it fixed.';
      } else if (!form.checkValidity()) {
        hint.textContent = `Choose whole numbers from ${width.min} to ${width.max}.`;
      } else {
        hint.textContent = `Your picture stays centered. Export size ${pixels(width)} × ${pixels(height)} px.`;
      }
    }

    function open(resizing) {
      if (paperChangeInFlight || isConfirmOpen()) return;
      interruptStroke(true);
      form.hidden = !resizing;
      document.getElementById('paperModal').classList.toggle('resizing', resizing);
      document.getElementById('paperAction').textContent = resizing ? 'Resize canvas' : 'Pick your paper';
      document.getElementById('paperKeepNote').hidden = resizing || !cm.isDirty();
      if (resizing) {
        original = cm.getPaperSize();
        width.value = original.width;
        height.value = original.height;
      }
      preview(resizing && original.followsScreen ? 'screen' : null);
      closeActionPopover?.();
      openModal('paperModal');
      window.AudioManager.play('click');
    }

    document.getElementById('btn-new').addEventListener('click', () => open(false));
    document.getElementById('btn-resize').addEventListener('click', () => open(true));
    for (const button of choices) {
      button.addEventListener('click', () => {
        const choice = button.dataset.paper;
        const [w, h] = choice.split(':').map(Number);
        if (form.hidden) {
          closeModal('paperModal');
          startNewPaper(w / h);   // NaN for "My screen"
        } else {
          // Add margins around the current picture. Only a typed size trims them.
          if (choice !== 'screen') {
            const unit = Math.ceil(Math.max(original.width / w, original.height / h));
            width.value = w * unit;
            height.value = h * unit;
          }
          preview(choice);
        }
      });
    }
    form.addEventListener('input', () => preview());
    form.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal('paperModal');
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (form.hidden || paperChangeInFlight) return;
      try {
        if (followScreen) cm.resizePaper();
        else cm.resizePaper(width.valueAsNumber, height.valueAsNumber);
      } catch (error) {
        hint.classList.add('error');
        hint.textContent = error.message;
        return;
      }
      closeModal('paperModal');
      window.showToast('Canvas resized');
    });
  }

  /** Keep this picture in My art and lay out fresh paper. shape: width / height. */
  function startNewPaper(shape) {
    replacePaper(() => {
      window.CanvasManager.clearCanvas(shape);
      syncColoringControls();
      paper = makePaper();
      // Not a picture still waiting there to be recovered
      if (deskReady && !deskRescue) window.Gallery.clearAutosave().catch(() => {});
      window.AudioManager.play('clear');
      window.showToast('🎨 A fresh page, a new adventure!', 1800);
      updateUndoRedoState();
    });
  }

  // ─── Text Tool ───────────────────────────────────────────
  let textPlacement = { x: 0, y: 0, width: 1, height: 1 };   // and the paper's size

  function showTextPopup(x, y) {
    const popup = document.getElementById('textPopup');
    const input = document.getElementById('textInput');
    if (!popup || !input) return;

    const cm = window.CanvasManager;
    textPlacement = { x, y, width: cm.getWidth(), height: cm.getHeight() };
    popup.classList.add('visible');
    positionTextPopup();

    input.value = '';
    input.focus();
  }

  /** Paper was added around the picture: the spot moved along with it. */
  function moveTextPlacement(dx, dy) {
    const cm = window.CanvasManager;
    textPlacement = {
      x: textPlacement.x + dx, y: textPlacement.y + dy, width: cm.getWidth(), height: cm.getHeight()
    };
    positionTextPopup();
  }

  /** Keep the open popup by its spot on the paper and in sight. */
  function positionTextPopup() {
    const popup = document.getElementById('textPopup');
    if (!popup?.classList.contains('visible')) return;

    // Blank paper is rebuilt when its space changes: stay on the same spot
    const cm = window.CanvasManager;
    const width = cm.getWidth(), height = cm.getHeight();
    textPlacement = {
      x: textPlacement.x * width / textPlacement.width,
      y: textPlacement.y * height / textPlacement.height,
      width, height
    };

    const rect = mainCanvas.getBoundingClientRect();
    // Live zoom from the rect (correct even mid zoom animation)
    const zoom = (rect.width > 0) ? rect.width / width : 1;
    let popupX = rect.left + (textPlacement.x * zoom) + 10;
    let popupY = rect.top + (textPlacement.y * zoom) - 10;

    popupX = Math.max(safeInset('left') + 10, Math.min(popupX, window.innerWidth - safeInset('right') - 260));
    // Keep the popup above the software keyboard: visualViewport reports
    // the part of the page still in sight once the keyboard is up
    const seen = window.visualViewport || { offsetTop: 0, height: window.innerHeight };
    popupY = Math.min(popupY, seen.offsetTop + seen.height - safeInset('bottom') - 200);
    popupY = Math.max(popupY, seen.offsetTop + safeInset('top') + 10);

    popup.style.left = popupX + 'px';
    popup.style.top = popupY + 'px';
  }

  function setupTextTool() {
    const popup = document.getElementById('textPopup');
    const input = document.getElementById('textInput');
    const submitBtn = document.getElementById('textSubmit');

    // Folding, rotating or the keyboard moves the paper: move the popup along,
    // text and all. Observed after CanvasManager, so the view is refitted first.
    if (typeof ResizeObserver !== 'undefined') {
      const moved = new ResizeObserver(positionTextPopup);
      moved.observe(canvasArea);
      moved.observe(mainCanvas);
    }
    window.addEventListener('resize', positionTextPopup);
    window.visualViewport?.addEventListener('resize', positionTextPopup);

    document.querySelectorAll('.text-font-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncPressed('.text-font-btn', (b) => b === btn);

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
    // Layers tucked away with the collapsed panel are reopened, not dismissed
    const isShowingLayers = sectionLayers.style.display !== 'none' && !isPanelCollapsed();
    setPanelCollapsed(false);

    if (isShowingLayers) {
      updatePanelSections(state.currentTool);
    } else {
      const subbrushSection = document.getElementById('section-subbrushes');
      if (subbrushSection) subbrushSection.style.display = 'none';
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
    else syncStickerTray();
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

    document.getElementById('paperClose')?.addEventListener('click', () => {
      closeModal('paperModal');
    });

    document.getElementById('paperModal')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal('paperModal');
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
        syncSymmetryUI();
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
    if (stickerTrayOpen()) closePanel();   // another picture gets the whole space
    modal.classList.add('visible');
    const close = modal.querySelector('.modal__close');
    close?.focus();
    // With Reduce Motion the button becomes visible, and so focusable, some frames
    // later (studio.css gives everything a very short transition)
    let tries = 30;
    const again = () => {
      if (!modal.classList.contains('visible') || modal.contains(document.activeElement)) return;
      close.focus();
      if (--tries) requestAnimationFrame(again);
    };
    if (close) requestAnimationFrame(again);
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

  function isConfirmOpen() {
    return document.getElementById('confirmDialog').classList.contains('visible');
  }

  // Ask, then archive before replacing the paper. A failed save leaves the
  // current picture intact.
  function startFreshPaper(icon, message, onReady) {
    if (paperChangeInFlight || isConfirmOpen()) return;
    if (!window.CanvasManager.isDirty()) { replacePaper(onReady); return; }
    showConfirmDialog(icon, message, () => replacePaper(onReady),
      { okLabel: 'Save & start', cancelLabel: 'Keep drawing' });
  }

  /** onReady must swap the picture AND `paper` synchronously. */
  async function replacePaper(onReady) {
    if (paperChangeInFlight) return;
    paperChangeInFlight = true;
    try {
      interruptStroke(true);
      // A first Save still in flight is about to tell us this picture's ID
      if (gallerySave) await gallerySave.catch(() => {});
      // Something may still change the picture during a save (undo key, photo
      // finishing to load): archive again rather than drop that change
      for (let attempt = 0; hasUnsavedWork(); attempt++) {
        if (attempt === 3) throw new Error('Picture kept changing while saving');
        await savePaper();
      }
      onReady();
    } catch (error) {
      console.error('Failed to replace the picture:', error);
      window.showToast('Your picture is still here. Tap Save and try again.', 3000);
      setSaveStatus('Couldn’t save · picture kept', 'error');
    } finally {
      paperChangeInFlight = false;
    }
  }

  // ─── Current picture ─────────────────────────────────────
  // Which gallery record the paper belongs to, and which CanvasManager
  // revision that record holds. Replaced whenever the picture is replaced, so
  // a late callback can never mark or rename a different picture.
  const NEVER_SAVED = -1;
  let paper = makePaper();
  let gallerySave = null;   // in-flight gallery write; there is never more than one

  // `flatDate`: the date of its record if that has no layers. Opening such an
  // old picture gives it some, so only the date tells whether it is the same.
  function makePaper(galleryId, savedRevision, id, flatDate) {
    return {
      id: id || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      galleryId: galleryId ?? null,
      savedRevision: savedRevision ?? NEVER_SAVED,
      flatDate: flatDate ?? null
    };
  }

  function hasUnsavedWork() {
    return window.CanvasManager.isDirty() && window.CanvasManager.getRevision() !== paper.savedRevision;
  }

  function recoveryRecord(project, fullImage, gallerySaved) {
    return {
      fullImage, project, gallerySaved,
      paperId: paper.id,
      galleryId: paper.galleryId,
      flatDate: paper.flatDate,
      savedAt: new Date().toISOString()
    };
  }

  /** Write the paper to its own gallery record (created on the first save). */
  function savePaper() {
    if (gallerySave) return gallerySave;
    gallerySave = writePaper().finally(() => { gallerySave = null; });
    return gallerySave;
  }

  async function writePaper() {
    const cm = window.CanvasManager;
    const target = paper;
    // A half-finished stroke may still be cancelled, so never call that saved
    const revision = state.isDrawing ? NEVER_SAVED : cm.getRevision();
    const project = cm.snapshotProject();
    const fullImage = cm.exportDataURL();
    // Nor may it replace a picture still waiting in the recovery slot
    const recovery = cm.isDirty() && !state.isDrawing && deskReady && !deskRescue
      ? { ...recoveryRecord(project, fullImage, true), flatDate: null } : null;
    const id = await window.Gallery.save(
      cm.getThumbnail(200), fullImage, 'Artwork ' + new Date().toLocaleDateString(),
      { id: target.galleryId, project, recovery }
    );
    target.galleryId = id;
    target.savedRevision = revision;
    target.flatDate = null;   // the record has layers from now on
    if (recovery) autosavedRevision = revision;
    clearEarly(revision);
  }

  /** Decode a gallery/recovery record completely before any live art changes. */
  async function prepareArtwork(record) {
    if (record.project) {
      try {
        return { project: await window.CanvasManager.prepareProject(record.project), complete: true };
      } catch (error) {
        console.warn('Layers could not be opened, using the flat picture:', error);
      }
    }
    return { image: await window.CanvasManager.decodeImage(record.fullImage), complete: !record.project };
  }

  /** Whether two records hold the same picture, layers included. Only those are
      compared if there are any: flattened again, faint pixels may differ. Which
      layer was selected doesn't count. */
  function sameArtwork(a, b) {
    const content = (art) => art.project ? JSON.stringify({ ...art.project, activeLayer: 0 }) : art.fullImage;
    return content(a) === content(b);
  }

  /** Whether a gallery record still holds what a desk noted as saved there. */
  function holdsVersion(record, snap) {
    if (!snap.gallerySaved) return false;
    // Desks from before flatDate was noted have none: believe those
    if (!record.project && snap.project) return snap.flatDate === undefined || snap.flatDate === record.date;
    return sameArtwork(record, snap);
  }

  /** Which gallery record a recovered picture belongs to, unless it has been
      deleted since, and whether that record already holds this version. Either
      may have come back as an older version than the other, so look. */
  async function galleryLink(snap, prepared) {
    const id = prepared.complete ? snap.galleryId ?? null : null;
    if (id === null) return { id, saved: false };
    try {
      const record = await window.Gallery.getById(id);
      if (!record) return { id: null, saved: false };
      if (holdsVersion(record, snap)) return { id, saved: true, flatDate: record.project ? null : record.date };
      // Saving replaces an older version there, but never a newer one
      return { id: record.date > snap.savedAt ? null : id, saved: false };
    } catch (error) {
      return { id: null, saved: false };   // unknown: rather a second copy than the wrong one replaced
    }
  }

  function showArtwork(prepared) {
    const cm = window.CanvasManager;
    if (prepared.project) {
      cm.commitProject(prepared.project);
    } else {
      // Art from before editable projects: one raster layer
      const img = prepared.image;
      cm.clearCanvas();
      const cw = cm.getWidth(), ch = cm.getHeight();
      const scale = Math.min(cw / img.width, ch / img.height);
      const w = img.width * scale, h = img.height * scale;
      cm.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      cm.saveState();
    }
    syncColoringControls();
    updateUndoRedoState();
  }

  // ─── Save / Share ────────────────────────────────────────
  let savingArtwork = false;
  async function saveArtwork() {
    if (savingArtwork) return;
    savingArtwork = true;
    try {
      await savePaper();
      window.AudioManager.play('save');
      buzz([15, 40, 15]);
      celebrate();
      window.showToast && window.showToast('💾 Drawing saved to gallery!', 2000);

      pulseButton('btn-save');
      // Drawing may have continued during the write; autosave reports on that
      if (!hasUnsavedWork()) setSaveStatus('Saved to My art', 'saved');
    } catch (err) {
      console.error('Failed to save:', err);
      window.showToast && window.showToast('😢 Could not save — try again?', 2200);
      setSaveStatus('Couldn’t save · try again', 'error');
    } finally {
      savingArtwork = false;
    }
  }

  async function shareArtwork() {
    const cm = window.CanvasManager;
    // Encode while the grown-up answers: a share sheet only opens straight from
    // a tap, so nothing slow may come between OK and the sheet
    const revision = cm.getRevision();
    const encoding = cm.exportPNG();
    if (!await window.ParentGate.request('share this drawing')) return;

    const native = window.NativeBridge?.isNative;
    const title = 'My Rainbow Attic Drawing!';
    let blob = null;
    try {
      blob = await encoding;
      // A photo may have landed on the paper meanwhile
      if (cm.getRevision() !== revision) blob = await cm.exportPNG();
      if (!blob) throw new Error('The picture could not be encoded');

      if (native) {
        await window.NativeBridge.sharePNG(blob, title);
      } else if (navigator.share) {
        const file = new File([blob], 'rainbow-attic.png', { type: 'image/png' });
        await navigator.share({ title, files: [file] });
      } else {
        downloadArtwork(blob);
      }

      window.AudioManager.play('save');
    } catch (err) {
      // Closed by the family, or a share sheet is already up
      if (err.name === 'AbortError' || err.name === 'InvalidStateError') return;
      console.error('Failed to share:', err);
      // The app's web view can't download files, so there it says so instead
      if (blob && !native) downloadArtwork(blob);
      else window.showToast("😕 Couldn't share this drawing. Try again?", 2500);
    }
  }

  function downloadArtwork(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rainbow-attic-${Date.now()}.png`;
    a.click();
    // Safari reads the file after the click returns
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ─── Gallery Load ────────────────────────────────────────
  let galleryLoadRequest = 0;
  async function onGalleryLoad(artwork) {
    const request = ++galleryLoadRequest;   // the last picture tapped wins
    // Already on the paper, possibly with newer edits: reloading the stored
    // copy would put old pixels in front of the next Save
    if (artwork.id === paper.galleryId) {
      closeModal('galleryModal');
      window.showToast('🖼️ This picture is already open!', 1800);
      return;
    }
    let prepared, record;
    try {
      record = await window.Gallery.getById(artwork.id);
      if (!record) throw new Error('Artwork no longer exists');
      prepared = await prepareArtwork(record);
    } catch (error) {
      console.error('Failed to open artwork:', error);
      window.showToast('This picture couldn’t open. Your drawing is still here.', 2500);
      return;
    }
    if (request !== galleryLoadRequest || !document.getElementById('galleryModal').classList.contains('visible')) return;
    startFreshPaper('🖼️', 'Keep this picture and open your saved art?', () => {
      showArtwork(prepared);
      // If its layers couldn't be read, save edits as a new picture instead of
      // overwriting data a later version might still recover
      paper = makePaper(prepared.complete ? artwork.id : null, window.CanvasManager.getRevision(),
        null, record.project ? null : record.date);
      closeModal('galleryModal');
      window.AudioManager.play('save');
      window.showToast(prepared.complete
        ? '🖼️ Drawing loaded — keep creating!'
        : '🖼️ Opened as one flat layer. Save keeps a new copy.', prepared.complete ? 1800 : 3000);
    });
  }

  // Deleting a kid's artwork must never be a single accidental tap
  function onGalleryDeleteRequest(art, doDelete) {
    showConfirmDialog('🗑️', 'Delete this drawing forever?', async () => {
      try {
        await doDelete();
      } catch (error) {
        console.error('Failed to delete:', error);
        window.showToast('😢 Could not delete — try again?', 2200);
        return;
      }
      if (paper.galleryId === art.id) {
        // The paper outlives its record: from here on it is an unsaved picture
        paper.galleryId = null;
        paper.savedRevision = NEVER_SAVED;
        autosavedRevision = NEVER_SAVED;
        scheduleAutosave();
      }
      window.AudioManager.play('erase');
      buzz(10);
      window.showToast && window.showToast('🗑️ Drawing deleted', 1600);
    }, { okLabel: 'Delete' });
  }

  // ─── Add a Photo ─────────────────────────────────────────
  async function choosePhoto() {
    if (!await window.ParentGate.request('add a photo')) return;
    if (!window.NativeBridge?.isNative) {
      document.getElementById('photoInput')?.click();
      return;
    }
    try {
      placePhoto(await window.NativeBridge.pickPhoto());
    } catch (error) {
      console.error('Failed to pick a photo:', error);
      window.showToast("😕 Couldn't open that photo", 2200);
    }
  }

  function onPhotoChosen(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';   // let the same file be re-picked later
    placePhoto(file);
  }

  function placePhoto(file) {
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
  async function printArtwork() {
    const area = document.getElementById('printArea');
    if (!area) return;
    if (!await window.ParentGate.request('print this drawing')) return;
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
  async function onTemplateSelect(template) {
    // Prepare the page before touching the drawing, so a load error never wipes artwork.
    const prepared = document.createElement('canvas');
    // A square source avoids carrying an old viewport's letterboxing into a new page.
    prepared.width = prepared.height = Math.min(2048, Math.ceil(Math.max(innerWidth, innerHeight) * (devicePixelRatio || 1)));
    try {
      await window.Templates.renderToCanvas(template.id, prepared.getContext('2d'), prepared.width, prepared.height);
    } catch (error) {
      window.showToast('😢 That coloring page got lost. Try another?', 2200);
      return;
    }
    startFreshPaper('🖍️', 'Keep this picture and start coloring?', () => {
      window.CanvasManager.clearCanvas();
      if (typeof window.CanvasManager.setOutlineLayer === 'function') {
        window.CanvasManager.setOutlineLayer(prepared, { name: template.name, fit: 'contain' });
        window.CanvasManager.setMagicLines(state.mode === 'kids');
      } else {
        const cw = window.CanvasManager.getWidth(), ch = window.CanvasManager.getHeight();
        const size = Math.min(cw, ch);
        window.CanvasManager.drawImage(prepared, (cw - size) / 2, (ch - size) / 2, size, size);
        window.CanvasManager.saveState();
      }
      syncColoringControls();
      paper = makePaper();
      updateUndoRedoState();
      closeModal('templateModal');
      setTool('fill');
      window.showToast('🖍️ ' + template.name + ' — tap a space to color!', 2000);
      window.AudioManager.play('save');
    });
  }

  // ─── Keyboard Shortcuts ──────────────────────────────────
  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key !== 'Escape' && document.querySelector('.modal-overlay.visible, .confirm-dialog.visible, .welcome-overlay.visible')) return;

      // Ctrl/Cmd + Z = Undo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (state.isDrawing) return;
        if (window.CanvasManager.undo()) {
          window.AudioManager.play('undo');
          pulseButton('btn-undo');
        }
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Shift + Z = Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.shiftKey) {
        e.preventDefault();
        if (state.isDrawing) return;
        if (window.CanvasManager.redo()) {
          window.AudioManager.play('redo');
          pulseButton('btn-redo');
        }
        updateUndoRedoState();
        refreshLayersIfVisible();
      }

      // Ctrl/Cmd + Y = Redo (alternate)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (state.isDrawing) return;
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

      // Leave the browser's own shortcuts alone. These also work when the
      // toolbars are hidden, and Escape brings them back.
      if (!e.altKey && !state.isDrawing) {
        switch (e.key) {
          case '+': case '=': window.Zoom.zoomIn(); return;
          case '-': window.Zoom.zoomOut(); return;
          case '0': window.Zoom.resetZoom(); return;
          case '\\':
            if (!e.repeat) toggleTools();
            return;
        }
      }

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
          if (toolsHidden() && !document.querySelector('.modal-overlay.visible, #textPopup.visible')) {
            toggleTools();
            return;
          }
          document.getElementById('textPopup')?.classList.remove('visible');
          closeModal('galleryModal');
          closeModal('templateModal');
          closeModal('paperModal');
          closeModal('grownupsModal');
          if (closeActionPopover) closeActionPopover();
          if (isOverlayPanel()) closePanel();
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
      if (e.pointerType === 'touch' || e.target !== mainCanvas || HIDE_TOOLS.includes(toolName)) {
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
      syncScrubRail();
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
      sfxToggle.checked = safeStorageGet('magicart_sfx_muted') !== 'true';
      sfxToggle.addEventListener('change', () => {
        window.AudioManager.init();
        const muted = window.AudioManager.toggleSfx();
        sfxToggle.checked = !muted;
        if (!muted) window.AudioManager.play('click');
      });
    }

    if (musicToggle) {
      musicToggle.checked = safeStorageGet('magicart_bgm_muted') !== 'true';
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

  /** The starter cards wait until the last drawing has been looked for: they
      must not flash up over a picture that is about to come back. */
  function syncInvitation() {
    document.getElementById('paperInvitation').hidden = !deskReady || !!paper.freeDraw || window.CanvasManager.isDirty();
  }

  // ─── Undo/Redo State ─────────────────────────────────────
  function updateUndoRedoState() {
    const undoBtn = document.getElementById('btn-undo');
    const redoBtn = document.getElementById('btn-redo');
    if (undoBtn) undoBtn.disabled = !window.CanvasManager.canUndo();
    if (redoBtn) redoBtn.disabled = !window.CanvasManager.canRedo();
    const dirty = window.CanvasManager.isDirty();
    syncInvitation();
    if (dirty) setSaveStatus('Saving…', 'saving');
    else setSaveStatus('Let’s make something!', 'ready');
    scheduleAutosave();
  }

  // ─── Autosave (crash recovery) ───────────────────────────
  // Snapshot the layers (plus a flat picture) after 1.5 seconds of inactivity,
  // or once a child who never pauses has waited long enough; flushed when the
  // tab hides. Restored without asking on the next launch.
  // Every snapshot is taken in the same task that opens its transaction, and
  // IndexedDB runs overlapping writes in order, so storage always ends up with
  // the newest state whichever of autosave, Save or New got there first.
  const AUTOSAVE_DELAY = 1500;
  // Ink is stored within 8 s. Encoding blocks the page, so a save never runs
  // inside a stroke: the rest is time for one to end.
  const AUTOSAVE_MAX_WAIT = 6000;
  let autosaveTimer = null;
  let autosaveDue = 0;                     // latest time to store waiting changes
  let autosavedRevision = NEVER_SAVED;     // what the recovery slot holds
  let autosavingRevision = NEVER_SAVED;    // what is being written to it

  // The recovery slot may hold a picture that is not on the paper: until launch
  // has looked at it (deskReady), or because it didn't open or drawing had
  // already begun (deskRescue). Nothing may replace it before My art has a copy.
  let deskReady = false;
  let deskRecovery = Promise.resolve();
  let deskRescue = null;                   // { bookId, snap }, no snap if unreadable
  let rescuing = null;
  let earlyRevision = NEVER_SAVED;         // newest one sent to storeEarly's slot

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    const revision = window.CanvasManager.getRevision();
    const waiting = window.CanvasManager.isDirty() &&
      revision !== autosavedRevision && revision !== autosavingRevision;
    const now = performance.now();
    if (!waiting) autosaveDue = 0;
    else if (!autosaveDue) autosaveDue = now + AUTOSAVE_MAX_WAIT;
    autosaveTimer = setTimeout(writeAutosave,
      waiting ? Math.max(0, Math.min(AUTOSAVE_DELAY, autosaveDue - now)) : AUTOSAVE_DELAY);
  }

  function setSaveStatus(message, status) {
    const label = document.getElementById('saveStatus');
    if (!label) return;
    label.textContent = message;
    label.dataset.state = status;
  }

  function writeAutosave() {
    // The end of the stroke, or of the launch recovery, calls again
    if (state.isDrawing) return;
    if (!deskReady) { storeEarly(); return; }
    const cm = window.CanvasManager;
    if (!cm.isDirty()) return;
    if (deskRescue) {
      rescueDesk().then(writeAutosave, autosaveToGallery);
      return;
    }
    const revision = cm.getRevision();
    if (revision === autosavingRevision) return;   // its own callback reports
    if (revision === autosavedRevision) {
      if (document.getElementById('saveStatus')?.dataset.state === 'saving') setSaveStatus('Saved on this device', 'saved');
      return;
    }
    const settle = (message, status) => {
      if (autosavingRevision === revision) autosavingRevision = NEVER_SAVED;
      if (revision === cm.getRevision()) setSaveStatus(message, status);
    };
    autosavingRevision = revision;
    autosaveDue = 0;
    try {
      const record = recoveryRecord(cm.snapshotProject(), cm.exportDataURL(), !hasUnsavedWork());
      window.Gallery.putAutosave(record, !!gallerySave).then(() => {
        autosavedRevision = revision;
        clearEarly(revision);
        settle('Saved on this device', 'saved');
      }).catch(() => settle('Couldn’t autosave · try Save', 'error'));
    } catch (error) {
      settle('Couldn’t autosave · try Save', 'error');
    }
  }

  function flushAutosave() {
    clearTimeout(autosaveTimer);
    writeAutosave();
  }

  /** After iOS emptied web storage a launch can take long, and the app may be
      closed before it is over. Until then the picture goes to the files, to a
      slot of its own. */
  async function storeEarly() {
    const cm = window.CanvasManager;
    const revision = cm.getRevision();
    if (!window.NativeBridge?.fs || !cm.isDirty() || revision === earlyRevision) return;
    earlyRevision = revision;
    autosaveDue = 0;
    try {
      await window.Gallery.putEarly(recoveryRecord(cm.snapshotProject(), cm.exportDataURL(), false));
    } catch (error) {
      console.error('Failed to store an early drawing:', error);
      if (earlyRevision === revision) earlyRevision = 0;   // try again; an older one may be there
    }
  }

  /** The early copy has done its job once this much of the paper is stored. */
  function clearEarly(revision) {
    const early = earlyRevision;
    if (early === NEVER_SAVED || revision < early) return;
    window.Gallery.clearEarly().then(() => {
      if (earlyRevision === early) earlyRevision = NEVER_SAVED;
    }).catch((error) => console.warn('Failed to clear the early drawing:', error));
  }

  /** Bring what a launch that was cut short left behind into My art. */
  async function keepEarlyArt() {
    for (const key of await window.Gallery.listEarly()) {
      try {
        const snap = await window.Gallery.getEarly(key);
        if (snap && !await isKept(snap)) await copyToGallery(snap, snap.bookId);
        await window.Gallery.clearEarly(key);
      } catch (error) {
        console.error('Failed to keep an early drawing:', error);   // the next launch tries again
      }
    }
  }

  /** The app may have been closed after storing it and before clearing it. */
  async function isKept(snap) {
    const desk = await window.Gallery.getAutosave(snap.bookId).catch(() => null);
    if (desk?.paperId === snap.paperId && desk.savedAt >= snap.savedAt) return true;
    for (const { id, date } of await window.Gallery.listArtworks({ bookId: snap.bookId })) {
      if (date < snap.savedAt) break;   // newest first
      const record = await window.Gallery.getById(id);
      if (record && sameArtwork(record, snap)) return true;
    }
    return false;
  }

  /** The slot holds a picture that can't be copied out: leave it there. */
  function autosaveToGallery(error) {
    console.error('Failed to keep the last drawing:', error);
    if (state.isDrawing || !hasUnsavedWork()) return;
    savePaper().then(() => {
      if (!hasUnsavedWork()) setSaveStatus('Saved to My art', 'saved');
    }).catch(() => setSaveStatus('Couldn’t autosave · try Save', 'error'));
  }

  // The tab hiding is the last reliable moment to persist on mobile. The
  // finger may still be down, and its stroke would go with the page.
  function leavePage() {
    interruptStroke(true);
    flushAutosave();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leavePage();
  });
  window.addEventListener('pagehide', leavePage);

  /** Put the last drawing back on the paper at launch. Nothing is asked: a
      child who can't read yet can't answer for their picture. */
  async function recoverDesk() {
    const cm = window.CanvasManager;
    const bookId = window.Gallery.getActiveBookId?.();
    const untouched = () => !cm.isDirty() && !cm.canUndo() && !cm.canRedo() && !state.isDrawing;
    let snap = null;
    try {
      snap = await window.Gallery.getAutosave(bookId);
    } catch (error) {
      console.error('Failed to read the last drawing:', error);
      deskRescue = { bookId, snap };
      return;
    }
    if (!snap?.fullImage) return;
    // Already drawing: that picture stays, and autosave keeps this one first
    if (!untouched() || paperChangeInFlight) {
      deskRescue = { bookId, snap };
      return;
    }
    paperChangeInFlight = true;   // no drawing while the picture is decoding
    try {
      const prepared = await prepareArtwork(snap);
      const link = await galleryLink(snap, prepared);
      // Something reached the paper meanwhile (a photo): never draw over it
      if (!untouched()) { deskRescue = { bookId, snap }; return; }
      showArtwork(prepared);
      paper = makePaper(link.id, link.saved ? cm.getRevision() : NEVER_SAVED,
        prepared.complete ? snap.paperId : null, link.flatDate);
      if (prepared.complete) autosavedRevision = cm.getRevision();
      else deskRescue = { bookId, snap };   // its layers are only in the slot
    } catch (error) {
      console.error('Failed to restore the last drawing:', error);
      deskRescue = { bookId, snap };
      window.showToast('😕 Couldn’t open your last drawing', 2500);
    } finally {
      paperChangeInFlight = false;
    }
  }

  /** Copy the picture waiting in the recovery slot into My art. */
  function rescueDesk() {
    if (!deskRescue) return Promise.resolve();
    rescuing = rescuing || (async () => {
      const rescue = deskRescue;
      const snap = rescue.snap || await window.Gallery.getAutosave(rescue.bookId);
      if (snap?.fullImage) await keepCopy(snap, rescue.bookId);
      if (deskRescue === rescue) deskRescue = null;
    })().finally(() => { rescuing = null; });
    return rescuing;
  }

  async function keepCopy(snap, bookId) {
    if (snap.gallerySaved && snap.galleryId != null) {
      const record = await window.Gallery.getById(snap.galleryId);
      if (record && holdsVersion(record, snap)) return;
    }
    // Always a new record: another version in My art is left as it is. The
    // slot learns of the copy in the same write, so no second one is made.
    await copyToGallery(snap, bookId, { ...snap, gallerySaved: true });
  }

  async function copyToGallery(snap, bookId, recovery) {
    let thumbnail = snap.fullImage;   // better than nothing if it won't decode
    try {
      const image = await window.CanvasManager.decodeImage(snap.fullImage);
      const small = document.createElement('canvas');
      const scale = Math.min(1, 200 / Math.max(image.width, image.height));
      small.width = Math.max(1, Math.round(image.width * scale));
      small.height = Math.max(1, Math.round(image.height * scale));
      small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
      thumbnail = small.toDataURL('image/png');
    } catch (error) {
      console.warn('Keeping a picture that can’t be shown right now:', error);
    }
    await window.Gallery.save(thumbnail, snap.fullImage,
      'Artwork ' + new Date(snap.savedAt || Date.now()).toLocaleDateString(),
      { project: snap.project, recovery, bookId });
  }

  // ─── Art book desk bridge ────────────────────────────────
  // Each sibling's book keeps its own desk in its recovery slot. Gallery calls
  // saveDesk, switches books, then loadDesk; neither one ever asks anything.

  /** Put the paper away in the outgoing book. Rejecting aborts the switch. */
  async function saveDesk(outgoingBookId) {
    const cm = window.CanvasManager;
    await deskRecovery;   // this book's own picture may still be on its way
    const wasInFlight = paperChangeInFlight;
    paperChangeInFlight = true;
    try {
      clearTimeout(autosaveTimer);
      interruptStroke(true);
      // A first Save still in flight is about to tell us this picture's ID
      if (gallerySave) await gallerySave.catch(() => {});
      // A photo may finish loading mid-write: store again rather than drop it
      let revision;
      for (let attempt = 0; revision !== cm.getRevision(); attempt++) {
        if (attempt === 3) throw new Error('Picture kept changing while saving');
        if (cm.isDirty() && deskRescue) {
          await rescueDesk().catch((error) => console.error('Failed to keep the last drawing:', error));
        }
        revision = cm.getRevision();
        if (deskRescue) {
          // That picture has to stay in the slot, so this one goes to My art
          if (hasUnsavedWork()) await savePaper();
        } else if (cm.isDirty()) {
          const record = recoveryRecord(cm.snapshotProject(), cm.exportDataURL(), !hasUnsavedWork());
          await window.Gallery.putAutosave(record, false, outgoingBookId);
        } else {
          await window.Gallery.clearAutosave(outgoingBookId);
        }
      }
      // A stray autosave before loadDesk must not copy this into the next book
      clearTimeout(autosaveTimer);
      autosavedRevision = revision;
      clearEarly(revision);
    } catch (error) {
      scheduleAutosave();   // the switch is off: resume the cleared autosave
      throw error;
    } finally {
      paperChangeInFlight = wasInFlight;
    }
  }

  /** Lay out the incoming book's paper. The other picture never stays behind. */
  async function loadDesk(incomingBookId) {
    const cm = window.CanvasManager;
    const wasInFlight = paperChangeInFlight;
    paperChangeInFlight = true;   // no drawing while the picture is decoding
    try {
      let snap = null;
      let prepared = null;
      let failed = false;
      try {
        snap = await window.Gallery.getAutosave(incomingBookId);
        if (snap?.fullImage) prepared = await prepareArtwork(snap);
      } catch (error) {
        console.error('Failed to open the art book’s drawing:', error);
        failed = true;
      }
      const link = prepared && await galleryLink(snap, prepared);

      // No awaits from here: the picture and `paper` change together
      clearTimeout(autosaveTimer);
      autosavedRevision = autosavingRevision = NEVER_SAVED;
      galleryLoadRequest++;   // a picture still opening was for the other desk
      document.getElementById('textPopup')?.classList.remove('visible');
      cm.clearCanvas();       // also empties undo and redo
      if (prepared) {
        try {
          showArtwork(prepared);
        } catch (error) {
          console.error('Failed to show the art book’s drawing:', error);
          failed = true;
          prepared = null;
          cm.clearCanvas();
        }
      }
      paper = prepared
        ? makePaper(link.id, link.saved ? cm.getRevision() : NEVER_SAVED,
          prepared.complete ? snap.paperId : null, link.flatDate)
        : makePaper();
      // What didn't open, or only opened flat, is still whole in the slot
      deskRescue = failed || (prepared && !prepared.complete) ? { bookId: incomingBookId, snap } : null;
      updateUndoRedoState();
      syncColoringControls();
      refreshLayersIfVisible();
      if (failed) window.showToast('😕 Couldn’t open that drawing. Here’s fresh paper.', 2500);
    } finally {
      paperChangeInFlight = wasInFlight;
    }
  }

  // ─── Haptics ─────────────────────────────────────────────
  // Subtle vibration on discrete actions (Android and the iOS app). Never
  // per-stroke-move, and silenced with reduced motion.
  function buzz(pattern) {
    if (prefersReducedMotion.matches) return;
    // Browsers block vibration before the first user gesture (init-time
    // setTool would just log a console warning) — skip until then
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (window.NativeBridge?.isNative) {
      window.NativeBridge.haptic(Array.isArray(pattern) ? 'success' : 'light');
      return;
    }
    if (!('vibrate' in navigator)) return;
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

        syncPressed('.bg-pattern-btn[data-pattern]', (b) => b === btn);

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

  // ─── Drawing with the tools out of the way ───────────────
  function toolsHidden() {
    return document.body.classList.contains('tools-hidden');
  }

  function toggleTools() {
    interruptStroke(true);
    window.Zoom.cancelPinch();
    closeActionPopover?.();
    closeVariantPopover();
    if (isOverlayPanel()) closePanel();
    const hidden = document.body.classList.toggle('tools-hidden');
    const toggle = document.getElementById('toolsToggle');
    toggle.setAttribute('aria-expanded', String(!hidden));
    document.getElementById('toolsToggleLabel').textContent = hidden ? 'Show tools' : 'Hide tools';
    toggle.focus({ preventScroll: true });
    window.CanvasManager.resize();
  }

  function setupToolsToggle() {
    document.getElementById('toolsToggle').addEventListener('click', toggleTools);
  }

  // ─── Fullscreen ───────────────────────────────────────────
  function setupFullscreen() {
    const btn = document.getElementById('fullscreenBtn');
    if (!btn) return;
    if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) {
      btn.hidden = true;
      return;
    }

    btn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => window.showToast('Fullscreen isn’t available here.'));
      } else {
        document.exitFullscreen();
      }
      window.AudioManager.play('click');
    });

    document.addEventListener('fullscreenchange', () => {
      btn.textContent = document.fullscreenElement ? '✕' : '⛶';
      btn.dataset.tooltip = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
      btn.setAttribute('aria-label', btn.dataset.tooltip);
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
    const primary = document.getElementById('primaryActions');
    const secondary = document.getElementById('actionsSecondary');
    const mobile = window.matchMedia('(max-width: 767px), (max-height: 500px)');
    function close() {
      if (popover.contains(document.activeElement)) moreBtn.focus();
      popover.classList.remove('visible');
      moreBtn.setAttribute('aria-expanded', 'false');
    }
    closeActionPopover = close;
    function place() {
      for (const id of ['btn-new']) {
        const button = document.getElementById(id);
        if (mobile.matches) popover.insertBefore(button, secondary);
        else primary.insertBefore(button, document.getElementById('btn-templates'));
      }
      close();
    }
    moreBtn.addEventListener('click', () => {
      const open = !popover.classList.contains('visible');
      closeVariantPopover();
      popover.classList.toggle('visible', open);
      moreBtn.setAttribute('aria-expanded', String(open));
      window.AudioManager.play('click');
    });
    document.addEventListener('pointerdown', (event) => {
      if (!popover.classList.contains('visible') || popover.contains(event.target) || moreBtn.contains(event.target)) return;
      if (event.target.closest('#mainCanvas')) { event.preventDefault(); event.stopPropagation(); }
      close();
    }, { capture: true });
    popover.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button && !['btn-audio', 'btn-grownups'].includes(button.id)) close();
    });
    onMQChange(mobile, place);
    place();
  }

  // ─── A few big, direct controls for little artists ─────────────
  function setupArtDesk() {
    document.querySelectorAll('[data-size]').forEach((button) => {
      button.addEventListener('click', () => {
        state.size = Number(button.dataset.size);
        document.getElementById('sizeSlider').value = state.size;
        updateSizePreview();
        window.AudioManager.play('click');
      });
    });
    document.querySelectorAll('[data-palette]').forEach((button) => {
      button.addEventListener('click', () => {
        currentPalette = button.dataset.palette;
        document.querySelectorAll('[data-palette]').forEach((tab) => {
          tab.classList.toggle('active', tab === button);
          tab.setAttribute('aria-pressed', String(tab === button));
        });
        buildColorPicker();
      });
    });
    const pocket = document.getElementById('pocketPalette');
    PALETTES.bright.slice(0, 8).filter((entry) => entry[1] !== 'Teal').forEach(([color, name]) => {
      const button = document.createElement('button');
      button.className = 'pocket-color' + (color === state.color ? ' active' : '');
      button.dataset.color = color;
      button.style.setProperty('--color', color);
      button.setAttribute('aria-label', name + ' quick color');
      button.setAttribute('aria-pressed', String(color === state.color));
      button.innerHTML = '<span aria-hidden="true"></span>';
      button.addEventListener('click', () => setColor(color));
      pocket.appendChild(button);
    });
    const moreColors = document.createElement('button');
    moreColors.className = 'pocket-color pocket-more';
    moreColors.textContent = '🎨';
    moreColors.setAttribute('aria-label', 'More colors and brush options');
    moreColors.addEventListener('click', openPanel);
    pocket.appendChild(moreColors);

    const mirror = document.createElement('button');
    mirror.id = 'mirrorToggle';
    mirror.className = 'mirror-toggle';
    mirror.setAttribute('aria-label', 'Magic mirror — draw on both sides');
    mirror.setAttribute('aria-pressed', 'false');
    mirror.innerHTML = '<span aria-hidden="true">🦋</span> Magic mirror <span class="mirror-switch" aria-hidden="true"></span>';
    mirror.addEventListener('click', () => {
      const enabled = window.CanvasManager.getSymmetry().mode === 'off';
      window.CanvasManager.setSymmetry(enabled ? 'vertical' : 'off');
      syncSymmetryUI();
      window.showToast(enabled ? '🦋 Draw one side. Watch both sides!' : '🖌️ Mirror off', 1800);
    });
    document.getElementById('section-symmetry').appendChild(mirror);

    const ideas = [
      ['🌼', 'A flower taller than a house'], ['🐱', 'A cat with a rainbow tail'],
      ['🚀', 'A rocket going to the moon'], ['🍦', 'The silliest ice cream ever'],
      ['🐟', 'A fish with polka dots'], ['🏡', 'A tiny house for a ladybug'],
      ['🦋', 'A butterfly in your favorite colors'], ['👾', 'A friendly, funny monster'],
      ['🌈', 'A rainbow for someone you love'], ['🌳', 'A tree that grows candy'],
      ['⭐', 'A sky full of sleepy stars'], ['🐻', 'A teddy bear having a picnic'],
      ['🌻', 'What lives in this garden?']
    ];
    let ideaIndex = -1;
    document.getElementById('ideaButton').addEventListener('click', () => {
      // Advance by a random nonzero offset, so the prompt never repeats immediately.
      ideaIndex = (ideaIndex + 1 + Math.floor(Math.random() * (ideas.length - 1))) % ideas.length;
      const [emoji, prompt] = ideas[ideaIndex];
      document.getElementById('ideaEmoji').textContent = emoji;
      document.getElementById('ideaText').textContent = prompt;
      document.getElementById('ideaButton').setAttribute('aria-label', prompt + '. Tap for another idea.');
      if (!document.getElementById('ideaText').getClientRects().length) {
        window.showToast(emoji + ' ' + prompt, 3000);
      }
      window.AudioManager.play('click');
    });

    // Keep hidden dialogs out of the tab order, and keep focus inside open dialogs.
    document.addEventListener('keydown', (event) => {
      const modal = document.querySelector('.modal-overlay.visible');
      if (!modal || document.getElementById('confirmDialog').classList.contains('visible')) return;
      if (event.key === 'Tab') {
        const buttons = [...modal.querySelectorAll('button, a[href], input, [tabindex="0"]')]
          .filter((element) => !element.disabled && element.getClientRects().length);
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    });
  }

  // ─── Start the app ──────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    try { init(); } finally { document.body.classList.remove('starting'); }
  });
})();

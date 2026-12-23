/* Run on fresh, blank localhost paper in Studio (desktop) and Little Artist (phone).
   npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
   npx agent-browser eval --stdin < tests/wave1-living-ui.browser.js */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const onScreen = el => {
    if (!el || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth &&
      r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).visibility === 'visible';
  };
  const canTap = el => {
    if (!onScreen(el) || el.disabled || getComputedStyle(el).pointerEvents === 'none') return false;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
  const tapTarget = el => {
    if (!canTap(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 44 && r.height >= 44;
  };

  for (let attempt = 0; attempt < 100 && !window.CanvasManager?.getCanvas(); attempt++) await wait(50);
  const cm = window.CanvasManager;
  if (!cm?.getCanvas()) throw new Error('Drawing app did not initialize');
  await wait(500); // Let the initial canvas resize and dock animation finish.
  if (cm.isDirty() || cm.isStrokeActive()) throw new Error('Start with blank paper in a fresh session.');

  const originalTool = $('#toolVariantPopover .tool-btn.active') || $('.dock-tool.active');
  const panelOpen = $('#sidePanel').classList.contains('open');
  const picker = $('#colorPicker');
  const originalColor = picker.value;
  const audio = window.AudioManager;
  audio.init(); // Load the persisted preference before the first synthetic pointerdown.
  const muted = audio.getMasterMuted();
  const muteKey = 'magicart_master_muted';
  const mutePref = localStorage.getItem(muteKey);
  let magicTool;
  try {
    if (!muted) audio.toggleMute();
    assert(typeof window.StarterCards?.speak === 'function', 'StarterCards exposes its speech API');
    assert(audio.getMasterMuted() && window.StarterCards.speak('Test') === false, 'Master mute suppresses starter speech');

    const cards = $$('#paperInvitation .starter-card');
    assert(cards.length > 0 && cards.every(card => tapTarget(card) && card.tabIndex >= 0 &&
      (card.getAttribute('aria-label') || card.getAttribute('aria-labelledby') || card.textContent.trim())),
      'Starter cards are named, focusable and visible with at least 44 × 44 px targets');
    // WebKit gives VoiceOver a wrong box for cards under a transform, and only
    // the iPad simulator test would notice
    assert(getComputedStyle($('#paperInvitation')).transform === 'none', 'The starter cards are not under a transform');

    if (innerWidth < 768) {
      for (const id of ['btn-templates', 'btn-gallery']) {
        const button = $('#' + id);
        assert(button?.closest('#toolbar') && !button.closest('#actionPopover') && tapTarget(button),
          id + ' is directly available in the phone toolbar at 44 × 44 px or larger');
      }
      const toolbar = $('#toolbar');
      assert(document.documentElement.scrollWidth <= innerWidth && toolbar.scrollWidth <= toolbar.clientWidth,
        'Phone layout and toolbar have no horizontal overflow');
    }

    const brushColor = () => getComputedStyle(document.documentElement).getPropertyValue('--brush-color').trim().toLowerCase();
    const before = brushColor();
    const swatch = $$('#colorGrid [data-color]').find(btn => btn.dataset.color.toLowerCase() !== originalColor);
    swatch.click();
    assert(brushColor() !== before && brushColor() === swatch.dataset.color.toLowerCase(), 'Palette selection updates --brush-color');
    for (const name of ['brush', 'crayon', 'shapes', 'fill']) {
      assert($('svg defs #icon-' + name)?.outerHTML.includes('var(--brush-color'), name + ' dock icon uses the brush color');
    }

    $('#tool-paintbrush').click();
    const canvas = $('#mainCanvas');
    const r = canvas.getBoundingClientRect();
    const pointer = type => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 71,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
      button: 0, buttons: type === 'pointerdown' ? 1 : 0, pressure: .7
    }));
    const blank = cm.exportDataURL();
    try {
      pointer('pointerdown');
      assert(cm.isStrokeActive() && $('#paperInvitation').hidden, 'Drawing hides the invitation immediately on pointerdown');
    } finally {
      pointer('pointercancel'); // Restore the layer without adding a test stroke to history.
    }
    assert(!cm.isStrokeActive() && cm.exportDataURL() === blank && !$('#paperInvitation').hidden,
      'Cancelling the test stroke restores blank paper and its invitation');

    const magic = $('#family-magic');
    const popover = $('#toolVariantPopover');
    const selectionMatches = tool => {
      const buttons = $$('#subbrushGrid .subbrush-btn');
      return buttons.some(btn => btn.dataset.subtool === tool) && buttons.every(btn => {
        const active = btn.dataset.subtool === tool;
        return btn.classList.contains('active') === active && btn.getAttribute('aria-pressed') === String(active);
      });
    };
    const drawTools = document.body.classList.contains('mode-kids')
      ? ['paintbrush', 'crayon']
      : ['paintbrush', 'pencil', 'marker', 'highlighter', 'crayon', 'calligraphy', 'watercolor'];
    const brushes = $$('#subbrushGrid .subbrush-btn');
    assert(brushes.length === drawTools.length && selectionMatches('paintbrush') &&
      brushes.every((btn, i) => btn.dataset.subtool === drawTools[i] &&
        btn.querySelector('svg use')?.getAttribute('href') === '#icon-sub-' + drawTools[i]),
      'Brush styles show the allowed drawing tools with their SVG icons');
    $('#family-fill').click();
    assert(!$('#section-subbrushes').getClientRects().length, 'Fill hides the brush strip');

    magic.click();
    await wait(550); // Let the overlay slide in and the temporary tool wiggle finish.
    magicTool = $('#toolVariantPopover [data-family="magic"] .tool-btn.active');
    const sparkle = $('#subbrushGrid .subbrush-btn[data-subtool="sparkle"]');
    assert(magic.classList.contains('active') && !popover.classList.contains('visible') &&
      onScreen($('#section-subbrushes')) && canTap(sparkle), 'One tap on Magic reveals inline brushes');
    assert(magicTool && selectionMatches(magicTool.dataset.tool), 'Inline selection matches the active Magic brush');
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      assert(getComputedStyle(magic).transform !== 'none', 'Active dock tool slides out of its tray');
    }

    sparkle.click();
    assert($('#tool-sparkle').classList.contains('active') && selectionMatches('sparkle'),
      'Choosing Sparkle switches the tool and updates the pressed state');
    const variants = $$('#toolVariantPopover .tool-btn');
    assert(variants.length > 0 && variants.every(btn => {
      const symbol = '#icon-sub-' + btn.dataset.tool;
      return btn.querySelector('svg use')?.getAttribute('href') === symbol && $(symbol);
    }), 'Every variant button contains an SVG icon');
    if ($('#panelOverlay').classList.contains('visible')) $('#panelClose').click();
    magic.click();
    const icons = $$('#toolVariantPopover [data-family="magic"] .tool-btn:not([hidden]) svg');
    assert(popover.classList.contains('visible') && icons.length > 0 && icons.every(icon => icon.getBoundingClientRect().width > 0),
      'The Magic popover renders its SVG icons');
  } finally {
    magicTool?.click();
    originalTool.click();
    if ($('#sidePanel').classList.contains('open') !== panelOpen) $(panelOpen ? '#panelToggleBtn' : '#panelClose').click();
    if (picker.value !== originalColor) {
      picker.value = originalColor;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (audio.getMasterMuted() !== muted) audio.toggleMute();
    if (mutePref === null) localStorage.removeItem(muteKey);
    else localStorage.setItem(muteKey, mutePref);
  }
  return { passed: results.length, checks: results };
})();

/* Accessibility and UI-polish checks for a DISPOSABLE localhost session with fresh storage.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'     (and again with ?mode=studio)
        npx agent-browser eval --stdin < tests/ui-a11y.browser.js
   Meant to pass on desktop, tablet and phone viewports, portrait and landscape.
   Puts back what it changes and never clears storage.
   Contract failures are collected, so one run reports every broken expectation. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const failures = [];
  const check = (condition, message, detail) => {
    if (condition) results.push(message);
    else failures.push(detail === undefined ? message : `${message} (got ${JSON.stringify(detail)})`);
    return !!condition;
  };
  const must = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const click = (selector) => {
    const el = $(selector);
    must(el, 'Missing control: ' + selector);
    el.click();
  };
  for (let attempt = 0; attempt < 100 && !window.CanvasManager?.getCanvas(); attempt++) await wait(50);
  must(window.CanvasManager?.getCanvas(), 'Drawing app did not initialize');
  const cm = window.CanvasManager;
  await wait(500); // initial layout resize
  const studio = document.body.classList.contains('mode-studio');
  const overlayPanel = matchMedia('(max-width: 767px), (max-height: 500px)').matches;

  // ── Pressed state ────────────────────────────────────────
  const label = (el) => el.id || el.getAttribute('aria-label') || el.textContent.trim();
  // Buttons whose aria-pressed is missing or disagrees with what the eye sees.
  const outOfStep = (selector) => $$(selector)
    .filter((el) => el.getAttribute('aria-pressed') !== String(el.classList.contains('active')))
    .map((el) => [label(el), el.getAttribute('aria-pressed'), el.classList.contains('active')]);
  const pressed = (selector) => $$(selector).filter((el) => el.getAttribute('aria-pressed') === 'true');
  const inStep = (selector, message) => {
    const wrong = outOfStep(selector);
    check($$(selector).length > 0 && wrong.length === 0, message, wrong);
  };
  // Click each button of a group: it, and only it, must end up pressed.
  const choosesOne = (selector, name, also) => {
    const wrong = [];
    const buttons = $$(selector);
    for (const button of buttons) {
      button.click();
      const on = pressed(selector);
      if (on.length !== 1 || on[0] !== button || outOfStep(selector).length || (also && !also(button))) {
        wrong.push([label(button), on.map(label)]);
      }
    }
    check(buttons.length > 1 && wrong.length === 0, `${name}: clicking a choice presses exactly that one`, wrong);
  };

  const GROUPS = {
    'Tool buttons': '.tool-dock .dock-tool, .tool-btn[data-tool]',
    'Palette tabs': '.palette-tab',
    'Color swatches': '.color-swatch',
    'Quick colors': '.pocket-color[data-color]',
    'Size presets': '.size-choice',
    'Shapes': '.shape-btn[data-shape]',
    'Sparkle styles': '.shape-btn[data-sparkle]',
    'Kaleidoscope patterns': '.shape-btn[data-segments]',
    'Symmetry modes': '.shape-btn[data-symmetry]',
    'Background patterns': '.bg-pattern-btn[data-pattern]',
    'Text fonts': '.text-font-btn',
    'Sticker tabs': '.sticker-tab',
    'Stickers': '.sticker-item'
  };
  for (const [name, selector] of Object.entries(GROUPS)) inStep(selector, `${name}: aria-pressed matches the initial selection`);
  for (const name of ['Palette tabs', 'Size presets', 'Shapes', 'Sparkle styles', 'Kaleidoscope patterns', 'Symmetry modes', 'Background patterns', 'Text fonts', 'Sticker tabs']) {
    check(pressed(GROUPS[name]).length === 1, `${name}: exactly one is pressed to begin with`, pressed(GROUPS[name]).map(label));
  }
  check(pressed('.tool-dock .dock-tool').length === 1, 'Tool dock: exactly one is pressed to begin with');

  // ── Accessible names ─────────────────────────────────────
  const textOf = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE || node.getAttribute('aria-hidden') === 'true') return '';
    if (node.tagName === 'IMG') return node.alt;
    return [...node.childNodes].map(textOf).join('');
  };
  const explicitName = (el) => (el.getAttribute('aria-labelledby') || '').split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent || '').join(' ').trim()
    || (el.getAttribute('aria-label') || '').trim();
  // An emoji or symbol alone is not a name: require a letter or a digit.
  const meaningful = (name) => /[\p{L}\p{N}]/u.test(name);
  const buttonName = (el) => explicitName(el) || textOf(el).trim() || (el.title || '').trim();

  for (const id of ['welcomeOverlay', 'galleryModal', 'templateModal', 'grownupsModal', 'confirmDialog', 'textPopup']) {
    const dialog = document.getElementById(id);
    check(dialog && /^(alert)?dialog$/.test(dialog.getAttribute('role')) && meaningful(explicitName(dialog)),
      `#${id} is a dialog with an accessible name`);
  }

  // ── Overflow and hit areas ───────────────────────────────
  const noSideScroll = (state) => {
    const content = $('#panelContent');
    const widths = [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth];
    check(widths[0] <= innerWidth && widths[1] <= innerWidth && content.scrollWidth <= content.clientWidth,
      `No horizontal overflow ${state}`, [...widths, content.scrollWidth, content.clientWidth]);
  };
  const clearFloaters = () => $$('#toastContainer .toast, .celebration, .app-tooltip.visible').forEach((el) => {
    if (el.classList.contains('app-tooltip')) el.classList.remove('visible');
    else el.remove();
  });
  const scrollerOf = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
    }
    return null;
  };
  // A control passes when 44×44px around its centre reaches it (or its ::before/::after).
  const hitAreas = (selector, minimum) => {
    let tested = 0;
    const small = [];
    for (const el of $$(selector)) {
      if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') continue;
      const scroller = scrollerOf(el);
      const scrolled = scroller?.scrollTop;
      if (scroller) {
        const a = el.getBoundingClientRect(), b = scroller.getBoundingClientRect();
        scroller.scrollTop += (a.top + a.height / 2) - (b.top + b.height / 2);
      }
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight) {
        const disabled = el.disabled;
        el.disabled = false; // undo and redo are still targets while greyed out
        const missed = [[0, 0], [-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].filter(([dx, dy]) => {
          const hit = document.elementFromPoint(x + dx, y + dy);
          return !hit || !el.contains(hit);
        });
        el.disabled = disabled;
        tested++;
        if (missed.length) small.push([label(el), `${Math.round(r.width)}×${Math.round(r.height)}`, missed]);
      }
      if (scroller) scroller.scrollTop = scrolled;
    }
    check(small.length === 0, `${selector}: every visible control has a 44px target`, small);
    check(tested >= minimum, `${selector}: at least ${minimum} controls were really tested`, tested);
  };

  // ── Compositor-only motion ───────────────────────────────
  const transitions = (el, pseudo) => getComputedStyle(el, pseudo).transitionProperty.split(',').map((p) => p.trim());
  const dot = transitions($('#sizePreviewDot'));
  check(dot.includes('transform') && !['width', 'height', 'all'].some((p) => dot.includes(p)),
    'Size preview dot animates transform, not its size', dot);
  const knob = transitions($('.smoothing-toggle__track'), '::after');
  check(!knob.includes('width') && !knob.includes('all'), 'Switch knob does not transition its width', knob);

  const keyframes = new Map();
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule instanceof CSSKeyframesRule) keyframes.set(rule.name, rule);
      else if (rule.cssRules) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue;
    collect(sheet.cssRules);
  }
  const layoutOrPaint = (name) => [...(keyframes.get(name)?.cssRules || [])]
    .flatMap((frame) => [...frame.style])
    .filter((property) => !['transform', 'opacity', 'animation-timing-function'].includes(property));
  check(keyframes.has('holdFill') && layoutOrPaint('holdFill').length === 0,
    'The press-and-hold fill animates only transform and opacity', keyframes.has('holdFill') ? layoutOrPaint('holdFill') : 'no holdFill');
  const hold = $('#btn-grownups');
  check(meaningful(buttonName(hold)), 'The grown-ups button has an accessible name');
  const animated = () => [null, '::before', '::after']
    .flatMap((pseudo) => getComputedStyle(hold, pseudo).animationName.split(',').map((n) => n.trim()))
    .flatMap(layoutOrPaint);
  const atRest = animated();
  hold.classList.add('holding');
  const whileHeld = animated();
  hold.classList.remove('holding');
  check(![...atRest, ...whileHeld].some((p) => p.startsWith('background')),
    'The grown-ups button has no background animation', [...atRest, ...whileHeld]);

  // ── Interaction ──────────────────────────────────────────
  const tool = (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const startLayers = cm.getLayers().length;
  const startLayerId = cm.getActiveLayerId();
  let artworkId = null;

  try {
    // Start away from the Brush: tapping the active family opens its variants.
    const dockWrong = [];
    for (const id of ['dock-crayon', 'family-magic', 'family-make', 'dock-shapes', 'family-fill', 'family-eraser', 'family-draw']) {
      click('#' + id);
      const on = pressed('.tool-dock .dock-tool').map((el) => el.id);
      const wrong = outOfStep(GROUPS['Tool buttons']);
      if (on.join() !== id || wrong.length) dockWrong.push([id, on, wrong]);
    }
    check(dockWrong.length === 0, 'Tool dock: clicking a tool presses exactly that one', dockWrong);
    tool('e');
    check(pressed('.tool-dock .dock-tool').map((el) => el.id).join() === 'family-eraser', 'Keyboard tool shortcuts update the pressed tool');
    inStep(GROUPS['Tool buttons'], 'Tool buttons stay in step after a keyboard shortcut');
    tool('b');

    choosesOne('.palette-tab', 'Palette tabs', () => !outOfStep('.color-swatch').length);
    click('[data-palette="bright"]');
    // The same color may be on the palette and in the quick colors.
    const colorsAgree = (hex) => $$('[data-color]').every((el) =>
      el.getAttribute('aria-pressed') === String(el.dataset.color.toLowerCase() === hex)
      && el.classList.contains('active') === (el.getAttribute('aria-pressed') === 'true'));
    choosesOne('.color-swatch', 'Color swatches', (el) => colorsAgree(el.dataset.color.toLowerCase()));
    click('.pocket-color[data-color="#7BA9D2"]');
    check(colorsAgree('#7ba9d2'), 'A quick color presses the matching swatch');
    click('.color-history-dot');
    check(colorsAgree($('#colorPicker').value), 'A recent color keeps the swatches truthful');
    const picker = $('#colorPicker');
    picker.value = '#123456';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    check(colorsAgree('#123456'), 'A mixed color leaves no swatch pressed');
    picker.value = '#e98283'; // a palette color, as the native picker spells it
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    click('[data-palette="soft"]');
    click('[data-palette="bright"]');
    check(colorsAgree('#e98283'), 'Rebuilding a palette restores the pressed swatch');

    choosesOne('.size-choice', 'Size presets');
    choosesOne('.shape-btn[data-shape]', 'Shapes');
    choosesOne('.shape-btn[data-sparkle]', 'Sparkle styles');
    choosesOne('.shape-btn[data-segments]', 'Kaleidoscope patterns');
    tool('b');
    const mirrorAgrees = () => $('#mirrorToggle').getAttribute('aria-pressed') === String(cm.getSymmetry().mode !== 'off');
    choosesOne('.shape-btn[data-symmetry]', 'Symmetry modes', mirrorAgrees);
    click('.shape-btn[data-symmetry="off"]');
    for (const mode of ['vertical', 'off']) {
      click('#mirrorToggle');
      const on = pressed('.shape-btn[data-symmetry]').map((el) => el.dataset.symmetry);
      check(on.join() === mode && mirrorAgrees() && !outOfStep('.shape-btn[data-symmetry]').length,
        `The mirror switch turning ${mode === 'off' ? 'off' : 'on'} updates the symmetry buttons`, on);
    }
    choosesOne('.bg-pattern-btn[data-pattern]', 'Background patterns');
    choosesOne('.text-font-btn', 'Text fonts');
    choosesOne('.sticker-tab', 'Sticker tabs', () => !outOfStep('.sticker-item').length && !pressed('.sticker-item').length);
    choosesOne('.sticker-item', 'Stickers');
    tool('b');

    // ── Layers by keyboard (Studio) ────────────────────────
    if (studio) {
      click('#btn-layers');
      click('#addLayerBtn');
      must(cm.getLayers().length === startLayers + 1, 'Add layer did not add a layer');
      const added = cm.getActiveLayerId();
      const row = (id) => $(`#layerList .layer-item[data-layer-id="${id}"]`);
      const control = (id, name) => row(id)?.querySelector(`[data-control="${name}"]`);
      const selection = () => {
        const on = pressed('#layerList .layer-item__name');
        return on.length === 1 && on[0].closest('.layer-item').dataset.layerId === String(cm.getActiveLayerId());
      };
      check($$('#layerList .layer-item__name').every((el) => el.tagName === 'BUTTON' && el.type === 'button'),
        'Layer names are buttons');
      check(selection(), 'The selected layer is the one pressed');
      check($$('#layerList button').every((el) => el.type === 'button' && meaningful(el.getAttribute('aria-label') || '')),
        'Every layer control is a labelled button');

      const bottom = cm.getLayers()[0].id;
      control(bottom, 'select').focus();
      control(bottom, 'select').click();
      check(cm.getActiveLayerId() === bottom && selection(), 'A layer can be selected from its name button');
      check(document.activeElement === control(bottom, 'select'), 'Focus stays on the layer name after selecting');

      const eye = () => control(bottom, 'visibility');
      eye().focus();
      for (const visible of [false, true]) {
        eye().click();
        check(eye().getAttribute('aria-pressed') === String(visible) && cm.getLayers()[0].visible === visible
          && document.activeElement === eye(), `Visibility button reports ${visible ? 'shown' : 'hidden'} and keeps focus`);
      }
      control(added, 'down').focus();
      control(added, 'down').click(); // now at the bottom, so Down is disabled
      check(row(added).contains(document.activeElement), 'Focus follows a moved layer even when that move is used up',
        document.activeElement?.getAttribute('aria-label'));
      control(added, 'up').focus();
      control(added, 'up').click();
      check(row(added).contains(document.activeElement), 'Focus follows the layer back');

      check(!$('button button, button input, button a, button select'), 'No control is nested inside a button');
    }

    // ── No unlabeled buttons, with dynamic content rendered ──
    artworkId = await window.Gallery.save(cm.getThumbnail(200), cm.exportDataURL(), 'Accessibility check');
    click('#btn-gallery');
    for (let attempt = 0; attempt < 100 && !$('#galleryGrid .gallery-item__open'); attempt++) await wait(50);
    check($('#galleryGrid .gallery-item__open') && $('#galleryGrid .gallery-item__delete'), 'Gallery buttons are rendered');
    const unlabeled = () => $$('button').filter((el) => !meaningful(buttonName(el)))
      .map((el) => el.id || el.outerHTML.slice(0, 90));
    check(unlabeled().length === 0, 'Every button has an accessible name (gallery open)', unlabeled());
    noSideScroll('with My art open');
    click('#galleryClose');
    click('#btn-templates');
    check($$('#templateGrid .template-item').length > 0, 'Coloring page buttons are rendered');
    check(unlabeled().length === 0, 'Every button has an accessible name (coloring pages open)', unlabeled());
    noSideScroll('with coloring pages open');
    click('#templateClose');

    // ── Layout: panel closed, then open ──────────────────────
    if (studio) click('#btn-layers'); // back to the brush options
    tool('b');
    if (overlayPanel) click('#panelClose');
    clearFloaters();
    await wait(800);
    noSideScroll('on the desk');
    hitAreas('#toolbar button', 4);
    hitAreas('.tool-dock .dock-tool', 7);
    hitAreas('.idea-button', 1);
    if (overlayPanel) {
      // Picking the shape tool is how a phone opens the panel; then show the brush options.
      tool('u');
      tool('b');
      check($('#sidePanel').classList.contains('open'), 'The options panel opens on phones');
      clearFloaters();
      await wait(800);
    }
    noSideScroll('with the options panel open');
    hitAreas('.palette-tab', 2);
    hitAreas('.color-more-btn', 1);
    hitAreas('.size-choice', 3);
  } catch (error) {
    failures.push('Run stopped: ' + (error?.message || error));
  } finally {
    // ── Put things back ────────────────────────────────────
    $$('.modal-overlay.visible .modal__close').forEach((button) => button.click());
    if ($('#confirmDialog').classList.contains('visible')) click('#confirmCancel');
    for (const selector of ['[data-palette="bright"]', '.color-swatch[data-color="#9173C9"]', '.size-choice[data-size="12"]',
      '.shape-btn[data-shape="circle"]', '.shape-btn[data-sparkle="stars"]', '.shape-btn[data-segments="6"]',
      '.shape-btn[data-symmetry="off"]', '.bg-pattern-btn[data-pattern="plain"]', '.text-font-btn[data-font="Nunito"]',
      '.sticker-tab']) $(selector)?.click();
    while (cm.getLayers().length > startLayers) {
      cm.deleteLayer(cm.getLayers().find((layer) => layer.id !== startLayerId).id);
    }
    cm.setActiveLayer(startLayerId);
    if (artworkId !== null) await window.Gallery.remove(artworkId);
    tool('b');
    if (overlayPanel) click('#panelClose');
    document.activeElement?.blur();
    clearFloaters();
  }

  if (failures.length) {
    throw new Error(`UI accessibility: ${failures.length} failed, ${results.length} passed\n- ${failures.join('\n- ')}`);
  }
  return { passed: results.length, checks: results };
})();

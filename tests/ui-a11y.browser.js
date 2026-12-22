/* Accessibility and UI-polish checks for a DISPOSABLE localhost session with fresh storage.
   Run: npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'     (and again with ?mode=studio)
        npx agent-browser eval --stdin < tests/ui-a11y.browser.js
   Meant to pass on desktop, tablet and phone viewports, portrait and landscape:
   320x568, 390x844, 600x360, 844x390, 768x1024 and 1366x900, in both modes.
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
    const list = $('#layerList');
    const widths = [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth];
    check(widths[0] <= innerWidth && widths[1] <= innerWidth && content.scrollWidth <= content.clientWidth
      && list.scrollWidth <= list.clientWidth, `No horizontal overflow ${state}`,
      [...widths, content.scrollWidth, content.clientWidth, list.scrollWidth, list.clientWidth]);
  };
  const clearFloaters = () => $$('#toastContainer .toast, .celebration, .app-tooltip.visible').forEach((el) => {
    if (el.classList.contains('app-tooltip')) el.classList.remove('visible');
    else el.remove();
  });
  const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  // Runs visit() with el centred in every scroller around it (they nest), then puts each one back.
  const inView = (el, visit) => {
    const moved = [];
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const down = /auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
      const across = /auto|scroll/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1;
      if (!down && !across) continue;
      moved.push({ node, top: node.scrollTop, left: node.scrollLeft });
      const a = el.getBoundingClientRect(), b = node.getBoundingClientRect();
      node.scrollTo({
        top: node.scrollTop + (down ? (a.top + a.height / 2) - (b.top + b.height / 2) : 0),
        left: node.scrollLeft + (across ? (a.left + a.width / 2) - (b.left + b.width / 2) : 0),
        behavior: 'instant'
      });
    }
    try {
      visit();
    } finally {
      for (const { node, top, left } of moved) node.scrollTo({ top, left, behavior: 'instant' });
    }
  };
  const centreOf = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  // Points of a 44px circle around the centre that do not reach el (or its ::before/::after).
  const PROBES = [[0, 0], [-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5], [-15, -15], [15, -15], [-15, 15], [15, 15]];
  const missedPoints = (el) => {
    const [x, y] = centreOf(el);
    const disabled = el.disabled;
    el.disabled = false; // undo and redo are still targets while greyed out
    const missed = PROBES.filter(([dx, dy]) => {
      const hit = document.elementFromPoint(x + dx, y + dy);
      return !hit || !el.contains(hit);
    });
    el.disabled = disabled;
    return missed;
  };
  const sizeOf = (el) => {
    const r = el.getBoundingClientRect();
    return `${Math.round(r.width)}×${Math.round(r.height)}`;
  };
  const hitAreas = (selector, minimum) => {
    let tested = 0;
    const small = [];
    for (const el of $$(selector)) {
      if (!shown(el)) continue;
      inView(el, () => {
        const [x, y] = centreOf(el);
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return;
        const missed = missedPoints(el);
        tested++;
        if (missed.length) small.push([label(el), sizeOf(el), missed]);
      });
    }
    check(small.length === 0, `${selector}: every visible control has a 44px target`, small);
    check(tested >= minimum, `${selector}: at least ${minimum} controls were really tested`, tested);
  };

  // The area a control claims: its box, at least 44×44, plus any pseudo-element that widens it.
  const targetBox = (el) => {
    const r = el.getBoundingClientRect();
    const [x, y] = centreOf(el);
    const box = {
      left: Math.min(r.left, x - 22), top: Math.min(r.top, y - 22),
      right: Math.max(r.right, x + 22), bottom: Math.max(r.bottom, y + 22)
    };
    if (getComputedStyle(el).position === 'static') return box;
    for (const pseudo of ['::before', '::after']) {
      const style = getComputedStyle(el, pseudo);
      if (style.content === 'none' || style.position !== 'absolute' || style.pointerEvents === 'none') continue;
      const left = r.left + el.clientLeft + parseFloat(style.left), top = r.top + el.clientTop + parseFloat(style.top);
      const right = left + parseFloat(style.width), bottom = top + parseFloat(style.height);
      if (![left, top, right, bottom].every(Number.isFinite)) continue;
      Object.assign(box, {
        left: Math.min(box.left, left), top: Math.min(box.top, top),
        right: Math.max(box.right, right), bottom: Math.max(box.bottom, bottom)
      });
    }
    return box;
  };
  // What is left of a box once the scrollers and clipping parents have had their say.
  const clippedBox = (el) => {
    const box = targetBox(el);
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      const clip = node.getBoundingClientRect();
      if (style.overflowX !== 'visible') {
        box.left = Math.max(box.left, clip.left);
        box.right = Math.min(box.right, clip.right);
      }
      if (style.overflowY !== 'visible') {
        box.top = Math.max(box.top, clip.top);
        box.bottom = Math.min(box.bottom, clip.bottom);
      }
    }
    return box;
  };
  const intersects = (a, b, slack) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > slack
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > slack;
  // Exact visible counts (0 means "must be hidden here"), 44px targets, and no two targets
  // sharing any ground, across everything listed.
  const hitTargets = (groups, state) => {
    const all = [];
    for (const [selector, count] of groups) {
      const found = $$(selector).filter(shown);
      check(found.length === count, count
        ? `${selector}: ${count} controls are showing ${state}`
        : `${selector}: stays hidden ${state}`, found.length);
      if (count) all.push(...found);
    }
    const small = [];
    const overlaps = new Set();
    for (const el of all) {
      inView(el, () => {
        const missed = missedPoints(el);
        if (missed.length) small.push([label(el), sizeOf(el), missed]);
        const mine = targetBox(el);
        for (const other of all) {
          if (other !== el && intersects(mine, clippedBox(other), 0.5)) {
            overlaps.add([label(el), label(other)].sort().join(' / '));
          }
        }
      });
    }
    const names = groups.filter(([, count]) => count).map(([selector]) => selector).join(', ');
    check(small.length === 0, `44px targets ${state}: ${names}`, small);
    check(overlaps.size === 0, `No overlapping targets ${state}: ${names}`, [...overlaps]);
  };
  // The floating and docked chrome must each keep to its own ground, on screen.
  const tidyChrome = (state) => {
    const regions = ['#toolbar', '.tool-dock', '#zoomControls', '#pocketPalette', '#ideaButton',
      ...(overlayPanel ? [] : ['#sidePanel'])].filter((selector) => shown($(selector)));
    const boxes = regions.map((selector) => [selector, $(selector).getBoundingClientRect()]);
    const wrong = [];
    boxes.forEach(([name, a], i) => {
      if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) wrong.push([name, 'off screen']);
      for (const [other, b] of boxes.slice(i + 1)) {
        if (!intersects(a, b, 1)) continue;
        wrong.push([name, other, `${Math.round(Math.min(a.right, b.right) - Math.max(a.left, b.left))}×${Math.round(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))}px`]);
      }
    });
    check(regions.length >= 3 && wrong.length === 0, `Chrome does not overlap ${state}`, wrong);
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
  const storedMode = localStorage.getItem('magicart_mode'); // picking a mode saves it
  const welcome = $('#welcomeOverlay');
  const closeWelcome = () => welcome.classList.remove('visible', 'exiting');
  let artworkId = null;
  let added = null; // the layer this run adds (Studio)

  // Expected visible controls for this mode and layout
  const zoomTargets = ['#zoomControls button', studio ? (overlayPanel ? 3 : 4) : 0];
  const pocketTargets = ['.pocket-color', !overlayPanel ? 0 : matchMedia('(max-width: 359px)').matches ? 7 : 8];
  // Narrow layouts leave the current-color dot out: color lives in the panel there
  const dotTarget = ['#currentColorDot', matchMedia('(max-width: 767px)').matches ? 0 : 1];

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
      added = cm.getActiveLayerId();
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
    tidyChrome('on the desk');

    // ── Fullscreen lives in the zoom pill ────────────────
    const full = $('#fullscreenBtn');
    const pill = $('#zoomControls');
    check(full.parentElement === pill && !!($('#zoomReset').compareDocumentPosition(full) & Node.DOCUMENT_POSITION_FOLLOWING),
      'Fullscreen sits in the zoom pill, after Reset', full.parentElement?.id);
    check(full.classList.contains('zoom-btn') && full.classList.contains('fullscreen-btn'),
      'Fullscreen is styled as a zoom button', full.className);
    check(shown(pill) === studio, `The zoom pill is ${studio ? 'shown in Studio' : 'hidden in kids mode'}`, shown(pill));
    const fullExpected = studio && !overlayPanel;
    check(shown(full) === fullExpected, `Fullscreen is ${fullExpected ? 'shown' : 'hidden'} in this mode and layout`, shown(full));
    if (fullExpected) check(sizeOf(full) === '44×44', 'Fullscreen is 44×44', sizeOf(full));
    hitTargets([zoomTargets, pocketTargets, ...(overlayPanel ? [] : [dotTarget])], 'on the desk');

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
    if (overlayPanel) hitTargets([dotTarget], 'with the options panel open');

    // ── Layer rows: both of them, with either one selected ─
    if (studio) {
      click('#btn-layers');
      clearFloaters();
      await wait(800);
      const layers = cm.getLayers().map((layer) => [layer.id, layer.name]);
      check(layers.length === startLayers + 1 && layers.length >= 2, 'Two layers are there to be measured', layers.length);
      for (const [id, name] of layers) {
        click(`#layerList .layer-item[data-layer-id="${id}"] [data-control="select"]`);
        clearFloaters();
        await wait(300);
        hitTargets([
          ['#layerList .layer-item button', 5 * layers.length], // show, name, up, down, delete
          ['#layerList .layer-item__opacity', 1],
          ...(overlayPanel ? [] : [zoomTargets])
        ], `with ${name} selected`);
        noSideScroll(`with layers open and ${name} selected`);
      }
      click('#btn-layers'); // back to the brush options
    }

    // ── Welcome picker: focus goes in, stays in, comes back ─
    if (overlayPanel) click('#panelClose');
    clearFloaters();
    await wait(800);
    const opener = ['#btn-gallery', '#btn-grownups', '#btn-mode', '#btn-audio'].map($).find(shown);
    must(opener, 'No visible button to open the welcome picker from');
    const choices = [...welcome.querySelectorAll('[data-pick-mode]')];
    const current = welcome.querySelector(`[data-pick-mode="${studio ? 'studio' : 'kids'}"]`);
    const stops = () => [...welcome.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.disabled && shown(el));
    const isOpen = () => welcome.classList.contains('visible');
    const focusName = () => document.activeElement
      && (label(document.activeElement) || document.activeElement.tagName).replace(/\s+/g, ' ').slice(0, 60);
    const press = (key, shiftKey = false) => document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key, code: key, shiftKey, bubbles: true, cancelable: true }));
    const openWelcome = async () => {
      closeWelcome();
      opener.focus();
      must(document.activeElement === opener, 'The welcome opener would not take focus');
      click('#grownupsPickMode'); // the modal is not open, so this only shows the picker
      await wait(400);
      must(isOpen(), 'The welcome picker did not open');
    };
    const closedAndBack = async (message) => {
      await wait(400);
      check(!isOpen() && document.activeElement === opener, message, [isOpen(), focusName()]);
    };

    await openWelcome();
    check(document.activeElement === choices[0], 'Opening the welcome picker focuses the first choice', focusName());
    noSideScroll('with the welcome picker open');
    const tabStops = stops();
    check(tabStops.length >= 3, 'The welcome picker has its choices and grown-ups link to tab through', tabStops.length);
    tabStops.at(-1).focus();
    press('Tab');
    check(document.activeElement === tabStops[0], 'Tab from the last control wraps to the first', focusName());
    tabStops[0].focus();
    press('Tab', true);
    check(document.activeElement === tabStops.at(-1), 'Shift+Tab from the first control wraps to the last', focusName());
    tabStops[0].focus();
    press('Tab');
    check(welcome.contains(document.activeElement), 'Focus stays inside the welcome picker', focusName());
    press('Escape');
    await closedAndBack('Escape closes the welcome picker and restores focus');

    await openWelcome();
    current.focus();
    current.click();
    await closedAndBack('Picking a mode closes the welcome picker and restores focus');

    // Grown-ups info stacked over the picker: Escape peels one layer at a time
    await openWelcome();
    $('#welcomeGrownups').focus();
    click('#welcomeGrownups');
    await wait(400);
    const modal = $('#grownupsModal');
    must(modal.classList.contains('visible'), 'The grown-ups modal did not open over the welcome picker');
    press('Escape');
    await wait(400);
    check(!modal.classList.contains('visible') && isOpen(), 'Escape over the grown-ups modal closes only the modal',
      [modal.classList.contains('visible'), isOpen()]);
    check(welcome.contains(document.activeElement), 'Closing that modal leaves focus in the welcome picker', focusName());
    if (!welcome.contains(document.activeElement)) choices[0].focus();
    press('Escape');
    await closedAndBack('A second Escape closes the welcome picker and restores focus');
  } catch (error) {
    failures.push('Run stopped: ' + (error?.message || error));
  } finally {
    // ── Put things back ────────────────────────────────────
    closeWelcome();
    $$('.modal-overlay.visible .modal__close').forEach((button) => button.click());
    if ($('#confirmDialog').classList.contains('visible')) click('#confirmCancel');
    for (const selector of ['[data-palette="bright"]', '.color-swatch[data-color="#9173C9"]', '.size-choice[data-size="12"]',
      '.shape-btn[data-shape="circle"]', '.shape-btn[data-sparkle="stars"]', '.shape-btn[data-segments="6"]',
      '.shape-btn[data-symmetry="off"]', '.bg-pattern-btn[data-pattern="plain"]', '.text-font-btn[data-font="Nunito"]',
      '.sticker-tab']) $(selector)?.click();
    if (added !== null && cm.getLayers().some((layer) => layer.id === added)) cm.deleteLayer(added);
    cm.setActiveLayer(startLayerId);
    if (artworkId !== null) await window.Gallery.remove(artworkId);
    tool('b');
    if (overlayPanel) click('#panelClose');
    if (storedMode === null) localStorage.removeItem('magicart_mode');
    else localStorage.setItem('magicart_mode', storedMode);
    document.activeElement?.blur();
    clearFloaters();
  }

  if (failures.length) {
    throw new Error(`UI accessibility: ${failures.length} failed, ${results.length} passed\n- ${failures.join('\n- ')}`);
  }
  return { passed: results.length, checks: results };
})();

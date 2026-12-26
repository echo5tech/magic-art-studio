/* Run in a disposable localhost session after opening /?mode=kids.
   npx agent-browser eval --stdin < tests/pwa-offline.browser.js */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const results = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    results.push(message);
  };
  const withTimeout = async (promise, label) => {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out waiting for ' + label)), 10000);
    });
    try { return await Promise.race([promise, timeout]); }
    finally { clearTimeout(timer); }
  };

  const registration = await withTimeout(navigator.serviceWorker.ready, 'service worker');
  assert(registration.active, 'Service worker is ready');
  const channel = new MessageChannel();
  const reply = new Promise(resolve => { channel.port1.onmessage = event => resolve(event.data); });
  const cacheName = 'magic-art-studio-v32';
  try {
    registration.active.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    const info = await withTimeout(reply, 'GET_VERSION');
    assert(info.version === 'v32' && info.cache === cacheName, 'Worker reports v32 and its precache');
  } finally { channel.port1.close(); }

  // Check before fetching the icons so runtime caching cannot hide a missing precache entry.
  const expectedIcons = [
    ['icons/icon-192.png', 192, 'any'],
    ['icons/icon-512.png', 512, 'any'],
    ['icons/apple-touch-icon.png', 180, 'any'],
    ['icons/icon-maskable-192.png', 192, 'maskable'],
    ['icons/icon-maskable-512.png', 512, 'maskable'],
  ];
  assert(await caches.has(cacheName), 'v32 precache exists');
  const cache = await caches.open(cacheName);
  const cached = new Set((await cache.keys()).map(request => request.url));
  const shell = new Set(['./', './privacy.html', './support.html', './fonts/nunito-latin.woff2', './fonts/nunito-latin-ext.woff2', './manifest.json', './js/pwa.js', ...expectedIcons.map(([src]) => src)]);
  for (const el of document.querySelectorAll('script[src], link[rel="stylesheet"]')) {
    const url = new URL(el.src || el.href);
    if (url.origin === location.origin) shell.add(url.pathname);
  }
  for (const path of shell) {
    assert(cached.has(new URL(path, location.href).href), 'Precached ' + path);
  }

  const response = await fetch('./manifest.json');
  assert(response.status === 200, 'Manifest returns 200');
  const manifest = await response.json();
  assert(manifest.theme_color === '#F8F7F3' && manifest.background_color === '#F8F7F3', 'Manifest matches warm paper');
  for (const [name, mode] of [['Little Artist', 'kids'], ['Studio Artist', 'studio']]) {
    const shortcut = manifest.shortcuts?.find(item => item.name === name);
    const icon = shortcut?.icons?.[0];
    assert(shortcut?.url === './?mode=' + mode && icon?.src === 'icons/icon-192.png' &&
      icon.sizes === '192x192' && icon.type === 'image/png', name + ' shortcut opens the right mode with its icon');
  }
  for (const [src, size, purpose] of expectedIcons) {
    assert(manifest.icons.some(icon => icon.src === src && icon.purpose === purpose &&
      icon.sizes === size + 'x' + size && icon.type === 'image/png'), src + ' is declared for ' + purpose);
  }
  const anyUrls = new Set(manifest.icons.filter(icon => icon.purpose === 'any')
    .map(icon => new URL(icon.src, response.url).href));
  assert(manifest.icons.filter(icon => icon.purpose === 'maskable')
    .every(icon => !anyUrls.has(new URL(icon.src, response.url).href)), 'Maskable icons have dedicated URLs');
  const decoded = new Set();
  for (const icon of [...manifest.icons, ...manifest.shortcuts.flatMap(item => item.icons)]) {
    const url = new URL(icon.src, response.url);
    assert(url.origin === location.origin, icon.src + ' is local');
    // Shortcuts reuse a regular icon already checked at the same size.
    const key = url.href + ' ' + icon.sizes;
    if (decoded.has(key)) continue;
    decoded.add(key);
    const imageResponse = await fetch(url);
    assert(imageResponse.status === 200, icon.src + ' returns 200');
    const image = new Image();
    image.src = URL.createObjectURL(await imageResponse.blob());
    try { await image.decode(); }
    finally { URL.revokeObjectURL(image.src); }
    const dimensions = image.naturalWidth + 'x' + image.naturalHeight;
    assert(dimensions === icon.sizes, icon.src + ' expected ' + icon.sizes + ', decoded ' + dimensions);
    if (icon.purpose !== 'maskable') continue;
    const canvas = document.createElement('canvas');
    const width = canvas.width = image.naturalWidth;
    const height = canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    assert(pixels.every((value, i) => i % 4 !== 3 || value === 255), icon.src + ' is fully opaque');
    const corners = [0, width - 1, width * (height - 1), width * height - 1];
    assert(corners.every(p => pixels[4 * p] === 248 && pixels[4 * p + 1] === 247 && pixels[4 * p + 2] === 243),
      icon.src + ' has four warm paper corners');
  }

  const pwa = window.PWA;
  assert(['init', 'getStatus', 'canInstall', 'promptInstall', 'checkForUpdate', 'shouldReloadOnUpdate']
    .every(key => typeof pwa?.[key] === 'function'), 'PWA API is available');
  pwa.init();
  const status = pwa.getStatus();
  assert(status.offlineReady && status.online === navigator.onLine && typeof status.standalone === 'boolean',
    'PWA reports offline readiness, connectivity and display mode');
  const modal = document.querySelector('#grownupsModal');
  const close = modal.querySelector('#grownupsClose');
  try {
    if (!modal.classList.contains('visible')) {
      document.querySelector('#btn-grownups').click();
      const [a, b] = document.querySelector('#parentGateQuestion').textContent.match(/\d+/g);
      for (const digit of String(a * b)) document.querySelector(`[data-gate-digit="${digit}"]`).click();
      document.querySelector('#parentGateOk').click();
      await new Promise(resolve => setTimeout(resolve));
    }
    const section = modal.querySelector('.modal__body.grownups section.grownups-section#grownupsPwaSection');
    assert(section && document.querySelectorAll('#grownupsPwaSection').length === 1, 'One PWA section appears in Grown-ups');
    const badge = section.querySelector('[role="status"][aria-live="polite"]');
    const title = section.querySelector('h3');
    assert(title?.textContent.includes('App & Offline Status') && section.getAttribute('aria-labelledby') === title.id &&
      badge?.textContent.includes('Ready offline'),
      'Offline status has a heading and a polite live region');
    assert(badge.offsetHeight > 0 && getComputedStyle(badge).visibility === 'visible' &&
      section.scrollWidth <= section.clientWidth, 'Status renders without horizontal overflow');
    const button = section.querySelector('button');
    assert(!!button?.offsetHeight === pwa.canInstall(), 'Install action matches browser support');
    let prompted = 0;
    const offerInstall = outcome => {
      const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => { prompted++; },
        userChoice: Promise.resolve({ outcome }),
      });
      window.dispatchEvent(event);
      assert(event.defaultPrevented && pwa.canInstall() === true, 'Browser prompt is deferred for installation');
      assert(button.type === 'button' && button.textContent.includes('Install app') &&
        button.offsetHeight >= 44 && getComputedStyle(button).visibility === 'visible',
        'Install button is visible, labelled and at least 44px high');
    };

    offerInstall('dismissed');
    button.focus();
    assert(document.activeElement === button, 'Install button receives keyboard focus');
    const restored = new Promise(resolve => close.addEventListener('focus', resolve, { once: true }));
    button.click();
    await withTimeout(restored, 'Grown-ups close button focus');
    assert(prompted === 1 && !pwa.canInstall() && !button.offsetHeight && document.activeElement === close,
      'Clicking Install consumes the prompt, hides the button and returns focus to Close');

    // A click discards the handler return value. Check both outcomes with fresh one-shot events.
    offerInstall('dismissed');
    assert(await pwa.promptInstall() === false && prompted === 2 && !pwa.canInstall(), 'Dismissal returns false');
    offerInstall('accepted');
    assert(await pwa.promptInstall() === true && prompted === 3 && !pwa.canInstall(), 'Acceptance returns true');
    assert(await pwa.promptInstall() === false && prompted === 3, 'A consumed prompt cannot be reused');

    // Installation through browser UI must also invalidate a pending prompt.
    offerInstall('accepted');
    window.dispatchEvent(new Event('appinstalled'));
    assert(pwa.canInstall() === false && !button.offsetHeight && await pwa.promptInstall() === false && prompted === 3,
      'appinstalled clears the pending prompt and hides Install');
  } finally { close.click(); }

  const cm = window.CanvasManager;
  const textPopup = document.getElementById('textPopup');
  const { isDirty, canUndo, isStrokeActive } = cm;
  const textWasVisible = textPopup?.classList.contains('visible');
  try {
    cm.isDirty = () => true;
    cm.canUndo = () => false;
    cm.isStrokeActive = () => false;
    assert(pwa.shouldReloadOnUpdate() === false, 'Dirty artwork is protected even without undo history');
    cm.isDirty = () => false;
    cm.canUndo = () => true;
    assert(pwa.shouldReloadOnUpdate() === false, 'Undo history prevents an update reload');
    cm.canUndo = () => false;
    cm.isStrokeActive = () => true;
    assert(pwa.shouldReloadOnUpdate() === false, 'An active first stroke prevents an update reload');
    cm.isStrokeActive = () => false;
    textPopup?.classList.add('visible');
    assert(pwa.shouldReloadOnUpdate() === false, 'Open text input prevents an update reload');
    textPopup?.classList.remove('visible');
    assert(pwa.shouldReloadOnUpdate() === true, 'A clean canvas permits an update reload');
  } finally {
    Object.assign(cm, { isDirty, canUndo, isStrokeActive });
    if (textPopup && !textWasVisible) textPopup.classList.remove('visible');
  }
  return { passed: results.length, checks: results };
})();

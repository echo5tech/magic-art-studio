/** Installation and offline status for the Grown-Ups panel. */
window.PWA = (function () {
  'use strict';

  const worker = navigator.serviceWorker;
  const displayMode = window.matchMedia('(display-mode: standalone)');
  // iPadOS can request desktop sites and identify itself as a Mac.
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
  let registrationPromise;
  let installEvent;
  let installed = false;
  let offlineReady = !!worker?.controller;
  let unavailable = !worker;
  let hadController = !!worker?.controller;
  let refreshed = false;
  let section;

  function isStandalone() {
    return displayMode.matches || navigator.standalone === true;
  }

  function canInstall() {
    return !!installEvent && !installed && !isStandalone();
  }

  function getStatus() {
    return {
      online: navigator.onLine,
      offlineReady,
      standalone: isStandalone(),
      ios,
      canInstall: canInstall()
    };
  }

  function render() {
    if (!section) return;
    const status = getStatus();
    const badge = section.querySelector('[role="status"]');
    const readiness = offlineReady ? 'Ready offline' :
      unavailable ? 'Offline access unavailable' : 'Preparing offline access…';
    badge.textContent = (status.online ? 'Online' : 'Offline') + ' · ' + readiness;
    badge.style.background = offlineReady ? 'var(--accent-primary)' : 'var(--bg-secondary)';
    section.querySelector('[data-display]').textContent = status.standalone
      ? 'Running as a standalone app' : 'Running in a browser';
    section.querySelector('button').hidden = !status.canInstall;
    section.querySelector('[data-ios]').hidden =
      !ios || !safari || status.standalone || installed || status.canInstall;
  }

  function addSection() {
    const body = document.querySelector('#grownupsModal .modal__body.grownups');
    if (!body || document.getElementById('grownupsPwaSection')) return;
    section = document.createElement('section');
    section.id = 'grownupsPwaSection';
    section.className = 'grownups-section';
    section.setAttribute('aria-labelledby', 'grownupsPwaTitle');
    section.innerHTML = `
      <h3 id="grownupsPwaTitle">App &amp; Offline Status</h3>
      <p><strong role="status" aria-live="polite"
        style="display:inline-block;padding:4px 10px;border-radius:var(--radius-pill);color:var(--text-primary)"></strong></p>
      <p data-display></p>
      <button type="button" class="grownups-btn" style="min-height:44px" hidden>Install app</button>
      <p data-ios hidden>On iPad or iPhone: tap Share, then Add to Home Screen</p>`;
    section.querySelector('button').addEventListener('click', promptInstall);
    body.append(section);
    render();
  }

  async function promptInstall() {
    if (!canInstall()) return false;
    const event = installEvent;
    const button = section?.querySelector('button');
    const hadFocus = !!button && document.activeElement === button;
    installEvent = null; // A prompt can only be used once.
    render();
    try {
      await event.prompt();
      return (await event.userChoice).outcome === 'accepted';
    } catch {
      return false;
    } finally {
      if (hadFocus && (!document.activeElement || document.activeElement === document.body)) {
        document.getElementById('grownupsClose')?.focus();
      }
    }
  }

  function shouldReloadOnUpdate() {
    // Never reload over dirty artwork, undo history, an in-progress first stroke, or open text input.
    const cm = window.CanvasManager;
    const textOpen = !!document.getElementById('textPopup')?.classList.contains('visible');
    return !cm?.isDirty?.() && !cm?.canUndo?.() && !cm?.isStrokeActive?.() && !textOpen;
  }

  function onControllerChange() {
    if (!worker.controller) return;
    offlineReady = true;
    render();
    // The first clients.claim() isn't an update. Keep the reload guard unused.
    if (!hadController) {
      hadController = true;
      return;
    }
    if (refreshed) return;
    refreshed = true;
    if (shouldReloadOnUpdate()) {
      window.location.reload();
    } else {
      window.showToast?.('✨ Update ready — it will apply next time you open the app!', 4000);
    }
  }

  async function register() {
    if (!worker) return null;
    worker.addEventListener('controllerchange', onControllerChange);
    try {
      const reg = await worker.register('./sw.js');
      // register() may resolve before the first install fails to cache the shell.
      const installing = reg.installing;
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'redundant' && !reg.active) {
          unavailable = true;
          render();
        }
      });
      worker.ready.then(() => {
        offlineReady = true;
        render();
      });
      return reg;
    } catch {
      unavailable = true;
      render();
      return null;
    }
  }

  function init() {
    if (!section) addSection();
    if (registrationPromise) return registrationPromise;
    window.addEventListener('online', render);
    window.addEventListener('offline', render);
    displayMode.addEventListener?.('change', render);
    registrationPromise = register();
    return registrationPromise;
  }

  async function checkForUpdate() {
    const reg = await init();
    if (!reg || !navigator.onLine) return false;
    try {
      await reg.update();
      return true;
    } catch {
      return false;
    }
  }

  // Capture the browser's one-shot event even before the panel is mounted.
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    render();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    installEvent = null;
    render();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
  return { init, getStatus, canInstall, promptInstall, checkForUpdate, shouldReloadOnUpdate };
})();

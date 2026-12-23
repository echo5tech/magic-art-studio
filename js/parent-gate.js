/**
 * Grown-ups Check — Magic Art Studio
 *
 * One multiplication question in front of everything that leaves the drawing
 * desk: the Grown-ups corner, sharing, photos and printing. It is the same for
 * touch, keyboard and assistive technology, and passing it unlocks only the one
 * action that asked.
 *
 * request() resolves inside the tap on OK, so callers can open a share sheet or
 * photo picker right after `await` as long as nothing slow comes in between.
 */
window.ParentGate = (function () {
  'use strict';

  const MAX_WRONG = 3;
  const PAUSE_MS = 30000;
  const SETTLE_MS = 350;   // the rest of an excited double tap lands on the dialog
  const PROMPT = 'Ask a grown-up to help';

  let gate, box, reasonEl, questionEl, answerEl, statusEl, okBtn, keys;
  let settle = null;       // resolves the open request
  let opener = null;
  let openedAt = 0;
  let first = 0, second = 0;
  let typed = '';
  // Kept while closed, so cancelling is not a way around the pause
  let wrongInARow = 0;
  let pausedUntil = 0;
  let pauseTimer = null;

  function build() {
    gate = document.createElement('div');
    gate.id = 'parentGate';
    // .confirm-dialog also keeps the app's shortcuts and focus traps out of the way
    gate.className = 'confirm-dialog parent-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'parentGateTitle');
    gate.setAttribute('aria-describedby', 'parentGateReason parentGateQuestion');
    const digit = (n) => `<button type="button" class="parent-gate__key" data-gate-digit="${n}">${n}</button>`;
    gate.innerHTML = `
      <div class="confirm-dialog__box parent-gate__box" tabindex="-1">
        <div class="parent-gate__ask">
          <h2 class="parent-gate__title" id="parentGateTitle">${PROMPT}</h2>
          <p class="parent-gate__reason" id="parentGateReason"></p>
          <p class="parent-gate__question" id="parentGateQuestion"></p>
          <output class="parent-gate__answer" id="parentGateAnswer" aria-label="Your answer"></output>
          <p class="parent-gate__status" id="parentGateStatus" role="status"></p>
        </div>
        <div class="parent-gate__keys" role="group" aria-label="Number keys">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit).join('')}
          <button type="button" class="parent-gate__key parent-gate__key--quiet" id="parentGateErase" aria-label="Erase last number">⌫</button>
          ${digit(0)}
          <button type="button" class="parent-gate__key parent-gate__key--ok" id="parentGateOk">OK</button>
        </div>
        <button type="button" class="parent-gate__cancel" id="parentGateCancel"><span aria-hidden="true">🎨</span> Back to drawing</button>
      </div>`;
    document.getElementById('app').appendChild(gate);

    const $ = (id) => gate.querySelector('#' + id);
    box = gate.firstElementChild;
    reasonEl = $('parentGateReason');
    questionEl = $('parentGateQuestion');
    answerEl = $('parentGateAnswer');
    statusEl = $('parentGateStatus');
    okBtn = $('parentGateOk');
    keys = [...gate.querySelectorAll('.parent-gate__key')];

    // detail is 0 for keyboard and assistive activation, which cannot double-tap
    gate.addEventListener('click', (e) => {
      if (e.detail && performance.now() - openedAt < SETTLE_MS) e.stopPropagation();
    }, true);
    gate.addEventListener('click', (e) => {
      if (e.target === gate) finish(false);
      const key = e.target.closest('[data-gate-digit]');
      if (key) type(key.dataset.gateDigit);
    });
    $('parentGateErase').addEventListener('click', erase);
    $('parentGateCancel').addEventListener('click', () => finish(false));
    okBtn.addEventListener('click', submit);
  }

  function isPaused() {
    return performance.now() < pausedUntil;
  }

  function show(value) {
    typed = value;
    answerEl.textContent = value;
  }

  function type(digit) {
    window.AudioManager?.play('click');
    if (typed.length < 2) show(typed + digit);   // every answer has two digits
  }

  function erase() {
    show(typed.slice(0, -1));
  }

  function ask() {
    const before = first + 'x' + second;
    do {
      first = 6 + Math.floor(Math.random() * 4);
      second = 3 + Math.floor(Math.random() * 7);
    } while (first + 'x' + second === before);
    questionEl.textContent = `What is ${first} times ${second}?`;
    show('');
  }

  /** Show the question, or the countdown while the check is paused. */
  function refresh() {
    clearTimeout(pauseTimer);
    const paused = isPaused();
    // Disabling the focused key would drop focus behind the dialog
    if (paused && keys.includes(document.activeElement)) box.focus();
    keys.forEach((key) => { key.disabled = paused; });
    if (!paused) {
      ask();
      return;
    }
    show('');
    const tick = () => {
      if (!isPaused()) {
        statusEl.textContent = 'Here is a new question.';
        refresh();
        return;
      }
      questionEl.textContent = `Back in ${Math.ceil((pausedUntil - performance.now()) / 1000)}`;
      pauseTimer = setTimeout(tick, 500);
    };
    statusEl.textContent = 'Three wrong answers. Please wait 30 seconds.';
    tick();
  }

  function submit() {
    if (!settle || isPaused() || !typed) return;
    if (Number(typed) === first * second) {
      wrongInARow = 0;
      finish(true);
      return;
    }
    if (++wrongInARow >= MAX_WRONG) {
      wrongInARow = 0;
      pausedUntil = performance.now() + PAUSE_MS;
    } else {
      statusEl.textContent = 'Not quite. Try this one.';
    }
    refresh();
  }

  // Capture phase: while the check is open, keys belong to it alone
  function onKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      const stops = [...box.querySelectorAll('button:not(:disabled)')];
      const at = stops.indexOf(document.activeElement);
      const next = at === -1 ? (e.shiftKey ? stops.length - 1 : 0)
        : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
      stops[next].focus();
    } else if (!isPaused() && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (/^\d$/.test(e.key)) {
        type(e.key);
        okBtn.focus();   // so Enter submits what was typed
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        erase();
      }
    }
  }

  function finish(passed) {
    if (!settle) return;
    const done = settle;
    settle = null;
    clearTimeout(pauseTimer);
    document.removeEventListener('keydown', onKeydown, true);
    gate.classList.remove('visible');
    // The opener usually sits in the ••• menu, which closed behind the check
    if (opener?.closest?.('.action-popover:not(.visible)')) opener = document.getElementById('btn-more');
    opener?.focus?.();
    opener = null;
    done(passed);
  }

  /**
   * Ask for a grown-up.
   * @param {string} [reason] - completes "Grown-ups: answer to …"
   * @returns {Promise<boolean>} true once per right answer; false when cancelled
   *   or when a check is already open
   */
  function request(reason) {
    if (settle) return Promise.resolve(false);
    if (!gate) build();
    return new Promise((resolve) => {
      settle = resolve;
      opener = document.activeElement;
      openedAt = performance.now();
      reasonEl.textContent = `Grown-ups: answer to ${reason || 'go on'}.`;
      statusEl.textContent = '';
      refresh();
      gate.classList.add('visible');
      document.addEventListener('keydown', onKeydown, true);
      box.focus();
      window.AudioManager?.play('click');
      window.StarterCards?.speak?.(PROMPT);   // children here can't read yet; silent when sound is off
    });
  }

  return { request, isOpen: () => settle !== null };
})();

/* Run in separate fresh localhost sessions at 375 × 667 (?mode=kids) and 1366 × 900 (?mode=studio).
   npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
   npx agent-browser eval --stdin < tests/parent-gate.browser.js
   Everything here uses synthetic events, which is also how assistive technology and
   scripts press buttons. tests/ci/parent-gate.mjs repeats the key paths with real taps and keys. */
(async () => {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('Run only in a disposable localhost browser session.');
  const checks = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    checks.push(message);
  };
  const $ = selector => document.querySelector(selector);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (probe, message) => {
    const deadline = performance.now() + 5000;
    while (performance.now() < deadline) {
      const result = await probe();
      if (result) return result;
      await wait(20);
    }
    throw new Error('Timed out: ' + message);
  };
  await waitFor(() => window.CanvasManager?.getCanvas(), 'app initialization');
  await wait(300);
  assert(typeof window.ParentGate?.request === 'function' && typeof ParentGate.isOpen === 'function',
    'ParentGate offers request() and isOpen()');

  const gateOpen = () => ParentGate.isOpen() && $('#parentGate').classList.contains('visible');
  const modalOpen = () => $('#grownupsModal').classList.contains('visible');
  const question = () => $('#parentGateQuestion').textContent;
  const numbers = () => (question().match(/\d+/g) || []).map(Number);
  const enter = value => {
    for (const digit of String(value)) $('[data-gate-digit="' + digit + '"]').click();
  };
  const answer = value => { enter(value); $('#parentGateOk').click(); };
  const right = () => { const [a, b] = numbers(); return a * b; };
  const wrong = () => right() - 1;
  const key = (name, options = {}) => (document.activeElement || document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options }));

  // Record what would leave the app instead of doing it.
  const calls = [];
  const count = name => calls.filter(call => call === name).length;
  const spoken = [];
  const original = {
    print: window.print, inputClick: HTMLInputElement.prototype.click, open: window.open,
    anchorClick: HTMLAnchorElement.prototype.click, now: performance.now, speak: window.speechSynthesis?.speak,
  };
  window.print = () => calls.push('print');
  window.open = () => calls.push('window.open');
  HTMLInputElement.prototype.click = function () { calls.push(this.id); };
  HTMLAnchorElement.prototype.click = function () { calls.push('download'); };
  Object.defineProperty(navigator, 'share', {
    configurable: true, value: async data => { calls.push('share'); calls.shared = data; },
  });
  if (window.speechSynthesis) window.speechSynthesis.speak = utterance => { spoken.push(utterance.text); };
  let skipped = 0;
  performance.now = () => original.now.call(performance) + skipped;

  try {
    // ── Nothing opens without the check ──────────────────────
    const doors = [
      ['#btn-share', () => count('share')], ['#btn-photo', () => count('photoInput')],
      ['#btn-print', () => count('print')], ['#btn-grownups', modalOpen], ['#welcomeGrownups', modalOpen],
    ];
    for (const [selector, opened] of doors) {
      $(selector).click();
      await wait(50);
      assert(gateOpen() && !opened(), selector + ' shows the check and nothing else');
      $('#parentGateCancel').click();
      await wait(50);
      assert(!gateOpen() && !opened() && !calls.length, 'Leaving the check does not run ' + selector);
    }
    $('#btn-grownups').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 9 }));
    await wait(2200);
    $('#btn-grownups').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 9 }));
    assert(!modalOpen() && !gateOpen(), 'Holding the Grown-ups button for two seconds opens nothing');
    assert(!/press|hold/i.test($('#btn-grownups').getAttribute('aria-label')), 'The Grown-ups label no longer teaches a hold');

    // ── The question ─────────────────────────────────────────
    let last = '';
    const seen = new Set();
    for (let i = 0; i < 25; i++) {
      const result = ParentGate.request();
      const [a, b] = numbers();
      if (!(a >= 6 && a <= 9 && b >= 3 && b <= 9)) throw new Error('Numbers out of range: ' + question());
      if (question() === last) throw new Error('The same question twice in a row: ' + last);
      last = question();
      seen.add(last);
      $('#parentGateCancel').click();
      if (await result !== false) throw new Error('Cancel must resolve false');
    }
    assert(seen.size > 5, 'Every opening asks a new multiplication from 6–9 times 3–9');

    // ── Wrong answers, then a pause that closing does not reset ─
    $('#btn-print').click();
    let before = question();
    $('#parentGateOk').click();
    assert(gateOpen() && question() === before, 'OK without an answer is not counted as an answer');
    answer(wrong());
    await wait(30);
    assert(gateOpen() && question() !== before && !calls.length, 'A wrong answer opens nothing and asks something new');
    assert($('#parentGateStatus').textContent.trim() && $('#parentGateStatus').getAttribute('role') === 'status',
      'A wrong answer is announced');
    answer(wrong());
    $('#parentGateCancel').click();
    $('#btn-print').click();
    answer(wrong());
    const paused = () => $('#parentGateOk').disabled && [...document.querySelectorAll('[data-gate-digit]')].every(b => b.disabled);
    assert(paused() && /30 seconds/.test($('#parentGateStatus').textContent),
      'The third wrong answer in a row pauses the check for 30 seconds, even across a cancel');
    assert($('#parentGate').contains(document.activeElement), 'Pausing keeps focus in the dialog');
    $('#parentGateCancel').click();
    $('#btn-print').click();
    assert(paused(), 'Closing and reopening does not skip the pause');
    skipped += 28000;
    await wait(1100);
    assert(paused(), 'The check is still paused shortly before 30 seconds');
    skipped += 2500;
    await waitFor(() => !paused(), 'the pause to end');
    assert(numbers().length === 2, 'After the pause there is a fresh question');
    answer(wrong());
    answer(right());
    await waitFor(() => count('print') === 1, 'printing after the right answer');
    assert(!gateOpen(), 'The right answer prints once and the count of wrong answers starts again after a pause');

    // ── No grace period; one check at a time ─────────────────
    calls.length = 0;
    $('#btn-share').click();
    assert(gateOpen() && !calls.length, 'Passing once does not unlock the next action');
    assert(await ParentGate.request() === false && document.querySelectorAll('.parent-gate').length === 1,
      'A second request while the check is open is refused');
    $('#btn-share').click();
    $('#btn-photo').click();
    answer(right());
    await waitFor(() => count('share'), 'sharing');
    await wait(100);
    assert(calls.length === 1 && calls.shared.files?.[0]?.type === 'image/png' && calls.shared.files[0].size > 0,
      'Several taps during one check open one share sheet with a PNG');
    calls.length = 0;
    $('#btn-photo').click();
    answer(right());
    await waitFor(() => count('photoInput'), 'the photo picker');
    assert(calls.length === 1, 'The right answer opens the photo picker once');

    // ── Sharing that fails ───────────────────────────────────
    const shareWith = async error => {
      calls.length = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw error; } });
      $('#btn-share').click();
      answer(right());
      await wait(300);
    };
    await shareWith(new DOMException('closed', 'AbortError'));
    assert(!calls.length, 'Closing the share sheet does not download the drawing');
    await shareWith(new TypeError('files not supported'));
    assert(count('download') === 1, 'A browser that cannot share files downloads the drawing');

    // ── Keyboard, backdrop and focus ─────────────────────────
    calls.length = 0;
    $('#btn-more').click();
    $('#btn-share').focus();
    $('#btn-share').click();
    const gate = $('#parentGate');
    assert(gate.getAttribute('role') === 'dialog' && gate.getAttribute('aria-modal') === 'true' &&
      $('#' + gate.getAttribute('aria-labelledby'))?.textContent.trim(), 'The check is a labelled modal dialog');
    assert(gate.contains(document.activeElement), 'Opening the check moves focus into it');
    const stops = [...gate.querySelectorAll('button')];
    stops.at(-1).focus();
    key('Tab');
    assert(document.activeElement === stops[0], 'Tab wraps from the last control to the first');
    key('Tab', { shiftKey: true });
    assert(document.activeElement === stops.at(-1), 'Shift+Tab wraps from the first control to the last');
    for (const digit of '91') key(digit);
    assert($('#parentGateAnswer').textContent === '91', 'Digits can be typed on a keyboard');
    key('Backspace');
    assert($('#parentGateAnswer').textContent === '9', 'Backspace removes one digit');
    key('Escape');
    assert(!gateOpen() && document.activeElement === $('#btn-more'), 'Escape closes the check and returns focus to a visible button');

    $('#grownupsPickMode').click();
    const welcome = $('#welcomeOverlay');
    $('#welcomeGrownups').focus();
    $('#welcomeGrownups').click();
    key('Escape');
    assert(!gateOpen() && welcome.classList.contains('visible') && document.activeElement === $('#welcomeGrownups'),
      'Escape over the welcome picker closes only the check');
    const top = () => { const r = $('#parentGateOk').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); };
    $('#welcomeGrownups').click();
    await wait(400);
    assert(top() === $('#parentGateOk'), 'The check sits above the welcome picker');
    gate.click();
    await wait(30);
    assert(!gateOpen() && !modalOpen(), 'Tapping beside the check cancels it');

    // ── Spoken prompt follows the sound switch ───────────────
    if (window.speechSynthesis) {
      AudioManager.init();
      if (AudioManager.getMasterMuted()) AudioManager.toggleMute();
      spoken.length = 0;
      ParentGate.request();
      $('#parentGateCancel').click();
      assert(spoken.length === 1 && /ask a grown-up to help/i.test(spoken[0]), 'The check says "Ask a grown-up to help" aloud');
      AudioManager.toggleMute();
      ParentGate.request();
      $('#parentGateCancel').click();
      AudioManager.toggleMute();
      assert(spoken.length === 1, 'The check stays quiet when sound is off');
    }

    // ── Grown-ups corner and the privacy policy inside the page ─
    const here = location.href;
    const openGrownups = async () => {
      $('#welcomeGrownups').click();
      answer(right());
      await waitFor(modalOpen, 'the Grown-ups corner');
    };
    await openGrownups();
    const body = $('#grownupsModal .modal__body.grownups');
    const policy = $('#grownupsPolicy');
    assert(body.offsetHeight && !policy.offsetHeight, 'The right answer opens the Grown-ups corner');
    assert(!/\bages?\b|\d\s*\+|\d\s*–\s*\d/i.test(body.textContent.replace(/30 days/i, '') + $('.welcome-choices').textContent),
      'Modes are described without ages');
    calls.length = 0;
    $('#grownupsPolicyOpen').click();
    await waitFor(() => /iPhone/.test(policy.textContent) && policy.offsetHeight, 'the privacy policy');
    assert(modalOpen() && !body.offsetHeight && !calls.length && location.href === here,
      'The privacy policy opens inside the Grown-ups corner, not in another page');
    const headings = [...policy.querySelectorAll('h3')].map(h => h.textContent);
    assert(headings.some(h => /website/i.test(h)) && headings.some(h => /iPhone and iPad app/i.test(h)),
      'The policy describes the website and the iPhone and iPad app separately');
    assert(!policy.querySelector('a[href="./"]') && !/compl(y|ies|iant)\b/i.test(policy.textContent),
      'The in-page policy has no link that reloads the app and makes no compliance claim');
    assert(policy.contains(document.activeElement) && policy.scrollWidth <= policy.clientWidth, 'Focus moves into the policy, which fits the width');
    $('#grownupsPolicyBack').click();
    assert(body.offsetHeight && !policy.offsetHeight && document.activeElement === $('#grownupsPolicyOpen'),
      'Back returns to the Grown-ups corner');
    $('#grownupsPolicyOpen').click();
    $('#grownupsClose').click();
    await openGrownups();
    assert(body.offsetHeight && !policy.offsetHeight, 'Reopening the corner starts at its first page');
    $('#grownupsClose').click();
  } finally {
    window.print = original.print;
    window.open = original.open;
    HTMLInputElement.prototype.click = original.inputClick;
    HTMLAnchorElement.prototype.click = original.anchorClick;
    performance.now = original.now;
    if (original.speak) window.speechSynthesis.speak = original.speak;
    delete navigator.share;
    $('#welcomeOverlay').classList.remove('visible');
  }
  return { passed: checks.length, checks };
})();

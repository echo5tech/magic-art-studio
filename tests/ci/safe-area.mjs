// Run after build.mjs. Emulates the device insets (status bar, camera column,
// home indicator) that Chromium reports as zero, and checks that every control
// stays clear of them. Set SHOTS=<folder> to keep a picture of each screen.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
process.chdir(import.meta.dirname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const assets = new Set(readdirSync('site', { recursive: true }).filter(f => types[extname(f)]));

// name, width, height, [top, right, bottom, left]
const CASES = [
  ['iphone', 402, 874, [62, 0, 34, 0]],
  ['duo-outer', 466, 678, [0, 84, 34, 0]],
  ['duo-inner-land', 951, 669, [0, 84, 34, 0]],
  ['duo-inner-land-mirrored', 951, 669, [0, 0, 34, 84]],
  ['duo-inner-port', 669, 951, [82, 0, 34, 0]],
  ['ipad', 1032, 1376, [32, 0, 20, 0]],
  // The app beside the other one: controls sit on the outer side of each
  ['duo-half-right', 475, 669, [0, 84, 34, 0]],
  ['duo-half-left', 475, 669, [0, 0, 34, 84]],
  ['duo-half-tall', 334, 951, [82, 0, 34, 0]],
  // Folded and on its side: the column stays on the camera's side
  ['duo-outer-land', 678, 466, [0, 84, 21, 0]],
  ['duo-outer-land-mirrored', 678, 466, [0, 0, 21, 84]],
  // The website also runs sideways on phones, and the app on any iPad
  ['iphone-land', 874, 402, [0, 62, 21, 62]],
  ['iphone-land-14', 844, 390, [0, 47, 21, 47]],
  ['iphone-land-mini', 812, 375, [0, 50, 21, 50]],
  // Display Zoom makes everything bigger, so the page gets smaller
  ['iphone-land-zoomed', 693, 320, [0, 43, 18, 43]],
  ['iphone-se-zoomed', 320, 568, [20, 0, 0, 0]],
  ['iphone-se-land-zoomed', 568, 320, [0, 0, 0, 0]],
  ['ipad-land', 1376, 1032, [32, 0, 20, 0]],
  // Android foldables and tablets. Sizes as published by device lists, not measured
  // on a device; edges are Android's usual status and gesture bars
  ['fold7-cover', 412, 960, [32, 0, 24, 0]],
  ['fold7-inner', 984, 1092, [32, 0, 24, 0]],
  ['fold7-inner-land', 1092, 984, [32, 0, 24, 0]],
  ['fold7-half', 491, 1092, [32, 0, 24, 0]],
  ['fold6-cover', 323, 792, [32, 0, 24, 0]],
  ['fold6-inner', 619, 720, [32, 0, 24, 0]],
  ['pixel-fold-inner', 791, 820, [32, 0, 24, 0]],
  ['pixel-fold-inner-scaled', 692, 717, [32, 0, 24, 0]],
  ['flip', 360, 840, [32, 0, 24, 0]],
  ['ipad-mini', 744, 1133, [24, 0, 20, 0]],
  ['ipad-mini-land', 1133, 744, [24, 0, 20, 0]],
  ['ipad-11', 834, 1194, [24, 0, 20, 0]],
  ['ipad-11-land', 1194, 834, [24, 0, 20, 0]],
  ['ipad-11-third', 375, 834, [24, 0, 20, 0]],
  ['android-tablet', 800, 1280, [24, 0, 24, 0]],
  ['android-tablet-land', 1280, 800, [24, 0, 24, 0]],
  // Small windows with room for one column of tools
  ['window', 599, 480, [0, 0, 0, 0]],
  ['window-smaller', 560, 400, [0, 0, 0, 0]],
];
// Paper size without insets, measured before safe areas were added
const BASELINE = [
  [375, 667, 335, 347], [667, 375, 552, 217], [402, 874, 362, 554], [874, 402, 760, 244],
  [440, 956, 400, 636], [956, 440, 842, 282], [466, 678, 426, 358], [678, 466, 564, 308],
  [669, 951, 605, 607], [951, 669, 572, 415], [334, 951, 294, 631], [475, 669, 435, 349],
  [744, 1133, 680, 789], [1133, 744, 677, 466], [1032, 1376, 629, 1098], [1376, 1032, 920, 754],
  [507, 1376, 467, 1056], [320, 1376, 280, 1056],
];

/** Runs in the page: problems with the visible controls inside `scope`. */
function inspect({ scope, insets, minTarget, duo }) {
  const [top, right, bottom, left] = insets;
  const problems = [];
  const label = e => (e.id ? '#' + e.id : '.' + String(e.className).split(' ')[0] + '[' + (e.getAttribute('aria-label') || e.textContent.trim()).replace(/\s+/g, ' ').slice(0, 20) + ']');
  const controls = [...document.querySelectorAll(scope)]
    .flatMap(root => [...root.querySelectorAll('button, a[href], input, summary')])
    .filter(e => {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      return r.width && r.height && s.pointerEvents !== 'none' &&
        e.checkVisibility({ visibilityProperty: true }) && !e.closest('.modal-overlay:not(.visible)');
    });
  if (!controls.length) problems.push('no visible controls in ' + scope);
  const seen = [];
  for (const e of controls) {
    const r = e.getBoundingClientRect();
    // What scrolling and clipping ancestors leave visible
    const v = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    let scrolls = false, escapes = getComputedStyle(e).position === 'absolute';
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      // An absolute box is not clipped by what lies between it and its containing block
      if (escapes && s.position === 'static') continue;
      escapes = s.position === 'absolute';
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const q = p.getBoundingClientRect();
        if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1 && !p.matches('.toolbar__tools')) scrolls = true;
        // The tray's row of tabs is swiped sideways: trayProblems checks that all can be reached
        if (p.id === 'stickerCategories' && /auto|scroll/.test(s.overflowX)) scrolls = true;
        v.left = Math.max(v.left, q.left); v.top = Math.max(v.top, q.top);
        v.right = Math.min(v.right, q.right); v.bottom = Math.min(v.bottom, q.bottom);
      }
      if (s.position === 'fixed') break;
    }
    const cut = Math.max(v.left - r.left, v.top - r.top, r.right - v.right, r.bottom - v.bottom,
      -r.left, r.right - innerWidth, scrolls ? 0 : Math.max(-r.top, r.bottom - innerHeight));
    if (cut > 1 && !scrolls) problems.push(label(e) + ' is clipped by ' + cut.toFixed(1) + 'px');
    if (v.right - v.left < 1 || v.bottom - v.top < 1) continue; // scrolled away
    // What scrolls may pass under the home indicator on its way up
    const into = Math.max(top - v.top, left - v.left, v.right - (innerWidth - right), scrolls ? 0 : v.bottom - (innerHeight - bottom));
    // On a Duo the tools, and upright the header, share the clock's edge: see edgeProblems
    const shares = duo && (e.closest('.rail .tool-dock') || e.closest('.topline .toolbar'));
    if (into > 0.5 && !(shares && v.bottom <= innerHeight - bottom)) problems.push(label(e) + ' is ' + into.toFixed(1) + 'px inside an inset');
    if (minTarget) {
      // Small visuals widen their tap area with an absolute pseudo-element
      const grow = Math.max(0, ...['::before', '::after'].map(p => {
        const s = getComputedStyle(e, p);
        return s.content !== 'none' && s.position === 'absolute' ? -parseFloat(s.top) || 0 : 0;
      }));
      const size = Math.min(e.offsetWidth, e.offsetHeight) + 2 * grow;
      if (size < 43.5) problems.push(label(e) + ' is only ' + size + 'px');
    }
    seen.push([e, v, scrolls]);
  }
  // What scrolls may pass under a pinned row of buttons
  seen.forEach(([a, p, scrollsA], i) => seen.slice(i + 1).forEach(([b, q, scrollsB]) => {
    if (a.contains(b) || b.contains(a) || (scrollsA && scrollsB && (a.closest('.paint-mixer__footer') || b.closest('.paint-mixer__footer')))) return;
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 1 && h > 1) problems.push(label(a) + ' overlaps ' + label(b));
  }));
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) problems.push('page overflows');
  return problems;
}

/** Runs in the page: where the paper is. */
function paper() {
  const r = document.getElementById('mainCanvas').getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}

/** Runs in the page: all of the element can be seen and tapped. */
function inView(selector) {
  const e = document.querySelector(selector), r = e.getBoundingClientRect();
  return r.bottom <= innerHeight && [r.top + 2, r.bottom - 2].every(y => e.contains(document.elementFromPoint(r.left + r.width / 2, y)));
}

// A newly opened sheet must accept taps at both edges of the button. Wait
// for hit testing to catch up with the layout without scrolling it into view.
async function checkInView(page, selector, label) {
  try {
    await page.waitForFunction(inView, selector, { timeout: 2000 });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    report(label, [selector + ' is not in view']);
  }
}

/** Runs in the page: tools that the open brush picker lies over. */
function coveredTools() {
  const picker = document.getElementById('toolVariantPopover');
  return [...document.querySelectorAll('.tool-dock .dock-tool')].filter(e => {
    const r = e.getBoundingClientRect();
    return picker.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).map(e => '#' + e.id + ' is under the brush picker');
}

/** Runs in the page: controls that lie under the clock or the camera, and tools that
    are not in the column beside them. `taken` is what iOS covers: [x, y, right, bottom]. */
function edgeProblems({ taken, rail, topline }) {
  const problems = [];
  const classes = document.body.classList;
  if (classes.contains('rail') !== !!rail || (rail && !classes.contains('rail-' + rail))) problems.push('the tools are not in the ' + (rail || 'usual place'));
  if (classes.contains('topline') !== !!topline) problems.push('the header is on the wrong line');
  for (const e of document.querySelectorAll('.toolbar button, .toolbar .brand-copy, .tool-dock button, .pocket-palette button, .desk-footer button')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !e.checkVisibility({ visibilityProperty: true })) continue;
    for (const [x, y, right, bottom] of taken) {
      if (r.left < right && r.right > x && r.top < bottom && r.bottom > y) problems.push((e.id || e.className) + ' is under the clock or camera');
    }
  }
  if (rail) {
    const tools = [...document.querySelectorAll('.tool-dock .dock-tool')].map(e => e.getBoundingClientRect());
    if (tools.some(r => r.bottom > innerHeight || r.top < 0) || tools.at(-1).bottom - tools[0].top < 300) problems.push('the tools do not fit');
  }
  return problems;
}
const DUO_CLOCK = { 'duo-outer': [382, 0, 466, 150], 'duo-inner-land': [867, 25, 951, 98], 'duo-inner-land-mirrored': [0, 25, 84, 98],
  'duo-inner-port': [540, 20, 669, 70], 'duo-half-right': [391, 25, 475, 98], 'duo-half-left': [0, 25, 84, 98] };

const DESK = '.toolbar, .tool-dock, .desk-footer, .pocket-palette, .panel-collapse-btn, .studio-scrub-rail, .side-panel, .canvas-area';
// Everything that opens over the desk
const click = id => page => page.evaluate(id => document.getElementById(id).click(), id);
const show = id => page => page.evaluate(id => document.getElementById(id).classList.add('visible'), id);
const hide = id => page => page.evaluate(id => document.getElementById(id).classList.remove('visible'), id);
/** The brush picker of the first or last tool that has one in this mode. */
const brushes = from => page => page.evaluate(from => {
  const families = [...document.querySelectorAll('.tool-dock .dock-tool')];
  if (from === 'last') families.reverse();
  for (const family of families) {
    for (let tap = 0; tap < 2; tap++) {
      family.click();
      if (document.getElementById('panelClose').offsetParent && document.getElementById('sidePanel').classList.contains('open')) document.getElementById('panelClose').click();
      if (document.querySelector('#toolVariantPopover.visible')) return;
    }
  }
}, from);
// name, open it, where its controls are, close it, { only on, must be in view }
const SURFACES = [
  ['more', click('btn-more'), '#actionPopover', click('btn-more')],
  ['templates', click('btn-templates'), '#templateModal', click('templateClose')],
  ['gallery', click('btn-gallery'), '#galleryModal', click('galleryClose')],
  ['grownups', show('grownupsModal'), '#grownupsModal', hide('grownupsModal')],
  ['gate', page => page.evaluate(() => { window.ParentGate.request(); }), '#parentGate, .parent-gate', click('parentGateCancel')],
  ['paper', show('paperModal'), '#paperModal', hide('paperModal')],
  ['resize', click('btn-resize'), '#paperModal', click('paperClose'), { onScreen: '.resize-apply' }],
  ['hidden', click('toolsToggle'), DESK, click('toolsToggle'), { onScreen: '#toolsToggle' }],
  ['confirm', show('confirmDialog'), '#confirmDialog', hide('confirmDialog')],
  ['welcome', show('welcomeOverlay'), '#welcomeOverlay', hide('welcomeOverlay')],
  ['mixer', page => page.evaluate(() => window.PaintMixer.open('#9173C9', () => {})), '#paintMixerModal',
    click('paintMixerClose'), { onScreen: '#paintMixerApplyBtn' }],
  ['sticker', page => page.evaluate(() => {
    document.querySelector('.desk-footer').classList.add('has-sticker');
    document.getElementById('stickerSize').hidden = false;
  }), DESK, page => page.evaluate(() => {
    document.querySelector('.desk-footer').classList.remove('has-sticker');
    document.getElementById('stickerSize').hidden = true;
  })],
  ['panel', page => page.evaluate(() => document.querySelector('.pocket-more').click()), '#sidePanel', click('panelClose'), { when: 'overlay' }],
  ['collapsed', click('panelCollapseBtn'), DESK, page => page.evaluate(() => {
    const expand = document.getElementById('scrubExpandBtn');
    (expand.offsetWidth ? expand : document.getElementById('panelCollapseBtn')).click();
  }), { when: 'docked' }],
  ['brushes-first', brushes('first'), '#toolVariantPopover', hide('toolVariantPopover')],
  ['brushes-last', brushes('last'), '#toolVariantPopover', hide('toolVariantPopover')],
  // As far into the corner as the paper goes
  ['text', async page => {
    await page.evaluate(() => document.getElementById('tool-text').click());
    await settle(page);
    const p = await page.evaluate(paper);
    await page.mouse.click(p.right - 4, p.bottom - 4);
  }, '#textPopup', hide('textPopup'), { when: 'studio' }],
];

const server = createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!assets.has(name)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(name)] }).end(readFileSync('site/' + name));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();

const setInsets = (cdp, [top, right, bottom, left]) =>
  cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });

async function open(width, height, insets, mode) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await setInsets(cdp, insets);
  await page.goto(origin + '/?mode=' + mode);
  await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
  await settle(page, true);
  return { context, page, cdp };
}
/** Wait for the paper to refit (200 ms after its box changes, only when asked)
    and for everything that is sliding or fading to arrive. */
const settle = (page, refit = false) => page.evaluate(async refit => {
  const frames = async () => { for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); };
  await frames();
  if (refit) await new Promise(done => setTimeout(done, 220));
  await Promise.allSettled(document.getAnimations()
    .filter(a => a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished));
  await frames();
}, refit);

const failures = [];
// ONLY=<text> checks the layouts whose name contains it, such as duo-outer
const only = process.env.ONLY;
const report = (label, problems) => problems.forEach(problem => failures.push(label + ': ' + problem));

function paperProblems(p, width, height, [top, right, bottom, left]) {
  const problems = [];
  if (p.left < left || p.top < top || p.right > width - right || p.bottom > height - bottom) problems.push('paper reaches into an inset');
  const share = p.width * p.height / (width * height);
  if (share < (height > 340 ? 0.25 : 0.21)) problems.push('paper is only ' + (share * 100).toFixed(1) + '% of the screen');
  return problems;
}

/** All four starter cards and the speaker are whole, apart and on the paper. */
function cardProblems() {
  const area = document.getElementById('paperInvitation').parentElement.getBoundingClientRect();
  const cards = [...document.querySelectorAll('.starter-card, .starter-speak-btn')].map(card => [card.dataset.starter || 'speaker', card.getBoundingClientRect(), card]);
  const problems = cards.length === 5 ? [] : [cards.length + ' starter controls instead of 5'];
  cards.forEach(([name, a, card], i) => {
    if (a.width < 44 || a.height < 44) problems.push(`${name} card is ${a.width}x${a.height}`);
    if (a.left < area.left || a.right > area.right || a.top < area.top || a.bottom > area.bottom) problems.push(name + ' card leaves the paper');
    if (card.scrollWidth > card.clientWidth + 1 || card.scrollHeight > card.clientHeight + 1) problems.push(name + ' card cuts off its content');
    for (const [other, b] of cards.slice(i + 1)) {
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5) problems.push(`${name} card covers ${other}`);
    }
  });
  return problems;
}

/** The stickers are beside the paper, big enough, and the way out is in view. */
function trayProblems({ overlay, insets: [top, right, bottom, left] }) {
  const problems = [];
  const at = e => e.getBoundingClientRect();
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  if (document.body.classList.contains('sticker-tray') !== overlay) return ['the tray is ' + (overlay ? 'missing' : 'open')];
  const panel = at(document.getElementById('sidePanel')), paper = at(document.getElementById('mainCanvas'));
  if (overlap(panel, paper)) problems.push('the stickers cover the paper');
  const share = paper.width * paper.height / (innerWidth * innerHeight);
  if (share < (overlay ? .16 : .25)) problems.push('paper beside the stickers is only ' + (share * 100).toFixed(1) + '% of the screen');
  if (paper.left < left || paper.top < top || paper.right > innerWidth - right || paper.bottom > innerHeight - bottom) problems.push('paper reaches into an inset');
  const grid = document.getElementById('stickerGrid'), items = [...grid.children].map(at);
  if (items.some(r => r.width < 44 || r.height < 44)) problems.push('a sticker is smaller than 44px');
  if (items.some((a, i) => items.slice(i + 1).some(b => overlap(a, b)))) problems.push('stickers overlap');
  const columns = items.filter(r => Math.abs(r.top - items[0].top) < 2).length;
  if (columns % 2) problems.push(columns + ' columns: one lies on the fold');
  if (!overlay) return problems;
  const view = at(grid);
  if (view.height < items[0].height) problems.push('not one whole row of stickers is in view');
  if ([...document.querySelectorAll('.sticker-tab')].map(at).some(r => r.width < 44 || r.height < 44)) problems.push('a tab is smaller than 44px');
  const list = document.getElementById('stickerCategories'), rest = [list.scrollLeft, list.scrollTop];
  for (const tab of list.children) {
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const t = at(tab), l = at(list);
    if (t.left < l.left - 1 || t.right > l.right + 1 || t.top < l.top - 1 || t.bottom > l.bottom + 1) problems.push(tab.textContent + ' cannot be scrolled into view');
  }
  [list.scrollLeft, list.scrollTop] = rest;
  const done = document.getElementById('trayDone'), d = at(done);
  if (d.width < 44 || d.height < 44 || d.right > innerWidth - right || d.bottom > innerHeight - bottom || d.left < left) problems.push('Done is out of reach');
  if (document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2) !== done) problems.push('Done is covered');
  if (document.body.classList.contains('rail') && overlap(panel, at(document.querySelector('.tool-dock')))) problems.push('the tray covers the tools');
  return problems;
}

const jobs = [];
for (const mode of ['kids', 'studio']) {
  for (const [width, height, paperWidth, paperHeight] of only ? [] : BASELINE) {
    jobs.push(async () => {
      const label = `${width}x${height} ${mode} without insets`;
      const { context, page } = await open(width, height, [0, 0, 0, 0], mode);
      const p = await page.evaluate(paper);
      if (Math.abs(p.width - paperWidth) > 2 || Math.abs(p.height - paperHeight) > 2) {
        report(label, [`paper is ${p.width}x${p.height}, was ${paperWidth}x${paperHeight}`]);
      }
      report(label, await page.evaluate(inspect, { scope: DESK, insets: [0, 0, 0, 0], minTarget: mode === 'kids' }));
      if (shots) await page.screenshot({ path: `${shots}/zero-${width}x${height}-${mode}.png` });
      await context.close();
    });
  }
  for (const [name, width, height, insets] of CASES.filter(([name]) => !only || name.includes(only))) {
    const overlay = width < 768 || height <= 500;
    jobs.push(async () => {
      const label = `${name} ${width}x${height} ${mode}`;
      const minTarget = mode === 'kids';
      const { context, page } = await open(width, height, insets, mode);
      const shot = async suffix => {
        if (!shots) return;
        await page.waitForTimeout(400); // freshly shown icons paint a little late
        await page.screenshot({ path: `${shots}/${name}-${mode}${suffix}.png` });
      };
      report(label, paperProblems(await page.evaluate(paper), width, height, insets));
      report(label, await page.evaluate(inspect, { scope: DESK, insets, minTarget, duo: name.startsWith('duo') }));
      report(label, await page.evaluate(cardProblems));
      report(label, await page.evaluate(edgeProblems, {
        taken: DUO_CLOCK[name] ? [DUO_CLOCK[name]] : [],
        rail: insets[1] === 84 ? 'right' : insets[3] === 84 ? 'left' : '',
        topline: name === 'duo-inner-port',
      }));
      await shot('');
      for (const [surface, show, scope, close, { when, onScreen } = {}] of SURFACES) {
        if (when === 'overlay' && !overlay) continue;
        if (when?.startsWith('studio') && mode !== 'studio') continue;
        if (when === 'docked' && overlay) continue;
        await show(page);
        await settle(page, surface === 'collapsed');
        report(label + ' ' + surface, await page.evaluate(inspect, { scope, insets, minTarget, duo: name.startsWith('duo') }));
        if (surface.startsWith('brushes')) report(label + ' ' + surface, await page.evaluate(coveredTools));
        if (onScreen) await checkInView(page, onScreen, label + ' ' + surface);
        await shot('-' + surface);
        await close(page);
        await settle(page);
      }
      await click('tool-stamp')(page);
      await settle(page, true);
      report(label + ' stickers', await page.evaluate(inspect, { scope: '#sidePanel', insets, minTarget, duo: name.startsWith('duo') }));
      report(label + ' stickers', await page.evaluate(trayProblems, { overlay, insets }));
      await shot('-stickers');
      await context.close();
    });
  }
}

// Narrow split windows have no room for a vertical dock. Check both sets
// of presets and make sure the form can be submitted without scrolling.
for (const [mode, width, height] of [['kids', 480, 320], ['studio', 390, 330], ['studio', 320, 320]]) {
  jobs.push(async () => {
    const label = `${width}x${height} ${mode} compact`;
    const insets = [0, 0, 0, 0];
    const { context, page } = await open(width, height, insets, mode);
    for (const id of ['zoomOut', 'zoomIn', 'zoomReset', 'toolsToggle']) {
      if (!await page.evaluate(inView, '#' + id)) report(label, [id + ' is not in view']);
    }
    await click('btn-resize')(page);
    await settle(page);
    report(label, await page.evaluate(inspect, { scope: '#paperModal', insets, minTarget: true }));
    await checkInView(page, '.resize-apply', label);
    await context.close();
  });
}

// Short screens have no insets to blame: the picker scrolls to its last button
// and the mixer keeps its confirm button in view.
for (const [width, height] of [[667, 375], [874, 402], [956, 440], [568, 320]]) {
  jobs.push(async () => {
    const label = `${width}x${height} short`;
    const { context, page } = await open(width, height, [0, 0, 0, 0], 'kids');
    await show('welcomeOverlay')(page);
    await settle(page);
    const picker = await page.evaluate(() => {
      const overlay = document.getElementById('welcomeOverlay');
      const at = () => overlay.querySelector('.welcome-card').getBoundingClientRect();
      overlay.scrollTop = 0;
      const top = at().top;
      overlay.scrollTop = overlay.scrollHeight;
      return { top, bottom: at().bottom };
    });
    if (picker.top < 0 || picker.bottom > height) report(label, ['the picker cannot be scrolled into view ' + JSON.stringify(picker)]);
    await page.evaluate(() => { document.getElementById('welcomeOverlay').classList.remove('visible'); window.PaintMixer.open('#9173C9', () => {}); });
    await settle(page);
    if (!await page.evaluate(inView, '#paintMixerApplyBtn')) report(label, ['the mixer confirm button is hidden']);
    if (shots) await page.screenshot({ path: `${shots}/short-${width}x${height}-mixer.png` });
    await context.close();
  });
}

// Insets can arrive after the page has loaded, and change on a fold
jobs.push(async () => {
  const { context, page, cdp } = await open(951, 669, [0, 0, 0, 0], 'kids');
  for (const insets of [[0, 84, 34, 0], [0, 0, 34, 84]]) {
    await setInsets(cdp, insets);
    await settle(page, true);
    const p = await page.evaluate(paper);
    report('late insets', paperProblems(p, 951, 669, insets));
    if (!await page.evaluate(side => document.body.classList.contains('rail-' + side), insets[1] ? 'right' : 'left')) report('late insets', ['the tools did not move']);
  }
  await context.close();
});

// iOS says where the clock and camera are: the tools take what is left of the column
jobs.push(async () => {
  const cases = [
    // size, insets, what iOS reports, column, first and last tool stay between
    ['live activity', 466, 678, [0, 84, 34, 0], [[388, 12, 70, 210]], 'right', 222, 644],
    ['camera below', 678, 466, [0, 84, 21, 0], [[600, 400, 60, 60]], 'right', 8, 400],
    ['camera above', 678, 466, [0, 0, 21, 84], [[18, 6, 60, 60]], 'left', 66, 445],
    ['no room', 466, 678, [0, 84, 34, 0], [[388, 12, 70, 420]], '', 0, 678],
    ['bar over the screen', 466, 678, [0, 84, 34, 0], [[0, 0, 466, 30]], 'right', 178, 644],
    // As an iPhone Duo with iOS 27.2 reports them
    ['folded, camera at the top left', 678, 466, [0, 0, 21, 84], [[29.33, 29.33, 37, 37], [0, 0, 84, 82]], 'left', 86, 445],
    ['folded and upright', 466, 678, [0, 84, 34, 0], [[399.67, 29.33, 37, 37], [382, 0, 84, 174], [0, 0, 466, 2]], 'right', 178, 644],
    ['clock above', 669, 951, [82, 0, 34, 0], [[500, 20, 160, 50]], 'top', 0, 951],
    ['camera in the header', 669, 951, [82, 0, 34, 0], [[300, 20, 60, 60]], '', 0, 951],
  ];
  for (const [name, width, height, insets, areas, place, from, to] of cases) {
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.addInitScript(areas => {
      window.Capacitor = {
        isNativePlatform: () => true,
        nativePromise: async plugin => {
          if (plugin === 'ScreenAreas') return { areas: areas.map(([x, y, width, height]) => ({ x, y, width, height })) };
          throw Object.assign(new Error('missing'), { code: 'OS-PLUG-FILE-0008' });
        },
      };
    }, areas);
    await setInsets(await context.newCDPSession(page), insets);
    await page.goto(origin + '/?mode=kids');
    await page.waitForFunction(() => !!window.CanvasManager?.getCanvas());
    await settle(page, true);
    report(name, await page.evaluate(edgeProblems, {
      taken: areas.filter(area => area[2] < width / 2 && place).map(([x, y, w, h]) => [x, y, x + w, y + h]),
      rail: place === 'top' ? '' : place, topline: place === 'top',
    }));
    const [top, bottom] = await page.evaluate(() => {
      const tools = [...document.querySelectorAll('.tool-dock .dock-tool')].map(e => e.getBoundingClientRect());
      return [tools[0].top, tools.at(-1).bottom];
    });
    if (top < from || bottom > to) report(name, [`the tools are from ${top} to ${bottom}`]);
    // Another change: until iOS answers again, everything stays where it is
    const moves = await page.evaluate(async () => {
      const at = () => ['.dock-tool', '#btn-undo'].map(s => document.querySelector(s).getBoundingClientRect().top).join();
      const before = at();
      window.dispatchEvent(new Event('takenareaschange'));
      const between = at();
      await new Promise(done => setTimeout(done, 50));
      return [before, between, at()];
    });
    if (new Set(moves).size > 1) report(name, ['the tools jump while iOS is asked again: ' + moves.join(' → ')]);
    await context.close();
  }
});

// With Reduce Motion the keyboard must still get into a dialog
jobs.push(async () => {
  const { context, page } = await open(1133, 744, [0, 0, 0, 0], 'studio');
  for (const [button, modal] of [['btn-new', 'paperModal'], ['btn-gallery', 'galleryModal']]) {
    await page.focus('#' + button);
    await page.keyboard.press('Enter');
    await page.waitForFunction(id => document.getElementById(id).contains(document.activeElement), modal, { timeout: 3000 })
      .catch(() => report('focus', [modal + ' does not get the focus']));
    await page.keyboard.press('Escape');
    await settle(page);
  }
  await context.close();
});

// Long presses and drags must not lift pictures, buttons or links off the page
jobs.push(async () => {
  const { context, page } = await open(402, 874, [0, 0, 0, 0], 'kids');
  const draggable = await page.evaluate(() => {
    document.body.append(document.createElement('img'));
    return ['img', 'button', 'a'].filter(tag => getComputedStyle(document.querySelector(tag)).webkitUserDrag !== 'none');
  });
  report('touch', draggable.map(tag => tag + ' can be dragged'));
  // Chromium does not know this Safari property, so read the rule itself
  const rule = readFileSync('site/styles.css', 'utf8').match(/([^{}]*)\{[^{}]*-webkit-touch-callout:\s*none/);
  for (const tag of ['img', 'button', 'a']) {
    if (!rule || !new RegExp('(^|[\\s,])' + tag + '\\s*(,|$)').test(rule[1].trim())) report('touch', [tag + ' opens the long-press menu']);
  }
  await context.close();
});

try {
  const total = jobs.length;
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
    while (jobs.length) {
      try { await jobs.shift()(); } catch (error) { failures.push(String(error.stack || error)); }
    }
  }));
  for (const failure of failures) console.error(failure);
  assert.equal(failures.length, 0, 'Safe area problems');
  console.log(total, 'safe area layouts passed');
} finally {
  await browser.close();
  server.close();
}

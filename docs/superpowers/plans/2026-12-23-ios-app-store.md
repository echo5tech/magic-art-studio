# iOS App Store Release Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking. Execution: tasks 1-5 in parallel worktrees, then integration, then review.

**Goal:** Ship the existing drawing app as an offline iOS app for iPhone, iPad and iPhone Duo, and fix the artwork-loss and kids-safety problems on the website at the same time.

**Architecture:** The web app stays build-free at the repo root. `native/` holds a Capacitor 9 project whose web folder is generated from the root by an allowlist script. Web code reaches native features only through `window.NativeBridge`, which is inert in a browser.

**Tech Stack:** Vanilla JS, IndexedDB, Capacitor 9.2.1 (SPM), GitHub Actions `xcode-27`, Playwright.

**Spec:** docs/superpowers/specs/2026-12-23-ios-app-store-design.md

## Global Constraints
- No framework, bundler or runtime dependency in the root web app. Match the existing IIFE style and comments.
- Never lose art: no path may delete or overwrite an unsaved picture without first keeping a copy.
- No visible question that a pre-reader must read to keep their picture.
- iOS 18.2 minimum; Xcode 27.1+; Capacitor packages pinned exactly; bundle ID `net.saturnhq.artstudio`.
- No remote host may appear in the native web folder.
- Do not bump `sw.js` VERSION or any `?v=`; integration does that once.
- Existing suites must stay green: `cd tests/ci && npm run check` (about 20 s; `node build.mjs && node browser.mjs <name>` runs one suite). A changed expectation needs a reason in the commit message.
- New files must be `git add`ed before `build.mjs` sees them.

## Shared interfaces
```js
// js/native.js (Task 5) — loaded first; safe in browsers
window.NativeBridge = {
  isNative: boolean,
  call(plugin, method, options): Promise<any>,   // Capacitor.nativePromise; rejects when !isNative
  fs: null | ArtFs,                              // non-null only when native
  sharePNG(blob, title): Promise<void>,          // rejects with name 'AbortError' on cancel
  pickPhoto(): Promise<Blob|null>,               // library only; null on cancel
  haptic(kind: 'light'|'success'): void,
  setDarkChrome(isDark: boolean): void           // status bar contrast
}
// ArtFs (all paths relative to Library/art)
{ write(path, text): Promise<void>, read(path): Promise<string|null>, rename(from, to): Promise<void>,
  remove(path): Promise<void>, list(dir): Promise<string[]> }   // write creates parent folders; remove ignores missing

// js/parent-gate.js (Task 3)
window.ParentGate = { request(reason?: string): Promise<boolean>, isOpen(): boolean }

// js/art-files.js (Task 1)
window.ArtFiles = { create(fs): ArtMirror }
// ArtMirror: putAutosave(key, record), clearAutosave(key), putArtwork(record), removeArtwork(id),
//            putBooks(list), loadIndex(), loadArtwork(id), loadAutosave(key) — all async

// additions
Gallery.setFiles(mirror)                          // Task 1; call before Gallery.init()
CanvasManager.onBeforeRefit(cb)                   // Task 2; cb runs before the view scale changes
Zoom.setBaseScale(scale)                          // may now exceed 1
```

## Review Focus
1. Storage emptied by iOS while files remain: the gallery and desk come back, and a new save never overwrites a restored picture's ID.
2. A child draws before recovery finishes loading: both pictures survive.
3. Device full: the previous good copy stays intact and an error is visible.
4. Folding or rotating while a finger is down: the stroke ends at its last true point.
5. A second tap on Share or Photo while the grown-ups check is open: one check, one sheet.

### Task 1: Durable gallery storage
**Files:** Modify `js/gallery.js`; create `js/art-files.js`, `tests/art-files.browser.js`; register the suite in `tests/ci/browser.mjs`; add the script to `index.html` and `sw.js` ASSETS.
- [ ] Tests first, in-memory ArtFs, asserting: startup, trash pruning, eviction and listing never call `getAll()` on full artwork records; closing the connection underneath the app (`onclose`, or `InvalidStateError` on `transaction`) followed by save succeeds; an emptied database is rebuilt from files with the same ids, names, books and trash state; a save after rebuild gets a new higher id; a write that fails halfway leaves the previous generation readable; deleting permanently removes the file and it does not come back; a corrupt newest file falls back to the previous one; `putAutosave` still reaches files when IndexedDB is failing.
- [ ] `DB_VERSION` 4 adds an `artmeta` store `{id,name,date,thumbnail,bookId,trashedAt}` kept in the same transaction as every artwork write, back-filled by cursor in `onupgradeneeded`. Listing, trash and eviction read only this store.
- [ ] `db.onclose` clears `db`; every transaction goes through one helper that reopens and retries once.
- [ ] File layout: `index.json`, `art/<id>/<generation>.json`, `desk/<key>/<generation>.json`. Write the new generation, then replace the index by temp file and rename, then drop generations older than the previous one. One write queue. Autosave coalesces to the newest pending record.
- [ ] Rebuild imports the highest id first and finishes before any save is allowed. File errors never block drawing or IndexedDB saves; they surface once through `window.showToast`.
- [ ] Call `navigator.storage?.persist?.()` once, ignoring refusal.

### Task 2: Drawing safety and screen fit
**Files:** Modify `js/app.js` (pointer, autosave, restore), `js/canvas-manager.js`, `js/zoom.js`; create `tests/desk-safety.browser.js`; update `tests/editable-recovery.browser.js` for silent restore; register the suite.
- [ ] Tests first, asserting: 12 s of strokes with 1 s gaps produces an autosave within 8 s of the first unsaved stroke; hiding the page mid-stroke keeps that stroke and saves it; reload restores the desk with no dialog; if the child has already drawn when recovery arrives, the recovered picture is saved to My art and the new drawing stays; unfolding 466x678 to 669x951 gives scale over 1.3 and identical exported pixels; five size changes keep pixels, stickers and undo; a resize during a stroke adds no ink after the last true point; `pointercancel` on a stroke older than 150 ms keeps it, younger drops it; in kids mode a second touch neither cancels nor joins the stroke; a pen stroke ignores touches and a pen landing during a touch stroke replaces it; text popup and brush picker close or move on resize with typed text kept; Studio keeps the same art point centred across a refit.
- [ ] `MAX_FIT = 2`. Refit once per animation frame; only the blank-paper rebuild stays debounced.
- [ ] Remove the "Keep working on your last drawing?" dialog. New picture keeps archiving first, as today.

### Task 3: Grown-ups check, fonts and privacy
**Files:** Create `js/parent-gate.js`, `fonts/nunito-latin.woff2`, `fonts/nunito-latin-ext.woff2`, `fonts/OFL.txt`, `support.html`, `tests/parent-gate.browser.js`; modify `index.html`, `privacy.html`, `styles.css` (font-face, gate), `js/app.js` (gated actions, privacy view), `sw.js`, `tests/ci/build.mjs`, `tests/ci/browser.mjs`, `firebase.json`.
- [ ] Tests first, asserting: Share, Photo, Print and Grown-ups do nothing until the check passes, by tap, Enter key and synthetic click; wrong answers never open it and three in a row pause it for 30 s; every opening shows a new question; Escape and backdrop cancel; focus is trapped then restored; two fast taps open one check; launch makes zero requests to other hosts; Nunito is the font actually used; the privacy policy opens inside the page.
- [ ] The check: multiply two random numbers from 6 to 9 and 3 to 9, digits entered on large buttons, "Ask a grown-up to help" spoken through the existing read-aloud module if sound is on. No grace period.
- [ ] Remove the hold gesture and its toast. Call `navigator.share` and `photoInput.click()` while the OK tap still counts as a user gesture. When `NativeBridge?.isNative`, use `sharePNG` and `pickPhoto`, and hide `#btn-print`, `#fullscreenBtn` and PWA/cloud panels.
- [ ] Replace the "ages 3-6" / "7+" style labels with "Simple" and "All the tools". Privacy policy: separate Website and iPhone/iPad app sections, plain facts, no legal-compliance claims, retention, deletion, and device backups. Keep the existing contact address.
- [ ] Drop the font branches in `sw.js` and delete the old font cache on activate. Precache fonts.

### Task 4: Safe areas and small layouts
**Files:** Modify `studio.css`, `styles.css`; create `tests/ci/safe-area.mjs`, wired into `npm run check`.
- [ ] Test first, using CDP `Emulation.setSafeAreaInsetsOverride`: at iPhone 402x874 (62/0/34/0), Duo outer 466x678 (0/84/34/0), inner 951x669 (0/84/34/0 and mirrored left), inner 669x951 (82/0/34/0), iPad 1032x1376 (32/0/20/0), Duo halves 475x669 and 334x951, both modes: no visible control intersects an inset, no page overflow, no control clipped or overlapping, kids targets at least 44 px, paper no smaller than 25% of the screen. With zero insets the paper size at each existing size stays within 2 px of today.
- [ ] Define `--safe-top/right/bottom/left` once and use them for header, heading, paper, dock, palette, panels, popovers and modals.
- [ ] `-webkit-touch-callout: none` and no dragging on images, buttons and links. Welcome picker scrolls when short. Mixer confirm stays visible in short landscape.

### Task 5: Native shell, icon and CI
**Files:** Create `native/{package.json,package-lock.json,capacitor.config.json,build-web.mjs,README.md}`, `native/ios/**`, `native/assets/icon.svg`, `js/native.js`, `tests/native-bridge.browser.js`, `.github/workflows/ios.yml`, `.github/workflows/ios-release.yml`; modify `firebase.json`, `.gitignore`, `tests/ci/build.mjs`.
- [ ] `build-web.mjs` copies an allowlist into `native/www`, removes the cloud, PWA, service worker and manifest references from its `index.html`, adds a self-only Content-Security-Policy, and fails if any `http(s)://` host other than the SVG namespace, `mailto` support or privacy URL text remains. Test it on Linux in the existing CI.
- [ ] Generate the iOS project. Info.plist: portrait on iPhone, all on iPad, light style, `ITSAppUsesNonExemptEncryption` false, multiple scenes off, photo-add purpose text, no camera key. `App.swift`: `.ignoresSafeArea(.container)` and `.defersSystemGestures(on: .all)`. PrivacyInfo.xcprivacy with reasons for the plugins used. Launch screen in #F8F7F3.
- [ ] Icon: original full-bleed 1024 px opaque PNG rendered from `icon.svg`, no text, no emoji.
- [ ] `ios.yml` on pull requests, no secrets: fail if the SDK is below 27.1; build for simulator; UI test draws, terminates, relaunches and finds the drawing; screenshots on iPhone, 13-inch iPad and Duo uploaded as artifacts.
- [ ] `ios-release.yml`, manual only, environment `app-store`: import certificate and profile, archive, export, upload, always delete the keychain. README lists every secret and the exact Apple steps.

### Task 6: Integration
- [ ] Merge the task branches, wire `Gallery.setFiles(ArtFiles.create(NativeBridge.fs))` before `Gallery.init()`, bump `sw.js` VERSION and `?v=`, run everything, run the iOS workflow, look at the screenshots.
- [ ] Age-range check on iOS where required. Listing text, review notes, screenshot set, updated `STORE_PACKAGING.md`.
- [ ] Independent reviews by Claude and by GPT-6.3 Astra; fix confirmed findings.

# Rainbow Attic

A playful drawing app for kids that runs in the browser, installs like an app, and works offline.

**Live app:** https://magic-art-studio.web.app

![Rainbow Attic on desktop](docs/art-desk-desktop.png)

## Features

- **Two modes:** Little Artist, with a small set of big, friendly tools, and Studio, with more brushes, opacity, and layers.
- **Brushes and tools:** paintbrush, crayon, pencil, marker, watercolor, rainbow, sparkle, glow, kaleidoscope, fill, shapes, text, stickers, and more.
- **Magic mirror:** draw on one side and watch both sides appear.
- **Coloring pages and drawing ideas** for getting started.
- **My art:** a gallery stored on the device in IndexedDB, with autosave and recovery.
- **Photos, sharing, and printing:** draw on a photo, export a PNG, share, or print.
- **No accounts, ads, or analytics.** See the [privacy policy](https://magic-art-studio.web.app/privacy).

## Tech stack

Plain HTML, CSS, and JavaScript, with no framework, dependencies, or build step.

- Canvas 2D with Pointer Events for drawing
- IndexedDB for artwork
- Service worker and web app manifest for offline use and installation
- Firebase Hosting

## Project structure

```text
index.html            App shell and markup
styles.css            Base styles
studio.css            Current "art desk" layout and theme
sw.js                 Service worker and offline cache
manifest.json         PWA manifest
privacy.html          Privacy policy
support.html          Help and contact page
beta.html             Invitation for testers; the app itself never links to it
images/               Pictures for beta.html
js/
  app.js              App state, UI wiring, and input handling
  canvas-manager.js   Canvas engine: layers, undo/redo, symmetry, export
  gallery.js          IndexedDB gallery and autosave
  art-files.js        Copy of all art as files, for the iOS app
  native.js           The only code that talks to the iOS app
  parent-gate.js      Grown-ups check before sharing, photos and settings
  layers.js           Layers panel
  templates.js        Coloring pages
  stickers.js, audio.js, zoom.js
  tools/              One file per drawing tool
icons/                App icons
fonts/                Nunito, bundled
native/               iOS app: Capacitor shell, build and release scripts
tests/                Browser regression checks
docs/                 Design notes, roadmap, App Store listing, and screenshots
firebase.json         Hosting configuration
```

The `fix_*`, `restructure_*`, `inject_*`, `update_*`, and `generate_*` scripts in the root are one-off migration helpers. The app doesn't use them.

## Local development

Serve the folder over HTTP. Service workers don't run from `file://`.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://localhost:4173. Add `?mode=kids` or `?mode=studio` to choose a mode.

When you change a cached file, bump `VERSION` in `sw.js` and the file's `?v=` number in `index.html`.

### Tests

With the server running, use a disposable browser session, because the checks save sample artwork:

```sh
npx --yes agent-browser open 'http://localhost:4173/?mode=kids'
npx --yes agent-browser wait '#mainCanvas'
npx --yes agent-browser eval --stdin < tests/art-desk.browser.js
```

To run every check the way GitHub does, see [tests/ci/README.md](tests/ci/README.md).

## iPhone and iPad app

See [native/README.md](native/README.md) for building and releasing, and [docs/app-store/LISTING.md](docs/app-store/LISTING.md) for the store listing.

## Deployment

With the [Firebase CLI](https://firebase.google.com/docs/cli) installed and access to the project:

```sh
firebase deploy --only hosting
```

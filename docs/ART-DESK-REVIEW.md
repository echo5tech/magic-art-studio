# Magic Art Studio: art desk redesign

Next steps: [feature roadmap and app-store direction](NEXT-LEVEL-ROADMAP.md), reviewed September 14, 2026.

The strongest part of the original app is its immediate, playful drawing feedback: rainbow and sparkle brushes, stickers, sounds, and undo. The layered canvas engine already supports substantially more than the interface makes easy to discover.

The main usability problems were the oversized color panel, brush-size controls below the fold, too many equally prominent header actions, a first-run mode decision, and hidden Save/Redo controls on smaller screens. Several gallery and template cards also relied on mouse clicks, and transparent closed dialogs remained reachable by keyboard.

## Design decisions

- Keep the warm paper, sage, lavender, rounded shapes, playful tools, and existing sound effects.
- Give the paper the largest continuous space. Separate drawing tools, picture actions, and color/brush options into stable areas.
- Show seven familiar tools with custom illustrated icons and short labels. One tap activates a tool; tapping an active Brush or Magic button opens its brush choices.
- Start in Little Artist mode immediately. Keep Studio mode, advanced brushes, opacity, layers, photos, export, print, sound, and the grown-ups corner in More.
- On phones, keep the tools and a row of quick colors at the bottom. Put extra options in a dismissible sheet.

## Functional improvements

- Three brush-size presets that drive the real stroke width.
- Rainbow and Soft color sets. Mix a color opens the native chooser in one tap, starts with the current brush color, and handles both live changes and committed selections.
- A simple butterfly mirror switch for drawing both sides at once.
- Twelve drawing prompts that never change the artwork or interrupt drawing.
- An empty-paper illustration that disappears on the first stroke and stays out of exported artwork.
- Visible autosave status after the storage transaction commits, including a failure state.
- Save the current picture to My art before starting a new drawing or replacing it with a saved picture/coloring page. Failed storage preserves the current picture.
- Prepare coloring pages before replacing artwork, preserve their proportions, and select the fill tool automatically.
- Keyboard-accessible gallery/template buttons, hidden closed dialogs, and keyboard focus containment in open dialogs.
- Updated offline app-shell caching to include the new stylesheet.

## Verification

Completed: 49 browser regression checks, JavaScript syntax checks, and `git diff --check`.

Visually checked 1440×900, 1024×768, 768×1024, 390×844, 320×568, and 844×390. The paper stays inside the viewport with no horizontal page overflow, and main drawing-tool targets are at least 44 pixels in both dimensions at those sizes. Also checked the phone More menu and Studio brush/layer controls.

Reload recovery restored pixel-identical artwork. With the local HTTP server stopped, the service worker loaded the canvas, all seven tools, and the new stylesheet while an uncached network probe failed. The server was then restarted.

[Desktop preview](art-desk-desktop.png) · [Phone preview](art-desk-phone.png)

Run a local server:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Run the repeatable browser checks in a **disposable localhost browser session**. The checks create sample artwork in that session's IndexedDB.

```sh
npx --yes agent-browser open 'http://localhost:4173/?mode=kids'
npx --yes agent-browser wait '#mainCanvas'
npx --yes agent-browser eval --stdin < tests/art-desk.browser.js
```

The checks cover pointer-driven brush/sticker/shape/fill drawing, pixel-exact undo/redo and gallery reopening, mirror output, palettes, size presets, drawing ideas, completed autosave writes, gallery saving, safe cancellation, simulated storage failure, archive-before-replace, coloring pages, PNG export, and horizontal overflow.

Browser verification does not replace observation with children or physical-device testing. The existing gallery/autosave format remains a flattened image; reopening a Studio picture does not preserve its editable layer stack. There is no cloud sync.

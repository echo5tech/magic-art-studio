# Magic Art Studio on the App Store: design

Approved by the owner on 2026-12-23. Replaces the iOS parts of `STORE_PACKAGING.md`.

## Intent
Put the existing kids' drawing app on the Apple App Store, working well on iPhone, iPad and iPhone Duo, without losing a child's art. Android follows soon after, so choices must carry over.

## Approaches
| Approach | Trade-off |
|---|---|
| **Capacitor 9 with bundled files (chosen)** | Keeps the drawing engine, supplies Duo and scene support, reusable for Android |
| Hand-written Swift host | Fewer dependencies, but Android needs a second host |
| Native rewrite | Rebuilds every brush and splits web and app |

## Goals
1. **Artwork is safe, on the website too.** An unfinished picture returns with no question asked. Autosave runs at least every 8 seconds of active drawing. A lost database connection reopens. The app also keeps drawings as real files and restores from them if web storage is emptied.
2. **Kids Category rules.** One adult-level check guards Grown-ups, Share, Photo and Print, for touch, keyboard and assistive use alike. No network request at launch. Fonts are bundled. The privacy text matches what ships.
3. **Every screen fits.** Existing pictures may be enlarged up to 2x to fit. Controls respect all four safe areas. Folding mid-stroke never adds a stray line.
4. **iOS app.** Works offline from first launch. GitHub builds it. Release is a manual, protected workflow that uploads to TestFlight.
5. **Store listing pack.** 1024 px icon, screenshots including both Duo displays, listing text, review notes, support page.

## Decisions
- Kids Category band "5 and under" (cannot be changed after approval).
- iOS 18.2 minimum. Built with Xcode 27.1 or later.
- The app turns with the device: iPhone in portrait and both landscapes, iPad in every orientation. (Until 2026-12-24 the iPhone app was portrait only. TestFlight feedback from a folded Duo changed that.)
- The paper follows the screen: turning or unfolding adds blank paper around the picture and never crops or stretches it. New offers papers with a fixed shape as well.
- On a Duo the tools share the column with the clock when it is folded, or open on its side. Open and upright, the header shares the clock's line. This is where Apple's own bars are.
- No cloud backup, Google sign-in, analytics, purchases, live updates or remote code in the app. The dormant cloud code stays on the website only.
- Printing in the app is reached through the system share sheet.
- Apple's age-range check runs only where the system says it is required. The result is never stored or sent.
- The app icon is redrawn as original vector art. The current one was generated with Antigravity and is only 512 px.
- The app name may change later, so the bundle ID must not contain it: `net.saturnhq.artstudio`. It is fixed after the first upload.
- The web origin inside the app is `capacitor://localhost` and must never change after release.

## Non-goals for 1.0
Android packaging, special half-folded layouts, cloud sync, Mac and Vision Pro versions, drawing-engine rewrite.

## Anti-goals
Losing or hiding a child's picture. Asking a pre-reader to answer a text question. Any network traffic from the app.

## Needs a real device before launch
Folding mid-stroke, palm contact with Apple Pencil, storage after update and restore, silent switch, share and photo sheets.

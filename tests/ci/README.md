# Build and test

Run from this directory in a Git checkout with Node 26 and npm.

```sh
npm ci --ignore-scripts --no-audit --no-fund
./node_modules/.bin/playwright install chromium --only-shell
npm run check
```

On a fresh Linux runner, add `--with-deps` to the browser install command.

The build stages tracked files under `tests/ci/site/` using the current Firebase Hosting exclusions. Add new files to Git before testing. Review the public file allowlist in `build.mjs` when introducing new asset types. The generated site and test dependencies are excluded from Hosting.

Playwright serves that directory on loopback and simulates Firebase clean URL redirects. Fresh desktop and phone-sized Chromium sessions reload offline before running the art desk checks. Separate sessions test editable projects, movable stickers and crash recovery both online and offline. The drawing safety suite folds and unfolds the screen, sends real touches and reloads mid-drawing; it only runs through `browser.mjs`. So does `paper-shape`, which turns the screen around a drawing and tries every shape of paper.

`node browser.mjs canvas-view paper-shape` checks pinch, pan, Fit, hidden tools and resizing in both modes. It verifies that turning a device or changing the paper preserves artwork, layers, stickers and undo history.

`safe-area.mjs` emulates device insets (status bar, side camera column, home indicator) at iPhone, iPhone Duo, iPad, Android foldable and Android tablet sizes (the Android ones come from published device lists, not from devices) and checks that controls and paper stay clear of them. Without insets the paper must keep its recorded sizes. On a Duo the tools must be in the clock's column, clear of whatever iOS reports there. `ONLY=duo-outer node safe-area.mjs` checks just the layouts with that name. `SHOTS=<folder> node safe-area.mjs` also saves a picture of every screen.

`native-web.mjs` builds the iOS app's web folder, checks what may go in, and runs the app from it under its Content-Security-Policy. It also empties the web storage and checks that the art comes back from the app's files.

`node --test ../../native/ci/testflight.test.mjs` exercises Families distribution with simulated App Store Connect responses and an ephemeral key. It checks exact build selection, discovery of separately uploaded builds, automatic notification, beta review, verification and retries without access to any release secrets.

`npm run check` runs these parts side by side on a computer with 8 or more cores, and one after another otherwise. Each part also runs by itself after `node build.mjs`. `node browser.mjs <name>` runs only the suites whose name contains it.

GitHub runs **Build and test** on pull requests targeting master, pushes to master and manual runs. Successful jobs retain the tested site for seven days. The artifact name includes the tested SHA (the merge commit for a pull request). No Firebase credentials or deployment steps are used. A green check gives reviewers test evidence only. Production requires separate approval.

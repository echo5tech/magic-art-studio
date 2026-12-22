# Build and test

Run from this directory in a Git checkout with Node 26 and npm.

```sh
npm ci --ignore-scripts --no-audit --no-fund
./node_modules/.bin/playwright install chromium --only-shell
npm run check
```

On a fresh Linux runner, add `--with-deps` to the browser install command.

The build stages tracked files under `tests/ci/site/` using the current Firebase Hosting exclusions. Add new files to Git before testing. Review the public file allowlist in `build.mjs` when introducing new asset types. The generated site and test dependencies are excluded from Hosting.

Playwright serves that directory on loopback and runs the existing art desk checks in fresh desktop and phone-sized Chromium contexts. It then reloads offline through the service worker and checks canvas initialization.

GitHub runs **Build and test** on pull requests targeting master, pushes to master and manual runs. Successful jobs retain the tested site for seven days. The artifact name includes the tested SHA (the merge commit for a pull request). No Firebase credentials or deployment steps are used. A green check gives reviewers test evidence only. Production requires separate approval.

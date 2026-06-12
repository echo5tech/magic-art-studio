# Packaging Magic Art Studio for the App Store & Google Play

Verified June 2026. The app already meets the shared technical bar
(HTTPS, valid manifest with maskable 192/512 icons, offline service
worker, no accounts/ads/analytics/data collection) — what remains is
wrappers, accounts, policy paperwork, and store assets.

## Shared prerequisites (do these first)

1. **Privacy policy page** — required by BOTH stores even with zero data
   collection, and it must be linked *inside the app* too, not just in
   store metadata. Host at `https://magic-art-studio.web.app/privacy.html`
   (public, no login, not a PDF). Wording matters:
   - Do NOT claim "we collect absolutely nothing" — Firebase Hosting logs
     IPs, and an IP is a persistent identifier under COPPA. Say: the app
     itself collects nothing; artwork stays on-device (IndexedDB); the
     only network data is transient hosting logs (IP, user agent) used
     solely to deliver and secure the service — naming this "support for
     internal operations" use is REQUIRED by the amended COPPA Rule
     (in force since April 22, 2026).
   - State retention (logs auto-expire; uninstalling deletes local data)
     and a contact email.
   - Add a small "Grown-ups" info screen in the app linking to it.
2. **Accounts**: Apple Developer Program $99/year; Google Play Console
   $25 one-time.

## Google Play (the easy one — days of work)

Path: **Trusted Web Activity** via Bubblewrap CLI. The store app is a
thin wrapper over the live site; web deploys keep updating it.

1. `npm i -g @bubblewrap/cli` →
   `bubblewrap init --manifest https://magic-art-studio.web.app/manifest.json`
   → `bubblewrap build` → upload the AAB; enroll in Play App Signing.
2. **Digital Asset Links** (the #1 trap): deploy
   `/.well-known/assetlinks.json` on Firebase Hosting listing **both**
   SHA-256 fingerprints — your upload key AND the App Signing key from
   Play Console → Setup → App integrity (Google re-signs the AAB, so the
   local fingerprint alone is wrong → users would see a browser URL bar).
   Verify `curl` returns raw JSON, not rewritten HTML.
3. Target SDK: Bubblewrap's current default (API 35) is valid until
   **Aug 31, 2026**; uploads after that must target API 36.
4. **New personal Play accounts must run a closed test with 12 testers
   for 14 continuous days before production access** (adds ~3–5 weeks).
   Organization accounts (needs a D-U-N-S number) are exempt.
5. Declarations: Target audience = the under-13 age bands (3–11 app;
   misdeclaring as 13+ to dodge Families Policy is an explicit violation)
   → this binds you to **Families Policy** (already satisfied: no ads, no
   IAP, no tracking); Data Safety form = "No data collected/shared"
   (local IndexedDB doesn't count); IARC questionnaire → Everyone/PEGI 3.
6. Assets: 512×512 icon PNG, **1024×500 feature graphic (required)**,
   2+ phone screenshots, 4–8 tablet screenshots ≥1080px (kids apps are
   tablet-heavy, and 4+ at 1080p unlocks featuring).
7. The **Teacher Approved** review (automatic, can't be purchased) gates
   visibility in the Kids tab — tablet polish matters.
8. Test the installed Play build in airplane mode: an asset-link failure
   or non-200 offline start URL surfaces as a crash.

## Apple App Store (moderate — ~1–2 weeks incl. review)

There's no TWA equivalent; the viable 2026 path is **Capacitor 8**
(PWABuilder's iOS template was archived Sept 2025 — don't use it).

1. Mac + **Xcode 26 is mandatory** for any upload since April 28, 2026.
2. `npx cap add ios` with `webDir` pointing at the site files, **bundled
   locally in the binary**. Never set `server.url` to the live site —
   remote-loading is the canonical Guideline 4.2 "repackaged website"
   rejection and breaks the airplane-mode test reviewers run.
3. Code tweak: **guard service-worker registration** when
   `window.Capacitor` exists (SWs don't run on the capacitor:// scheme;
   assets are local anyway). IndexedDB gallery works unchanged in
   WKWebView, with no 7-day eviction inside an app container.
4. De-risk Guideline 4.2 with cheap native wins: native share sheet
   (@capacitor/share) for saving drawings, haptics on tool taps, a real
   splash screen, Apple Pencil/iPad polish, plus a review note explaining
   the app is a full offline drawing studio.
5. **PrivacyInfo.xcprivacy** is required even for zero-data apps
   (NSPrivacyTracking=false, empty collected-data types, plus
   required-reason entries for any Capacitor plugins used).
6. **Kids Category is effectively forced**: outside it, Guideline 2.3.8
   bans "kids/children/ages" wording from the name, subtitle, icon,
   screenshots, and description. Pick the 6–8 age band. The app already
   meets every Kids rule (no ads/analytics/IAP/outbound links — so no
   parental gate needed). Note: Kids Category is a one-way door — future
   updates must keep complying even if you deselect it.
7. App Privacy label: "Data Not Collected". New 2026 age-rating
   questionnaire: answer "unrestricted web access: NO" (true — bundled
   assets), else it force-rates 16+ and loses Kids eligibility.
8. Assets: one 1024×1024 icon (Icon Composer optional for Liquid Glass);
   screenshots for exactly two device classes — 6.9" iPhone (e.g.
   1320×2868) and 13" iPad (e.g. 2064×2752) — exact pixel sizes, no
   browser UI visible.
9. Watch WKWebView memory on old 2–3GB iPads: cap canvas backing-store
   size by devicePixelRatio to avoid content-process kills.

## If cloud sync ships later (see CLOUD_SYNC.md)

The legal posture changes on both stores:
- A Firebase Anonymous Auth UID is a **persistent identifier under
  COPPA** ("anonymous" has no legal effect), and Apple Guideline 5.1.4(b)
  explicitly lists **children's drawings as personal information**.
- A parental gate is NOT verifiable parental consent — cloud sync needs
  real consent (credit-card check, ID, etc.), a written retention policy,
  an in-app delete-my-data path, and updated privacy labels/Data Safety
  forms BEFORE release.
- On iOS, keep Firebase Analytics/GoogleAppMeasurement out of the binary
  entirely (Auth + Firestore only) — its mere presence has caused Kids
  Category rejections.
- EU/UK: sync triggers a DPIA under the UK Children's Code; make sync a
  parent-activated, off-by-default feature.

## Costs & timeline

| | Apple | Google |
|---|---|---|
| Account | $99/year | $25 once |
| Wrapper | Capacitor 8 (Xcode 26) | Bubblewrap TWA |
| Updates | re-release per update | automatic (live site) |
| Realistic timeline | ~1–2 weeks | days (+3–5 weeks if personal account testing gate) |

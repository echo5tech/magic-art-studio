# Cloud Sync — Architecture, Privacy & Deployment Guide (v24+)

Magic Art Studio supports optional, parent-enabled cloud backup powered by **Firebase Authentication**, **Cloud Firestore**, and **Cloud Storage for Firebase**. Cloud sync is **off by default**: out of the box, the app remains 100% local-first with zero Firebase network traffic and zero external Firebase scripts loaded.

---

## 1. Architecture & Local-First Design (v24+)

- **IndexedDB remains the instant source of truth.** Local gallery records and crash-recovery snapshots live in IndexedDB (`MagicArtStudio` v2, with `artworks` and `autosave` object stores managed by `js/gallery.js`). Saving, opening, and deleting drawings always succeed locally first—even in airplane mode.
- **Full editable projects sync alongside flattened PNGs.** Each artwork carries:
  - a lightweight preview `thumbnail` (data URL) stored in Firestore metadata for fast listing,
  - a full-resolution flattened PNG stored in Firebase Storage, and
  - when present, the complete editable multi-layer + movable-sticker project snapshot produced by `CanvasManager.snapshotProject()` stored as a companion `.project.json` object in Firebase Storage.
- **Non-invasive gallery integration.** `js/cloud.js` wraps `Gallery.save`, `Gallery.remove`, and `Gallery.renderGallery` without altering core drawing or IndexedDB behavior:
  - After a local `Gallery.save(...)` commits, `js/cloud.js` queues/uploads the artwork in the background (skipped during cloud pulls to prevent re-upload loops).
  - After a local `Gallery.remove(id)` commits, `js/cloud.js` queues/deletes the mapped cloud document and Storage objects.
  - `Gallery.renderGallery(...)` is wrapped so deletions confirmed inside the gallery modal also trigger `Cloud.deleteArtwork(art.id)` when cloud backup is enabled.
- **Service worker boundaries (`sw.js`).** `sw.js` only intercepts same-origin assets and Google Fonts; cross-origin requests to `firestore.googleapis.com`, `firebasestorage.googleapis.com`, `identitytoolkit.googleapis.com`, and `securetoken.googleapis.com` bypass the service worker completely so they never collide with Firestore's own offline cache or `js/cloud.js`'s retry queue.

---

## 2. Kids-Privacy-First Opt-In Design (COPPA & Store Compliance)

Magic Art Studio is designed for young children (including ages 3–6 / Apple's **Kids Category: 5 and under**). Cloud backup is built around strict opt-in boundaries:

1. **Zero network footprint by default.** Until a grown-up explicitly opts in and supplies a valid Firebase configuration, `js/cloud.js` makes **no network requests** and does **not** import any external Firebase SDK scripts.
2. **Parental gate ≠ verifiable parental consent.**
   - The Grown-ups' Corner press-and-hold gate is a **parental gate** (UI friction intended to keep young children out of adult settings and links).
   - Under **COPPA (16 CFR Part 312)**, **Apple App Store Review Guidelines 5.1.4**, and **Google Play Families policies**, a parental gate alone is **not** verifiable parental consent (VPC) for collecting personal information or persistent identifiers from children.
   - Uploading user-generated artwork tied to a persistent UID (even an anonymous one) and/or linking a parent account requires reviewing applicable legal consent, notice, retention, and deletion requirements before shipping cloud backup enabled in a public children's store release.
3. **Update policies & disclosures before shipping cloud backup publicly.**
   - [`privacy.html`](privacy.html) currently describes a local-only app with no accounts and no artwork leaving the device. **Update `privacy.html` and App Store / Google Play privacy disclosures** (data categories, Firebase/Google as processor, retention, and deletion instructions) before distributing any build with cloud backup configured and enabled for families.
   - See also [`STORE_PACKAGING.md`](STORE_PACKAGING.md) for broader iOS/Android kids-category submission requirements.
4. **Anonymous device auth vs. parent account linking.**
   - **Anonymous Auth (`signInAnonymously`)** creates a random per-device Firebase `uid` with no email address, display name, or password UI. It avoids collecting direct contact PII, while still creating a persistent device identifier scoped to `users/{uid}` and `artworks/{uid}`.
   - **Optional Parent Google Linking (`Cloud.linkParentGoogleAccount()`)** calls `linkWithPopup` with `GoogleAuthProvider` so an adult can sync the same gallery across devices. Because this introduces an adult's Google account identity, it must remain strictly parent-initiated and disclosed.
5. **Data deletion & retention.**
   - Deleting a drawing locally deletes its Firestore document (`users/{uid}/artworks/{cloudId}`) and Storage files (`artworks/{uid}/{cloudId}.png` and `.project.json`), queuing the delete if offline.
   - For full account/data erasure requests, operators must provide a way to delete all documents under `users/{uid}/artworks/*`, all objects under `artworks/{uid}/*`, and the Firebase Auth user record for `uid`.

---

## 3. Firebase Console Setup (One-Time)

1. Open the [Firebase Console](https://console.firebase.google.com) and create or select your project (e.g., `magic-art-studio`).
2. **Authentication → Sign-in method**:
   - Enable **Anonymous**.
   - *(Optional, for parent cross-device sync)* Enable **Google**, set a support email, and add your production and local testing domains under **Authentication → Settings → Authorized domains**.
3. **Firestore Database → Create database**:
   - Select **Production mode** (rules deployed from `firestore.rules` enforce strict per-user access).
   - Choose a region close to your users.
4. **Storage → Get started**:
   - Upgrade to the Blaze plan if prompted (see [Section 10](#10-realistic-spark-vs-blaze-cost-considerations)) and create the default Cloud Storage bucket in the same region as Firestore.
5. **Project settings → Your apps → Web (`</>`)**:
   - Register a web app and copy the `firebaseConfig` object (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

---

## 4. Client Configuration & Enabling Sync

Magic Art Studio stays vanilla JS with no bundler. `js/cloud.js` is loaded alongside the other scripts in `index.html`, but remains completely inert until configured and enabled.

### Providing Firebase Config

Define `window.MAGIC_ART_FIREBASE_CONFIG` before enabling cloud backup (for example, in a small local/deploy-time script loaded before `js/cloud.js`, or passed directly to `Cloud.enable(config)`):

```html
<script>
  window.MAGIC_ART_FIREBASE_CONFIG = {
    apiKey: "YOUR_API_KEY",
    authDomain: "your-project.firebaseapp.com",
    projectId: "your-project",
    storageBucket: "your-project.firebasestorage.app",
    messagingSenderId: "1234567890",
    appId: "1:1234567890:web:abcdef123456"
  };
</script>
<script src="js/cloud.js"></script>
```

> Firebase web config keys identify your Firebase project—they are not secrets. Access control is enforced server-side by `firestore.rules` and `storage.rules`.

### Enabling via UI or API

- **Grown-ups' Corner UI:** Open **Grown-ups' Corner** (behind the hold gate) and use the **Cloud Backup (Optional)** controls to turn backup on/off, sync now, pull drawings to this device, or link a parent Google account.
- **Programmatic API:**
  ```js
  // Enable using window.MAGIC_ART_FIREBASE_CONFIG (or pass an explicit config object)
  await window.Cloud.enable(window.MAGIC_ART_FIREBASE_CONFIG);

  // Pull cloud artworks into the local IndexedDB gallery
  await window.Cloud.pullToLocalGallery();

  // Flush any queued offline uploads/deletes
  await window.Cloud.flushQueue();

  // Disable cloud sync (leaves local IndexedDB artworks untouched)
  await window.Cloud.disable();
  ```

---

## 5. Firestore & Storage Data Model

### Paths

| Store | Path | Contents |
|---|---|---|
| Firestore | `users/{uid}/artworks/{cloudId}` | Artwork metadata + small preview thumbnail |
| Storage | `artworks/{uid}/{cloudId}.png` | Flattened full-resolution PNG (`image/png`, `< 5 MiB`) |
| Storage | `artworks/{uid}/{cloudId}.project.json` | Editable multi-layer + movable-sticker project (`application/json`, `< 5 MiB`, only when `hasProject == true`) |

### Firestore Document Schema (`version: 1`)

Every document under `users/{uid}/artworks/{cloudId}` must conform to the following strict schema (enforced by `firestore.rules`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `name` | `string` | Yes | `1..120` characters |
| `createdAt` | `timestamp` | Yes | Firestore `Timestamp` |
| `updatedAt` | `timestamp` | Yes | Firestore `Timestamp` |
| `thumbnail` | `string` | Yes | Preview data URL, `<= 250,000` characters |
| `storagePath` | `string` | Yes | Matches `^artworks/{uid}/[A-Za-z0-9_-]+\.png$` |
| `hasProject` | `bool` | Yes | `true` when editable project JSON is stored |
| `projectStoragePath` | `string \| null` | Conditional | Required & matches `^artworks/{uid}/[A-Za-z0-9_-]+\.project\.json$` when `hasProject == true`; must be absent or `null` when `hasProject == false` |
| `version` | `int` | Yes | Must equal `1` |
| `localId` | `int \| string \| null` | No | Optional originating IndexedDB key |

### Stable `localId <-> cloudId` Mapping (`magicart_cloud_map_v1`)

Local IndexedDB assigns auto-incrementing integer keys (`id`), which are device-local. `js/cloud.js` persists a stable mapping in `localStorage` under `magicart_cloud_map_v1` linking each local `id` to its deterministic/generated `cloudId`:

- Re-saving an existing local artwork updates the **same** `users/{uid}/artworks/{cloudId}` doc and overwrites its Storage paths instead of creating cloud duplicates.
- Deleting a local artwork resolves its `cloudId` and deletes the corresponding Firestore doc and Storage objects.
- Pulling remote artworks checks `magicart_cloud_map_v1` first so previously pulled items are updated in place rather than duplicated locally.

---

## 6. Security Rules & Deployment

Security rules live at the repository root and are wired into [`firebase.json`](firebase.json):

- **[`firestore.rules`](firestore.rules)**:
  - `rules_version = '2'` with explicit default-deny (`match /{document=**} { allow read, write: if false; }`).
  - Owner-only access (`request.auth != null && request.auth.uid == uid`) for `users/{uid}/artworks/{artworkId}`.
  - `create` and `update` validate `isValidArtwork(uid, artworkId)`: exact key allowlist (`hasOnly`), required keys (`hasAll`), string/size bounds (`name <= 120`, `thumbnail <= 250000`), path regex scoping to the caller's own `uid`, strict `hasProject` ↔ `projectStoragePath` consistency, `Timestamp` checks, `version == 1`, and optional `localId` typing.
- **[`storage.rules`](storage.rules)**:
  - `rules_version = '2'` with explicit default-deny (`match /{allPaths=**} { allow read, write: if false; }`).
  - Owner-only `read, delete` on `artworks/{uid}/{fileName}`.
  - Owner-only `create, update` requiring `request.resource != null`, object size `< 5 MiB` (`5 * 1024 * 1024` bytes), and strict filename-to-MIME matching:
    - `*.png` must have `contentType == 'image/png'`
    - `*.project.json` must have `contentType == 'application/json'`
- **[`firebase.json`](firebase.json)**:
  - Registers top-level `"firestore": { "rules": "firestore.rules" }` and `"storage": { "rules": "storage.rules" }`.
  - Lists `"firestore.rules"` and `"storage.rules"` in `hosting.ignore` so rule files are never published as public static assets and CI packaging (`tests/ci/build.mjs`) remains green.

### Deploying Rules & Hosting

```bash
firebase deploy --only firestore:rules,storage:rules,hosting
```

To deploy only security rules after an edit:

```bash
firebase deploy --only firestore:rules,storage:rules
```

---

## 7. Offline Queue, Retry & Pull Behavior

- **Persistent queue (`magicart_cloud_queue_v1`).** When the device is offline or a network call fails transiently, pending upload and delete intents are stored in `localStorage` under `magicart_cloud_queue_v1`.
- **Per-`cloudId` deduplication.** Queue entries are keyed/coalesced by `cloudId`:
  - Repeated saves to the same drawing collapse into a single latest upload job (avoiding redundant multi-megabyte uploads).
  - A delete for a `cloudId` supersedes any earlier pending upload for that same `cloudId`.
- **Automatic & manual flushing.** `js/cloud.js` listens to the browser `'online'` event and automatically drains `magicart_cloud_queue_v1`. Callers (and Grown-ups' Corner) can also invoke `Cloud.flushQueue()` directly.
- **Firestore local cache.** The Firebase adapter initializes Firestore with `persistentLocalCache` so artwork metadata remains queryable across page reloads and spotty connections.
- **Pulling without re-upload loops (`Cloud.pullToLocalGallery()`).**
  1. Queries `users/{uid}/artworks` for the signed-in user.
  2. Downloads each artwork's flattened PNG and, when `hasProject === true`, its `.project.json` editable multi-layer + movable-sticker payload from Storage.
  3. Writes the restored artwork into IndexedDB through `Gallery.save(...)` while temporarily suppressing the cloud-save hook for that pull operation so pulled records are never immediately re-uploaded.
  4. Records/updates the `localId <-> cloudId` mapping in `magicart_cloud_map_v1`.

---

## 8. Parent Cross-Device Account Linking

By default, enabling cloud backup signs the device in anonymously (`signInAnonymously`), giving it a single-device `uid`. To share the gallery across a family's tablets or recover it on a new device:

1. A parent opens **Grown-ups' Corner** and triggers **Link Google Account** (which calls `Cloud.linkParentGoogleAccount()`).
2. `Cloud.linkParentGoogleAccount()` runs `linkWithPopup(auth.currentUser, new GoogleAuthProvider())`.
3. **UID preservation:** Linking upgrades the anonymous account **in place** without changing `auth.currentUser.uid`. All existing Firestore documents (`users/{uid}/artworks/*`) and Storage files (`artworks/{uid}/*`) immediately belong to the linked Google account with zero data migration.
4. **Second device:** Signing into that same Google account on another device resolves to the linked `uid` (handling `auth/credential-already-in-use` when the Google account was previously linked elsewhere), after which `Cloud.pullToLocalGallery()` restores the family's editable drawings locally.

---

## 9. Offline Automated Testing (`Cloud.setAdapter`)

`js/cloud.js` decouples sync orchestration (queueing, deduplication, mapping, gallery hooks, pull loop suppression, and UI status) from the Firebase SDK behind a pluggable adapter boundary:

```js
window.Cloud.setAdapter(customInMemoryAdapter);
```

Injecting an in-memory adapter lets automated tests exercise the entire sync lifecycle—including offline save/edit/delete queueing, per-`cloudId` coalescing, online queue flushing, multi-layer + sticker `.project.json` round-trips, `pullToLocalGallery()` without echo uploads, and `linkParentGoogleAccount()`—with **zero external network requests** and no Firebase credentials required.

Run the browser test suite against a local static server with `agent-browser` (or Playwright):

```bash
npx agent-browser open 'http://127.0.0.1:4173/?mode=kids'
npx agent-browser eval --stdin < tests/cloud-sync.browser.js
```

---

## 10. Realistic Spark vs. Blaze Cost Considerations

> **Important Firebase billing change:** As of late 2024 / 2025+, **Cloud Storage for Firebase requires the Blaze (pay-as-you-go) plan**—a Spark (no-billing-account) project can no longer provision default Cloud Storage buckets. However, Blaze retains Firebase's **no-cost usage tiers** before any charges accrue.

### No-Cost Tiers on Blaze (Subject to Firebase Pricing Updates)

- **Cloud Storage (default bucket no-cost tier):** ~5 GB stored, ~1 GB/day downloads, ~20,000 uploads/day, ~50,000 downloads/day.
- **Cloud Firestore:** 1 GiB stored, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day.
- **Firebase Authentication:** Anonymous and Google sign-in are included at no cost up to Firebase Auth's generous monthly active user thresholds.

*(Always verify current quotas and regional pricing at [firebase.google.com/pricing](https://firebase.google.com/pricing) before production launch.)*

### Realistic Per-Family Footprint

| Asset | Typical Size | Enforced Limit |
|---|---|---|
| Firestore metadata + thumbnail | ~15 KB – 40 KB | `thumbnail <= 250,000` chars (Firestore doc `< 1 MiB`) |
| Flattened full-size PNG | ~150 KB – 800 KB | `< 5 MiB` (`storage.rules`) |
| Multi-layer + sticker `.project.json` | ~200 KB – 2.5 MB | `< 5 MiB` (`storage.rules`) |

- **1 family with 50 saved artworks:** roughly **20 MB – 150 MB** in Cloud Storage and **1 MB – 2 MB** in Firestore, with a few dozen reads/writes on active drawing days—comfortably inside Blaze no-cost usage tiers.
- **Public multi-family scale (hundreds to thousands of active families):** Storage egress (pulling multi-layer projects across devices) and total stored GB will be the first meters to cross no-cost thresholds.

### Cost Safety Recommendations

1. **Set Google Cloud Billing budget alerts** immediately after enabling Blaze (e.g., alerts at `$1`, `$5`, and `$25` per month).
2. **Keep `storage.rules` size caps enforced** (`< 5 MiB` per file) and monitor Storage egress/object counts in the Firebase Console.
3. **Avoid aggressive polling:** rely on local IndexedDB for rendering and sync only on explicit saves, deletes, reconnects, and user-initiated pulls.

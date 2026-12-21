# Cloud Sync Plan — Firebase Auth + Firestore

> Historical proposal; not an implementation runbook. Reviewed September 14, 2026:
> the current gallery uses IndexedDB, and cloud sync is not implemented. The
> anonymous-auth privacy assumptions, pricing, and example rules below have not
> been validated for a children's release. Follow the local-project-first
> [product roadmap](docs/NEXT-LEVEL-ROADMAP.md) and updated
> [store plan](STORE_PACKAGING.md) before revisiting this proposal.

Goal: let kids save canvases to a personal cloud gallery, without breaking the
current offline-first localStorage gallery.

## Key decisions (read first)

1. **Use Anonymous Auth, not email/Google sign-in.** This is a kids app —
   collecting emails raises COPPA obligations. Anonymous auth gives each
   device a stable `uid` with zero PII and no sign-in UI. A parent-facing
   "link account" upgrade (Google) can come later via `linkWithPopup`.
2. **Full-resolution images go in Firebase Storage, not Firestore.**
   Firestore documents cap at 1 MB; a full-canvas PNG regularly exceeds that.
   Store: Firestore doc = metadata + small thumbnail data-URL (~20 KB),
   Storage object = full PNG blob.
3. **localStorage stays the source of truth.** Cloud is a mirror, synced in
   the background. The app must keep working fully offline (the PWA promise).

## Console setup (manual, one-time)

1. [console.firebase.google.com](https://console.firebase.google.com) → project `magic-art-studio`
2. **Authentication → Sign-in method → Anonymous → Enable**
3. **Firestore Database → Create database** (production mode, pick region close to users)
4. **Storage → Get started** (same region)
5. Project settings → copy the web app config object

## Data model

```
users/{uid}/artworks/{artworkId}   (Firestore)
  name: string
  thumbnail: string        // small data-URL, ~200px
  createdAt: timestamp
  updatedAt: timestamp
  storagePath: string      // "artworks/{uid}/{artworkId}.png"

artworks/{uid}/{artworkId}.png     (Storage)
```

## Security rules

Firestore:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/artworks/{artworkId} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Storage:
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /artworks/{uid}/{artworkId} {
      allow read, write: if request.auth != null && request.auth.uid == uid
                         && request.resource.size < 5 * 1024 * 1024;
    }
  }
}
```

## Implementation steps (code, ~1 session)

1. Load Firebase via CDN modular SDK in `index.html` (keep vanilla-JS, no bundler):
   `firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`, `firebase-storage.js`
   as a `<script type="module">` that exposes `window.Cloud`.
2. New module `js/cloud.js`:
   - `init()` — `signInAnonymously()`, listen to `onAuthStateChanged`
   - `upload(artwork)` — PNG blob → Storage, metadata + thumbnail → Firestore
   - `list()` / `download(id)` / `remove(id)`
   - All methods no-op gracefully when offline (queue in localStorage, flush on
     `online` event)
3. Extend `js/gallery.js`: after a local save succeeds, fire-and-forget
   `Cloud.upload()`. Add a small cloud-status badge (☁️ synced / 🔄 pending)
   per gallery item.
4. Add Firestore offline persistence (`persistentLocalCache`) so the cloud
   gallery also renders offline.
5. Update `sw.js`: do **not** cache `firestore.googleapis.com` /
   `firebasestorage.googleapis.com` requests (the SDK handles its own offline
   queue; SW caching would fight it). Add the two CDN SDK script URLs to the
   font-style cache-first runtime cache.
6. `firebase.json`: add `"firestore": { "rules": "firestore.rules" }` and
   `"storage": { "rules": "storage.rules" }`, deploy with
   `firebase deploy --only firestore:rules,storage:rules,hosting`.

## Cost

Spark (free) plan covers this comfortably: 1 GiB Firestore, 5 GiB Storage,
50k reads/20k writes per day. No billing account needed until ~thousands of
active kids.

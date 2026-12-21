# Packaging Magic Art Studio for iOS and Android

Reviewed September 14, 2026. This proposed release plan supersedes the June plan's blanket compliance claims and delivery estimates. It is not a certification of store readiness. Product priorities are in [the next-level roadmap](docs/NEXT-LEVEL-ROADMAP.md).

## Current state

The app is a deployed drawing PWA with a service worker, local IndexedDB gallery, flattened-image autosave, and a Grown-ups screen. There is no native iOS/Android project in this repository. Browser checks establish useful web behavior; they do not establish native lifecycle, stylus, backup, accessibility, or store-review readiness.

Source review found a remote Google Fonts request, external links in Grown-ups, a two-second hold entry with direct keyboard activation, and photo/share actions elsewhere in the app. Include these in native and privacy review. The previous statement that the app had no outbound links and needed no parental gate was incorrect.

## Recommended packaging approach

Evaluate **Capacitor for both iOS and Android**. It can integrate an existing web project and expose native APIs. Retain the canvas engine initially, with a small boundary around storage, lifecycle events, photo selection, and sharing. [Capacitor documentation](https://capacitorjs.com/docs)

Create a dedicated generated web asset directory containing only the app, rather than pointing the native build at the repository root. Bundle required fonts, icons, templates, and audio. Keep web service-worker behavior separate from native bundled-asset loading. Test offline on the first installed launch, before any network warm-up.

The Android TWA option from the older plan remains an alternative to investigate if maintaining only the hosted PWA becomes the priority. The recommended shared native approach favors consistent offline packaging and platform integration across both stores.

First test a representative iPad and Android tablet for input latency, canvas memory, repeated backgrounding, and project persistence. A framework choice does not guarantee Apple Pencil pressure, palm rejection, or sufficient performance on older hardware. Determine the supported device/OS floor from measurements and the selected runtime's requirements.

Apple evaluates usefulness and the overall app experience under guideline 4.2. A native shell or a few native effects do not guarantee approval. Show the complete offline drawing and project workflow in review notes. [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality)

## Audience, adult actions, and privacy

- **Audience:** with ages 4–5 as the primary design target, plan for Apple's Kids Category, **5 and under**. Its other bands include 6–8 and 9–11; choosing 6–8 by default would mismatch this brief. [Apple Kids guidance](https://developer.apple.com/kids/)
- **Google Play:** declare only age groups intentionally designed and tested for. Including children makes Families requirements applicable; absence of ads alone is not a complete policy review. [Audience guidance](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en), [Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
- **Adult flow:** provide an accessible adult-level gate for external links and purchasing opportunities, checking every route into them. As a product choice, include photo import, sharing outside the app, backup export, and consequential permission requests in the parent flow. Do not assume a hold gesture alone establishes compliance. [Apple parental-gate guidance](https://developer.apple.com/kids/)
- **Privacy review:** inventory actual network traffic, SDKs, permissions, diagnostics, and OS backup behavior in release builds. Use the evidence for the in-app policy and store disclosures. Verify hosting retention instead of copying the old automatic-expiry claim. Review privacy manifests and required-reason API declarations against the specific SDKs and APIs selected.
- **Cloud:** favor local projects and parent-controlled file backup for the first release. Anonymous authentication alone does not establish a suitable children's data model. Review data flows, retention, deletion, and any required consent before uploads. A parental gate is distinct from legal parental consent. [Apple guidelines 5.1.4](https://developer.apple.com/app-store/review/guidelines/#kids)

Align the broader ages currently named in Grown-ups with the final product positioning. Do not copy a “no data collected” answer from the old guide without checking the finished release. `CLOUD_SYNC.md` is historical exploration, not the next shipping step.

## Current submission constraints

Checked against official sources on the review date; recheck when preparing the release.

| Area | Requirement / planning action |
|---|---|
| Apple SDK | iOS/iPadOS uploads have required the iOS/iPadOS 26 SDK or later since April 28, 2026. Select a compatible Xcode toolchain. The build SDK requirement differs from the minimum OS supported. [Apple announcement](https://developer.apple.com/news/?id=ueeok6yw) |
| Android target | New phone/tablet apps and updates must target Android 16, API 36, or later from August 31, 2026. Target SDK and minimum OS are separate settings. [Google requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) |
| Play testing | Personal developer accounts created after November 13, 2023 need at least 12 testers continuously opted in for 14 days before applying for production access. Eligibility to apply does not guarantee approval. Check the owner's account type/status early. [Google testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) |
| Release setup | Confirm developer accounts, signing ownership, bundle/package IDs, support contact, privacy URL, age/content declarations, and the paid/free model before production builds. |
| Store assets | Capture the actual native UI on supported phone/tablet sizes. Prepare original icons and graphics requested by each current console; confirm dimensions at submission time. |

## Native beta acceptance

1. First installed launch works in airplane mode with all core tools and bundled content.
2. Drawing, undo, object editing, fill, and reopening work through rotation and repeated background/foreground cycles.
3. Committed projects survive force-close and app upgrade; storage-full failures preserve the last good version. Background callbacks are not the sole persistence mechanism.
4. Existing web artwork has a parent-visible migration path, such as project export/import. Browser-origin IndexedDB must not be assumed to appear automatically in a newly installed native app.
5. Native storage and OS backup/restore are tested and accurately described. Test uninstall/reinstall separately; promise neither recovery nor deletion of every backup without evidence.
6. Finger/stylus input, accidental second touches, low-memory behavior, safe areas, keyboard appearance, and Android Back are verified on physical devices.
7. Core controls work with assistive technology; motion/audio preferences persist; critical feedback stays visible when muted.
8. Parent import/export, canceled permissions, sharing cancellation, and unavailable external links recover cleanly.
9. The network/SDK inventory matches disclosures and the privacy policy. Content/font/audio licenses are recorded.
10. Families complete child playtests and native beta sessions. Resolve failures, then submit the tested build with accurate screenshots and review notes.

Use milestones rather than a promised calendar duration: native feasibility, project reliability, child playtest, family beta, submission. Device findings, account verification, testing eligibility, and store review affect the schedule.

# Packaging Magic Art Studio for iOS and Android

Updated December 23, 2026. Product priorities are in [the next-level roadmap](docs/NEXT-LEVEL-ROADMAP.md).

## iPhone, iPad and iPhone Duo

The iOS app is a Capacitor 9 shell in [`native/`](native/README.md) around the same web code. GitHub Actions builds, tests and uploads it, so no Mac is needed.

| Where | What |
|---|---|
| [native/README.md](native/README.md) | How it is built, the steps at Apple, releasing, checks on real devices |
| [docs/app-store/LISTING.md](docs/app-store/LISTING.md) | Listing text, privacy and age answers, notes for the reviewer, screenshot sizes |
| [Design](docs/superpowers/specs/2026-12-23-ios-app-store-design.md) | What was decided and why |

Before the first submission: deploy the website, so that the privacy and support pages exist; create the certificate, profile, app record and key; try the build on real devices; take the screenshots.

Dates to keep in mind: from April 2027 Apple requires the iOS 27 SDK and iPhone Duo screenshots. The build already uses that SDK.

TestFlight does not accept testers under 13. Children can try the app on a parent's device.

## Android

Not started. The shell, the file copy of the art and the grown-ups check can be reused. Native code still to write for Android: a photo picker, the files behind `js/native.js`, the Back button and Play's age signals. The Android rows and the Play notes below are from September 14, 2026: check them again first.

## Audience, adult actions, and privacy

- **Audience:** with ages 4–5 as the primary design target, plan for Apple's Kids Category, **5 and under**. Its other bands include 6–8 and 9–11; choosing 6–8 by default would mismatch this brief. [Apple Kids guidance](https://developer.apple.com/kids/)
- **Google Play:** declare only age groups intentionally designed and tested for. Including children makes Families requirements applicable; absence of ads alone is not a complete policy review. [Audience guidance](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en), [Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
- **Adult flow:** provide an accessible adult-level gate for external links and purchasing opportunities, checking every route into them. As a product choice, include photo import, sharing outside the app, backup export, and consequential permission requests in the parent flow. Do not assume a hold gesture alone establishes compliance. [Apple parental-gate guidance](https://developer.apple.com/kids/)
- **Privacy review:** inventory actual network traffic, SDKs, permissions, diagnostics, and OS backup behavior in release builds. Use the evidence for the in-app policy and store disclosures. Verify hosting retention instead of copying the old automatic-expiry claim. Review privacy manifests and required-reason API declarations against the specific SDKs and APIs selected.
- **Cloud:** favor local projects and parent-controlled file backup for the first release. Anonymous authentication alone does not establish a suitable children's data model. Review data flows, retention, deletion, and any required consent before uploads. A parental gate is distinct from legal parental consent. [Apple guidelines 5.1.4](https://developer.apple.com/app-store/review/guidelines/#kids)

`CLOUD_SYNC.md` is historical exploration, not the next shipping step.

## Current submission constraints

Checked against official sources on the review date; recheck when preparing the release.

| Area | Requirement / planning action |
|---|---|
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

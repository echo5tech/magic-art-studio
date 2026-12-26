# iOS app

A Capacitor 9 shell around the web app in the repository root. The app contains
all its files, loads nothing from the internet, and has no accounts, analytics
or updates outside the App Store.

| File | Job |
|---|---|
| `build-web.mjs` | Copies what `index.html` loads into `www/`, without the cloud, PWA and remote font parts, adds a Content-Security-Policy, and stops on any other host |
| `capacitor.config.json` | App ID, web address, colours |
| `ios/App/App/` | The app: SwiftUI shell, photo picker, privacy manifest, icon |
| `ios/App/AppUITests/` | Draws with real touches, kills the app, checks that the drawing is back |
| `render-icon.mjs` | Renders `assets/icon.svg` into the 1024 px app icon |
| `ci/` | Simulator, packaging and TestFlight release scripts |
| `../js/native.js` | The only code in the web app that talks to the shell |

## Never change after the first release

- **Bundle ID** `net.saturnhq.artstudio`. Apple treats another one as another app.
- **Web address** `capacitor://localhost`, which is `iosScheme` and `hostname` in
  `capacitor.config.json`. Every saved drawing belongs to it. With another
  address the app opens empty.

CI fails if either one changes.

## Everyday use

Needs Node 24 or later. No Mac is needed for this part.

```sh
cd native
npm ci --ignore-scripts
npm run sync                # builds www/ and copies it into the Xcode project
npm run icon                # after editing assets/icon.svg; needs npm ci in tests/ci
```

Set `CAP_TELEMETRY_DISABLED=1` to stop the Capacitor command from reporting its
use. The app itself never reports anything.

On a Mac, open `ios/App/App.xcodeproj` with Xcode 27.1 or later after
`npm run sync`. Do not let Xcode convert the
project to another format: `cap sync` would then fail without saying so.

To raise the version, change both `MARKETING_VERSION = 1.0.0;` lines of the app
in `ios/App/App.xcodeproj/project.pbxproj`. The release workflow sets the build
number.

Packages are pinned to exact versions, and the one remote Swift package to an
exact revision in `Package.resolved`. After an upgrade, check the names and
options that `js/native.js` uses against the new Swift sources: a method that
does not exist never answers instead of failing.

## Design notes

**Photos.** `PhotoPickerPlugin.swift` opens Apple's own picker, which needs no
permission and shows only the library. Neither ready-made option was good enough:

- `@capacitor/camera` asks for access to the whole photo library before it opens
  the gallery. It also contains camera code, for which App Store checks can
  demand a camera purpose text.
- The web file input always adds "Take Photo" on a device with a camera, and an
  app can only replace that menu from iOS 18.4. This app starts at 18.2.

**Clock and camera.** On an iPhone Duo they stand in a column that is free for an
app's tools otherwise. CSS safe areas give only the width of that column, so
`ScreenAreasPlugin.swift` tells the page what iOS covers in it, and
`layoutScreenEdges()` in `js/app.js` puts the tools in the rest.

**Saved art.** Art files are in `Library/art`, which iOS keeps and includes in
device backups. The Filesystem plugin replaces a file by deleting the old one
first, so a kill at that moment would lose both. `js/native.js` renames the old
file to `<name>.bak`, moves the new one in, then deletes the `.bak`. If the app
is killed between the two moves, `<name>` is missing until the next save, and
reading it gives the whole `.bak`, which is the previous version.
Writing itself is not atomic, so write to a temporary name and rename.

**Text menu.** Selecting text offers Look Up, Search Web and Share, which lead out
of the app without the grown-ups check. `CapacitorView.swift` removes them.

**Age range.** Some places require apps to ask iOS for the user's age range.
`checkAgeRange()` in `js/native.js` does so at launch, only where iOS says it is
required, and drops the answer. It uses `@capawesome/capacitor-age-signals`,
which has no network code and stores nothing.

**Logs.** `loggingBehavior` is `none`, because Capacitor would otherwise print
every saved drawing to the device log. Set it to `debug` locally to look into a
plugin problem.

## Continuous integration

`.github/workflows/ios.yml` runs on every pull request without secrets. It
builds for the simulator with Xcode 27.2, runs the UI tests on an iPhone, a
13-inch iPad and an iPhone Duo, and stores the pictures as the artifact
`ios-screenshots-<commit>`.

XCTest cannot turn a Duo simulator in Xcode 27.2, so `DuoTurn.swift` does it in
the way Xcode's own Duo controls do. That is private to Apple: tests only.

The tests do not unfold the Duo yet. That needs `XCUIHinge` from Xcode 27.3, and
GitHub's runners have only its release candidate, without simulators for it. Once
they do, change `DEVELOPER_DIR` in the workflow and add
`SWIFT_ACTIVE_COMPILATION_CONDITIONS='$(inherited) HINGE'` to its build command.

## First release: steps at Apple

You need a paid Apple Developer Program membership. A computer with OpenSSL is
enough. Do this in a folder outside the repository.

1. **Certificate request.**

   ```sh
   umask 077
   openssl genrsa -out distribution.key 2048
   openssl req -new -key distribution.key -out distribution.csr -subj "/CN=Rainbow Attic distribution"
   ```

2. **Certificate.** On [Certificates](https://developer.apple.com/account/resources/certificates/list)
   choose +, then **Apple Distribution**, and upload `distribution.csr`. Download
   `distribution.cer`.
3. **Certificate file.** Run the first two lines. The issuer shows a code such as
   `OU=G3`. Download the matching "Worldwide Developer Relations" certificate from
   [Apple PKI](https://www.apple.com/certificateauthority/) and use its name below.

   ```sh
   openssl x509 -inform der -in distribution.cer -out distribution.pem
   openssl x509 -in distribution.pem -noout -issuer
   openssl x509 -inform der -in AppleWWDRCAG3.cer -out wwdr.pem
   openssl pkcs12 -export -legacy -inkey distribution.key -in distribution.pem -certfile wwdr.pem -out distribution.p12
   ```

   Choose a long password. `-legacy` matters: macOS cannot read the newer format.
   Leave it out if your OpenSSL is older than version 3.
4. **App ID.** On [Identifiers](https://developer.apple.com/account/resources/identifiers/list)
   choose +, App IDs, App. Bundle ID: **Explicit**, `net.saturnhq.artstudio`.
   Turn on **Declared Age Range** and leave every other capability off.
5. **Profile.** On [Profiles](https://developer.apple.com/account/resources/profiles/list)
   choose +, then **App Store Connect** under Distribution. Pick the App ID and the
   certificate from step 2. Download the `.mobileprovision` file.
6. **App record.** In [App Store Connect](https://appstoreconnect.apple.com/apps)
   choose +, New App: platform iOS, the bundle ID above, and any SKU. Afterwards
   copy the number called **Apple ID** from App Information.
7. **API key.** In App Store Connect open Users and Access, Integrations,
   App Store Connect API, Team Keys. Create a key with the role **App Manager**.
   Copy the Key ID and the Issuer ID, and download the `.p8` file. Apple offers
   the download only once.
8. **GitHub environment.** In the repository settings, under Environments, create
   `app-store`. Limit deployment to the branch `master`, and add yourself as a
   required reviewer, so that nothing is signed without your click. Then add these
   to the environment, not to the repository:

   | Secret | Value |
   |---|---|
   | `IOS_CERTIFICATE_P12_BASE64` | `base64 -w0 distribution.p12` |
   | `IOS_CERTIFICATE_PASSWORD` | The password from step 3 |
   | `IOS_PROFILE_BASE64` | `base64 -w0` of the `.mobileprovision` file |
   | `APP_STORE_CONNECT_KEY_ID` | Key ID from step 7 |
   | `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID from step 7 |
   | `APP_STORE_CONNECT_PRIVATE_KEY` | The whole text of the `.p8` file |

   | Variable | Value |
   |---|---|
   | `APP_STORE_APP_ID` | The number from step 6 |
   | `TESTFLIGHT_FAMILIES_GROUP_ID` | The ID after `/testflight/groups/` in the URL of the external **Families** group |

   In App Store Connect, complete the TestFlight test information and beta
   review contact details. Keep the existing Families group and its public
   link. The release script checks the group ID, name, type and app.

9. **Store the files.** Keep the `.key`, `.p12` and `.p8` in a password manager and
   delete the folder. They must never be committed, and this repository is public.
10. **Availability.** In App Store Connect, under Pricing and Availability, turn off
    Mac and Apple Vision Pro. The app is made and tested for touch.

## Every release

1. Raise the version if the last one is already in the App Store.
2. In GitHub Actions, run **iOS release** on `master`. Optionally enter instructions
   for testers in **What to Test**. If left blank, the workflow supplies a short
   drawing, zoom and recovery checklist. Approve the protected release as usual.
3. After Apple validates the upload, the workflow finds that exact iOS version
   and build, fills in missing English test notes, enables automatic notification,
   adds Families and submits for TestFlight Beta App Review. It preserves existing
   tester groups and notes. The run summary distinguishes a pending review from
   an approved build. Apple makes the build available to Families after approval.
4. Try the list below on real devices. Public App Store review and release stay
   manual. The certificate and profile last one year. Repeat steps 1 to 3, 5 and
   8 above with new ones before they expire.

### Check or resume an existing TestFlight build

If the upload succeeded but submission failed, use **TestFlight existing build**
on `master` with the exact version and build number from the release summary.
Leave **Submit to Families** unchecked for a read-only check. Select it to
finish an interrupted submission or submit a specific build immediately. This
action uses the same protected environment and never signs or reuploads.
Rerunning **iOS release** would produce a different build.

Resolve any missing compliance information, Apple rejection or review limit
in App Store Connect before retrying. The workflow never cancels another
review, changes the public link or submits an internal-only build.

### Uploads from Xcode, Transporter and other services

**Families TestFlight uploads** checks App Store Connect every 15 minutes and
can also be run by hand on `master`. It looks for unexpired, validated iOS
uploads since `TESTFLIGHT_FROM`. It waits until each upload is five minutes old
to give the release workflow time to add custom notes. It checks Apple's state
again on every run, including after a missed run or a temporary failure.
Already configured builds require no writes. When multiple builds of a version
are ready, the scan submits the oldest first and waits for Apple's review
before submitting the next. Other versions can proceed independently.
Apple [limits submissions](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)
to six per 24 hours. A build marked **TestFlight Internal Only** cannot go
to Families.

This check uses a separate GitHub environment called `testflight-families`.
Restrict it to the branch `master`, with no tag patterns. It needs the same
two app and group variables as above and a UTC start time in `TESTFLIGHT_FROM`
(format `YYYY-MM-DDTHH:MM:SSZ`). Set the three `APP_STORE_CONNECT_*` secrets
using a separate App Manager team key. Do not put the signing certificate,
password, provisioning profile or protected release key in this environment.
Apple team keys cover all apps on the team. The script checks the bundle ID,
app and group before submitting a build.

Set the **repository** variable `FAMILIES_SCAN_ENABLED` to `true` to turn on
the check or `false` to pause it. A pause doesn't stop **iOS release** from
submitting its own builds. GitHub may delay scheduled runs and can disable
schedules after 60 days without activity in a public repository. To resume,
open the workflow under Actions, enable it and run it once.

## Try on real devices

The simulator cannot show these:

- Photo never offers the camera. Closing the picker returns to the drawing.
- Share, then Save Image, asks once with the app's own text. Closing the sheet
  shows no error.
- With a sandbox Apple Account set to a place that requires an age check, the app
  still opens straight to the paper.
- The clock is readable in the light and in the dark Studio theme.
- A stroke from the very edge draws. Leaving the app takes a second swipe.
- The keyboard does not cover the text tool.
- With AirPlay or a cable, the TV mirrors the drawing and shows no second copy
  of the app.
- Folding and unfolding a Duo in the middle of a drawing keeps the drawing.
- After an update over the previous version, all drawings are still there.

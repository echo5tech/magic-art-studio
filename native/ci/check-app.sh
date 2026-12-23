#!/bin/bash
# Checks a built App.app: what must never change after release, and what must
# never slip in. Usage: check-app.sh <path to App.app>
set -euo pipefail
app=$(cd "$1" && pwd)
fail() { echo "::error::$1"; exit 1; }
value() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Info.plist" 2>/dev/null || true; }

test "$(value CFBundleIdentifier)" = net.saturnhq.artstudio || fail 'Wrong bundle ID'
test "$(value MinimumOSVersion)" = 18.2 || fail "Wrong minimum iOS: $(value MinimumOSVersion)"
test -z "$(value NSCameraUsageDescription)" || fail 'The app must not ask for the camera'
test -z "$(value NSPhotoLibraryUsageDescription)" || fail 'The app must not ask for the whole photo library'
test -f "$app/PrivacyInfo.xcprivacy" || fail 'The privacy manifest is missing'
test -f "$app/public/js/native.js" || fail 'The web folder is missing'
grep -q 'Content-Security-Policy' "$app/public/index.html" || fail 'The web page has no Content-Security-Policy'
# Saved art belongs to this web address; a different one starts empty
grep -Eq '"iosScheme"[[:space:]]*:[[:space:]]*"capacitor"' "$app/capacitor.config.json" || fail 'The web address changed'
grep -Eq '"hostname"[[:space:]]*:[[:space:]]*"localhost"' "$app/capacitor.config.json" || fail 'The web address changed'
if grep -q '"url"' "$app/capacitor.config.json"; then fail 'The app must not load a remote page'; fi

# Declared Age Range arrived in iOS 26: linked any other way than weakly, the
# app would not even start on iOS 18
for binary in "$app/$(value CFBundleExecutable)" "$app"/*.dylib; do
  [ -f "$binary" ] || continue
  if otool -l "$binary" | grep -B2 'DeclaredAgeRange.framework' | grep -q 'cmd LC_LOAD_DYLIB'; then
    fail "$(basename "$binary") cannot start before iOS 26"
  fi
done

# Building resolves Swift packages again; a moved tag must not go unnoticed
resolved=ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved
cd "$(dirname "$0")/.."
revisions() { jq -S '[.pins[] | { identity, revision: .state.revision }] | sort_by(.identity)'; }
test "$(git show "HEAD:./$resolved" | revisions)" = "$(revisions < "$resolved")" || fail 'A Swift package is not at its pinned revision'

echo "App checks passed: version $(value CFBundleShortVersionString), SDK $(value DTSDKName)"

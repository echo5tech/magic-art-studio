#!/bin/bash
# Shared by both iOS workflows: checks Xcode, then builds the web folder and
# syncs it into the Xcode project. Needs Node 24 or later.
set -euo pipefail
cd "$(dirname "$0")/.."

# The iPhone Duo opens apps built with an older SDK in a small frame
sdk=$(xcrun --sdk iphoneos --show-sdk-version)
echo "iOS SDK $sdk"
if ! awk -v sdk="$sdk" 'BEGIN { split(sdk, v, "."); exit !(v[1] > 27 || (v[1] == 27 && v[2] >= 1)) }'; then
  echo "::error::The iOS SDK is $sdk. This app needs 27.1 or later."
  exit 1
fi

# Capacitor's sync can log an error and still succeed, for one when Xcode has
# converted the project to a format it cannot read
project=ios/App/App.xcodeproj/project.pbxproj
test -f "$project" || { echo "::error::$project is missing"; exit 1; }

export CAP_TELEMETRY_DISABLED=1
npm ci --ignore-scripts --no-audit --no-fund
npm run sync 2>&1 | tee "${RUNNER_TEMP:-/tmp}/sync.log"
if grep -qiE '\[error\]|✖|ENOENT|no such file' "${RUNNER_TEMP:-/tmp}/sync.log"; then
  echo '::error::Capacitor sync reported an error'
  exit 1
fi
for plugin in CapacitorFilesystem CapacitorHaptics CapacitorShare CapawesomeCapacitorAgeSignals; do
  grep -q "$plugin" ios/App/CapApp-SPM/Package.swift || { echo "::error::$plugin is not linked"; exit 1; }
done
test -f ios/App/App/public/index.html
git diff --exit-code -- . || { echo '::error::Syncing changed committed files. Run npm run sync and commit the result.'; exit 1; }

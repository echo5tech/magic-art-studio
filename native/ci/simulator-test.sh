#!/bin/bash
# Runs the UI tests on one simulator and saves their pictures.
# Usage: simulator-test.sh <device name> <short name>
# Expects a finished build-for-testing in $DERIVED_DATA.
set -euo pipefail
device=$1
name=$2
results="$RUNNER_TEMP/results/$name.xcresult"
pictures="$RUNNER_TEMP/screenshots/$name"
mkdir -p "$RUNNER_TEMP/results" "$pictures"

# The newest runtime that has this device. The Duo has runtimes of its own, whose
# names go on after the version: iOS-27-2-iPhone19...
udid=$(xcrun simctl list devices available --json | jq -er --arg device "$device" '
  [.devices | to_entries[] | select(.key | contains("SimRuntime.iOS-"))
    | (.key | split("iOS-")[1] | split("-") | map(select(test("^[0-9]+$")) | tonumber)) as $os
    | .value[] | select(.name == $device) | { os: $os, udid }]
  | sort_by(.os) | last | .udid') || {
    echo "::error::No simulator called $device"
    xcrun simctl list devices available
    exit 1
  }
echo "$device: $udid"

# Boots it if needed. A first start can take several minutes.
xcrun simctl bootstatus "$udid" -b

# Without the system-wide report Xcode makes after a failure: it takes minutes on
# these runners, and the next test then fails to launch the app.
status=0
xcodebuild test-without-building \
  -project "$(dirname "$0")/../ios/App/App.xcodeproj" -scheme App \
  -destination "platform=iOS Simulator,id=$udid" \
  -derivedDataPath "$DERIVED_DATA" -resultBundlePath "$results" \
  -parallel-testing-enabled NO -collect-test-diagnostics never || status=$?

# Pictures of a failure matter most, so they are saved either way
if xcrun xcresulttool export attachments --path "$results" --output-path "$pictures"; then
  jq -r '.[].attachments[] | [.exportedFileName, .suggestedHumanReadableName] | @tsv' "$pictures/manifest.json" |
    while IFS=$'\t' read -r file title; do
      # GitHub refuses the whole upload for one name with a quote or a colon,
      # and Xcode uses quotes in the names it gives after a failure
      title=${title//[^A-Za-z0-9 ._()-]/-}
      if [ -n "$title" ] && [ -f "$pictures/$file" ]; then mv "$pictures/$file" "$pictures/$title"; fi
    done
else
  echo "::warning::No pictures from $device"
fi
xcrun simctl shutdown "$udid" || true
exit "$status"

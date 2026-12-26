#!/usr/bin/env bash
# Runs the E2E flows (ADR-0008), then checks that each (e2e) requirement has a passing flow.
#
#   bash scripts/e2e-ios.sh          build a Release app and run on a new simulator
#   bash scripts/e2e-ios.sh <udid>   run on the app already on that simulator, such as the
#                                    debug build of iOS hand checks (AGENTS.md, Commands)
#
# The e2e workflow splits the first of these across runners (ADR-0017):
#
#   bash scripts/e2e-ios.sh --build  only build the Release app
#   bash scripts/e2e-ios.sh --repack put this checkout's JavaScript into the Release app built
#                                    earlier, as Xcode's bundle phase would
#   bash scripts/e2e-ios.sh --app <path> --shard <i>/<n>
#                                    run every n-th flow from the i-th on a new simulator with
#                                    that app, without the trace, which needs every shard
#
# Needs Xcode, CocoaPods, and Maestro on PATH; the reports land in reports/e2e/.
set -euo pipefail
cd "$(dirname "$0")/.."
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 # CocoaPods fails without a UTF-8 locale
# Only a bundle made with this writes the data a flow passes at launch (ADR-0018).
export EXPO_PUBLIC_E2E=1
app=SharedExpenseTracker app_id=com.tomchen.sharedexpensetracker
products=$PWD/apps/mobile/ios/build/Build/Products/Release-iphonesimulator
rm -rf reports/e2e && mkdir -p reports/e2e/junit

udid= built= shard= build_only= repack=
while [ $# -gt 0 ]; do
  case $1 in
    --build) build_only=1 ;;
    --repack) repack=1 ;;
    --app) built=$2; shift ;;
    --shard) shard=$2; shift ;;
    *) udid=$1 ;;
  esac
  shift
done

# The two steps of Xcode's bundle phase in a Release build (react-native-xcode.sh), with the
# same arguments and paths, so main.jsbundle comes out byte for byte as a new build's would.
# @expo/repack-app does the same job, but compiles without -O.
if [ -n "$repack" ]; then
  cd apps/mobile
  entry=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" ios absolute | tail -n 1)
  hermesc=$(node --print "require('path').join(require('path').dirname(require.resolve('hermes-compiler/package.json', \
    {paths: [require('path').dirname(require.resolve('react-native/package.json'))]})), 'hermesc', 'osx-bin', 'hermesc')")
  npx expo export:embed --entry-file "$entry" --platform ios --dev false --reset-cache --minify false \
    --bundle-output "$products/main.jsbundle" --assets-dest "$products/$app.app"
  "$hermesc" -emit-binary -max-diagnostic-width=80 -O -out "$products/$app.app/main.jsbundle" "$products/main.jsbundle"
  exit 0
fi

if [ -z "$udid" ] && [ -z "$built" ]; then
  (cd apps/mobile && npx expo prebuild --platform ios)
  xcodebuild -quiet -workspace "apps/mobile/ios/$app.xcworkspace" -scheme "$app" \
    -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath apps/mobile/ios/build
  built=$products/$app.app
  # Xcode signs the app to run locally, which needs no certificate, and links its entitlements
  # into the executable as a property list. Without application-identifier among them the
  # simulator gives the app no keychain, and expo-secure-store cannot write (ADR-0031).
  if ! grep -qa '<key>application-identifier</key>' "$built/$app"; then
    echo "The app has no application-identifier entitlement, so it has no keychain" >&2
    exit 1
  fi
fi
if [ -n "$build_only" ]; then exit 0; fi

# sim <seconds> <simctl arguments>: simctl, ended after that time while the simulator is started
# again: on a broken simulator a call can hang for good, and macOS has no timeout command. A
# first start has no `deadline` and so no limit, which is what alarm makes of 0.
sim() {
  local limit=$1 left
  shift
  if [ -n "$deadline" ]; then
    left=$((deadline - SECONDS))
    if [ $left -le 0 ]; then return 1; fi
    if [ $left -lt "$limit" ]; then limit=$left; fi
  else
    limit=0
  fi
  perl -e 'alarm shift; exec @ARGV' "$limit" xcrun simctl "$@"
}

start() {
  sim 60 boot "$udid" && sim 150 bootstatus "$udid" >/dev/null || return 1
  # On a CI runner, a new simulator's push daemon retries Apple's servers without pause and logs
  # thousands of lines a second for as long as it runs, on a runner with three cores. The app
  # uses no push notifications.
  sim 60 spawn "$udid" launchctl bootout user/foreground/com.apple.apsd || echo "Could not stop apsd" >&2
}

# Shuts the simulator down, starts it and waits until it starts the app quickly, all within five
# minutes. Each round installs the app, as Maestro does before each flow, and waits for the database
# that its JavaScript opens: on a slow runner simctl launch itself returned after 2 seconds, and the
# app drew nothing for 30 more. There an install and a start take 10 to 25 seconds, and 30 to 120
# while a new simulator is still busy.
restart() {
  local began took data
  deadline=$((SECONDS + 300))
  sim 60 shutdown "$udid"
  until start; do
    if [ $SECONDS -ge $deadline ]; then return 1; fi
    sleep 5
    sim 60 shutdown "$udid" # a start that failed or hung can pass after this
  done
  while [ $SECONDS -lt $deadline ]; do
    began=$SECONDS
    if sim 120 install "$udid" "$built" && data=$(sim 60 get_app_container "$udid" "$app_id" data) &&
      rm -rf "$data/Documents/SQLite" && sim 60 launch "$udid" "$app_id" >/dev/null; then
      until [ -e "$data/Documents/SQLite/app.db" ]; do
        if [ $SECONDS -ge $deadline ]; then return 1; fi
        sleep 1
      done
      took=$((SECONDS - began))
      echo "The app was installed and started in $took s" >&2
      sim 60 terminate "$udid" "$app_id"
      if [ $took -le 25 ]; then return 0; fi
    fi
    sleep 5
  done
  return 1
}

own= deadline=
if [ -z "$udid" ]; then
  # A simulator of its own, so a run never disturbs one that someone else is using.
  own=1
  udid=$(xcrun simctl create e2e "iPhone 17")
  # `|| true`: shutdown fails on a simulator that is not running, as after a restart that failed.
  trap 'xcrun simctl shutdown "$udid" 2>/dev/null || true; xcrun simctl delete "$udid"' EXIT
  start
  xcrun simctl install "$udid" "$built"
fi
# A simulator's English keyboard shows its Slide to Type introduction once, when it next takes up
# Slide to Type, which on a busy runner can be in the middle of a flow's typing: it covers the
# keyboard and the rest of the typing is lost. Mark it as seen, as on a phone in use.
xcrun simctl spawn "$udid" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
# Approve the app's scheme so the first invite link skips the simulator's localized prompt.
xcrun simctl spawn "$udid" defaults write com.apple.launchservices.schemeapproval \
  "com.apple.CoreSimulator.CoreSimulatorBridge-->shared-expense-tracker" -string "$app_id"

# On a CI runner, the first start of Maestro's iOS driver on a new simulator can take minutes.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=${MAESTRO_DRIVER_STARTUP_TIMEOUT:-300000} # ms

# run <name> <flow>...: one Maestro run, reported as reports/e2e/junit/<name>.xml. When
# Maestro cannot start on the simulator, it reports no flow at all, so it tries again.
run() {
  local name=$1 attempt
  shift
  for attempt in 1 2 3; do
    rm -f "reports/e2e/junit/$name.xml"
    maestro test --device "$udid" --format junit --output "reports/e2e/junit/$name.xml" \
      --test-output-dir "reports/e2e/output/$name" "$@" && return 0
    grep -q '<testcase' "reports/e2e/junit/$name.xml" 2>/dev/null && return 1
    echo "Maestro did not start on the simulator (attempt $attempt of 3)" >&2
  done
  return 1
}

# A shard takes every n-th flow file from the i-th, in the order the shell sorts them.
# ponytail: that balances the shards only roughly (with the flow times of 2026-11-07, the
# slowest of four takes 23 minutes, against 17 for the best split); split by recent flow
# times if one shard keeps the others waiting.
flows=(apps/mobile/tests/acceptance/e2e)
if [ -n "$shard" ]; then
  all=(apps/mobile/tests/acceptance/e2e/*.yaml) flows=()
  for k in "${!all[@]}"; do
    if [ $((k % ${shard#*/})) -eq $((${shard%/*} - 1)) ]; then flows+=("${all[k]}"); fi
  done
fi

# A flow that fails runs once more, since a slow runner sometimes misses a gesture or loses
# the simulator. The trace counts a flow that passes in either run, as each report is read.
status=0
if ! run maestro "${flows[@]}"; then
  failed=()
  while IFS= read -r flow; do failed+=("$flow"); done < <(python3 -c '
import sys, xml.etree.ElementTree as ET
for case in ET.parse(sys.argv[1]).iter("testcase"):
    if any(c.tag in ("failure", "error") for c in case):
        print(case.get("file"))' reports/e2e/junit/maestro.xml 2>/dev/null)
  if [ ${#failed[@]} -gt 0 ]; then
    # A runner can lose a new simulator in its first minutes: Maestro's driver on it ends, and every
    # flow after that fails. On the same simulator the second try was lost too, or too slow.
    if [ -n "$own" ] && grep -Eq '<(failure|error)[^>]*>maestro\.DeviceUnreachableException' reports/e2e/junit/maestro.xml; then
      echo "Maestro lost the simulator: starting it again" >&2
      restart || echo "The simulator is not quick after 5 minutes; the flows run all the same" >&2
    fi
    echo "Running the ${#failed[@]} failed flow(s) again" >&2
    run maestro-rerun "${failed[@]}" || status=1
  else
    status=1
  fi
fi
# The trace runs even when a flow fails, as in check.sh. A shard has only part of the
# reports, so the workflow runs the trace once every shard is done.
if [ -z "$shard" ]; then
  python3 scripts/trace_check.py --e2e --reports reports/e2e/junit || status=1
fi
exit "$status"

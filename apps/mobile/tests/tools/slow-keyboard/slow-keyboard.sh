#!/usr/bin/env bash
# Starts the app on an iOS simulator with a keyboard that stands still for a moment, from the first
# character typed into an empty field on, as one that has just started can. For the hand check of
# SHELL-116.1 (ADR-0093):
#
#   bash apps/mobile/tests/tools/slow-keyboard/slow-keyboard.sh <udid> [milliseconds]
#
# 1,000 ms unless given. The simulator is booted, has a Release build of the app, and shows the
# on-screen keyboard (I/O > Keyboard > Connect Hardware Keyboard is off). Then, with the mouse on
# that keyboard and without waiting for the field to catch up:
#
# - New Expense: type 12.34 into the empty amount. All of it must appear once the keyboard moves
#   again, and be what Add saves. Without modules/typed-keys only a part is left, such as 134.
# - The same with 34 and a delete, with a title, with a name in a group's Members, and with a title
#   from a Chinese or Japanese keyboard.
#
# The keyboard is a program of its own, kbd. slow-keyboard.m, loaded into the app, stops it and lets
# it go on. Ctrl-C ends the app.
set -euo pipefail
udid=$1 hold=${2:-1000}
library=$(mktemp -d)/slow-keyboard.dylib
xcrun -sdk iphonesimulator clang -arch "$(uname -m)" -mios-simulator-version-min=16.4 -fobjc-arc \
  -dynamiclib -framework UIKit -o "$library" "$(dirname "$0")/slow-keyboard.m"
simulator=$(pgrep -f "launchd_sim.*$udid" | head -n 1)
keyboard=$(ps -axo pid=,ppid=,comm= | awk -v parent="$simulator" '$2 == parent && /\/kbd$/ {print $1}')
if [ -z "$keyboard" ]; then echo "No keyboard runs on $udid yet: open one once" >&2; exit 1; fi
trap 'kill -CONT "$keyboard"' EXIT
SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=$library SIMCTL_CHILD_KEYBOARD_PID=$keyboard SIMCTL_CHILD_HOLD_MS=$hold \
  xcrun simctl launch --console-pty --terminate-running-process "$udid" com.tomchen.sharedexpensetracker

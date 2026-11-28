#!/bin/sh
# Replace only the command within the existing publisher service; keep its timer.
# Setup supplies existing worker binary/args and pre-approved local paths.
set -eu
: "${OTZOVIK_DISCOVERY_ROOT:?}"
: "${OTZOVIK_GENERATED_PROFILES:?}"
: "${OTZOVIK_DISCOVERY_BUILD:?}"
: "${OTZOVIK_DISCOVERY_RUNNER:?}"
[ "$#" -gt 0 ] || exit 2
worker_status=0
"$@" || worker_status=$?
refresh_status=0
# Skip an overlapping refresh. Its next tick reads the current committed state.
flock -n -E 75 "$OTZOVIK_DISCOVERY_ROOT/.sitemap.lock" \
  timeout --kill-after=5s 90s node "$OTZOVIK_DISCOVERY_RUNNER" \
  "$OTZOVIK_GENERATED_PROFILES" "$OTZOVIK_DISCOVERY_ROOT" "$OTZOVIK_DISCOVERY_BUILD" \
  || refresh_status=$?
if [ "$refresh_status" -eq 75 ]; then refresh_status=0; fi
if [ "$worker_status" -ne 0 ]; then exit "$worker_status"; fi
exit "$refresh_status"

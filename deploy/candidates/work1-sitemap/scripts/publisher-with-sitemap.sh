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
refresh_sitemap() (
  exec 9>"$OTZOVIK_DISCOVERY_ROOT/.sitemap.lock" || exit 1
  if flock -n -E 75 9; then
    timeout --kill-after=5s 90s node "$OTZOVIK_DISCOVERY_RUNNER" \
      "$OTZOVIK_GENERATED_PROFILES" "$OTZOVIK_DISCOVERY_ROOT" "$OTZOVIK_DISCOVERY_BUILD"
  else
    lock_status=$?
    # A later tick will refresh if another invocation already holds the lock.
    if [ "$lock_status" -ne 75 ]; then exit "$lock_status"; fi
  fi
)
refresh_status=0
refresh_sitemap || refresh_status=$?
if [ "$worker_status" -ne 0 ]; then exit "$worker_status"; fi
exit "$refresh_status"

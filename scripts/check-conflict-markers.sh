#!/usr/bin/env bash
# Fails if any tracked file contains a leftover git merge-conflict marker.
# Usage: scripts/check-conflict-markers.sh
set -euo pipefail

# Markers are matched only at the start of a line: seven '<' or '>' followed by a space or end of
# line, or a line that is exactly seven '='. The pattern uses repetition counts so this script
# never matches itself.
pattern='^(<{7}|>{7})( |$)|^={7}$'

status=0
matches=$(git grep -nIE "$pattern" -- .) || status=$?

if [ "$status" -eq 0 ]; then
  echo "Merge-conflict markers found in tracked files:" >&2
  echo "$matches" >&2
  echo >&2
  echo "Resolve the conflicts, then commit again." >&2
  exit 1
elif [ "$status" -ne 1 ]; then
  echo "git grep failed with exit code $status" >&2
  exit "$status"
fi

echo "No merge-conflict markers found."

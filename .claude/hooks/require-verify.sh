#!/usr/bin/env bash
# PreToolUse hook (Bash): blocks `git push` unless scripts/verify.sh ran green
# on exactly the current content of the working tree (committed or not).
# Any edit after the run locks the push again; committing it does not.
#
#   require-verify.sh           hook mode: reads the tool call JSON on stdin
#   require-verify.sh --state   prints the current state fingerprint
set -euo pipefail
# Fail closed: a hook that errors out (exit 1) would let the push through.
trap 'echo "require-verify.sh failed — push blocked." >&2; exit 2' ERR

state() {
  # Hash of every non-ignored file's content, committed or not: committing a
  # verified state keeps it verified, any edit (new files included) doesn't.
  local idx
  idx=$(mktemp)
  GIT_INDEX_FILE="$idx" git read-tree HEAD
  GIT_INDEX_FILE="$idx" git add -A
  GIT_INDEX_FILE="$idx" git write-tree
  rm -f "$idx"
}

if [ "${1:-}" = "--state" ]; then
  state
  exit 0
fi

cmd=$(jq -r '.tool_input.command // empty')
if ! printf '%s' "$cmd" | grep -Eq '(^|[^[:alnum:]_-])git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+)*[[:space:]]+push([[:space:]]|$)'; then
  exit 0
fi

stamp="$(git rev-parse --git-path cockpit-verified)"
if [ -f "$stamp" ] && [ "$(state)" = "$(cat "$stamp")" ]; then
  exit 0
fi

cat >&2 <<'MSG'
Push blocked: the full test suite has not run green on this exact state.
Run `bash scripts/verify.sh` (the full suite, see docs/agents/testing.md), fix every
failure, then push again. Any commit or edit after a green run requires a new run.
Never skip, delete or weaken a test to get green (CLAUDE.md, docs/agents/testing.md).
MSG
exit 2

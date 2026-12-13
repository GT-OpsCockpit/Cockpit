#!/usr/bin/env bash
# The single list of what "the tests" means (docs/agents/testing.md): runs
# every suite CI runs, in order, and stops at the first failure. When all are
# green it records the exact content it checked, which
# .claude/hooks/require-verify.sh requires before letting Claude `git push`.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# The api e2e suite needs Node 24.9+ (see .github/workflows/ci.yml, e2e job).
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>24||(a===24&&b>=9)?0:1)' || {
  echo "Node $(node -v) is too old for the api e2e suite: use Node 24.9 or newer." >&2
  exit 1
}

run() { echo; echo "==> $*"; "$@"; }

(cd apps/api && run pnpm exec tsc --noEmit -p tsconfig.json)
(cd apps/api && run pnpm exec eslint "src/**/*.ts" "test/**/*.ts")
(cd apps/api && run pnpm exec jest)
(cd apps/api && run pnpm test:e2e)
(cd apps/web && run pnpm exec oxlint)
(cd apps/web && run pnpm exec tsc --noEmit -p tsconfig.app.json)
(cd apps/web && run pnpm exec vitest run)
(cd apps/web && run pnpm exec playwright test)

bash .claude/hooks/require-verify.sh --state > "$(git rev-parse --git-path cockpit-verified)"
echo
echo "All suites green — state recorded, git push is unlocked for this exact state."

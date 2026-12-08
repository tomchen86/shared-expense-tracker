#!/usr/bin/env bash
# The one command agents run: lint, format check, typecheck, tests, then the requirement
# trace. CI runs the same steps as separate jobs (.github/workflows/ci.yml, ADR-0055): a
# step added here goes there too. Contract for the block below: exit non-zero if anything
# fails, and have the tests write JUnit XML into reports/junit/ so scripts/trace_check.py
# can see which requirements pass.
set -euo pipefail
cd "$(dirname "$0")/.."
# Start empty: a stale report would let a removed or now-skipped test still count.
rm -rf reports/junit && mkdir -p reports/junit
# The trace runs last, even when a step below fails: in the red phase its report is the
# point. Keep this line when you replace the block.
trap 'status=$?; python3 scripts/trace_check.py || status=1; exit "$status"' EXIT

pnpm lint
pnpm format:check
pnpm typecheck
pnpm test --coverage

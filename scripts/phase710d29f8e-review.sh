#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT"

mkdir -p logs research/security

export EXECUTION_MODE=simulation
export ENABLE_AUTO_EXECUTION=false
export ENABLE_FLASH_LOANS=false

echo "Phase 29F.8E evidence review"

git rev-parse HEAD
git status --short
git diff --check

echo "===== SOLIDITY BUILD ====="

(
    cd contracts
    forge build
) 2>&1 | tee logs/phase710d29f8e-build.log

echo "===== TYPESCRIPT CHECK ====="

npm run typecheck 2>&1 | \
    tee logs/phase710d29f8e-typecheck.log

echo "===== TYPESCRIPT TESTS ====="

npm test 2>&1 | \
    tee logs/phase710d29f8e-typescript.log

echo "===== DEPENDENCY AUDIT ====="

npm audit --json \
    > research/security/npm-audit.json || true

echo "===== COMPILER WARNINGS ====="

grep -E 'warning\[|Warning \(' \
    logs/phase710d29f8e-build.log \
    > research/security/compiler-warnings.txt || true

echo "Evidence collection completed"

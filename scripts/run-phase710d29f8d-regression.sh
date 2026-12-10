#!/usr/bin/env bash

set -eo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT"

source scripts/load-simulation-env.sh

export EXECUTION_MODE=simulation
export ENABLE_AUTO_EXECUTION=false
export ENABLE_FLASH_LOANS=false
export BASE_FORK_BLOCK=66961043
export HISTORICAL_REPLAY_ENABLED=false

: "${BASE_RPC_URL:?BASE_RPC_URL is missing}"

export BASE_RPC_URL

set -u

EXPECTED_HASH="0xa8287c9895da0cde05faa4855329c4d6414e5bbbfe633be7fd2c5b5829ebefa1"

echo "========================================"
echo "Phase 29F.8D Regression"
echo "========================================"

CHAIN_ID="$(cast chain-id --rpc-url "$BASE_RPC_URL")"

if [[ "$CHAIN_ID" != "8453" ]]; then
    echo "ERROR: Unexpected chain ID"
    exit 1
fi

BLOCK_HASH="$(cast block "$BASE_FORK_BLOCK" \
    --field hash \
    --rpc-url "$BASE_RPC_URL")"

if [[ "$BLOCK_HASH" != "$EXPECTED_HASH" ]]; then
    echo "ERROR: Historical block hash mismatch"
    exit 1
fi

echo "Chain ID: $CHAIN_ID"
echo "Fork block: $BASE_FORK_BLOCK"
echo "Block hash verified"
echo "Simulation mode verified"

mkdir -p "$ROOT/logs"

cd "$ROOT/contracts"

echo
echo "========== SOLIDITY BUILD =========="

forge build 2>&1 | \
tee "$ROOT/logs/phase710d29f8d-build.log"

echo
echo "========== SOLIDITY REGRESSION =========="

FOUNDRY_INVARIANT_FAIL_ON_REVERT=true \
forge test -vv 2>&1 | \
tee "$ROOT/logs/phase710d29f8d-solidity-regression.log"

cd "$ROOT"

echo
echo "========== TYPESCRIPT TYPECHECK =========="

npm run typecheck 2>&1 | \
tee "$ROOT/logs/phase710d29f8d-typecheck.log"

echo
echo "========== TYPESCRIPT REGRESSION =========="

npm test 2>&1 | \
tee "$ROOT/logs/phase710d29f8d-typescript-regression.log"

echo
echo "========================================"
echo "ALL REGRESSION CHECKS PASSED"
echo "========================================"

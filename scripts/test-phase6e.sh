
#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

export BASE_RPC_URL="${BASE_RPC_URL:-https://mainnet.base.org}"

if [ -z "${BASE_FORK_BLOCK:-}" ]; then

    if [ ! -s logs/base-fork-block.txt ]; then

        echo "Missing pinned fork block"

        exit 1
    fi

    BASE_FORK_BLOCK=$(cat logs/base-fork-block.txt)
fi

export BASE_FORK_BLOCK

export EXECUTION_MODE=simulation
export ENABLE_AUTO_EXECUTION=false
export ENABLE_FLASH_LOANS=false

mkdir -p logs

ROOT=$(pwd)

LOG_FILE="$ROOT/logs/phase6e-$(date +%Y%m%d-%H%M%S).log"

exec > >(tee -a "$LOG_FILE") 2>&1

echo "=================================="
echo "PHASE 6E SECURITY TESTS"
echo "=================================="
echo "Fork block: $BASE_FORK_BLOCK"
echo "Mode: simulation only"

CHAIN_ID=$(cast chain-id \
    --rpc-url "$BASE_RPC_URL")

if [ "$CHAIN_ID" != "8453" ]; then

    echo "Invalid chain ID"

    exit 1
fi

cd contracts

echo "Building contracts..."

forge build

echo "Advanced signed settlement..."

forge test \
    --match-contract AdvancedSignedSettlementForkTest \
    --match-test '^testAdvanced' \
    --no-storage-caching \
    -vv

echo "Dutch decay tests..."

forge test \
    --match-contract DutchDecayForkTest \
    --match-test '^testDecay' \
    --no-storage-caching \
    -vv

echo "Exclusive filler tests..."

forge test \
    --match-contract ExclusiveFillerForkTest \
    --match-test '^testExclusive' \
    --no-storage-caching \
    -vv

echo "Fuzz tests..."

forge test \
    --match-contract SettlementFuzzTest \
    --fuzz-runs 1000 \
    -vv

echo "Invariant tests..."

forge test \
    --match-contract SettlementInvariantTest \
    -vv

cd "$ROOT"

echo "TypeScript type checking..."

npm run typecheck

echo "TypeScript security tests..."

npm run test:security

echo "=================================="
echo "PHASE 6E TEST COMMANDS PASSED"
echo "=================================="
echo "Log: $LOG_FILE"

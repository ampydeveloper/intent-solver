
#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

export BASE_RPC_URL="${BASE_RPC_URL:-https://mainnet.base.org}"

if [ -z "${BASE_FORK_BLOCK:-}" ]; then

    if [ ! -s logs/base-fork-block.txt ]; then

        echo "Missing pinned fork block."

        echo "Run scripts/start-fork.sh first."

        exit 1
    fi

    BASE_FORK_BLOCK=$(cat logs/base-fork-block.txt)
fi

export BASE_FORK_BLOCK

CHAIN_ID=$(cast chain-id \
    --rpc-url "$BASE_RPC_URL")

if [ "$CHAIN_ID" != "8453" ]; then

    echo "Incorrect chain ID."

    exit 1
fi

export EXECUTION_MODE=simulation

export ENABLE_AUTO_EXECUTION=false

export ENABLE_FLASH_LOANS=false

mkdir -p logs

LOG_FILE="logs/signed-settlement-$(date +%Y%m%d-%H%M%S).log"

echo "================================"
echo "PHASE 6D - SIGNED SETTLEMENT"
echo "================================"
echo "Chain: Base"
echo "Fork block: $BASE_FORK_BLOCK"
echo "Mode: Foundry fork simulation"
echo "================================"

cd contracts

forge build

forge test \
    --match-contract SignedSettlementForkTest \
    --no-storage-caching \
    -vv \
    2>&1 | tee "../$LOG_FILE"

echo "================================"
echo "Phase 6D test command completed"
echo "Log: $LOG_FILE"
echo "================================"


#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

export BASE_RPC_URL="${BASE_RPC_URL:-https://mainnet.base.org}"

CHAIN_ID=$(cast chain-id \
    --rpc-url "$BASE_RPC_URL")

if [ "$CHAIN_ID" != "8453" ]; then

    echo "ERROR: Expected Base chain ID 8453"

    exit 1
fi

if [ -z "${BASE_FORK_BLOCK:-}" ]; then

    BASE_FORK_BLOCK=$(cast block finalized \
        --field number \
        --rpc-url "$BASE_RPC_URL")
fi

if [ -z "$BASE_FORK_BLOCK" ]; then

    echo "ERROR: Unable to determine fork block"

    exit 1
fi

export BASE_FORK_BLOCK

echo "================================"
echo "BASE LOCAL FORK"
echo "================================"
echo "Chain ID: $CHAIN_ID"
echo "Fork block: $BASE_FORK_BLOCK"
echo "RPC: http://127.0.0.1:8545"
echo "Mode: LOCAL SIMULATION ONLY"
echo "================================"

mkdir -p logs

printf '%s\n' "$BASE_FORK_BLOCK" \
    > logs/base-fork-block.txt

exec anvil \
    --fork-url "$BASE_RPC_URL" \
    --fork-block-number "$BASE_FORK_BLOCK" \
    --chain-id 8453 \
    --host 127.0.0.1 \
    --port 8545

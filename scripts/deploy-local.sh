
#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

RPC="http://127.0.0.1:8545"

CLIENT=$(cast rpc \
    --rpc-url "$RPC" \
    web3_clientVersion)

if [[ "${CLIENT,,}" != *anvil* ]]; then

    echo "ERROR: RPC is not an Anvil node"

    exit 1
fi

CHAIN_ID=$(cast chain-id \
    --rpc-url "$RPC")

if [ "$CHAIN_ID" != "8453" ]; then

    echo "ERROR: Incorrect chain ID"

    exit 1
fi

./scripts/verify-protocols.sh

export LOCAL_DEPLOYMENT_CONFIRMED=true

cd contracts

forge script \
    script/DeployLocal.s.sol:DeployLocal \
    --rpc-url "$RPC" \
    --broadcast \
    -vv

echo "================================"
echo "LOCAL DEPLOYMENT FINISHED"
echo "================================"

echo "Read the Atomic executor address"
echo "and update ATOMIC_EXECUTOR_ADDRESS"
echo "in your project .env file."

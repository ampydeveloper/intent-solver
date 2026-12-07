#!/usr/bin/env bash
set -euo pipefail
: "${BASE_RPC_URL:?Export archive RPC URL}"
[[ ${EXECUTION_MODE:-} == simulation && ${ENABLE_AUTO_EXECUTION:-} == false && ${ENABLE_FLASH_LOANS:-} == false ]]
[[ ${1:-} =~ ^[1-9][0-9]*$ ]]
[[ $(cast chain-id --rpc-url "$BASE_RPC_URL") == 8453 ]]
cast block "$1" --rpc-url "$BASE_RPC_URL" --field hash
exec anvil --fork-url "$BASE_RPC_URL" --fork-block-number "$1" --chain-id 8453 --host 127.0.0.1 --port 8547

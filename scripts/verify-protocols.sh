
#!/usr/bin/env bash

set -euo pipefail

RPC="http://127.0.0.1:8545"

CHAIN_ID=$(cast chain-id --rpc-url "$RPC")

if [ "$CHAIN_ID" != "8453" ]; then

    echo "ERROR: Incorrect chain ID"

    exit 1
fi

verify_contract() {

    local name="$1"
    local address="$2"

    local code

    code=$(cast code "$address" \
        --rpc-url "$RPC")

    if [ -z "$code" ] || [ "$code" = "0x" ]; then

        echo "[FAIL] $name: No contract code"

        exit 1
    fi

    echo "[PASS] $name"
}

echo "================================"
echo "BASE PROTOCOL VERIFICATION"
echo "================================"

verify_contract "Uniswap Router" \
    "0x2626664c2603336E57B271c5C0b26F421741e481"

verify_contract "Uniswap Quoter" \
    "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a"

verify_contract "Aerodrome Router" \
    "0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43"

verify_contract "Aerodrome Factory" \
    "0x420DD381b31aEf6683db6B902084cB0FFECe40Da"

verify_contract "UniswapX Reactor" \
    "0x000000008a8330B5d1F43A62Bf4C673A49f27ba0"

verify_contract "Permit2" \
    "0x000000000022D473030F116dDEE9F6B43aC78BA3"

verify_contract "WETH" \
    "0x4200000000000000000000000000000000000006"

verify_contract "USDC" \
    "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

verify_contract "AERO" \
    "0x940181a94A35A4569E4529A3CDfB74e38FD98631"

PERMIT2=$(cast call \
    0x000000008a8330B5d1F43A62Bf4C673A49f27ba0 \
    "permit2()(address)" \
    --rpc-url "$RPC")

EXPECTED="0x000000000022D473030F116dDEE9F6B43aC78BA3"

if [ "${PERMIT2,,}" != "${EXPECTED,,}" ]; then

    echo "[FAIL] Reactor Permit2 mismatch"

    exit 1
fi

echo "[PASS] Reactor Permit2 binding"

echo "================================"
echo "Protocol connectivity checks passed"
echo "================================"

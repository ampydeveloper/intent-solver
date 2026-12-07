#!/usr/bin/env bash

set -euo pipefail

: "${BASE_RPC_URL:?BASE_RPC_URL missing}"
: "${SLIPSTREAM_INITIAL_QUOTER:?Initial Quoter missing}"
: "${SLIPSTREAM_SECOND_QUOTER:?Second Quoter missing}"
: "${SLIPSTREAM_THIRD_QUOTER:?Third Quoter missing}"

if [[ "$(cast chain-id --rpc-url "$BASE_RPC_URL")" != "8453" ]]; then
    echo "Wrong blockchain"
    exit 1
fi

verify() {

    local name="$1"
    local quoter="$2"
    local expected="$3"
    local block="$4"

    local code
    local actual

    code=$(cast code "$quoter" \
        --block "$block" \
        --rpc-url "$BASE_RPC_URL")

    if [[ -z "$code" || "$code" == "0x" ]]; then
        echo "FAIL: $name bytecode missing"
        return 1
    fi

    actual=$(cast call "$quoter" \
        "factory()(address)" \
        --block "$block" \
        --rpc-url "$BASE_RPC_URL")

    actual=$(printf '%s' "$actual" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')
    expected=$(printf '%s' "$expected" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')

    if [[ "$actual" != "$expected" ]]; then
        echo "FAIL: $name factory mismatch"
        echo "Expected: $expected"
        echo "Actual:   $actual"
        return 1
    fi

    echo "PASS: $name"
    echo "Block:   $block"
    echo "Quoter:  $quoter"
    echo "Factory: $actual"
    echo
}

for BLOCK in 66961043 66959199
do

    verify \
        "Initial Slipstream" \
        "$SLIPSTREAM_INITIAL_QUOTER" \
        "0x5e7bb104d84c7cb9b682aac2f3d509f5f406809a" \
        "$BLOCK"

    verify \
        "Second Slipstream" \
        "$SLIPSTREAM_SECOND_QUOTER" \
        "0xade65c38cd4849adba595a4323a8c7dfe89716a" \
        "$BLOCK"

    verify \
        "Third Slipstream" \
        "$SLIPSTREAM_THIRD_QUOTER" \
        "0xf8f2eb4940cfe7d13603dddd87f123820fc061ef" \
        "$BLOCK"

done

echo "All six historical Quoter identity checks passed."

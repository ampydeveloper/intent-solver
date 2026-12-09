#!/usr/bin/env bash

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    echo "Use: source scripts/load-simulation-env.sh"
    exit 1
fi

PROJECT_ROOT="$(
    cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd
)" || return 1

BASE_RPC_URL="$(
    cd "$PROJECT_ROOT" &&
    node -e '
        require("dotenv").config({quiet:true});
        process.stdout.write(process.env.BASE_RPC_URL || "");
    '
)" || return 1

if [[ -z "$BASE_RPC_URL" ]]; then
    echo "ERROR: BASE_RPC_URL is missing"
    return 1
fi

export BASE_RPC_URL

# Historical simulation configuration
export BASE_FORK_BLOCK=66961043

# Mandatory simulation restrictions
export EXECUTION_MODE=simulation
export ENABLE_AUTO_EXECUTION=false
export ENABLE_FLASH_LOANS=false

# Slipstream historical quoters
export SLIPSTREAM_INITIAL_QUOTER=0x254cF9E1E6e233aa1AC962CB9B05b2cfeAaE15b0

export SLIPSTREAM_SECOND_QUOTER=0x3d4C22254F86f64B7eC90ab8F7aeC1FBFD271c6C

export SLIPSTREAM_THIRD_QUOTER=0x514c8B5f54112481E28028F1166Bd78501089259

echo "========================================"
echo "Simulation environment loaded"
echo "========================================"
echo "BASE_RPC_URL: configured"
echo "BASE_FORK_BLOCK: $BASE_FORK_BLOCK"
echo "EXECUTION_MODE: $EXECUTION_MODE"
echo "ENABLE_AUTO_EXECUTION: $ENABLE_AUTO_EXECUTION"
echo "ENABLE_FLASH_LOANS: $ENABLE_FLASH_LOANS"
echo "SLIPSTREAM_INITIAL_QUOTER: configured"
echo "SLIPSTREAM_SECOND_QUOTER: configured"
echo "SLIPSTREAM_THIRD_QUOTER: configured"
echo "========================================"

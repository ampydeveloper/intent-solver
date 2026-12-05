
import "dotenv/config";

import {
    getAddress,
    parseUnits
} from "viem";

function readInteger(
    name: string,
    fallback: number,
    min: number,
    max: number
): bigint {

    const value = Number(
        process.env[name] ?? fallback
    );

    if (
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        throw new Error(
            `Invalid funding config: ${name}`
        );
    }

    return BigInt(value);
}

export const FUNDING_CONFIG = {

    chainId: 8453,

    provider: getAddress(
        process.env.AAVE_PROVIDER_ADDRESS ||
        "0xe20fCBdBfFC4Dd138cE8b2E6FBb6CB49777ad64D"
    ),

    estimationEnabled:
        process.env
            .ENABLE_FLASH_LOAN_ESTIMATION
            !== "false",

    minLoanUsd: parseUnits(
        process.env.MIN_FLASH_LOAN_USD ||
        "100",
        6
    ),

    maxLoanUsd: parseUnits(
        process.env.MAX_FLASH_LOAN_USD ||
        "10000",
        6
    ),

    liquidityLimitBps: readInteger(
        "FLASH_LOAN_LIQUIDITY_LIMIT_BPS",
        1000,
        1,
        10000
    ),

    extraGas: readInteger(
        "FLASH_LOAN_EXTRA_GAS",
        150000,
        21000,
        5000000
    ),

    minProfitUsd: parseUnits(
        process.env.MIN_PROFIT_USD ||
        "5",
        6
    )
};

if (
    FUNDING_CONFIG.minLoanUsd <= 0n ||
    FUNDING_CONFIG.maxLoanUsd <
        FUNDING_CONFIG.minLoanUsd
) {
    throw new Error(
        "Invalid flash loan size limits"
    );
}

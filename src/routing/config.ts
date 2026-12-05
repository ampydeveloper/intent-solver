
import "dotenv/config";
import pLimit from "p-limit";

function readInt(
    name: string,
    fallback: number,
    min: number,
    max: number
): number {

    const value = Number(
        process.env[name] ?? fallback
    );

    if (
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        throw new Error(
            `Invalid configuration: ${name}`
        );
    }

    return value;
}

function readBool(
    name: string,
    fallback: boolean
): boolean {

    const value = process.env[name];

    if (value === undefined) {
        return fallback;
    }

    if (value === "true") return true;
    if (value === "false") return false;

    throw new Error(
        `Invalid boolean: ${name}`
    );
}

export const CONFIG = {

    maxHops: readInt(
        "MAX_ROUTE_HOPS", 2, 1, 3
    ),

    concurrency: readInt(
        "MAX_CONCURRENT_QUOTES", 4, 1, 20
    ),

    maxQuoteAgeMs: readInt(
        "MAX_QUOTE_AGE_MS",
        30000, 1000, 120000
    ),

    multiHop: readBool(
        "ENABLE_MULTI_HOP", true
    ),

    splitRouting: readBool(
        "ENABLE_SPLIT_ROUTING", true
    ),

    splitStep: readInt(
        "SPLIT_STEP_PERCENT", 25, 5, 50
    ),

    riskBufferBps: BigInt(
        readInt(
            "RISK_BUFFER_BPS", 20, 0, 10000
        )
    ),

    baseGas: BigInt(
        readInt(
            "BASE_EXECUTION_GAS",
            200000, 21000, 5000000
        )
    ),

    gasPerSwap: BigInt(
        readInt(
            "GAS_PER_SWAP",
            180000, 21000, 5000000
        )
    ),

    gasPriceBufferBps: BigInt(
        readInt(
            "GAS_PRICE_BUFFER_BPS",
            2000, 0, 10000
        )
    ),

    minProfitUsd:
        process.env.MIN_PROFIT_USD || "5",

    maxOrderUsd:
        process.env.MAX_ORDER_SIZE_USD || "10000",

    l1FeeBufferUsd:
        process.env.L1_FEE_BUFFER_USD || "0.10",

    extraFeeUsd:
        process.env.EXTRA_SETTLEMENT_FEE_USD ||
        "0.25"
};

export const quoteLimit = pLimit(
    CONFIG.concurrency
);

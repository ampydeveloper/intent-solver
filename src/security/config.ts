
import "dotenv/config";

import {
    parseUnits
} from "viem";

function integer(
    name: string,
    fallback: number,
    minimum: number,
    maximum: number
): number {

    const raw =
        process.env[name];

    const value =
        raw === undefined
            ? fallback
            : Number(raw);

    if (
        !Number.isSafeInteger(value) ||
        value < minimum ||
        value > maximum
    ) {

        throw new Error(
            `Invalid security setting: ${name}`
        );
    }

    return value;
}

function usd(
    name: string,
    fallback: string
): bigint {

    const raw =
        process.env[name] ??
        fallback;

    if (!/^\d+(\.\d{1,6})?$/.test(raw)) {

        throw new Error(
            `Invalid USD setting: ${name}`
        );
    }

    return parseUnits(raw, 6);
}

function boolean(
    name: string,
    fallback: boolean
): boolean {

    const raw =
        process.env[name];

    if (raw === undefined) {

        return fallback;
    }

    if (raw === "true") {

        return true;
    }

    if (raw === "false") {

        return false;
    }

    throw new Error(
        `Invalid boolean setting: ${name}`
    );
}

export const SECURITY_CONFIG = {

    enabled:
        boolean(
            "SECURITY_ENABLED",
            true
        ),

    chainId: 8453,

    minimumOrderUsd:
        usd("MIN_ORDER_SIZE_USD", "100"),

    maximumOrderUsd:
        usd("MAX_ORDER_SIZE_USD", "10000"),

    minimumProfitUsd:
        usd("MIN_PROFIT_USD", "5"),

    maximumGasCostUsd:
        usd("MAX_GAS_COST_USD", "10"),

    maximumGas:
        BigInt(
            integer(
                "MAX_EXECUTION_GAS",
                1500000,
                21000,
                10000000
            )
        ),

    maximumHops:
        integer(
            "MAX_EXECUTION_HOPS",
            3,
            1,
            3
        ),

    maximumRoutes:
        integer(
            "MAX_SPLIT_ROUTES",
            4,
            1,
            4
        ),

    maximumRecipients:
        integer(
            "MAX_OUTPUT_RECIPIENTS",
            8,
            1,
            32
        ),

    maximumQuoteAgeMs:
        integer(
            "MAX_QUOTE_AGE_MS",
            15000,
            1000,
            60000
        ),

    maximumBlockDrift:
        BigInt(
            integer(
                "MAX_BLOCK_DRIFT",
                2,
                0,
                10
            )
        ),

    minimumTtlSeconds:
        integer(
            "MIN_ORDER_TTL_SECONDS",
            15,
            1,
            300
        ),

    maximumSlippageBps:
        integer(
            "MAX_SLIPPAGE_BPS",
            50,
            1,
            500
        ),

    maximumConsecutiveFailures:
        integer(
            "MAX_CONSECUTIVE_FAILURES",
            3,
            1,
            20
        ),

    maximumDailyLossUsd:
        usd(
            "MAX_DAILY_SIMULATED_LOSS_USD",
            "25"
        ),

    cooldownMs:
        integer(
            "CIRCUIT_BREAKER_COOLDOWN_MS",
            300000,
            1000,
            86400000
        ),

    allowExclusiveOrders:
        boolean(
            "ALLOW_EXCLUSIVE_ORDERS",
            false
        ),

    allowNativeOutput:
        boolean(
            "ALLOW_NATIVE_OUTPUT",
            false
        )
};

if (!SECURITY_CONFIG.enabled) {

    throw new Error(
        "Security controls cannot be disabled"
    );
}

if (
    SECURITY_CONFIG.minimumOrderUsd >
    SECURITY_CONFIG.maximumOrderUsd
) {

    throw new Error(
        "Invalid order size limits"
    );
}

if (
    SECURITY_CONFIG.minimumProfitUsd <= 0n ||
    SECURITY_CONFIG.maximumDailyLossUsd <= 0n
) {

    throw new Error(
        "Profit and loss limits must be positive"
    );
}

if (
    process.env.EXECUTION_MODE !== "simulation"
) {

    throw new Error(
        "Only simulation mode is supported"
    );
}

if (
    boolean("ENABLE_AUTO_EXECUTION", false) ||
    boolean("ENABLE_FLASH_LOANS", false)
) {

    throw new Error(
        "Live execution and flash loans are disabled"
    );
}

export type SecurityConfig =
    typeof SECURITY_CONFIG;

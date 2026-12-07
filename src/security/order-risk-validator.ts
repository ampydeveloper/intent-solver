import { TOKENS } from "../tokens";

import {
    SECURITY_CONFIG,
    type SecurityConfig
} from "./config";

import type {
    OrderRiskInput,
    RiskDecision
} from "./types";

const ZERO_ADDRESS =
    "0x0000000000000000000000000000000000000000";

const allowedTokens = new Set(
    Object.values(TOKENS).map(
        token => token.address.toLowerCase()
    )
);

// ========================================
// RUNTIME VALIDATION HELPERS
// ========================================

function isValidAddress(
    value: unknown
): value is `0x${string}` {
    return (
        typeof value === "string" &&
        /^0x[0-9a-fA-F]{40}$/.test(value)
    );
}

function isValidOrderHash(
    value: unknown
): boolean {
    return (
        typeof value === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(value)
    );
}

function isPositiveBigInt(
    value: unknown
): value is bigint {
    return (
        typeof value === "bigint" &&
        value > 0n
    );
}

function isNonNegativeBigInt(
    value: unknown
): value is bigint {
    return (
        typeof value === "bigint" &&
        value >= 0n
    );
}

// ========================================
// ORDER RISK VALIDATOR
// ========================================

export function validateOrderRisk(
    order: OrderRiskInput,

    config: SecurityConfig =
        SECURITY_CONFIG,

    nowSeconds: number =
        Math.floor(Date.now() / 1000)

): RiskDecision {

    const reasons: string[] = [];

    // ====================================
    // OBJECT VALIDATION
    // ====================================

    if (
        order === null ||
        typeof order !== "object" ||
        Array.isArray(order)
    ) {
        return {
            allowed: false,
            reasons: ["Invalid order object"]
        };
    }

    // ====================================
    // ORDER HASH
    // ====================================

    if (!isValidOrderHash(order.orderId)) {
        reasons.push("Invalid order hash");
    }

    // ====================================
    // CHAIN VALIDATION
    // ====================================

    if (
        !Number.isSafeInteger(order.chainId) ||
        order.chainId !== config.chainId
    ) {
        reasons.push("Unsupported chain");
    }

    // ====================================
    // ADDRESS VALIDATION
    // ====================================

    const validTokenIn =
        isValidAddress(order.tokenIn);

    const validTokenOut =
        isValidAddress(order.tokenOut);

    const validExecutor =
        isValidAddress(order.executor);

    const validExclusiveFiller =
        isValidAddress(order.exclusiveFiller);

    if (
        !validTokenIn ||
        !validTokenOut ||
        !validExecutor ||
        !validExclusiveFiller
    ) {
        reasons.push("Invalid address");
    }

    // Reject malformed addresses before
    // calling toLowerCase().

    if (reasons.includes("Invalid address")) {
        return {
            allowed: false,
            reasons
        };
    }

    const tokenIn =
        order.tokenIn.toLowerCase();

    const tokenOut =
        order.tokenOut.toLowerCase();

    const executor =
        order.executor.toLowerCase();

    const exclusiveFiller =
        order.exclusiveFiller.toLowerCase();

    // ====================================
    // EXECUTOR VALIDATION
    // ====================================

    if (executor === ZERO_ADDRESS) {
        reasons.push("Invalid executor");
    }

    // ====================================
    // TOKEN VALIDATION
    // ====================================

    if (tokenIn === tokenOut) {
        reasons.push(
            "Identical input and output tokens"
        );
    }

    if (
        tokenIn === ZERO_ADDRESS ||
        tokenOut === ZERO_ADDRESS ||
        !allowedTokens.has(tokenIn) ||
        !allowedTokens.has(tokenOut)
    ) {
        reasons.push("Unsupported token");
    }

    // ====================================
    // AMOUNT VALIDATION
    // ====================================

    if (
        !isPositiveBigInt(order.amountIn) ||
        !isPositiveBigInt(order.requiredOutput)
    ) {
        reasons.push("Invalid order amounts");
    }

    // ====================================
    // ORDER VALUE VALIDATION
    // ====================================

    if (
        !isNonNegativeBigInt(
            order.orderValueUsd
        )
    ) {
        reasons.push("Invalid order value");
    } else {

        if (
            order.orderValueUsd <
            config.minimumOrderUsd
        ) {
            reasons.push(
                "Order below minimum size"
            );
        }

        if (
            order.orderValueUsd >
            config.maximumOrderUsd
        ) {
            reasons.push(
                "Order exceeds maximum size"
            );
        }
    }

    // ====================================
    // DEADLINE VALIDATION
    // ====================================

    if (
        !Number.isSafeInteger(nowSeconds) ||
        nowSeconds < 0 ||
        !Number.isSafeInteger(order.deadline) ||
        order.deadline - nowSeconds <
            config.minimumTtlSeconds
    ) {
        reasons.push(
            "Insufficient order lifetime"
        );
    }

    // ====================================
    // RECIPIENT VALIDATION
    // ====================================

    if (
        !Number.isSafeInteger(
            order.outputRecipients
        ) ||
        order.outputRecipients < 1 ||
        order.outputRecipients >
            config.maximumRecipients
    ) {
        reasons.push(
            "Invalid recipient count"
        );
    }

    // ====================================
    // NATIVE OUTPUT VALIDATION
    // ====================================

    if (
        typeof order.nativeOutput !==
        "boolean"
    ) {
        reasons.push(
            "Invalid native output flag"
        );
    } else if (
        order.nativeOutput &&
        !config.allowNativeOutput
    ) {
        reasons.push(
            "Native output disabled"
        );
    }

    // ====================================
    // BLOCK VALIDATION
    // ====================================

    const validCurrentBlock =
        isNonNegativeBigInt(
            order.currentBlock
        );

    const validExclusiveUntilBlock =
        isNonNegativeBigInt(
            order.exclusiveUntilBlock
        );

    if (
        !validCurrentBlock ||
        !validExclusiveUntilBlock
    ) {
        reasons.push(
            "Invalid block information"
        );

        return {
            allowed: false,
            reasons
        };
    }

    // ====================================
    // EXCLUSIVE FILLER VALIDATION
    // ====================================

    const exclusive =
        exclusiveFiller !== ZERO_ADDRESS;

    const activeExclusivity =
        exclusive &&
        order.currentBlock <=
            order.exclusiveUntilBlock;

    if (activeExclusivity) {

        if (!config.allowExclusiveOrders) {
            reasons.push(
                "Exclusive orders disabled"
            );
        }

        if (exclusiveFiller !== executor) {
            reasons.push(
                "Executor is not the exclusive filler"
            );
        }
    }

    // ====================================
    // FINAL DECISION
    // ====================================

    return {
        allowed: reasons.length === 0,
        reasons
    };
}

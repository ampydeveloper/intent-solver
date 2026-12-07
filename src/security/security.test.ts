import {
    describe,
    it,
    expect
} from "vitest";

import {
    parseUnits
} from "viem";

import {
    TOKENS
} from "../tokens";

import {
    SECURITY_CONFIG
} from "./config";

import {
    validateOrderRisk
} from "./order-risk-validator";

import {
    validateExecutionRisk
} from "./execution-risk-validator";

import {
    CircuitBreaker
} from "./circuit-breaker";

import type {
    OrderRiskInput,
    ExecutionRiskInput
} from "./types";

const zeroAddress = "0x0000000000000000000000000000000000000000";

const NOW = 1800000000000;

const config = {

    ...SECURITY_CONFIG,

    minimumOrderUsd:
        parseUnits("100", 6),

    maximumOrderUsd:
        parseUnits("10000", 6),

    minimumProfitUsd:
        parseUnits("5", 6),

    maximumQuoteAgeMs: 15000,

    maximumBlockDrift: 2n,

    maximumGas: 1500000n,

    maximumGasCostUsd:
        parseUnits("10", 6),

    maximumConsecutiveFailures: 3,

    maximumDailyLossUsd:
        parseUnits("25", 6),

    cooldownMs: 300000,

    minimumTtlSeconds: 15,
    maximumRecipients: 8,
    maximumRoutes: 4,
    maximumHops: 3,
    maximumSlippageBps: 50,
    allowNativeOutput: false,
    allowExclusiveOrders: false
};

function orderFixture(): OrderRiskInput {

    return {

        orderId:
            `0x${"11".repeat(32)}`,

        chainId: 8453,

        tokenIn:
            TOKENS.USDC.address,

        tokenOut:
            TOKENS.WETH.address,

        amountIn:
            parseUnits("1000", 6),

        requiredOutput:
            parseUnits("0.5", 18),

        orderValueUsd:
            parseUnits("1000", 6),

        deadline:
            NOW / 1000 + 600,

        exclusiveFiller:
            zeroAddress,

        exclusiveUntilBlock:
            0n,

        currentBlock:
            40000000n,

        executor:
            "0x1111111111111111111111111111111111111111",

        outputRecipients: 1,

        nativeOutput: false
    };
}

function executionFixture():
    ExecutionRiskInput
{
    return {

        quoteBlock: 40000000n,

        currentBlock: 40000001n,

        quotedAt: NOW - 1000,

        deadline: NOW / 1000 + 60,

        amountIn:
            parseUnits("1000", 6),

        expectedOutput:
            parseUnits("0.52", 18),

        requiredOutput:
            parseUnits("0.5", 18),

        minimumOutput:
            parseUnits("0.51", 18),

        gasEstimate: 604675n,

        gasCostUsd:
            parseUnits("1", 6),

        netProfitUsd:
            parseUnits("10", 6),

        routeCount: 1,

        hopCounts: [1],

        slippageBps: 30,

        simulationSuccessful: true,

        balanceVerified: true,

        nonceUnused: true,

        simulationBlock: 40000000n
    };
}

describe("Order risk validation", () => {

    const validate = (
        order: OrderRiskInput
    ) => validateOrderRisk(
        order,
        config,
        NOW / 1000
    );

    it("accepts supported order", () => {

        expect(
            validate(orderFixture()).allowed
        ).toBe(true);
    });

    it("rejects wrong chain", () => {

        expect(
            validate({
                ...orderFixture(),
                chainId: 1
            }).allowed
        ).toBe(false);
    });

    it("rejects oversized order", () => {

        expect(
            validate({
                ...orderFixture(),
                orderValueUsd:
                    parseUnits("10001", 6)
            }).allowed
        ).toBe(false);
    });

    it("rejects expired order", () => {

        expect(
            validate({
                ...orderFixture(),
                deadline: NOW / 1000 - 1
            }).allowed
        ).toBe(false);
    });

    it("rejects unsupported token", () => {

        expect(
            validate({
                ...orderFixture(),
                tokenOut: zeroAddress
            }).allowed
        ).toBe(false);
    });

    it("rejects active exclusive order", () => {

        expect(
            validate({
                ...orderFixture(),
                exclusiveFiller:
                    "0x2222222222222222222222222222222222222222",
                exclusiveUntilBlock:
                    40000010n
            }).allowed
        ).toBe(false);
    });

    it.each([
        "tokenIn", "tokenOut", "executor", "exclusiveFiller",
        "amountIn", "requiredOutput", "orderValueUsd",
        "currentBlock", "exclusiveUntilBlock", "nativeOutput",
        "orderId", "deadline", "outputRecipients", "chainId"
    ] as const)("rejects missing %s", (field) => {
        const order = { ...orderFixture(), [field]: undefined };
        expect(validate(order as unknown as OrderRiskInput).allowed).toBe(false);
    });

    it("rejects malformed token address", () => {
        expect(validate({ ...orderFixture(), tokenOut: "0x1234" }).allowed).toBe(false);
    });

    it("rejects null order", () => {
        expect(validate(null as unknown as OrderRiskInput).allowed).toBe(false);
    });

    it("rejects identical tokens", () => {
        expect(validate({ ...orderFixture(), tokenOut: TOKENS.USDC.address }).allowed).toBe(false);
    });

    it("accepts expired exclusivity", () => {
        expect(validate({ ...orderFixture(), exclusiveFiller: "0x2222222222222222222222222222222222222222", exclusiveUntilBlock: 39999999n }).allowed).toBe(true);
    });

});

describe("Execution risk validation", () => {

    const validate = (
        execution: ExecutionRiskInput
    ) => validateExecutionRisk(
        execution,
        config,
        NOW
    );

    it("accepts verified simulation", () => {

        expect(
            validate(executionFixture()).allowed
        ).toBe(true);
    });

    it("rejects stale quote", () => {

        expect(
            validate({
                ...executionFixture(),
                quotedAt: NOW - 60000
            }).allowed
        ).toBe(false);
    });

    it("rejects excessive block drift", () => {

        expect(
            validate({
                ...executionFixture(),
                currentBlock: 40000010n
            }).allowed
        ).toBe(false);
    });

    it("rejects excessive gas", () => {

        expect(
            validate({
                ...executionFixture(),
                gasEstimate: 2000000n
            }).allowed
        ).toBe(false);
    });

    it("rejects insufficient profit", () => {

        expect(
            validate({
                ...executionFixture(),
                netProfitUsd:
                    parseUnits("1", 6)
            }).allowed
        ).toBe(false);
    });

    it("rejects failed simulation", () => {

        expect(
            validate({
                ...executionFixture(),
                simulationSuccessful: false
            }).allowed
        ).toBe(false);
    });

    it("rejects balance mismatch", () => {

        expect(
            validate({
                ...executionFixture(),
                balanceVerified: false
            }).allowed
        ).toBe(false);
    });

    it("rejects consumed nonce", () => {

        expect(
            validate({
                ...executionFixture(),
                nonceUnused: false
            }).allowed
        ).toBe(false);
    });

    it("rejects simulation block mismatch", () => {

        expect(
            validate({
                ...executionFixture(),
                simulationBlock: 39999999n
            }).allowed
        ).toBe(false);
    });

    it("rejects future quote timestamp", () => {

        expect(
            validate({
                ...executionFixture(),
                quotedAt: NOW + 10000
            }).allowed
        ).toBe(false);
    });
});

describe("Circuit breaker", () => {

    it("opens after three failures", () => {

        const breaker =
            new CircuitBreaker(
                config,
                () => NOW
            );

        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");

        expect(
            breaker.status().state
        ).toBe("OPEN");

        expect(
            breaker.canAttempt()
        ).toBe(false);
    });

    it("permits one trial after cooldown", () => {

        let now = NOW;

        const breaker =
            new CircuitBreaker(
                config,
                () => now
            );

        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");

        now += config.cooldownMs;

        expect(
            breaker.canAttempt()
        ).toBe(true);

        expect(
            breaker.status().state
        ).toBe("HALF_OPEN");

        expect(
            breaker.canAttempt()
        ).toBe(false);

        breaker.recordSuccess(
            parseUnits("10", 6)
        );

        expect(
            breaker.status().state
        ).toBe("CLOSED");
    });

    it("reopens after failed trial", () => {

        let now = NOW;

        const breaker =
            new CircuitBreaker(
                config,
                () => now
            );

        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");

        now += config.cooldownMs;

        expect(
            breaker.canAttempt()
        ).toBe(true);

        breaker.recordFailure(
            "Trial failed"
        );

        expect(
            breaker.status().state
        ).toBe("OPEN");
    });

    it("blocks daily loss limit", () => {

        const breaker =
            new CircuitBreaker(
                config,
                () => NOW
            );

        breaker.recordFailure(
            "Simulated loss",
            parseUnits("25", 6)
        );

        expect(
            breaker.canAttempt()
        ).toBe(false);
    });

    it("resets failure count on success", () => {

        const breaker =
            new CircuitBreaker(
                config,
                () => NOW
            );

        breaker.recordFailure("RPC");

        breaker.recordSuccess(
            parseUnits("10", 6)
        );

        expect(
            breaker.status()
                .consecutiveFailures
        ).toBe(0);
    });

    it("does not close open circuit on late success", () => {

        const breaker =
            new CircuitBreaker(
                config,
                () => NOW
            );

        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");
        breaker.recordFailure("RPC");

        breaker.recordSuccess(
            parseUnits("10", 6)
        );

        expect(
            breaker.status().state
        ).toBe("OPEN");
    });
});

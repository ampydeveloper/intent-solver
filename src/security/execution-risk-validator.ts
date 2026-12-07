
import {
    SECURITY_CONFIG,
    type SecurityConfig
} from "./config";

import type {
    ExecutionRiskInput,
    RiskDecision
} from "./types";

export function validateExecutionRisk(

    execution: ExecutionRiskInput,

    config: SecurityConfig =
        SECURITY_CONFIG,

    nowMs: number =
        Date.now()

): RiskDecision {

    const reasons: string[] = [];

    const quoteAge =
        nowMs - execution.quotedAt;

    if (
        !Number.isSafeInteger(
            execution.quotedAt
        ) ||
        quoteAge < 0 ||
        quoteAge >
            config.maximumQuoteAgeMs
    ) {

        reasons.push(
            "Stale or invalid quote"
        );
    }

    if (
        execution.quoteBlock < 0n ||
        execution.currentBlock <
            execution.quoteBlock ||
        execution.currentBlock -
            execution.quoteBlock >
            config.maximumBlockDrift
    ) {

        reasons.push(
            "Quote block drift exceeded"
        );
    }

    if (
        execution.simulationBlock !==
        execution.quoteBlock
    ) {

        reasons.push(
            "Simulation block mismatch"
        );
    }

    if (
        !Number.isSafeInteger(
            execution.deadline
        ) ||
        execution.deadline -
            Math.floor(nowMs / 1000) <
            config.minimumTtlSeconds
    ) {

        reasons.push(
            "Execution deadline too close"
        );
    }

    if (
        execution.amountIn <= 0n ||
        execution.requiredOutput <= 0n ||
        execution.minimumOutput <= 0n ||
        execution.expectedOutput <= 0n
    ) {

        reasons.push(
            "Invalid execution amounts"
        );
    }

    if (
        execution.minimumOutput <
        execution.requiredOutput
    ) {

        reasons.push(
            "Insufficient settlement protection"
        );
    }

    if (
        execution.expectedOutput <
        execution.minimumOutput
    ) {

        reasons.push(
            "Expected output below minimum"
        );
    }

    if (
        execution.gasEstimate <= 0n ||
        execution.gasEstimate >
            config.maximumGas
    ) {

        reasons.push(
            "Invalid or excessive gas estimate"
        );
    }

    if (
        execution.gasCostUsd < 0n ||
        execution.gasCostUsd >
            config.maximumGasCostUsd
    ) {

        reasons.push(
            "Invalid or excessive gas cost"
        );
    }

    if (
        execution.netProfitUsd <
        config.minimumProfitUsd
    ) {

        reasons.push(
            "Insufficient net profit"
        );
    }

    if (
        !Number.isSafeInteger(
            execution.routeCount
        ) ||
        execution.routeCount < 1 ||
        execution.routeCount >
            config.maximumRoutes ||
        execution.hopCounts.length !==
            execution.routeCount
    ) {

        reasons.push(
            "Invalid route count"
        );
    }

    if (
        execution.hopCounts.some(
            count =>
                !Number.isSafeInteger(count) ||
                count < 1 ||
                count > config.maximumHops
        )
    ) {

        reasons.push(
            "Invalid hop count"
        );
    }

    if (
        !Number.isSafeInteger(
            execution.slippageBps
        ) ||
        execution.slippageBps < 0 ||
        execution.slippageBps >
            config.maximumSlippageBps
    ) {

        reasons.push(
            "Slippage limit exceeded"
        );
    }

    if (!execution.simulationSuccessful) {

        reasons.push(
            "Settlement simulation failed"
        );
    }

    if (!execution.balanceVerified) {

        reasons.push(
            "Balance accounting not verified"
        );
    }

    if (!execution.nonceUnused) {

        reasons.push(
            "Permit2 nonce already consumed"
        );
    }

    return {

        allowed: reasons.length === 0,

        reasons
    };
}


import {
    CAPITAL_CONFIG,
    validateCapital
} from "./config";

export function accountCapital(
    input: bigint,
    output: bigint,
    riskBps: bigint = CAPITAL_CONFIG.riskBps
) {

    validateCapital(input);

    if (output <= 0n) {
        throw new Error("Invalid output");
    }

    if (
        riskBps < 0n ||
        riskBps > 10000n
    ) {
        throw new Error("Invalid risk buffer");
    }

    const gross = output - input;

    const risk =
        (input * riskBps + 9999n) / 10000n;

    const grossBps =
        gross * 10000n / input;

    // Parts per million preserve more precision
    // than integer basis points.

    const grossPpm =
        gross * 1000000n / input;

    const optimisticNet = gross - risk;

    return {

        input,

        output,

        gross,

        grossBps,

        grossPpm,

        risk,

        optimisticNet,

        positiveGross: gross > 0n,

        passesRiskBuffer: optimisticNet > 0n,

        passesMinimumBeforeFees:
            optimisticNet >=
                CAPITAL_CONFIG.minimumProfit,

        gasCost: null,

        netProfit: null,

        completeFeesKnown: false,

        atomicExecutionVerified: false,

        fullInputConsumptionVerified: false,

        verifiedProfit: false,

        broadcastAllowed: false

    };
}

export type CapitalAccounting =
    ReturnType<typeof accountCapital>;

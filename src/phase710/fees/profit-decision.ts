import { FEE_CONFIG } from "./config";

export interface ProfitDecisionInput {

    input: bigint;

    output: bigint;

    estimatedCost: bigint | null;

    costComplete: boolean;

    simulationSuccessful: boolean;

    blockVerified: boolean;

}

export function evaluateProfitDecision(
    x: ProfitDecisionInput
) {

    const reasons: string[] = [];

    if (
        x.input <= 0n ||
        x.output <= 0n
    ) {
        reasons.push("Invalid balances");
    }

    if (
        x.input > FEE_CONFIG.maximumCapital
    ) {
        reasons.push("Capital limit exceeded");
    }

    if (!x.simulationSuccessful) {
        reasons.push("Simulation unsuccessful");
    }

    if (!x.blockVerified) {
        reasons.push("Block not verified");
    }

    const gross = x.output - x.input;

    if (gross <= 0n) {
        reasons.push("Nonpositive gross return");
    }

    const risk = x.input > 0n

        ? (
            x.input * FEE_CONFIG.riskBps +
            9999n
          ) / 10000n

        : 0n;

    const validCost =

        x.costComplete &&

        x.estimatedCost !== null &&

        x.estimatedCost >= 0n;

    if (!validCost) {
        reasons.push("Incomplete fee accounting");
    }

    if (
        x.estimatedCost !== null &&
        x.estimatedCost >
            FEE_CONFIG.maximumGasCost
    ) {
        reasons.push("Gas cost limit exceeded");
    }

    const estimatedNet = validCost

        ? gross - risk - x.estimatedCost!

        : null;

    if (
        estimatedNet !== null &&
        estimatedNet < FEE_CONFIG.minimumProfit
    ) {

        reasons.push(
            "Minimum profit threshold not met"
        );

    }

    return {

        decision:

            reasons.length === 0

                ? "PAPER_TRADE_CANDIDATE"

                : "NO_TRADE",

        gross,

        risk,

        estimatedNet,

        reasons,

        verifiedProfit: false,

        broadcastAllowed: false

    };

}

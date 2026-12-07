import { SIMULATION_CONFIG } from "./config";

export interface SimulationCandidate {
    input: bigint;
    output: bigint;
    hopCount: number;
    blockNumber: bigint;
    blockHash: string;
}

export function evaluateCandidate(
    candidate: SimulationCandidate
) {
    const reasons: string[] = [];

    if (candidate.input <= 0n) {
        reasons.push("Invalid input");
    }

    if (candidate.output <= 0n) {
        reasons.push("Invalid output");
    }

    if (
        candidate.input >
        SIMULATION_CONFIG.maximumCapital
    ) {
        reasons.push("Capital limit exceeded");
    }

    if (
        !Number.isInteger(candidate.hopCount) ||
        candidate.hopCount < 2 ||
        candidate.hopCount >
            SIMULATION_CONFIG.maximumHops
    ) {
        reasons.push("Invalid hop count");
    }

    if (candidate.blockNumber <= 0n) {
        reasons.push("Invalid block");
    }

    if (
        !/^0x[a-fA-F0-9]{64}$/.test(
            candidate.blockHash
        )
    ) {
        reasons.push("Invalid block hash");
    }

    const gross =
        candidate.output - candidate.input;

    const risk =
        (
            candidate.input *
            SIMULATION_CONFIG.riskBps +
            9999n
        ) / 10000n;

    const optimisticNet = gross - risk;

    const valid = reasons.length === 0;

    return {
        valid,
        reasons,
        gross,
        risk,
        optimisticNet,

        researchEligible: valid,

        profitCandidate:
            valid &&
            optimisticNet >=
                SIMULATION_CONFIG.minimumProfit
    };
}

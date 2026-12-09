import {
    assertHistoricalSimulation
} from "../../phase710/simulation/config";

export const CAPITAL_CONFIG = Object.freeze({

    chainId: 8453,

    minimumCapital: 1_000000n,

    maximumCapital: 10000_000000n,

    capitalStep: 1_000000n,

    baselineCapital: 100_000000n,

    riskBps: 20n,

    minimumProfit: 5_000000n,

    coarseSizes: Object.freeze([
        1_000000n,
        10_000000n,
        100_000000n,
        1000_000000n
    ]),

    researchSizes: Object.freeze([
        1_000000n,
        5_000000n,
        10_000000n,
        25_000000n,
        50_000000n,
        100_000000n,
        250_000000n,
        500_000000n,
        1000_000000n,
        2500_000000n,
        5000_000000n,
        10000_000000n
    ]),

    maximumCandidates: 30,

    maximumRefinementRounds: 4,

    maximumRefinementEvaluations: 600,

    maximumEvaluations: 12000,

    maximumConsecutiveErrors: 3,

    maximumTotalErrors: 10,

    maximumConcurrency: 1,

    simulationOnly: true,

    autoExecution: false,

    flashLoans: false

});

export function assertCapitalSimulation() {

    assertHistoricalSimulation();

    if (
        !CAPITAL_CONFIG.simulationOnly ||
        CAPITAL_CONFIG.autoExecution ||
        CAPITAL_CONFIG.flashLoans
    ) {
        throw new Error("Unsafe capital configuration");
    }
}

export function validateCapital(
    amount: bigint
): void {

    if (
        typeof amount !== "bigint" ||
        amount < CAPITAL_CONFIG.minimumCapital ||
        amount > CAPITAL_CONFIG.maximumCapital ||
        amount % CAPITAL_CONFIG.capitalStep !== 0n
    ) {
        throw new Error("Invalid capital amount");
    }
}

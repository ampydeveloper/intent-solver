export const SIMULATION_CONFIG = Object.freeze({
    chainId: 8453,

    mode: "simulation" as const,

    minimumProfit: 5_000000n,

    maximumCapital: 10000_000000n,

    maximumGasCost: 10_000000n,

    riskBps: 20n,

    slippageBps: 50n,

    maximumHops: 3,

    batchSize: 10,

    maximumConcurrency: 1,

    timeoutMs: 180000,

    maximumFailures: 3,

    cooldownMs: 300000,

    requireL1Fee: true,

    allowLossResearch: true,

    autoExecution: false,

    flashLoans: false
});

export function assertHistoricalSimulation(): void {
    if (
        process.env.EXECUTION_MODE !== "simulation" ||
        process.env.ENABLE_AUTO_EXECUTION !== "false" ||
        process.env.ENABLE_FLASH_LOANS !== "false"
    ) {
        throw new Error(
            "Historical simulation safety check failed"
        );
    }
}

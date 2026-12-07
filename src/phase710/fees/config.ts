export const FEE_CONFIG = Object.freeze({

    chainId: 8453,

    gasPriceOracle:
        "0x420000000000000000000000000000000000000F" as const,

    gasOverhead: 50000n,

    priorityFeePerGas: 1000000n,

    gasBufferBps: 2000n,

    feeBufferBps: 1000n,

    minimumProfit: 5_000000n,

    maximumGasCost: 10_000000n,

    maximumCapital: 10000_000000n,

    riskBps: 20n,

    maximumPriceDeviationBps: 300n,

    requireL1Fee: true,

    requireOperatorFee: true,

    simulationOnly: true

});

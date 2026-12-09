export function assessAerodromeQuality(
    amountIn: bigint,
    amountOut: bigint,
    referenceInput: bigint,
    referenceOutput: bigint
) {

    if (
        amountIn <= 0n ||
        amountOut <= 0n ||
        referenceInput <= 0n ||
        referenceInput >= amountIn ||
        referenceOutput <= 0n
    ) {
        throw new Error("Invalid reference quote");
    }

    const expectedOutput =
        referenceOutput * amountIn / referenceInput;

    if (expectedOutput <= 0n) {
        throw new Error("Invalid expected output");
    }

    const difference = expectedOutput - amountOut;

    const deviationBps =
        difference * 10000n / expectedOutput;

    const reasons: string[] = [];

    if (
        difference > 0n &&
        difference * 10000n > expectedOutput * 100n
    ) {
        reasons.push("EXCESSIVE_PRICE_DEVIATION");
    }

    if (
        difference < 0n &&
        -difference * 10000n > expectedOutput * 100n
    ) {
        reasons.push("UNEXPECTED_PRICE_IMPROVEMENT");
    }

    return {
        expectedOutput,
        deviationBps,
        reasons,
        qualityPassed: reasons.length === 0,
        fullInputConsumptionVerified: false,
        verifiedProfit: false
    };
}

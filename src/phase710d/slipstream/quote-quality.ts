const Q192 = 1n << 192n;

export const QUALITY_CONFIG = Object.freeze({

    maximumDeviationBps: 100n,

    maximumTicksCrossed: 100,

    minimumSqrtRatio: 4295128739n,

    maximumSqrtRatio:
        1461446703485210103287273052203988822378723970342n

});

export interface QualityInput {

    amountIn: bigint;

    amountOut: bigint;

    sqrtPriceX96Before: bigint;

    sqrtPriceX96After: bigint;

    zeroForOne: boolean;

    initializedTicksCrossed: number;

    fee: number;

}

export function assessQuoteQuality(
    input: QualityInput
) {

    if (
        input.amountIn <= 0n ||
        input.amountOut <= 0n ||
        input.sqrtPriceX96Before <= 0n ||
        input.sqrtPriceX96After <= 0n
    ) {
        throw new Error("Invalid quote values");
    }

    if (
        !Number.isInteger(input.fee) ||
        input.fee < 0 ||
        input.fee >= 1000000
    ) {
        throw new Error("Invalid fee");
    }

    if (
        !Number.isSafeInteger(
            input.initializedTicksCrossed
        ) ||
        input.initializedTicksCrossed < 0
    ) {
        throw new Error("Invalid tick count");
    }

    const squared =
        input.sqrtPriceX96Before *
        input.sqrtPriceX96Before;

    const spotOutput = input.zeroForOne

        ? input.amountIn * squared / Q192

        : input.amountIn * Q192 / squared;

    const feeAdjustedSpotOutput =

        spotOutput *
        BigInt(1000000 - input.fee) /
        1000000n;

    if (feeAdjustedSpotOutput <= 0n) {
        throw new Error("Spot output too small");
    }

    const deviationBps =

        (feeAdjustedSpotOutput - input.amountOut) *
        10000n /
        feeAdjustedSpotOutput;

    const reasons: string[] = [];

    if (
        deviationBps >
        QUALITY_CONFIG.maximumDeviationBps
    ) {
        reasons.push("EXCESSIVE_PRICE_DEVIATION");
    }

    if (
        input.initializedTicksCrossed >
        QUALITY_CONFIG.maximumTicksCrossed
    ) {
        reasons.push("EXCESSIVE_TICK_CROSSINGS");
    }

    if (
        input.sqrtPriceX96After <=
            QUALITY_CONFIG.minimumSqrtRatio + 1n ||

        input.sqrtPriceX96After >=
            QUALITY_CONFIG.maximumSqrtRatio - 1n
    ) {
        reasons.push("PRICE_BOUNDARY_REACHED");
    }

    if (
        input.zeroForOne &&
        input.sqrtPriceX96After >
            input.sqrtPriceX96Before
    ) {
        reasons.push("INVALID_PRICE_DIRECTION");
    }

    if (
        !input.zeroForOne &&
        input.sqrtPriceX96After <
            input.sqrtPriceX96Before
    ) {
        reasons.push("INVALID_PRICE_DIRECTION");
    }

    return {

        spotOutput,

        feeAdjustedSpotOutput,

        deviationBps,

        qualityPassed: reasons.length === 0,

        reasons,

        fullInputConsumptionVerified: false,

        verifiedProfit: false

    };
}

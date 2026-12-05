
export interface GasCostInput {

    gasUsed: bigint;

    gasPriceWei: bigint;

    l1FeeWei: bigint;

    additionalFeeWei: bigint;

    // ETH price in USD, scaled by 1e6.
    ethPriceUsd: bigint;
}

export interface GasCostResult {

    executionCostWei: bigint;

    totalCostWei: bigint;

    // USD scaled by 1e6.
    totalCostUsd: bigint;
}

const WEI_PER_ETH = 10n ** 18n;

export function calculateGasCost(

    input: GasCostInput

): GasCostResult {

    for (const value of Object.values(input)) {

        if (value < 0n) {

            throw new Error(
                "Negative gas accounting input"
            );
        }
    }

    if (input.ethPriceUsd === 0n) {

        throw new Error(
            "Missing ETH price"
        );
    }

    const executionCostWei =

        input.gasUsed *

        input.gasPriceWei;

    const totalCostWei =

        executionCostWei +

        input.l1FeeWei +

        input.additionalFeeWei;

    // Round estimated costs upward.
    const totalCostUsd =

        (
            totalCostWei *
            input.ethPriceUsd +
            WEI_PER_ETH - 1n
        ) / WEI_PER_ETH;

    return {

        executionCostWei,

        totalCostWei,

        totalCostUsd
    };
}


export function calculateNetProfitUsd(

    grossProfitUsd: bigint,

    gasCostUsd: bigint,

    otherCostsUsd: bigint,

    riskBufferUsd: bigint

): bigint {

    if (

        gasCostUsd < 0n ||

        otherCostsUsd < 0n ||

        riskBufferUsd < 0n

    ) {

        throw new Error(
            "Invalid cost input"
        );
    }

    return (

        grossProfitUsd -

        gasCostUsd -

        otherCostsUsd -

        riskBufferUsd
    );
}

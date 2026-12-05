
export interface ProfitValidationInput {

    // All values must use the same
    // token and base-unit denomination.

    simulatedOutput: bigint;

    requiredSettlement: bigint;

    estimatedGasCost: bigint;

    fundingCost: bigint;

    extraCosts: bigint;

    riskBuffer: bigint;

    minimumProfit: bigint;
}

export interface ProfitValidationResult {

    grossProfit: bigint;

    totalCosts: bigint;

    netProfit: bigint;

    candidate: boolean;
}

export function validateProfit(

    input: ProfitValidationInput

): ProfitValidationResult {

    for (
        const value of Object.values(input)
    ) {

        if (value < 0n) {

            throw new Error(
                "Negative accounting input"
            );
        }
    }

    const grossProfit =

        input.simulatedOutput -

        input.requiredSettlement;

    const totalCosts =

        input.estimatedGasCost +

        input.fundingCost +

        input.extraCosts +

        input.riskBuffer;

    const netProfit =

        grossProfit -

        totalCosts;

    return {

        grossProfit,

        totalCosts,

        netProfit,

        candidate:

            netProfit > 0n &&

            netProfit >=
                input.minimumProfit
    };
}

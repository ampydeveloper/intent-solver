
import {
    calculateGasCost,
    type GasCostInput
} from "./fork-gas";

export interface SettlementAccountingInput {

    generatedOutput: bigint;

    requiredOutput: bigint;

    executorBalanceBefore: bigint;

    executorBalanceAfter: bigint;

    outputTokenDecimals: number;

    // USD price per output token, scaled by 1e6.
    outputTokenPriceUsd: bigint;

    gas: GasCostInput;

    additionalCostsUsd: bigint;

    riskBufferUsd: bigint;

    minimumProfitUsd: bigint;
}

export interface SettlementAccountingResult {

    expectedSurplus: bigint;

    actualSurplus: bigint;

    grossProfitUsd: bigint;

    gasCostUsd: bigint;

    netProfitUsd: bigint;

    balanceVerified: boolean;

    candidate: boolean;
}

export function accountSettlement(

    input: SettlementAccountingInput

): SettlementAccountingResult {

    const amounts = [

        input.generatedOutput,

        input.requiredOutput,

        input.executorBalanceBefore,

        input.executorBalanceAfter,

        input.outputTokenPriceUsd,

        input.additionalCostsUsd,

        input.riskBufferUsd,

        input.minimumProfitUsd
    ];

    if (amounts.some(value => value < 0n)) {

        throw new Error(
            "Negative accounting input"
        );
    }

    if (

        !Number.isInteger(
            input.outputTokenDecimals
        ) ||

        input.outputTokenDecimals < 0 ||

        input.outputTokenDecimals > 36

    ) {

        throw new Error(
            "Invalid token decimals"
        );
    }

    if (input.outputTokenPriceUsd === 0n) {

        throw new Error(
            "Missing output token price"
        );
    }

    const expectedSurplus =

        input.generatedOutput -

        input.requiredOutput;

    const actualSurplus =

        input.executorBalanceAfter -

        input.executorBalanceBefore;

    const balanceVerified =

        expectedSurplus >= 0n &&

        actualSurplus === expectedSurplus;

    const tokenScale =

        10n ** BigInt(
            input.outputTokenDecimals
        );

    const grossProfitUsd =

        actualSurplus *

        input.outputTokenPriceUsd /

        tokenScale;

    const gasCostUsd =

        calculateGasCost(
            input.gas
        ).totalCostUsd;

    const netProfitUsd =

        grossProfitUsd -

        gasCostUsd -

        input.additionalCostsUsd -

        input.riskBufferUsd;

    const candidate =

        balanceVerified &&

        actualSurplus > 0n &&

        netProfitUsd > 0n &&

        netProfitUsd >=
            input.minimumProfitUsd;

    return {

        expectedSurplus,

        actualSurplus,

        grossProfitUsd,

        gasCostUsd,

        netProfitUsd,

        balanceVerified,

        candidate
    };
}

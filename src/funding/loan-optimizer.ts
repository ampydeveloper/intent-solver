
import {
    calculatePremium
} from "./calculator";

import type {
    LoanSizeResult
} from "./types";

export async function optimizeLoanSizes(

    sizes: bigint[],

    premiumBps: bigint,

    minimumProfit: bigint,

    quoteFinalBalance: (
        amount: bigint
    ) => Promise<bigint | null>,

    executionCost: (
        amount: bigint
    ) => Promise<bigint>

): Promise<LoanSizeResult[]> {

    const results: LoanSizeResult[] = [];

    for (const amount of sizes) {

        if (amount <= 0n) {
            continue;
        }

        const finalBalance =
            await quoteFinalBalance(amount);

        if (
            finalBalance === null ||
            finalBalance < 0n
        ) {
            continue;
        }

        const premium =
            calculatePremium(
                amount,
                premiumBps
            );

        const repayment =
            amount + premium;

        const costs =
            await executionCost(amount);

        if (costs < 0n) {
            throw new Error(
                "Invalid execution cost"
            );
        }

        const estimatedNetProfit =
            finalBalance -
            repayment -
            costs;

        results.push({

            amount,

            premium,

            repayment,

            estimatedNetProfit,

            candidate:
                estimatedNetProfit > 0n &&
                estimatedNetProfit >=
                    minimumProfit
        });
    }

    results.sort((a, b) =>

        a.estimatedNetProfit >
            b.estimatedNetProfit
                ? -1
                : a.estimatedNetProfit <
                    b.estimatedNetProfit
                        ? 1
                        : 0
    );

    return results;
}

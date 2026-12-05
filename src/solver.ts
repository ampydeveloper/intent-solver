
import type {
    Intent,
    QuoteProvider,
    Solution
} from "./types";

export class IntentSolver {
    constructor(
        private providers: QuoteProvider[],
        private minimumProfit: bigint,
        private riskBufferBps: bigint = 10n
    ) {}

    async solve(
        intent: Intent
    ): Promise<Solution | null> {

        const now = Math.floor(Date.now() / 1000);

        if (
            intent.deadline <= now ||
            intent.amountIn <= 0n ||
            intent.minAmountOut <= 0n
        ) {
            return null;
        }

        // Request quotes concurrently.
        const results = await Promise.allSettled(
            this.providers.map(provider =>
                provider.getQuote(intent)
            )
        );

        const solutions: Solution[] = [];

        for (const result of results) {

            if (result.status !== "fulfilled") {
                continue;
            }

            const quote = result.value;
            const currentTime =
                Math.floor(Date.now() / 1000);

            if (
                quote.expiresAt <= currentTime ||
                intent.deadline <= currentTime ||
                quote.amountOut < intent.minAmountOut ||
                quote.gasCostInOutput < 0n ||
                quote.extraFees < 0n
            ) {
                continue;
            }

            const totalCosts =
                quote.gasCostInOutput +
                quote.extraFees;

            // Conservative rounding.
            const riskBuffer =
                (quote.amountOut *
                    this.riskBufferBps + 9999n)
                / 10000n;

            const netProfit =
                quote.amountOut -
                intent.minAmountOut -
                totalCosts -
                riskBuffer;

            solutions.push({
                orderId: intent.id,
                dex: quote.dex,
                expectedOutput: quote.amountOut,
                userOutput: intent.minAmountOut,
                totalCosts,
                riskBuffer,
                netProfit,
                profitable:
                    netProfit >= this.minimumProfit
            });
        }

        solutions.sort((a, b) =>
            a.netProfit > b.netProfit ? -1 :
            a.netProfit < b.netProfit ? 1 : 0
        );

        return solutions.find(
            solution => solution.profitable
        ) ?? null;
    }
}

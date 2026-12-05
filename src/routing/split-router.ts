
import type { Token }
    from "../tokens";

import type {
    Route,
    ExecutionPlan
} from "./types";

import type { QuoteEngine }
    from "./quote-engine";

import { CONFIG }
    from "./config";

export async function generateSplitPlans(
    tokenIn: Token,
    tokenOut: Token,
    amountIn: bigint,
    engine: QuoteEngine
): Promise<ExecutionPlan[]> {

    if (
        !CONFIG.splitRouting ||
        amountIn <= 1n
    ) {
        return [];
    }

    const routeA: Route = {
        id: "split-uniswap",
        hops: [{
            dex: "Uniswap V3",
            tokenIn,
            tokenOut
        }]
    };

    const routeB: Route = {
        id: "split-aerodrome",
        hops: [{
            dex: "Aerodrome",
            tokenIn,
            tokenOut
        }]
    };

    const plans: ExecutionPlan[] = [];

    for (
        let percentage = CONFIG.splitStep;
        percentage < 100;
        percentage += CONFIG.splitStep
    ) {

        const amountA =
            amountIn *
            BigInt(percentage) /
            100n;

        const amountB =
            amountIn - amountA;

        if (
            amountA <= 0n ||
            amountB <= 0n
        ) {
            continue;
        }

        const [quoteA, quoteB] =
            await Promise.all([

                engine.quoteRoute(
                    routeA,
                    amountA
                ),

                engine.quoteRoute(
                    routeB,
                    amountB
                )
            ]);

        if (!quoteA || !quoteB) {
            continue;
        }

        if (
            quoteA.blockNumber !==
            quoteB.blockNumber
        ) {
            continue;
        }

        plans.push({

            id:
                `split-${percentage}-` +
                `${100 - percentage}`,

            type: "split",

            tokenIn,
            tokenOut,

            allocations: [
                {
                    quote: quoteA,
                    percentage
                },
                {
                    quote: quoteB,
                    percentage:
                        100 - percentage
                }
            ],

            amountIn,

            amountOut:
                quoteA.amountOut +
                quoteB.amountOut,

            gasUnits:
                CONFIG.baseGas +
                quoteA.gasUnits +
                quoteB.gasUnits,

            blockNumber:
                quoteA.blockNumber
        });
    }

    return plans;
}

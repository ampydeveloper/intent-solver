
import { parseUnits } from "viem";

import { publicClient }
    from "../blockchain/client";

import type { Token }
    from "../tokens";

import { liquidityGraph }
    from "./graph";

import { QuoteEngine }
    from "./quote-engine";

import { PriceOracle }
    from "./price-oracle";

import { calculateProfit }
    from "./profit";

import { generateSplitPlans }
    from "./split-router";

import { getBufferedGasPrice }
    from "./gas";

import { CONFIG }
    from "./config";

import type {
    ExecutionPlan,
    OptimizedResult
} from "./types";

export class RouteOptimizer {

    async optimize(
        tokenIn: Token,
        tokenOut: Token,
        amountIn: bigint,
        requiredOutput: bigint,
        requestedBlock?: bigint
    ): Promise<OptimizedResult[]> {

        if (
            amountIn <= 0n ||
            requiredOutput <= 0n ||
            tokenIn.address.toLowerCase() ===
                tokenOut.address.toLowerCase()
        ) {
            return [];
        }

        const startedAt = Date.now();

        const blockNumber =
            requestedBlock ??
            await publicClient.getBlockNumber();

        const engine =
            new QuoteEngine(blockNumber);

        const oracle =
            new PriceOracle(engine);

        // Enforce maximum order size.
        const orderUsd =
            await oracle.tokenToUsd(
                amountIn,
                tokenIn
            );

        const maxOrderUsd =
            parseUnits(
                CONFIG.maxOrderUsd,
                6
            );

        if (
            orderUsd <= 0n ||
            orderUsd > maxOrderUsd
        ) {

            console.log(
                "Order exceeds configured limits"
            );

            return [];
        }

        const gasPrice =
            await getBufferedGasPrice();

        const routes =
            liquidityGraph.findRoutes(
                tokenIn,
                tokenOut
            );

        const quotes =
            await engine.quoteRoutes(
                routes,
                amountIn
            );

        const plans: ExecutionPlan[] =
            quotes.map(quote => ({

                id: quote.route.id,

                type:
                    quote.hops.length === 1
                        ? "direct"
                        : "multi-hop",

                tokenIn,
                tokenOut,

                allocations: [{
                    quote,
                    percentage: 100
                }],

                amountIn,

                amountOut: quote.amountOut,

                gasUnits:
                    CONFIG.baseGas +
                    quote.gasUnits,

                blockNumber
            }));

        const splitPlans =
            await generateSplitPlans(
                tokenIn,
                tokenOut,
                amountIn,
                engine
            );

        plans.push(...splitPlans);

        const results: OptimizedResult[] = [];

        for (const plan of plans) {

            try {

                const profit =
                    await calculateProfit(
                        plan,
                        requiredOutput,
                        gasPrice,
                        oracle
                    );

                results.push({
                    plan,
                    profit
                });

            } catch (error) {

                console.warn(
                    "Profit estimation failed:",
                    plan.id,
                    error instanceof Error
                        ? error.message
                        : String(error)
                );
            }
        }

        // Reject old quote batches.
        if (
            Date.now() - startedAt >
            CONFIG.maxQuoteAgeMs
        ) {

            console.log(
                "Quote batch expired"
            );

            return [];
        }

        // Check the age of the underlying
        // blockchain snapshot.
        const snapshot =
            await publicClient.getBlock({
                blockNumber
            });

        const snapshotAgeMs =
            Date.now() -
            Number(snapshot.timestamp) * 1000;

        if (
            snapshotAgeMs >
            CONFIG.maxQuoteAgeMs
        ) {
            return [];
        }

        // Rank by net profit, not gross output.
        results.sort((a, b) =>
            a.profit.netProfit >
                b.profit.netProfit
                    ? -1
                    : a.profit.netProfit <
                        b.profit.netProfit
                            ? 1
                            : 0
        );

        return results;
    }
}

export const routeOptimizer =
    new RouteOptimizer();

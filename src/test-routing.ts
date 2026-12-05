
import {
    parseUnits,
    formatUnits
} from "viem";

import { TOKENS }
    from "./tokens";

import { publicClient }
    from "./blockchain/client";

import { getUniswapQuote }
    from "./dex/uniswap";

import { routeOptimizer }
    from "./routing/optimizer";

async function main() {

    console.log("============================");
    console.log("ADVANCED ROUTING TEST");
    console.log("Network: Base");
    console.log("Mode: READ ONLY");
    console.log("============================");

    const tokenIn = TOKENS.USDC;
    const tokenOut = TOKENS.WETH;

    const amountIn = parseUnits(
        "1000",
        tokenIn.decimals
    );

    const blockNumber =
        await publicClient.getBlockNumber();

    const baseline =
        await getUniswapQuote(
            tokenIn,
            tokenOut,
            amountIn,
            blockNumber
        );

    if (!baseline) {

        throw new Error(
            "No baseline Uniswap quote"
        );
    }

    // Hypothetical requirement:
    // 99.5% of the baseline quote.
    // This is NOT a real customer order.
    const requiredOutput =
        baseline.amountOut *
        9950n /
        10000n;

    console.log(
        "Input: 1000 USDC"
    );

    console.log(
        "Hypothetical required output:",
        formatUnits(
            requiredOutput,
            tokenOut.decimals
        ),
        tokenOut.symbol
    );

    const results =
        await routeOptimizer.optimize(
            tokenIn,
            tokenOut,
            amountIn,
            requiredOutput,
            blockNumber
        );

    if (results.length === 0) {

        console.log(
            "No fresh valid routes found."
        );

        return;
    }

    const rows = results.map(
        (result, index) => ({

            Rank: index + 1,

            Type: result.plan.type,

            Route: result.plan.id,

            Output: formatUnits(
                result.plan.amountOut,
                tokenOut.decimals
            ),

            GasUSD:
                result.profit
                    .estimatedGasUsd
                    .toFixed(4),

            NetUSD:
                result.profit
                    .netProfitUsd
                    .toFixed(4),

            Status:
                result.profit.profitable
                    ? "CANDIDATE"
                    : "SKIP"
        })
    );

    console.table(rows);

    const best = results[0];

    console.log("\nBEST ROUTE");

    console.log(
        "Strategy:",
        best.plan.type
    );

    console.log(
        "Route:",
        best.plan.id
    );

    console.log(
        "Estimated net profit:",
        "$" +
        best.profit.netProfitUsd.toFixed(4)
    );

    console.log("\nExecution allocations:");

    for (
        const allocation
        of best.plan.allocations
    ) {

        console.log(
            allocation.percentage + "%"
        );

        for (
            const hop
            of allocation.quote.hops
        ) {

            console.log(
                hop.tokenIn.symbol,
                "->",
                hop.tokenOut.symbol,
                "via",
                hop.dex
            );
        }
    }

    console.log(
        "\nNo transactions submitted."
    );
}

main().catch(error => {

    console.error(
        "Routing test failed:",
        error.message
    );

    process.exitCode = 1;
});

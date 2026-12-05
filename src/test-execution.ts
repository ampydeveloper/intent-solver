
import {

    parseUnits,

    formatUnits

} from "viem";

import { TOKENS } from "./tokens";

import {

    publicClient

} from "./blockchain/client";

import {

    routeOptimizer

} from "./routing/optimizer";

import {

    buildExecutionPlan,

    prepareTransaction

} from "./execution/execution-builder";

import {

    EXECUTION_CONFIG

} from "./execution/config";

import {

    validateProfit

} from "./execution/profit-validator";

async function main() {

    console.log("========================");

    console.log("PHASE 6 EXECUTION TEST");

    console.log("Mode: READ ONLY");

    console.log("========================");

    const tokenIn = TOKENS.WETH;

    const tokenOut = TOKENS.USDC;

    const amountIn = parseUnits(

        "0.1",

        tokenIn.decimals
    );

    const block =
        await publicClient.getBlock();

    if (block.number === null) {

        throw new Error(
            "Missing block number"
        );
    }

    // Hypothetical requirement for
    // testing the route encoder only.
    const requiredOutput = parseUnits(

        "1",

        tokenOut.decimals
    );

    const results =
        await routeOptimizer.optimize(

            tokenIn,

            tokenOut,

            amountIn,

            requiredOutput,

            block.number
        );

    if (results.length === 0) {

        console.log(
            "No valid routes available"
        );

        return;
    }

    const best = results[0];

    const plan = buildExecutionPlan(

        best,

        block.timestamp
    );

    console.log(

        "Strategy:",

        best.plan.type
    );

    console.log(

        "Expected output:",

        formatUnits(

            best.plan.amountOut,

            tokenOut.decimals
        )
    );

    console.log(

        "Minimum output:",

        formatUnits(

            plan.minAmountOut,

            tokenOut.decimals
        )
    );

    console.log(

        JSON.stringify(

            plan,

            (_, value) =>

                typeof value === "bigint"

                    ? value.toString()

                    : value,

            2
        )
    );

    if (
        EXECUTION_CONFIG.routeExecutor
    ) {

        const transaction =
            prepareTransaction(

                plan,

                EXECUTION_CONFIG.routeExecutor
            );

        console.log(

            "Prepared calldata:",

            transaction.data
        );
    }

    // Independent synthetic accounting test.
    const profit = validateProfit({

        simulatedOutput:
            parseUnits("1020", 6),

        requiredSettlement:
            parseUnits("1000", 6),

        estimatedGasCost:
            parseUnits("1", 6),

        fundingCost:
            parseUnits("0.5", 6),

        extraCosts:
            parseUnits("0.25", 6),

        riskBuffer:
            parseUnits("2", 6),

        minimumProfit:
            parseUnits("5", 6)
    });

    console.log(

        "Synthetic accounting result:",

        formatUnits(
            profit.netProfit,
            6
        )
    );

    console.log(

        "No live order settled."

    );

    console.log(

        "No transactions submitted."

    );
}

main().catch(error => {

    console.error(error);

    process.exitCode = 1;
});

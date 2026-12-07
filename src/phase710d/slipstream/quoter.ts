import {

    getAddress,

    zeroAddress,

    type Address

} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import {
    assertHistoricalSimulation
} from "../../phase710/simulation/config";

import {
    CL_FACTORY_ABI
} from "./abi";

import {
    CL_QUOTER_ABI
} from "./quoter-abi";

import {
    verifyQuoter
} from "./quoter-verifier";

import {
    withRpcRetry
} from "./rpc-retry";

import {

    validateQuoteInput,

    validateQuoteOutput,

    type QuoteInput

} from "./quote-validation";

import type {
    QuoterDeployment
} from "./quoter-config";

export async function getSlipstreamQuote(

    deployment: QuoterDeployment,

    expectedPool: Address,

    rawInput: QuoteInput

) {

    assertHistoricalSimulation();

    const input = validateQuoteInput(rawInput);

    const block = await publicClient.getBlock({

        blockNumber: input.blockNumber

    });

    if (!block.hash) {
        throw new Error("Missing historical block hash");
    }

    await verifyQuoter(

        deployment,

        input.blockNumber

    );

    const pool = await withRpcRetry(() =>

        publicClient.readContract({

            address: deployment.factory,

            abi: CL_FACTORY_ABI,

            functionName: "getPool",

            args: [

                input.tokenIn,

                input.tokenOut,

                input.tickSpacing

            ],

            blockNumber: input.blockNumber

        })

    );

    if (pool === zeroAddress) {
        throw new Error("Pool not found");
    }

    if (
        getAddress(pool) !==
        getAddress(expectedPool)
    ) {
        throw new Error("Quote pool mismatch");
    }

    const response = await withRpcRetry(() =>

        publicClient.simulateContract({

            address: deployment.quoter,

            abi: CL_QUOTER_ABI,

            functionName: "quoteExactInputSingle",

            args: [{

                tokenIn: input.tokenIn,

                tokenOut: input.tokenOut,

                amountIn: input.amountIn,

                tickSpacing: input.tickSpacing,

                sqrtPriceLimitX96: 0n

            }],

            blockNumber: input.blockNumber

        })

    );

    const [

        amountOut,

        sqrtPriceX96After,

        initializedTicksCrossed,

        gasEstimate

    ] = response.result;

    const quote = validateQuoteOutput(

        amountOut,

        sqrtPriceX96After,

        initializedTicksCrossed,

        gasEstimate

    );

    const finalBlock = await publicClient.getBlock({

        blockNumber: input.blockNumber

    });

    if (finalBlock.hash !== block.hash) {
        throw new Error("Historical block changed");
    }

    return {

        protocol: "Aerodrome Slipstream" as const,

        factory: deployment.factory,

        quoter: deployment.quoter,

        pool: getAddress(pool),

        blockNumber: input.blockNumber,

        blockHash: block.hash,

        tokenIn: input.tokenIn,

        tokenOut: input.tokenOut,

        amountIn: input.amountIn,

        tickSpacing: input.tickSpacing,

        ...quote,

        simulationOnly: true,

        verifiedProfit: false

    };
}

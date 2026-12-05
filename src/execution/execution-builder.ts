
import {

    encodeFunctionData,

    parseAbi,

    type Address

} from "viem";

import type {

    OptimizedResult

} from "../routing/types";

import {

    Dex,

    type ExecutionPlan,

    type PreparedTransaction

} from "./types";

import {

    EXECUTION_CONFIG

} from "./config";

export const EXECUTOR_ABI = parseAbi([

    "struct SwapHop { uint8 dex; address tokenIn; address tokenOut; uint24 fee; bool stable; uint256 minAmountOut; }",

    "struct Route { uint256 amountIn; SwapHop[] hops; }",

    "struct ExecutionPlan { address tokenIn; address tokenOut; uint256 amountIn; uint256 minAmountOut; uint256 deadline; Route[] routes; }",

    "function executeRoute(ExecutionPlan plan) returns (uint256 amountOut)"
]);

function applySlippage(

    amount: bigint

): bigint {

    if (amount <= 0n) {

        throw new Error(
            "Invalid quoted amount"
        );
    }

    const minimum =

        amount *

        (
            10000n -
            EXECUTION_CONFIG.slippageBps
        ) /

        10000n;

    if (minimum <= 0n) {

        throw new Error(
            "Minimum output rounds to zero"
        );
    }

    return minimum;
}

export function buildExecutionPlan(

    optimized: OptimizedResult,

    blockTimestamp: bigint

): ExecutionPlan {

    const source = optimized.plan;

    if (

        source.allocations.length === 0 ||

        source.allocations.length >
            EXECUTION_CONFIG.maxRoutes

    ) {

        throw new Error(
            "Invalid allocation count"
        );
    }

    const routes = source.allocations.map(

        allocation => {

            const quote = allocation.quote;

            if (

                quote.hops.length === 0 ||

                quote.hops.length >
                    EXECUTION_CONFIG.maxHops

            ) {

                throw new Error(
                    "Invalid route depth"
                );
            }

            if (
                quote.blockNumber !==
                    source.blockNumber
            ) {

                throw new Error(
                    "Mixed quote blocks"
                );
            }

            const hops = quote.hops.map(

                hop => {

                    if (

                        hop.dex !== "Uniswap V3" &&

                        hop.dex !== "Aerodrome"

                    ) {

                        throw new Error(
                            "Unsupported DEX"
                        );
                    }

                    if (

                        hop.dex === "Uniswap V3" &&

                        hop.feeTier === undefined

                    ) {

                        throw new Error(
                            "Missing Uniswap fee tier"
                        );
                    }

                    if (

                        hop.dex === "Aerodrome" &&

                        hop.stable === undefined

                    ) {

                        throw new Error(
                            "Missing Aerodrome pool type"
                        );
                    }

                    return {

                        dex:
                            hop.dex === "Uniswap V3"

                                ? Dex.UNISWAP_V3

                                : Dex.AERODROME,

                        tokenIn:
                            hop.tokenIn.address,

                        tokenOut:
                            hop.tokenOut.address,

                        fee:
                            hop.feeTier ?? 0,

                        stable:
                            hop.stable ?? false,

                        minAmountOut:
                            applySlippage(
                                hop.amountOut
                            )
                    };
                }
            );

            return {

                amountIn: quote.amountIn,

                hops
            };
        }
    );

    const allocated = routes.reduce(

        (total, route) =>
            total + route.amountIn,

        0n
    );

    if (allocated !== source.amountIn) {

        throw new Error(
            "Allocation mismatch"
        );
    }

    return {

        tokenIn: source.tokenIn.address,

        tokenOut: source.tokenOut.address,

        amountIn: source.amountIn,

        minAmountOut:
            applySlippage(source.amountOut),

        deadline:

            blockTimestamp +

            BigInt(
                EXECUTION_CONFIG.deadlineSeconds
            ),

        routes
    };
}

export function prepareTransaction(

    plan: ExecutionPlan,

    executor: Address

): PreparedTransaction {

    const data = encodeFunctionData({

        abi: EXECUTOR_ABI,

        functionName: "executeRoute",

        args: [plan]
    });

    return {

        to: executor,

        data,

        value: 0n
    };
}

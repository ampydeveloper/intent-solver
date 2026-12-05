
import {

    encodeFunctionData,

    parseAbi,

    getAddress,

    type Address

} from "viem";

import type {

    NormalizedOrder

} from "../orders/types";

import type {

    OptimizedResult

} from "../routing/types";

import {

    buildExecutionPlan

} from "./execution-builder";

import type {

    SettlementRequest,

    SettlementTransaction

} from "./settlement-types";


export const SETTLEMENT_ABI = parseAbi([

    "struct SignedOrder { bytes order; bytes sig; }",

    "struct SwapHop { uint8 dex; address tokenIn; address tokenOut; uint24 fee; bool stable; uint256 minAmountOut; }",

    "struct Route { uint256 amountIn; SwapHop[] hops; }",

    "struct ExecutionPlan { address tokenIn; address tokenOut; uint256 amountIn; uint256 minAmountOut; uint256 deadline; Route[] routes; }",

    "function settleIntent(SignedOrder signedOrder, ExecutionPlan plan, bytes32 expectedOrderHash, uint256 minimumProfit) returns (uint256 profit)",

    "function owner() view returns (address)",

    "function REACTOR() view returns (address)"
]);


export function buildSettlementRequest(

    order: NormalizedOrder,

    optimized: OptimizedResult,

    blockTimestamp: bigint,

    minimumProfit: bigint

): SettlementRequest {

    if (order.chainId !== 8453) {

        throw new Error(
            "Unsupported order chain"
        );
    }

    if (
        BigInt(order.deadline) <=
        blockTimestamp
    ) {

        throw new Error(
            "Order expired"
        );
    }

    if (minimumProfit <= 0n) {

        throw new Error(
            "Invalid minimum profit"
        );
    }

    if (
        optimized.plan.blockNumber !==
        order.blockNumber
    ) {

        throw new Error(
            "Order and quote block mismatch"
        );
    }

    if (
        optimized.plan.amountIn !==
        order.amountIn
    ) {

        throw new Error(
            "Signed order amount mismatch"
        );
    }

    if (
        getAddress(
            optimized.plan.tokenIn.address
        ) !== getAddress(order.tokenIn)
    ) {

        throw new Error(
            "Input token mismatch"
        );
    }

    if (
        getAddress(
            optimized.plan.tokenOut.address
        ) !== getAddress(order.tokenOut)
    ) {

        throw new Error(
            "Output token mismatch"
        );
    }

    const plan = buildExecutionPlan(
        optimized,
        blockTimestamp
    );

    const requiredMinimum =

        order.requiredOutput +

        minimumProfit;

    if (
        optimized.plan.amountOut <
        requiredMinimum
    ) {

        throw new Error(
            "Insufficient expected output"
        );
    }

    if (
        plan.minAmountOut <
        requiredMinimum
    ) {

        plan.minAmountOut =
            requiredMinimum;
    }

    // Never extend execution beyond the
    // original signed order deadline.
    const orderDeadline =
        BigInt(order.deadline);

    if (plan.deadline > orderDeadline) {

        plan.deadline =
            orderDeadline;
    }

    return {

        signedOrder: {

            order: order.encodedOrder,

            sig: order.signature
        },

        plan,

        expectedOrderHash: order.id,

        minimumProfit
    };
}


export function prepareSettlementTransaction(

    request: SettlementRequest,

    executor: Address

): SettlementTransaction {

    return {

        to: executor,

        value: 0n,

        data: encodeFunctionData({

            abi: SETTLEMENT_ABI,

            functionName: "settleIntent",

            args: [

                request.signedOrder,

                request.plan,

                request.expectedOrderHash,

                request.minimumProfit
            ]
        })
    };
}

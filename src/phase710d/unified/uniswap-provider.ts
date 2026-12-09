import { getAddress } from "viem";

import { publicClient } from "../../blockchain/client";

import { withRpcRetry }
    from "../slipstream/rpc-retry";

import { assessQuoteQuality }
    from "../slipstream/quote-quality";

import type { PoolEdge }
    from "../routing/types";

import { UNIFIED_CONFIG } from "./config";

import {
    UNI_FACTORY_ABI,
    UNI_POOL_ABI
} from "./abi";

import { UNI_QUOTER_ABI } from "./quote-abi";

import {
    validateQuoteRequest,
    validatePoolOutput
} from "./quote-validation";

export async function quoteUniswapPool(
    edge: PoolEdge,
    amountIn: bigint
) {

    const { blockNumber, blockHash } = edge;

    validateQuoteRequest(
        edge, amountIn, blockNumber, blockHash
    );

    if (edge.protocol !== "Uniswap V3") {
        throw new Error("Wrong protocol");
    }

    const fee = edge.feeTier!;

    const factory = UNIFIED_CONFIG.uniswap.factory;

    const quoter = UNIFIED_CONFIG.uniswap.quoter;

    const actualPool = await withRpcRetry(() =>
        publicClient.readContract({
            address: factory,
            abi: UNI_FACTORY_ABI,
            functionName: "getPool",
            args: [edge.tokenIn, edge.tokenOut, fee],
            blockNumber
        })
    );

    if (
        getAddress(actualPool) !== getAddress(edge.pool)
    ) {
        throw new Error("Uniswap pool identity mismatch");
    }

    const params = {
        address: edge.pool,
        abi: UNI_POOL_ABI,
        blockNumber
    } as const;

    const [token0, token1, slot0, liquidity] =
        await withRpcRetry(() => Promise.all([

            publicClient.readContract({
                ...params,
                functionName: "token0"
            }),

            publicClient.readContract({
                ...params,
                functionName: "token1"
            }),

            publicClient.readContract({
                ...params,
                functionName: "slot0"
            }),

            publicClient.readContract({
                ...params,
                functionName: "liquidity"
            })
        ]));

    const zeroForOne =
        getAddress(edge.tokenIn) === getAddress(token0) &&
        getAddress(edge.tokenOut) === getAddress(token1);

    const oneForZero =
        getAddress(edge.tokenIn) === getAddress(token1) &&
        getAddress(edge.tokenOut) === getAddress(token0);

    if (!zeroForOne && !oneForZero) {
        throw new Error("Uniswap token mismatch");
    }

    if (liquidity <= 0n || !slot0[6]) {
        return null;
    }

    const { result } = await withRpcRetry(() =>
        publicClient.simulateContract({
            address: quoter,
            abi: UNI_QUOTER_ABI,
            functionName: "quoteExactInputSingle",
            args: [{
                tokenIn: edge.tokenIn,
                tokenOut: edge.tokenOut,
                amountIn,
                fee,
                sqrtPriceLimitX96: 0n
            }],
            blockNumber
        })
    );

    const [
        amountOut,
        sqrtPriceX96After,
        initializedTicksCrossed,
        gasEstimate
    ] = result;

    if (amountOut === 0n) {
        return null;
    }

    validatePoolOutput(amountOut);

    const quality = assessQuoteQuality({
        amountIn,
        amountOut,
        sqrtPriceX96Before: slot0[0],
        sqrtPriceX96After,
        zeroForOne,
        initializedTicksCrossed,
        fee
    });

    return {
        amountIn,
        amountOut,
        blockNumber,
        blockHash,
        qualityPassed: quality.qualityPassed,
        reasons: quality.reasons,
        deviationBps: quality.deviationBps,
        gasEstimate,
        fullInputConsumptionVerified: false,
        verifiedProfit: false
    };
}

import { getAddress } from "viem";

import { publicClient } from "../../blockchain/client";

import { withRpcRetry }
    from "../slipstream/rpc-retry";

import type { PoolEdge }
    from "../routing/types";

import { UNIFIED_CONFIG } from "./config";

import {
    AERO_FACTORY_ABI,
    AERO_POOL_ABI
} from "./abi";

import { AERO_QUOTE_ABI } from "./quote-abi";

import { assessAerodromeQuality }
    from "./aerodrome-quality";

import {
    validateQuoteRequest,
    validatePoolOutput
} from "./quote-validation";

export async function quoteAerodromePool(
    edge: PoolEdge,
    amountIn: bigint
) {

    const { blockNumber, blockHash } = edge;

    validateQuoteRequest(
        edge, amountIn, blockNumber, blockHash
    );

    if (edge.protocol !== "Aerodrome") {
        throw new Error("Wrong protocol");
    }

    const actualPool = await withRpcRetry(() =>
        publicClient.readContract({
            address: UNIFIED_CONFIG.aerodrome.factory,
            abi: AERO_FACTORY_ABI,
            functionName: "getPool",
            args: [
                edge.tokenIn,
                edge.tokenOut,
                edge.stable!
            ],
            blockNumber
        })
    );

    if (
        getAddress(actualPool) !== getAddress(edge.pool)
    ) {
        throw new Error("Aerodrome pool identity mismatch");
    }

    const params = {
        address: edge.pool,
        abi: AERO_POOL_ABI,
        blockNumber
    } as const;

    const [token0, token1, reserves] =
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
                functionName: "getReserves"
            })
        ]));

    const tokens = [
        getAddress(token0),
        getAddress(token1)
    ];

    if (
        !tokens.includes(getAddress(edge.tokenIn)) ||
        !tokens.includes(getAddress(edge.tokenOut))
    ) {
        throw new Error("Aerodrome token mismatch");
    }

    if (reserves[0] <= 0n || reserves[1] <= 0n) {
        return null;
    }

    const referenceInput = amountIn / 100n;

    if (referenceInput <= 0n) {
        return null;
    }

    async function quote(input: bigint) {

        return withRpcRetry(() =>
            publicClient.readContract({
                address: edge.pool,
                abi: AERO_QUOTE_ABI,
                functionName: "getAmountOut",
                args: [input, edge.tokenIn],
                blockNumber
            })
        );
    }

    const amountOut = await quote(amountIn);

    if (amountOut === 0n) {
        return null;
    }

    const referenceOutput =
        await quote(referenceInput);

    if (amountOut === 0n || referenceOutput === 0n) {
        return null;
    }

    validatePoolOutput(amountOut);

    const quality = assessAerodromeQuality(
        amountIn,
        amountOut,
        referenceInput,
        referenceOutput
    );

    return {
        amountIn,
        amountOut,
        blockNumber,
        blockHash,
        qualityPassed: quality.qualityPassed,
        reasons: quality.reasons,
        deviationBps: quality.deviationBps,
        fullInputConsumptionVerified: false,
        verifiedProfit: false
    };
}

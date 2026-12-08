import {
    getAddress,
    zeroAddress,
    type Address
} from "viem";

import { publicClient }
    from "../../blockchain/client";

import { withRpcRetry }
    from "../slipstream/rpc-retry";

import { UNIFIED_CONFIG } from "./config";

import {
    UNI_FACTORY_ABI,
    UNI_POOL_ABI
} from "./abi";

import {
    matchesTokenPair,
    type HistoricalPool
} from "./types";

export async function discoverUniswapPool(

    tokenA: Address,

    tokenB: Address,

    feeTier: number,

    blockNumber: bigint,

    blockHash: string

): Promise<HistoricalPool | null> {

    if (
        !UNIFIED_CONFIG.uniswap.feeTiers.includes(feeTier) ||
        blockNumber <= 0n ||
        getAddress(tokenA) === getAddress(tokenB)
    ) {
        throw new Error("Invalid Uniswap discovery request");
    }

    const factory = UNIFIED_CONFIG.uniswap.factory;

    const address = getAddress(

        await withRpcRetry(() =>

            publicClient.readContract({

                address: factory,

                abi: UNI_FACTORY_ABI,

                functionName: "getPool",

                args: [tokenA, tokenB, feeTier],

                blockNumber

            })
        )
    );

    if (address === zeroAddress) {
        return null;
    }

    const code = await withRpcRetry(() =>
        publicClient.getBytecode({
            address,
            blockNumber
        })
    );

    if (!code || code === "0x") {
        throw new Error("Uniswap pool has no code");
    }

    const params = {

        address,

        abi: UNI_POOL_ABI,

        blockNumber

    } as const;

    const [
        token0,
        token1,
        actualFactory,
        actualFee,
        liquidity,
        slot0
    ] = await withRpcRetry(() => Promise.all([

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
            functionName: "factory"
        }),

        publicClient.readContract({
            ...params,
            functionName: "fee"
        }),

        publicClient.readContract({
            ...params,
            functionName: "liquidity"
        }),

        publicClient.readContract({
            ...params,
            functionName: "slot0"
        })

    ]));

    if (

        getAddress(actualFactory) !== factory ||

        actualFee !== feeTier ||

        !matchesTokenPair(
            token0, token1, tokenA, tokenB
        )

    ) {
        throw new Error("Uniswap pool identity mismatch");
    }

    const sqrtPriceX96 = slot0[0];

    const unlocked = slot0[6];

    return {

        protocol: "Uniswap V3",

        address,

        factory,

        token0: getAddress(token0),

        token1: getAddress(token1),

        feeTier,

        liquidity,

        sqrtPriceX96,

        blockNumber,

        blockHash,

        active:
            liquidity > 0n &&
            sqrtPriceX96 > 0n &&
            unlocked,

        verified: true

    };
}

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
    AERO_FACTORY_ABI,
    AERO_POOL_ABI
} from "./abi";

import {
    matchesTokenPair,
    type HistoricalPool
} from "./types";

export async function discoverAerodromePool(

    tokenA: Address,

    tokenB: Address,

    stable: boolean,

    blockNumber: bigint,

    blockHash: string

): Promise<HistoricalPool | null> {

    if (

        typeof stable !== "boolean" ||

        blockNumber <= 0n ||

        getAddress(tokenA) === getAddress(tokenB)

    ) {
        throw new Error("Invalid Aerodrome request");
    }

    const factory = UNIFIED_CONFIG.aerodrome.factory;

    const address = getAddress(

        await withRpcRetry(() =>

            publicClient.readContract({

                address: factory,

                abi: AERO_FACTORY_ABI,

                functionName: "getPool",

                args: [tokenA, tokenB, stable],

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
        throw new Error("Aerodrome pool has no code");
    }

    const params = {

        address,

        abi: AERO_POOL_ABI,

        blockNumber

    } as const;

    const [
        token0,
        token1,
        actualFactory,
        actualStable,
        reserves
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
            functionName: "stable"
        }),

        publicClient.readContract({
            ...params,
            functionName: "getReserves"
        })

    ]));

    if (

        getAddress(actualFactory) !== factory ||

        actualStable !== stable ||

        !matchesTokenPair(
            token0, token1, tokenA, tokenB
        )

    ) {
        throw new Error("Aerodrome pool identity mismatch");
    }

    const [reserve0, reserve1] = reserves;

    return {

        protocol: "Aerodrome",

        address,

        factory,

        token0: getAddress(token0),

        token1: getAddress(token1),

        stable,

        reserve0,

        reserve1,

        blockNumber,

        blockHash,

        active:
            reserve0 > 0n &&
            reserve1 > 0n,

        verified: true

    };
}

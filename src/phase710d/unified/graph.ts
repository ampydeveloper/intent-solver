import {
    getAddress,
    type Address
} from "viem";

import { TOKENS } from "../../tokens";

import { buildSlipstreamGraph }
    from "../routing/slipstream-graph";

import { UNIFIED_CONFIG } from "./config";

import type { HistoricalPool } from "./types";

type SlipstreamSnapshot =
    Parameters<typeof buildSlipstreamGraph>[0];

type SerializedPool =
    Omit<HistoricalPool, "blockNumber"> & {
        blockNumber: string;
    };

export interface UnifiedSnapshot {

    summary: {

        blockNumber: string;

        blockHash: string;

        errors: number;

        simulationOnly: boolean;

    };

    pools: SerializedPool[];

}

export function buildUnifiedGraph(

    slipstream: SlipstreamSnapshot,

    additional: UnifiedSnapshot

) {

    const graph = buildSlipstreamGraph(slipstream);

    if (

        additional.summary.errors !== 0 ||

        additional.summary.simulationOnly !== true ||

        BigInt(additional.summary.blockNumber) !==
            graph.blockNumber ||

        additional.summary.blockHash.toLowerCase() !==
            graph.blockHash.toLowerCase() ||

        !Array.isArray(additional.pools) ||

        additional.pools.length > 100

    ) {
        throw new Error("Invalid unified snapshot");
    }

    const allowed = new Set<Address>([

        getAddress(TOKENS.USDC.address),

        getAddress(TOKENS.WETH.address),

        getAddress(TOKENS.AERO.address)

    ]);

    for (const pool of additional.pools) {

        if (pool.verified !== true) {
            throw new Error("Unverified pool");
        }

        if (

            BigInt(pool.blockNumber) !==
                graph.blockNumber ||

            pool.blockHash.toLowerCase() !==
                graph.blockHash.toLowerCase()

        ) {
            throw new Error("Pool snapshot mismatch");
        }

        if (pool.active !== true) {
            continue;
        }

        const token0 = getAddress(pool.token0);

        const token1 = getAddress(pool.token1);

        const address = getAddress(pool.address);

        const factory = getAddress(pool.factory);

        if (

            !allowed.has(token0) ||

            !allowed.has(token1) ||

            token0 === token1

        ) {
            throw new Error("Invalid token pair");
        }

        if (pool.protocol === "Uniswap V3") {

            if (

                factory !==
                    UNIFIED_CONFIG.uniswap.factory ||

                pool.feeTier === undefined ||

                !UNIFIED_CONFIG.uniswap.feeTiers.includes(
                    pool.feeTier
                )

            ) {
                throw new Error("Invalid Uniswap pool");
            }

        } else if (pool.protocol === "Aerodrome") {

            if (

                factory !==
                    UNIFIED_CONFIG.aerodrome.factory ||

                typeof pool.stable !== "boolean"

            ) {
                throw new Error("Invalid Aerodrome pool");
            }

        } else {

            throw new Error("Unsupported protocol");

        }

        for (const [tokenIn, tokenOut] of [

            [token0, token1],

            [token1, token0]

        ]) {

            graph.addEdge({

                id: `${address}:${tokenIn}`,

                protocol: pool.protocol,

                pool: address,

                factory,

                tokenIn,

                tokenOut,

                feeTier: pool.feeTier,

                stable: pool.stable,

                blockNumber: graph.blockNumber,

                blockHash: graph.blockHash

            });
        }
    }

    return graph;
}

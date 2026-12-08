import {
    getAddress
} from "viem";

import {
    TOKENS
} from "../../tokens";

import {
    PoolGraph
} from "./graph";

interface SnapshotPool {

    address: string;

    factory: string;

    token0: string;

    token1: string;

    tickSpacing: number;

    blockNumber: string;

    active: boolean;

    unlocked: boolean;

}

interface PoolSnapshot {

    summary: {

        blockNumber: string;

        blockHash: string;

        errors: number;

        discoveryErrors: number;

    };

    pools: SnapshotPool[];

}

export function buildSlipstreamGraph(
    snapshot: PoolSnapshot
): PoolGraph {

    if (
        snapshot.summary.errors !== 0 ||
        snapshot.summary.discoveryErrors !== 0 ||
        !Array.isArray(snapshot.pools) ||
        snapshot.pools.length === 0 ||
        snapshot.pools.length > 500
    ) {
        throw new Error("Invalid pool snapshot");
    }

    const blockNumber = BigInt(
        snapshot.summary.blockNumber
    );

    const blockHash = snapshot.summary.blockHash;

    const graph = new PoolGraph(

        blockNumber,

        blockHash

    );

    const allowedTokens = new Set([

        getAddress(TOKENS.USDC.address),

        getAddress(TOKENS.WETH.address),

        getAddress(TOKENS.AERO.address)

    ]);

    for (const pool of snapshot.pools) {

        if (
            pool.active !== true ||
            pool.unlocked !== true
        ) {
            continue;
        }

        if (
            BigInt(pool.blockNumber) !== blockNumber
        ) {
            throw new Error("Pool block mismatch");
        }

        const address = getAddress(pool.address);

        const factory = getAddress(pool.factory);

        const token0 = getAddress(pool.token0);

        const token1 = getAddress(pool.token1);

        if (
            !allowedTokens.has(token0) ||
            !allowedTokens.has(token1)
        ) {
            throw new Error("Unsupported token");
        }

        if (
            !Number.isInteger(pool.tickSpacing) ||
            pool.tickSpacing <= 0 ||
            pool.tickSpacing > 16383
        ) {
            throw new Error("Invalid tick spacing");
        }

        for (const [tokenIn, tokenOut] of [

            [token0, token1],

            [token1, token0]

        ]) {

            graph.addEdge({

                id: `${address}:${tokenIn}`,

                protocol: "Aerodrome Slipstream",

                pool: address,

                factory,

                tokenIn,

                tokenOut,

                tickSpacing: pool.tickSpacing,

                blockNumber,

                blockHash

            });
        }
    }

    return graph;
}

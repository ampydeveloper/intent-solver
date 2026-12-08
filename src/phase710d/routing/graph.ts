import {
    getAddress,
    zeroAddress,
    type Address
} from "viem";

import type {
    PoolEdge,
    CircularRoute
} from "./types";

export class PoolGraph {

    private readonly adjacency =
        new Map<Address, PoolEdge[]>();

    private readonly ids = new Set<string>();

    constructor(

        readonly blockNumber: bigint,

        readonly blockHash: string

    ) {

        if (blockNumber <= 0n) {
            throw new Error("Invalid block");
        }

        if (!/^0x[a-fA-F0-9]{64}$/.test(blockHash)) {
            throw new Error("Invalid block hash");
        }
    }

    addEdge(raw: PoolEdge): void {

        const edge: PoolEdge = {

            ...raw,

            tokenIn: getAddress(raw.tokenIn),

            tokenOut: getAddress(raw.tokenOut),

            pool: getAddress(raw.pool),

            factory: getAddress(raw.factory)

        };

        if (
            edge.tokenIn === edge.tokenOut ||
            edge.tokenIn === zeroAddress ||
            edge.tokenOut === zeroAddress ||
            edge.pool === zeroAddress ||
            edge.factory === zeroAddress
        ) {
            throw new Error("Invalid pool edge");
        }

        if (
            edge.blockNumber !== this.blockNumber ||
            edge.blockHash.toLowerCase() !==
                this.blockHash.toLowerCase()
        ) {
            throw new Error("Edge snapshot mismatch");
        }

        const identity = [

            edge.pool,

            edge.tokenIn,

            edge.tokenOut

        ].join(":").toLowerCase();

        if (this.ids.has(identity)) {
            throw new Error("Duplicate pool edge");
        }

        this.ids.add(identity);

        const edges =
            this.adjacency.get(edge.tokenIn) ?? [];

        edges.push(edge);

        this.adjacency.set(edge.tokenIn, edges);
    }

    outgoing(token: Address): PoolEdge[] {

        return [
            ...(this.adjacency.get(
                getAddress(token)
            ) ?? [])
        ];
    }

    get edgeCount(): number {
        return this.ids.size;
    }

    enumerateCycles(

        baseToken: Address,

        maximumHops = 3,

        maximumRoutes = 5000

    ): CircularRoute[] {

        baseToken = getAddress(baseToken);

        if (
            !Number.isInteger(maximumHops) ||
            maximumHops < 2 ||
            maximumHops > 3
        ) {
            throw new Error("Invalid maximum hops");
        }

        if (
            !Number.isSafeInteger(maximumRoutes) ||
            maximumRoutes < 1 ||
            maximumRoutes > 50000
        ) {
            throw new Error("Invalid route limit");
        }

        const routes: CircularRoute[] = [];

        const walk = (

            current: Address,

            path: PoolEdge[],

            usedPools: Set<Address>,

            visitedTokens: Set<Address>

        ): void => {

            if (path.length >= maximumHops) {
                return;
            }

            for (const edge of this.outgoing(current)) {

                if (usedPools.has(edge.pool)) {
                    continue;
                }

                const next = [...path, edge];

                if (edge.tokenOut === baseToken) {

                    if (next.length >= 2) {

                        if (routes.length >= maximumRoutes) {
                            throw new Error("Route limit exceeded");
                        }

                        routes.push({

                            id: next.map(item =>
                                item.pool + ":" +
                                item.tokenIn
                            ).join(">"),

                            baseToken,

                            edges: next,

                            blockNumber: this.blockNumber,

                            blockHash: this.blockHash

                        });
                    }

                    continue;
                }

                if (
                    visitedTokens.has(edge.tokenOut) ||
                    next.length >= maximumHops
                ) {
                    continue;
                }

                walk(

                    edge.tokenOut,

                    next,

                    new Set([
                        ...usedPools,
                        edge.pool
                    ]),

                    new Set([
                        ...visitedTokens,
                        edge.tokenOut
                    ])

                );
            }
        };

        walk(

            baseToken,

            [],

            new Set(),

            new Set([baseToken])

        );

        return routes;
    }
}

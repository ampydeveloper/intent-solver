import type {

    PoolEdge,

    RouteQuote,

    HistoricalQuoteProvider

} from "./types";

export class HistoricalQuoteCache {

    private readonly cache =
        new Map<string, RouteQuote>();

    private hits = 0;

    private misses = 0;

    private requests = 0;

    constructor(

        private readonly provider:
            HistoricalQuoteProvider,

        private readonly maximumEntries = 20000

    ) {

        if (
            !Number.isSafeInteger(maximumEntries) ||
            maximumEntries <= 0
        ) {
            throw new Error("Invalid cache limit");
        }
    }

    private key(

        edge: PoolEdge,

        amountIn: bigint

    ): string {

        return [

            edge.protocol,

            edge.factory.toLowerCase(),

            edge.pool.toLowerCase(),

            edge.tokenIn.toLowerCase(),

            edge.tokenOut.toLowerCase(),

            edge.tickSpacing ?? "",

            edge.feeTier ?? "",

            edge.stable ?? "",

            edge.blockNumber.toString(),

            edge.blockHash.toLowerCase(),

            amountIn.toString()

        ].join(":");
    }

    async quote(

        edge: PoolEdge,

        amountIn: bigint

    ): Promise<RouteQuote | null> {

        this.requests++;

        const key = this.key(edge, amountIn);

        const cached = this.cache.get(key);

        if (cached) {

            this.hits++;

            return { ...cached };

        }

        this.misses++;

        const result =
            await this.provider(edge, amountIn);

        // Do not cache missing quotes or RPC errors.

        if (!result) {
            return null;
        }

        if (
            result.amountIn !== amountIn ||
            result.amountOut <= 0n ||
            result.blockNumber !== edge.blockNumber ||
            result.blockHash.toLowerCase() !==
                edge.blockHash.toLowerCase()
        ) {
            throw new Error("Invalid cached quote");
        }

        if (this.cache.size < this.maximumEntries) {

            this.cache.set(key, { ...result });

        }

        return { ...result };
    }

    stats() {

        return {

            requests: this.requests,

            hits: this.hits,

            misses: this.misses,

            entries: this.cache.size,

            hitRate: this.requests === 0

                ? 0

                : this.hits / this.requests

        };
    }
}

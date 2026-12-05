
import { getUniswapQuote } from "../dex/uniswap";
import { getAerodromeQuote } from "../dex/aerodrome";

import { CONFIG, quoteLimit } from "./config";

import type {
    Route,
    RouteHop,
    QuotedHop,
    RouteQuote
} from "./types";

export class QuoteEngine {

    private cache = new Map<
        string,
        Promise<QuotedHop | null>
    >();

    constructor(
        private blockNumber: bigint
    ) {}

    private async quoteHop(
        hop: RouteHop,
        amountIn: bigint
    ): Promise<QuotedHop | null> {

        if (amountIn <= 0n) {
            return null;
        }

        const key = [
            this.blockNumber.toString(),
            hop.dex,
            hop.tokenIn.address.toLowerCase(),
            hop.tokenOut.address.toLowerCase(),
            amountIn.toString()
        ].join(":");

        const cached = this.cache.get(key);

        if (cached) {
            return cached;
        }

        const request = quoteLimit(
            async (): Promise<QuotedHop | null> => {

                try {

                    if (hop.dex === "Uniswap V3") {

                        const result =
                            await getUniswapQuote(
                                hop.tokenIn,
                                hop.tokenOut,
                                amountIn,
                                this.blockNumber
                            );

                        if (
                            !result ||
                            result.amountOut <= 0n
                        ) {
                            console.warn(
                                `[Uniswap] No valid quote: ` +
                                `${hop.tokenIn.symbol} -> ` +
                                `${hop.tokenOut.symbol}`
                            );

                            return null;
                        }

                        return {
                            ...hop,
                            amountIn,
                            amountOut: result.amountOut,
                            feeTier: result.feeTier
                        };
                    }

                    if (hop.dex === "Aerodrome") {

                        const result =
                            await getAerodromeQuote(
                                hop.tokenIn,
                                hop.tokenOut,
                                amountIn,
                                this.blockNumber
                            );

                        if (
                            !result ||
                            result.amountOut <= 0n
                        ) {
                            console.warn(
                                `[Aerodrome] No valid quote: ` +
                                `${hop.tokenIn.symbol} -> ` +
                                `${hop.tokenOut.symbol}`
                            );

                            return null;
                        }

                        return {
                            ...hop,
                            amountIn,
                            amountOut: result.amountOut,
                            stable: result.stable
                        };
                    }

                    console.warn(
                        `[QuoteEngine] Unsupported DEX: ${hop.dex}`
                    );

                    return null;

                } catch (error) {

                    console.error(
                        `[QuoteEngine] ${hop.dex} failed`,
                        {
                            tokenIn: hop.tokenIn.symbol,
                            tokenOut: hop.tokenOut.symbol,
                            amountIn: amountIn.toString(),
                            block: this.blockNumber.toString(),
                            errorName:
                                error instanceof Error
                                    ? error.name
                                    : "UnknownError",
                            message:
                                error instanceof Error
                                    ? error.message.split("\n")[0]
                                    : "Quote request failed"
                        }
                    );

                    return null;
                }
            }
        );

        this.cache.set(key, request);

        try {

            const result = await request;

            if (!result) {
                this.cache.delete(key);
            }

            return result;

        } catch (error) {

            this.cache.delete(key);

            throw error;
        }
    }

    async quoteRoute(
        route: Route,
        amountIn: bigint
    ): Promise<RouteQuote | null> {

        if (
            amountIn <= 0n ||
            route.hops.length === 0
        ) {
            return null;
        }

        let currentAmount = amountIn;

        const quotedHops: QuotedHop[] = [];

        for (const hop of route.hops) {

            const quote = await this.quoteHop(
                hop,
                currentAmount
            );

            if (
                !quote ||
                quote.amountOut <= 0n
            ) {
                return null;
            }

            quotedHops.push(quote);

            currentAmount = quote.amountOut;
        }

        return {
            route,
            hops: quotedHops,
            amountIn,
            amountOut: currentAmount,
            blockNumber: this.blockNumber,

            gasUnits:
                CONFIG.gasPerSwap *
                BigInt(quotedHops.length),

            quotedAt: Date.now()
        };
    }

    async quoteRoutes(
        routes: Route[],
        amountIn: bigint
    ): Promise<RouteQuote[]> {

        const results = await Promise.allSettled(
            routes.map(route =>
                this.quoteRoute(
                    route,
                    amountIn
                )
            )
        );

        const validQuotes: RouteQuote[] = [];

        for (const result of results) {

            if (result.status === "rejected") {

                console.warn(
                    "[QuoteEngine] Route request rejected"
                );

                continue;
            }

            if (result.value !== null) {
                validQuotes.push(result.value);
            }
        }

        return validQuotes;
    }
}

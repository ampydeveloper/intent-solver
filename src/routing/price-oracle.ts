
import { parseUnits } from "viem";

import { TOKENS } from "../tokens";
import type { Token } from "../tokens";

import { QuoteEngine } from "./quote-engine";

import type { Route } from "./types";

import { ceilDiv } from "./gas";

export const USD_SCALE = 1000000n;

export class PriceOracle {

    private cache =
        new Map<string, Promise<bigint>>();

    constructor(
        private engine: QuoteEngine
    ) {}

    async getUsdPrice(
        token: Token
    ): Promise<bigint> {

        const key =
            token.address.toLowerCase();

        if (
            key ===
            TOKENS.USDC.address.toLowerCase()
        ) {
            return USD_SCALE;
        }

        const cached = this.cache.get(key);

        if (cached) {
            return cached;
        }

        const request = this.fetchPrice(token);

        this.cache.set(key, request);

        try {

            return await request;

        } catch (error) {

            this.cache.delete(key);

            throw error;
        }
    }

    private async fetchPrice(
        token: Token
    ): Promise<bigint> {

        // Try a smaller reference amount if
        // a full-token quote is unavailable.

        const referenceAmounts = [
            "1",
            "0.1",
            "0.01"
        ];

        const routes: Route[] = [
            {
                id: "price-uniswap",
                hops: [{
                    dex: "Uniswap V3",
                    tokenIn: token,
                    tokenOut: TOKENS.USDC
                }]
            },
            {
                id: "price-aerodrome",
                hops: [{
                    dex: "Aerodrome",
                    tokenIn: token,
                    tokenOut: TOKENS.USDC
                }]
            }
        ];

        // Alternative route through WETH
        // for tokens other than WETH.

        if (
            token.address.toLowerCase() !==
            TOKENS.WETH.address.toLowerCase()
        ) {

            routes.push({
                id: "price-uniswap-via-weth",
                hops: [
                    {
                        dex: "Uniswap V3",
                        tokenIn: token,
                        tokenOut: TOKENS.WETH
                    },
                    {
                        dex: "Uniswap V3",
                        tokenIn: TOKENS.WETH,
                        tokenOut: TOKENS.USDC
                    }
                ]
            });

            routes.push({
                id: "price-aerodrome-via-weth",
                hops: [
                    {
                        dex: "Aerodrome",
                        tokenIn: token,
                        tokenOut: TOKENS.WETH
                    },
                    {
                        dex: "Aerodrome",
                        tokenIn: TOKENS.WETH,
                        tokenOut: TOKENS.USDC
                    }
                ]
            });
        }

        for (const reference of referenceAmounts) {

            const amount = parseUnits(
                reference,
                token.decimals
            );

            if (amount <= 0n) {
                continue;
            }

            console.log(
                `[PriceOracle] Fetching ${reference} ` +
                `${token.symbol} -> USDC`
            );

            const quotes =
                await this.engine.quoteRoutes(
                    routes,
                    amount
                );

            const validQuotes = quotes.filter(
                quote => quote.amountOut > 0n
            );

            if (validQuotes.length === 0) {

                console.warn(
                    `[PriceOracle] No quote for ` +
                    `${reference} ${token.symbol}`
                );

                continue;
            }

            const tokenUnit =
                10n ** BigInt(token.decimals);

            const prices = validQuotes.map(
                quote =>
                    quote.amountOut *
                    tokenUnit /
                    amount
            );

            let high = prices[0];
            let low = prices[0];

            for (const price of prices) {

                if (price > high) high = price;
                if (price < low) low = price;
            }

            // Reject disagreement above 3%.

            if (
                low <= 0n ||
                (high - low) * 10000n >
                    low * 300n
            ) {
                throw new Error(
                    `Price disagreement: ${token.symbol}`
                );
            }

            const total = prices.reduce(
                (sum, price) => sum + price,
                0n
            );

            const price =
                total / BigInt(prices.length);

            if (price <= 0n) {
                continue;
            }

            if (prices.length === 1) {

                console.warn(
                    `[PriceOracle] Only one quote ` +
                    `available for ${token.symbol}`
                );
            }

            console.log(
                `[PriceOracle] ${token.symbol} ` +
                `reference: ${price.toString()} ` +
                `(6 decimals)`
            );

            return price;
        }

        throw new Error(
            `No USD reference for ${token.symbol}. ` +
            `All configured DEX reference quotes failed.`
        );
    }

    async tokenToUsd(
        amount: bigint,
        token: Token
    ): Promise<bigint> {

        const price =
            await this.getUsdPrice(token);

        return (
            amount * price
        ) / (
            10n ** BigInt(token.decimals)
        );
    }

    async usdToToken(
        amountUsd: bigint,
        token: Token
    ): Promise<bigint> {

        const price =
            await this.getUsdPrice(token);

        return ceilDiv(
            amountUsd *
            (
                10n ** BigInt(token.decimals)
            ),
            price
        );
    }
}

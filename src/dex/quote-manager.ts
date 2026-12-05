
import { parseUnits, formatUnits } from "viem";
import { publicClient } from "../blockchain/client";
import { getUniswapQuote } from "./uniswap";
import { getAerodromeQuote } from "./aerodrome";
import type { TradingPair } from "../pairs";

export async function compareQuotes(
    pair: TradingPair
) {

    const amountIn = parseUnits(
        pair.amount,
        pair.tokenIn.decimals
    );

    const blockNumber =
        await publicClient.getBlockNumber();

    const startedAt = Date.now();

    const results = await Promise.allSettled([
        getUniswapQuote(
            pair.tokenIn,
            pair.tokenOut,
            amountIn,
            blockNumber
        ),
        getAerodromeQuote(
            pair.tokenIn,
            pair.tokenOut,
            amountIn,
            blockNumber
        )
    ]);

    const quotes = results.flatMap(result =>
        result.status === "fulfilled" &&
        result.value !== null
            ? [result.value]
            : []
    );

    // Reject old snapshots.
    if (Date.now() - startedAt > 15000) {
        console.log("Stale quotes. Skipping.");
        return null;
    }

    if (quotes.length === 0) {
        return null;
    }

    quotes.sort((a, b) =>
        a.amountOut > b.amountOut ? -1 :
        a.amountOut < b.amountOut ? 1 : 0
    );

    const best = quotes[0];

    const worst =
        quotes.length > 1
            ? quotes[quotes.length - 1]
            : null;

    const difference = worst
        ? best.amountOut - worst.amountOut
        : null;

    const spreadBps =
        worst && worst.amountOut > 0n
            ? (difference! * 10000n) /
                worst.amountOut
            : null;

    return {
        pair:
            pair.tokenIn.symbol + "/" +
            pair.tokenOut.symbol,

        input: pair.amount,
        outputToken: pair.tokenOut.symbol,
        blockNumber,
        bestDex: best.dex,
        validQuotes: quotes.length,

        bestOutput: formatUnits(
            best.amountOut,
            pair.tokenOut.decimals
        ),

        difference: difference !== null
            ? formatUnits(
                difference,
                pair.tokenOut.decimals
            )
            : null,

        spreadPercent: spreadBps !== null
            ? Number(spreadBps) / 100
            : null,

        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString()
    };
}


import "dotenv/config";
import { formatUnits } from "viem";

import { TOKENS } from "../tokens";

import { getUniswapQuote }
    from "../dex/uniswap";

import { getAerodromeQuote }
    from "../dex/aerodrome";

import type {
    NormalizedOrder,
    OrderEvaluation
} from "./types";

const RISK_BUFFER_BPS = BigInt(
    process.env.RISK_BUFFER_BPS || "10"
);

if (
    RISK_BUFFER_BPS < 0n ||
    RISK_BUFFER_BPS > 10000n
) {
    throw new Error("Invalid risk buffer");
}

function findToken(address: string) {

    return Object.values(TOKENS).find(
        token =>
            token.address.toLowerCase() ===
            address.toLowerCase()
    );
}

export async function evaluateOrder(
    order: NormalizedOrder
): Promise<OrderEvaluation | null> {

    const tokenIn = findToken(order.tokenIn);
    const tokenOut = findToken(order.tokenOut);

    if (!tokenIn || !tokenOut) {
        return null;
    }

    if (
        order.deadline <=
        Math.floor(Date.now() / 1000)
    ) {
        return null;
    }

    const results = await Promise.allSettled([

        getUniswapQuote(
            tokenIn,
            tokenOut,
            order.amountIn,
            order.blockNumber
        ),

        getAerodromeQuote(
            tokenIn,
            tokenOut,
            order.amountIn,
            order.blockNumber
        )
    ]);

    const quotes = results.flatMap(result =>
        result.status === "fulfilled" &&
        result.value !== null
            ? [result.value]
            : []
    );

    if (quotes.length === 0) {
        return null;
    }

    if (
        Date.now() - order.observedAt > 15000 ||
        order.deadline <=
            Math.floor(Date.now() / 1000)
    ) {
        return null;
    }

    quotes.sort((a, b) =>
        a.amountOut > b.amountOut ? -1 :
        a.amountOut < b.amountOut ? 1 : 0
    );

    const best = quotes[0];

    const grossSpread =
        best.amountOut -
        order.requiredOutput;

    const riskBuffer =
        (
            best.amountOut *
            RISK_BUFFER_BPS +
            9999n
        ) / 10000n;

    const spreadAfterBuffer =
        grossSpread - riskBuffer;

    return {

        orderId: order.id,

        pair:
            tokenIn.symbol + "/" +
            tokenOut.symbol,

        dex: best.dex,

        amountIn: formatUnits(
            order.amountIn,
            tokenIn.decimals
        ),

        requiredOutput: formatUnits(
            order.requiredOutput,
            tokenOut.decimals
        ),

        quotedOutput: formatUnits(
            best.amountOut,
            tokenOut.decimals
        ),

        grossSpread: formatUnits(
            grossSpread,
            tokenOut.decimals
        ),

        riskBuffer: formatUnits(
            riskBuffer,
            tokenOut.decimals
        ),

        spreadAfterBuffer: formatUnits(
            spreadAfterBuffer,
            tokenOut.decimals
        ),

        candidate: spreadAfterBuffer > 0n,

        blockNumber:
            order.blockNumber.toString(),

        evaluatedAt:
            new Date().toISOString()
    };
}

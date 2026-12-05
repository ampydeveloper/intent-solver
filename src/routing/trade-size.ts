
import { parseUnits } from "viem";

import type { Token }
    from "../tokens";

import { routeOptimizer }
    from "./optimizer";

import { publicClient }
    from "../blockchain/client";

import type { OptimizedResult }
    from "./types";

export interface SizeResult {
    amount: string;
    best: OptimizedResult | null;
}

export async function benchmarkTradeSizes(
    tokenIn: Token,
    tokenOut: Token,
    sizes: string[],

    // Hypothetical output per one input token,
    // expressed in output-token base units.
    requiredOutputPerToken: bigint

): Promise<SizeResult[]> {

    if (requiredOutputPerToken <= 0n) {
        throw new Error(
            "Invalid benchmark rate"
        );
    }

    const blockNumber =
        await publicClient.getBlockNumber();

    const results: SizeResult[] = [];

    for (const size of sizes) {

        const amountIn = parseUnits(
            size,
            tokenIn.decimals
        );

        const requiredOutput =
            amountIn *
            requiredOutputPerToken /
            (
                10n **
                BigInt(tokenIn.decimals)
            );

        const optimized =
            await routeOptimizer.optimize(
                tokenIn,
                tokenOut,
                amountIn,
                requiredOutput,
                blockNumber
            );

        results.push({
            amount: size,
            best: optimized[0] ?? null
        });
    }

    return results;
}

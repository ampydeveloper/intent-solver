import { getAddress } from "viem";

import { loadQuoterDeployments }
    from "../slipstream/quoter-config";

import { verifyQuoter }
    from "../slipstream/quoter-verifier";

import { getSlipstreamQuote }
    from "../slipstream/quoter";

import { assessQuoteQuality }
    from "../slipstream/quote-quality";

import type {
    HistoricalQuoteProvider
} from "./types";

interface PoolState {

    address: string;

    factory: string;

    token0: string;

    token1: string;

    tickSpacing: number;

    sqrtPriceX96: string;

    fee: number;

    blockNumber: string;

    active: boolean;

    unlocked: boolean;

}

export async function createSlipstreamProvider(

    pools: PoolState[],

    blockNumber: bigint,

    blockHash: string

): Promise<HistoricalQuoteProvider> {

    const deployments = loadQuoterDeployments();

    if (deployments.length !== 3) {
        throw new Error("Three Quoters required");
    }

    for (const deployment of deployments) {

        await verifyQuoter(
            deployment,
            blockNumber
        );
    }

    const states = new Map<string, PoolState>();

    for (const pool of pools) {

        const address = getAddress(pool.address);

        if (states.has(address)) {
            throw new Error("Duplicate pool state");
        }

        states.set(address, pool);
    }

    return async (edge, amountIn) => {

        if (
            edge.protocol !== "Aerodrome Slipstream" ||
            edge.blockNumber !== blockNumber ||
            edge.blockHash.toLowerCase() !==
                blockHash.toLowerCase() ||
            amountIn <= 0n
        ) {
            throw new Error("Invalid quote request");
        }

        const pool = states.get(
            getAddress(edge.pool)
        );

        if (!pool) {
            throw new Error("Missing pool state");
        }

        if (
            !pool.active ||
            !pool.unlocked ||
            BigInt(pool.blockNumber) !== blockNumber ||
            getAddress(pool.factory) !==
                getAddress(edge.factory) ||
            pool.tickSpacing !== edge.tickSpacing
        ) {
            throw new Error("Pool state mismatch");
        }

        const token0 = getAddress(pool.token0);

        const token1 = getAddress(pool.token1);

        const tokenIn = getAddress(edge.tokenIn);

        const tokenOut = getAddress(edge.tokenOut);

        const zeroForOne =
            tokenIn === token0 &&
            tokenOut === token1;

        const oneForZero =
            tokenIn === token1 &&
            tokenOut === token0;

        if (!zeroForOne && !oneForZero) {
            throw new Error("Pool token mismatch");
        }

        const deployment = deployments.find(
            item =>
                getAddress(item.factory) ===
                getAddress(edge.factory)
        );

        if (!deployment) {
            throw new Error("Missing Quoter");
        }

        const quote = await getSlipstreamQuote(

            deployment,

            getAddress(pool.address),

            {

                tokenIn,

                tokenOut,

                amountIn,

                tickSpacing: pool.tickSpacing,

                blockNumber

            }

        );

        if (quote.amountIn !== amountIn) {
            throw new Error("Unexpected quote input");
        }

        if (
            quote.blockNumber !== blockNumber ||
            quote.blockHash.toLowerCase() !==
                blockHash.toLowerCase()
        ) {
            throw new Error("Slipstream quote snapshot mismatch");
        }

        const quality = assessQuoteQuality({

            amountIn,

            amountOut: quote.amountOut,

            sqrtPriceX96Before:
                BigInt(pool.sqrtPriceX96),

            sqrtPriceX96After:
                quote.sqrtPriceX96After,

            zeroForOne,

            initializedTicksCrossed:
                quote.initializedTicksCrossed,

            fee: pool.fee

        });

        return {

            amountIn,

            amountOut: quote.amountOut,

            blockNumber,

            blockHash,

            qualityPassed: quality.qualityPassed,
            reasons: quality.reasons,
            deviationBps: quality.deviationBps,
            gasEstimate: quote.gasEstimate,
            fullInputConsumptionVerified: false,
            verifiedProfit: false

        };
    };
}

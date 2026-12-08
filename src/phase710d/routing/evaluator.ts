import { getAddress } from "viem";

import type {
    CircularRoute,
    PoolEdge,
    RouteQuote,
    HistoricalQuoteProvider
} from "./types";

export interface EvaluatedLeg {

    edge: PoolEdge;

    amountIn: bigint;

    amountOut: bigint;

}

export function validateCircularRoute(
    route: CircularRoute
): void {

    if (
        route.edges.length < 2 ||
        route.edges.length > 3 ||
        route.blockNumber <= 0n ||
        !/^0x[a-fA-F0-9]{64}$/.test(route.blockHash)
    ) {
        throw new Error("Invalid circular route");
    }

    const base = getAddress(route.baseToken);

    let current = base;

    const pools = new Set<string>();

    const visited = new Set<string>([base]);

    for (let i = 0; i < route.edges.length; i++) {

        const edge = route.edges[i];

        const tokenIn = getAddress(edge.tokenIn);

        const tokenOut = getAddress(edge.tokenOut);

        const pool = getAddress(edge.pool);

        if (
            edge.blockNumber !== route.blockNumber ||
            edge.blockHash.toLowerCase() !==
                route.blockHash.toLowerCase()
        ) {
            throw new Error("Snapshot mismatch");
        }

        if (
            tokenIn !== current ||
            tokenIn === tokenOut
        ) {
            throw new Error("Broken route continuity");
        }

        if (pools.has(pool)) {
            throw new Error("Repeated pool");
        }

        pools.add(pool);

        const last = i === route.edges.length - 1;

        if (last) {

            if (tokenOut !== base) {
                throw new Error("Route is not circular");
            }

        } else {

            if (visited.has(tokenOut)) {
                throw new Error("Repeated token");
            }

            visited.add(tokenOut);

        }

        current = tokenOut;
    }
}

export async function evaluateCircularRoute(

    route: CircularRoute,

    amountIn: bigint,

    provider: HistoricalQuoteProvider

) {

    validateCircularRoute(route);

    if (amountIn <= 0n) {
        throw new Error("Invalid input");
    }

    let currentAmount = amountIn;

    const legs: EvaluatedLeg[] = [];

    for (const edge of route.edges) {

        const quote: RouteQuote | null =
            await provider(edge, currentAmount);

        if (!quote) {

            return {

                status: "no_quote" as const,

                routeId: route.id,

                amountIn,

                amountOut: null,

                gross: null,

                failedEdge: edge.id,

                failedProtocol: edge.protocol,

                failedPool: edge.pool,

                failedAmountIn: currentAmount,

                legs

            };
        }

        if (
            quote.blockNumber !== route.blockNumber ||
            quote.blockHash.toLowerCase() !==
                route.blockHash.toLowerCase()
        ) {
            throw new Error("Quote snapshot mismatch");
        }

        if (quote.amountIn !== currentAmount) {
            throw new Error("Quote input mismatch");
        }

        if (quote.amountOut <= 0n) {
            throw new Error("Invalid quote output");
        }

        if (!quote.qualityPassed) {

            return {

                status: "quality_rejected" as const,

                routeId: route.id,

                amountIn,

                amountOut: null,

                gross: null,

                failedEdge: edge.id,

                failedProtocol: edge.protocol,

                reasons: quote.reasons ?? [
                    "UNSPECIFIED_QUALITY_REJECTION"
                ],

                deviationBps: quote.deviationBps ?? null,

                legs

            };
        }

        legs.push({

            edge,

            amountIn: currentAmount,

            amountOut: quote.amountOut

        });

        currentAmount = quote.amountOut;
    }

    const gross = currentAmount - amountIn;

    return {

        status: "quoted" as const,

        routeId: route.id,

        amountIn,

        amountOut: currentAmount,

        gross,

        grossBps: gross * 10000n / amountIn,

        positiveGross: gross > 0n,

        legs,

        fullInputConsumptionVerified: false,

        atomicExecutionVerified: false,

        verifiedProfit: false

    };
}

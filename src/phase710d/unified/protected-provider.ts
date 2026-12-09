import type {
    HistoricalQuoteProvider
} from "../routing/types";

import {
    QuoteFailureCache,
    type FailureCacheKey
} from "./failure-cache";

export function protectHistoricalProvider(
    provider: HistoricalQuoteProvider,
    maximumEntries = 10000
) {

    const failureCache =
        new QuoteFailureCache(maximumEntries);

    let deterministicFailures = 0;

    let rejectedRequests = 0;

    let propagatedErrors = 0;

    const reasons = new Map<string, number>();

    function recordReason(reason: string) {

        reasons.set(
            reason,
            (reasons.get(reason) ?? 0) + 1
        );
    }

    const quote: HistoricalQuoteProvider =
        async (edge, amountIn) => {

        // Initially restrict deterministic handling
        // to the observed Aerodrome Classic failures.

        if (edge.protocol !== "Aerodrome") {
            return provider(edge, amountIn);
        }

        const key: FailureCacheKey = {
            protocol: edge.protocol,
            factory: edge.factory,
            pool: edge.pool,
            tokenIn: edge.tokenIn,
            tokenOut: edge.tokenOut,
            feeTier: edge.feeTier,
            tickSpacing: edge.tickSpacing,
            stable: edge.stable,
            amountIn,
            blockNumber: edge.blockNumber,
            blockHash: edge.blockHash
        };

        const cached = failureCache.get(key);

        if (cached) {

            rejectedRequests++;

            recordReason(
                "CACHED_DETERMINISTIC_REVERT"
            );

            return null;
        }

        try {

            return await provider(
                edge,
                amountIn
            );

        } catch (error) {

            const failure =
                failureCache.remember(
                    key,
                    error
                );

            if (
                failure.kind ===
                    "DETERMINISTIC_QUOTE_REVERT"
            ) {

                deterministicFailures++;

                rejectedRequests++;

                recordReason(
                    "DETERMINISTIC_QUOTE_REVERT"
                );

                return null;
            }

            propagatedErrors++;

            throw error;
        }
    };

    function stats() {

        return {
            deterministicFailures,
            rejectedRequests,
            propagatedErrors,
            failureCache: failureCache.stats(),
            reasons: Object.fromEntries(reasons)
        };
    }

    return {
        quote,
        stats
    };
}

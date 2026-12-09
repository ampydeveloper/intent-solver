import { safeError }
    from "../slipstream/rpc-retry";

export type QuoteFailureKind =
    | "TRANSIENT_RPC"
    | "DETERMINISTIC_QUOTE_REVERT"
    | "UNKNOWN_ERROR";

export interface QuoteFailure {
    kind: QuoteFailureKind;
    reason: string;
    retryable: boolean;
    cacheable: boolean;
    infrastructureFailure: boolean;
}

export function classifyQuoteFailure(
    error: unknown
): QuoteFailure {

    const reason = safeError(error);

    const transient =
        /\b(429|502|503|504)\b|too many requests|rate limit|timeout|timed out|ECONNRESET|ETIMEDOUT|socket hang up|temporarily unavailable/i;

    if (transient.test(reason)) {
        return {
            kind: "TRANSIENT_RPC",
            reason,
            retryable: true,
            cacheable: false,
            infrastructureFailure: true
        };
    }

    const quoteFunction =
        /getAmountOut|quoteExactInputSingle/i;

    const deterministic =
        /arithmetic underflow or overflow|arithmetic operation resulted in underflow or overflow|panic:\s*arithmetic|execution reverted:\s*!y(?:\s|$)/i;

    if (
        quoteFunction.test(reason) &&
        deterministic.test(reason)
    ) {
        return {
            kind: "DETERMINISTIC_QUOTE_REVERT",
            reason,
            retryable: false,
            cacheable: true,
            infrastructureFailure: false
        };
    }

    return {
        kind: "UNKNOWN_ERROR",
        reason,
        retryable: false,
        cacheable: false,
        infrastructureFailure: true
    };
}

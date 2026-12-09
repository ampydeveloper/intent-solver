import { describe, expect, it } from "vitest";

import {
    classifyQuoteFailure
} from "./quote-failure";

import {
    QuoteFailureCache,
    buildFailureKey,
    type FailureCacheKey
} from "./failure-cache";

const arithmeticError = new Error(
    'getAmountOut reverted: panic: arithmetic underflow or overflow (0x11)'
);

const yError = new Error(
    'getAmountOut: execution reverted: !y'
);

const key: FailureCacheKey = {
    protocol: "Aerodrome Classic",
    pool: "0x3548029694fbB241D45FB24Ba0cd9c9d4E745f16",
    tokenIn: "0x4200000000000000000000000000000000000006",
    tokenOut: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    amountIn: 69248001036542198n,
    blockNumber: 66961043n,
    blockHash: "0x" + "ab".repeat(32)
};

describe("Quote failure classification", () => {

    it("classifies HTTP 429", () => {
        expect(
            classifyQuoteFailure(
                new Error("HTTP 429 Too Many Requests")
            ).kind
        ).toBe("TRANSIENT_RPC");
    });

    it("classifies network timeout", () => {
        expect(
            classifyQuoteFailure(
                new Error("Request timed out")
            ).retryable
        ).toBe(true);
    });

    it("classifies HTTP 503", () => {
        expect(
            classifyQuoteFailure(
                new Error("HTTP 503")
            ).infrastructureFailure
        ).toBe(true);
    });

    it("classifies arithmetic quote revert", () => {
        expect(
            classifyQuoteFailure(arithmeticError).kind
        ).toBe("DETERMINISTIC_QUOTE_REVERT");
    });

    it("classifies !y quote revert", () => {
        expect(
            classifyQuoteFailure(yError).cacheable
        ).toBe(true);
    });

    it("does not retry deterministic failures", () => {
        expect(
            classifyQuoteFailure(yError).retryable
        ).toBe(false);
    });

    it("does not count known quote reverts as infrastructure failures", () => {
        expect(
            classifyQuoteFailure(arithmeticError)
                .infrastructureFailure
        ).toBe(false);
    });

    it("keeps unknown failures visible", () => {
        expect(
            classifyQuoteFailure(
                new Error("Unexpected invariant failure")
            ).kind
        ).toBe("UNKNOWN_ERROR");
    });

    it("does not ignore unrelated arithmetic errors", () => {
        expect(
            classifyQuoteFailure(
                new Error("arithmetic underflow or overflow")
            ).kind
        ).toBe("UNKNOWN_ERROR");
    });

});

describe("Deterministic quote failure cache", () => {

    it("caches a deterministic revert", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);

        expect(cache.get(key)?.kind)
            .toBe("DETERMINISTIC_QUOTE_REVERT");
    });

    it("does not cache RPC failures", () => {
        const cache = new QuoteFailureCache();

        cache.remember(
            key,
            new Error("HTTP 429")
        );

        expect(cache.get(key)).toBeUndefined();
    });

    it("does not cache unknown failures", () => {
        const cache = new QuoteFailureCache();

        cache.remember(
            key,
            new Error("Invalid factory")
        );

        expect(cache.get(key)).toBeUndefined();
    });

    it("isolates different amounts", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);

        expect(cache.get({
            ...key,
            amountIn: 1000000000000000n
        })).toBeUndefined();
    });

    it("isolates different blocks", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);

        expect(cache.get({
            ...key,
            blockNumber: 66959199n
        })).toBeUndefined();
    });

    it("isolates different block hashes", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);

        expect(cache.get({
            ...key,
            blockHash: "0x" + "cd".repeat(32)
        })).toBeUndefined();
    });

    it("isolates reverse directions", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);

        expect(cache.get({
            ...key,
            tokenIn: key.tokenOut,
            tokenOut: key.tokenIn
        })).toBeUndefined();
    });

    it("counts cache hits", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);
        cache.get(key);
        cache.get(key);

        expect(cache.stats().hits).toBe(2);
    });

    it("limits cache entries", () => {
        const cache = new QuoteFailureCache(1);

        cache.remember(key, arithmeticError);

        cache.remember({
            ...key,
            amountIn: 2n
        }, yError);

        expect(cache.stats().entries).toBe(1);
        expect(cache.get(key)).toBeUndefined();
    });

    it("rejects zero input", () => {
        expect(() => buildFailureKey({
            ...key,
            amountIn: 0n
        })).toThrow();
    });

    it("clears cache state", () => {
        const cache = new QuoteFailureCache();
        cache.remember(key, arithmeticError);
        cache.get(key);
        cache.clear();

        expect(cache.stats()).toEqual({
            entries: 0,
            hits: 0
        });
    });

});

import {
    describe,
    expect,
    it,
    vi
} from "vitest";

import type {
    PoolEdge,
    RouteQuote
} from "../routing/types";

import {
    protectHistoricalProvider
} from "./protected-provider";

import {
    UNIFIED_CONFIG
} from "./config";

const edge: PoolEdge = {
    id: "test-edge",
    protocol: "Aerodrome",
    factory: UNIFIED_CONFIG.aerodrome.factory,
    pool: "0x3548029694fbB241D45FB24Ba0cd9c9d4E745f16",
    tokenIn: "0x4200000000000000000000000000000000000006",
    tokenOut: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    stable: true,
    blockNumber: 66961043n,
    blockHash: "0x" + "ab".repeat(32)
};

const INPUT = 69248001036542198n;

const arithmetic = new Error(
    "getAmountOut: execution reverted: panic: arithmetic underflow or overflow (0x11)"
);

const yError = new Error(
    "getAmountOut: execution reverted: !y"
);

function validQuote(
    amountIn = INPUT
): RouteQuote {
    return {
        amountIn,
        amountOut: 100000000n,
        blockNumber: edge.blockNumber,
        blockHash: edge.blockHash,
        qualityPassed: true,
        verifiedProfit: false
    };
}

describe("Protected historical provider", () => {

    it("preserves successful quotes", async () => {

        const provider = vi.fn(
            async () => validQuote()
        );

        const p =
            protectHistoricalProvider(provider);

        expect(await p.quote(edge, INPUT))
            .toEqual(validQuote());
    });

    it("converts known arithmetic revert to no quote", async () => {

        const provider = vi.fn(async () => {
            throw arithmetic;
        });

        const p =
            protectHistoricalProvider(provider);

        expect(await p.quote(edge, INPUT))
            .toBeNull();

        expect(
            p.stats().deterministicFailures
        ).toBe(1);
    });

    it("converts known !y revert to no quote", async () => {

        const p = protectHistoricalProvider(
            async () => {
                throw yError;
            }
        );

        expect(await p.quote(edge, INPUT))
            .toBeNull();
    });

    it("avoids repeating deterministic failures", async () => {

        const provider = vi.fn(async () => {
            throw arithmetic;
        });

        const p =
            protectHistoricalProvider(provider);

        await p.quote(edge, INPUT);
        await p.quote(edge, INPUT);
        await p.quote(edge, INPUT);

        expect(provider).toHaveBeenCalledTimes(1);

        expect(p.stats().rejectedRequests)
            .toBe(3);

        expect(p.stats().failureCache.hits)
            .toBe(2);
    });

    it("allows a different input amount", async () => {

        const provider = vi.fn(
            async (_edge: PoolEdge, amount: bigint) => {

                if (amount === INPUT) {
                    throw arithmetic;
                }

                return validQuote(amount);
            }
        );

        const p =
            protectHistoricalProvider(provider);

        expect(await p.quote(edge, INPUT))
            .toBeNull();

        expect(await p.quote(edge, 1000n))
            .not.toBeNull();

        expect(provider).toHaveBeenCalledTimes(2);
    });

    it("isolates stable and volatile configurations", async () => {

        const provider = vi.fn(async () => {
            throw arithmetic;
        });

        const p =
            protectHistoricalProvider(provider);

        await p.quote(edge, INPUT);

        await p.quote({
            ...edge,
            stable: false
        }, INPUT);

        expect(provider).toHaveBeenCalledTimes(2);
    });

    it("isolates historical block hashes", async () => {

        const provider = vi.fn(async () => {
            throw arithmetic;
        });

        const p =
            protectHistoricalProvider(provider);

        await p.quote(edge, INPUT);

        await p.quote({
            ...edge,
            blockHash: "0x" + "cd".repeat(32)
        }, INPUT);

        expect(provider).toHaveBeenCalledTimes(2);
    });

    it("propagates HTTP 429 errors", async () => {

        const p = protectHistoricalProvider(
            async () => {
                throw new Error("HTTP 429");
            }
        );

        await expect(
            p.quote(edge, INPUT)
        ).rejects.toThrow("HTTP 429");

        expect(p.stats().failureCache.entries)
            .toBe(0);
    });

    it("does not cache temporary failures", async () => {

        const provider = vi.fn(async () => {
            throw new Error("HTTP 503");
        });

        const p =
            protectHistoricalProvider(provider);

        await expect(
            p.quote(edge, INPUT)
        ).rejects.toThrow();

        await expect(
            p.quote(edge, INPUT)
        ).rejects.toThrow();

        expect(provider).toHaveBeenCalledTimes(2);
    });

    it("propagates unknown validation errors", async () => {

        const p = protectHistoricalProvider(
            async () => {
                throw new Error("Pool identity mismatch");
            }
        );

        await expect(
            p.quote(edge, INPUT)
        ).rejects.toThrow("Pool identity mismatch");
    });

    it("does not cache ordinary missing quotes", async () => {

        const provider = vi.fn(async () => null);

        const p =
            protectHistoricalProvider(provider);

        await p.quote(edge, INPUT);
        await p.quote(edge, INPUT);

        expect(provider).toHaveBeenCalledTimes(2);

        expect(p.stats().failureCache.entries)
            .toBe(0);
    });

    it("does not swallow other protocol errors", async () => {

        const p = protectHistoricalProvider(
            async () => {
                throw arithmetic;
            }
        );

        await expect(
            p.quote({
                ...edge,
                protocol: "Uniswap V3"
            }, INPUT)
        ).rejects.toThrow();
    });

    it("preserves quality rejections", async () => {

        const rejected = {
            ...validQuote(),
            qualityPassed: false,
            reasons: ["EXCESSIVE_PRICE_DEVIATION"]
        };

        const p = protectHistoricalProvider(
            async () => rejected
        );

        expect(await p.quote(edge, INPUT))
            .toEqual(rejected);
    });

});

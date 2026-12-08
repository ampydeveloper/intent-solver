import {
    describe,
    it,
    expect,
    vi
} from "vitest";

import type { Address } from "viem";

import { TOKENS } from "../../tokens";

import {
    evaluateCircularRoute,
    validateCircularRoute
} from "./evaluator";

import { HistoricalQuoteCache }
    from "./quote-cache";

import type {
    CircularRoute,
    PoolEdge,
    HistoricalQuoteProvider
} from "./types";

const BLOCK = 66961043n;

const HASH = "0x" + "a".repeat(64);

const U = TOKENS.USDC.address;

const W = TOKENS.WETH.address;

const A = TOKENS.AERO.address;

function address(n: number): Address {

    return (
        "0x" + n.toString(16).padStart(40, "0")
    ) as Address;
}

function edge(

    pool: number,

    tokenIn: Address,

    tokenOut: Address

): PoolEdge {

    return {

        id: `${pool}:${tokenIn}`,

        protocol: "Aerodrome Slipstream",

        pool: address(pool),

        factory: address(100),

        tokenIn,

        tokenOut,

        tickSpacing: 100,

        blockNumber: BLOCK,

        blockHash: HASH

    };
}

function route(): CircularRoute {

    return {

        id: "test-cycle",

        baseToken: U,

        blockNumber: BLOCK,

        blockHash: HASH,

        edges: [

            edge(1, U, W),

            edge(2, W, U)

        ]

    };
}

const provider: HistoricalQuoteProvider =
    async (_, amountIn) => ({

        amountIn,

        amountOut: amountIn + 10n,

        blockNumber: BLOCK,

        blockHash: HASH,

        qualityPassed: true

    });

describe("Sequential route evaluator", () => {

    it("passes exact output into next hop", async () => {

        const mock = vi.fn(provider);

        await evaluateCircularRoute(
            route(), 100n, mock
        );

        expect(mock.mock.calls[0][1]).toBe(100n);

        expect(mock.mock.calls[1][1]).toBe(110n);

    });

    it("calculates gross spread", async () => {

        const result =
            await evaluateCircularRoute(

                route(), 100n, provider

            );

        expect(result.gross).toBe(20n);

    });

    it("supports triangular routes", async () => {

        const r = route();

        r.edges = [

            edge(1, U, W),

            edge(2, W, A),

            edge(3, A, U)

        ];

        const result =
            await evaluateCircularRoute(

                r, 100n, provider

            );

        expect(result.amountOut).toBe(130n);

    });

    it("rejects missing quote", async () => {

        const result =
            await evaluateCircularRoute(

                route(),

                100n,

                async () => null

            );

        expect(result.status).toBe("no_quote");

    });

    it("stops after quality rejection", async () => {

        const mock = vi.fn<HistoricalQuoteProvider>(
            async (edge, amount) => ({

                ...(await provider(edge, amount))!,

                qualityPassed: false

            })
        );

        const result =
            await evaluateCircularRoute(

                route(), 100n, mock

            );

        expect(result.status)
            .toBe("quality_rejected");

        expect(mock).toHaveBeenCalledTimes(1);

    });

    it("rejects incorrect quote input", async () => {

        await expect(evaluateCircularRoute(

            route(),

            100n,

            async (edge, amount) => ({

                ...(await provider(edge, amount))!,

                amountIn: amount + 1n

            })

        )).rejects.toThrow();

    });

    it("rejects incorrect quote block", async () => {

        await expect(evaluateCircularRoute(

            route(),

            100n,

            async (edge, amount) => ({

                ...(await provider(edge, amount))!,

                blockNumber: BLOCK + 1n

            })

        )).rejects.toThrow();

    });

    it("rejects repeated pools", () => {

        const r = route();

        r.edges[1].pool = r.edges[0].pool;

        expect(() =>
            validateCircularRoute(r)
        ).toThrow();

    });

    it("rejects noncircular routes", () => {

        const r = route();

        r.edges[1].tokenOut = A;

        expect(() =>
            validateCircularRoute(r)
        ).toThrow();

    });

    it("rejects zero input", async () => {

        await expect(evaluateCircularRoute(

            route(), 0n, provider

        )).rejects.toThrow();

    });

    it("preserves negative gross", async () => {

        const result =
            await evaluateCircularRoute(

                route(),

                100n,

                async (edge, amount) => ({

                    ...(await provider(edge, amount))!,

                    amountOut: amount - 10n

                })

            );

        expect(result.gross).toBe(-20n);

    });

    it("does not claim verified profit", async () => {

        const result =
            await evaluateCircularRoute(

                route(), 100n, provider

            );

        if (result.status !== "quoted") {
            throw new Error("Expected quote");
        }

        expect(result.verifiedProfit).toBe(false);

        expect(result.atomicExecutionVerified)
            .toBe(false);

    });
});

describe("Historical quote cache", () => {

    it("caches identical requests", async () => {

        const mock = vi.fn(provider);

        const cache = new HistoricalQuoteCache(mock);

        const e = route().edges[0];

        await cache.quote(e, 100n);

        await cache.quote(e, 100n);

        expect(mock).toHaveBeenCalledTimes(1);

        expect(cache.stats().hits).toBe(1);

    });

    it("separates different amounts", async () => {

        const mock = vi.fn(provider);

        const cache = new HistoricalQuoteCache(mock);

        const e = route().edges[0];

        await cache.quote(e, 100n);

        await cache.quote(e, 200n);

        expect(mock).toHaveBeenCalledTimes(2);

    });

    it("separates different pools", async () => {

        const mock = vi.fn(provider);

        const cache = new HistoricalQuoteCache(mock);

        await cache.quote(edge(1, U, W), 100n);

        await cache.quote(edge(2, U, W), 100n);

        expect(mock).toHaveBeenCalledTimes(2);

    });

    it("does not cache missing quotes", async () => {

        const mock = vi.fn<HistoricalQuoteProvider>(
            async () => null
        );

        const cache = new HistoricalQuoteCache(mock);

        const e = route().edges[0];

        await cache.quote(e, 100n);

        await cache.quote(e, 100n);

        expect(mock).toHaveBeenCalledTimes(2);

    });

    it("does not cache RPC failures", async () => {

        const mock = vi.fn<HistoricalQuoteProvider>(
            async () => {
                throw new Error("RPC failure");
            }
        );

        const cache = new HistoricalQuoteCache(mock);

        const e = route().edges[0];

        await expect(
            cache.quote(e, 100n)
        ).rejects.toThrow();

        expect(cache.stats().entries).toBe(0);

    });

    it("enforces cache capacity", async () => {

        const cache =
            new HistoricalQuoteCache(provider, 1);

        const e = route().edges[0];

        await cache.quote(e, 100n);

        await cache.quote(e, 200n);

        expect(cache.stats().entries).toBe(1);

    });

});

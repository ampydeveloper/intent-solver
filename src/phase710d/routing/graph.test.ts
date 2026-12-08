import {
    describe,
    it,
    expect
} from "vitest";

import type {
    Address
} from "viem";

import {
    TOKENS
} from "../../tokens";

import {
    PoolGraph
} from "./graph";

import type {
    PoolEdge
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

function graph() {

    return new PoolGraph(BLOCK, HASH);
}

describe("Pool-aware routing graph", () => {

    it("creates directed edges", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        expect(g.edgeCount).toBe(1);

    });

    it("rejects duplicate edges", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        expect(() =>
            g.addEdge(edge(1, U, W))
        ).toThrow();

    });

    it("supports parallel pools", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(2, U, W));

        expect(g.outgoing(U)).toHaveLength(2);

    });

    it("creates two-hop cycle", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(2, W, U));

        expect(
            g.enumerateCycles(U)
        ).toHaveLength(1);

    });

    it("rejects reuse of same pool", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(1, W, U));

        expect(
            g.enumerateCycles(U)
        ).toHaveLength(0);

    });

    it("creates triangular cycle", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(2, W, A));

        g.addEdge(edge(3, A, U));

        expect(
            g.enumerateCycles(U)[0].edges
        ).toHaveLength(3);

    });

    it("respects maximum hops", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(2, W, A));

        g.addEdge(edge(3, A, U));

        expect(
            g.enumerateCycles(U, 2)
        ).toHaveLength(0);

    });

    it("rejects mixed blocks", () => {

        const g = graph();

        expect(() => g.addEdge({

            ...edge(1, U, W),

            blockNumber: BLOCK + 1n

        })).toThrow();

    });

    it("rejects mixed block hashes", () => {

        const g = graph();

        expect(() => g.addEdge({

            ...edge(1, U, W),

            blockHash: "0x" + "b".repeat(64)

        })).toThrow();

    });

    it("rejects identical tokens", () => {

        expect(() =>
            graph().addEdge(edge(1, U, U))
        ).toThrow();

    });

    it("rejects invalid hop limit", () => {

        expect(() =>
            graph().enumerateCycles(U, 4)
        ).toThrow();

    });

    it("enforces route limit", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        g.addEdge(edge(2, W, U));

        g.addEdge(edge(3, W, U));

        expect(() =>
            g.enumerateCycles(U, 3, 1)
        ).toThrow();

    });

    it("returns no routes for disconnected graph", () => {

        const g = graph();

        g.addEdge(edge(1, U, W));

        expect(
            g.enumerateCycles(U)
        ).toHaveLength(0);

    });

});

import {
    describe,
    it,
    expect
} from "vitest";

import type { Address } from "viem";

import { TOKENS } from "../../tokens";

import { SLIPSTREAM_CONFIG }
    from "../slipstream/config";

import { UNIFIED_CONFIG } from "./config";

import {
    buildUnifiedGraph,
    type UnifiedSnapshot
} from "./graph";

import { matchesTokenPair } from "./types";

const BLOCK = "66961043";

const HASH = "0x" + "a".repeat(64);

const U = TOKENS.USDC.address;

const W = TOKENS.WETH.address;

const A = TOKENS.AERO.address;

function address(n: number): Address {

    return (
        "0x" + n.toString(16).padStart(40, "0")
    ) as Address;
}

function slipstream() {

    return {

        summary: {

            blockNumber: BLOCK,

            blockHash: HASH,

            errors: 0,

            discoveryErrors: 0

        },

        pools: [{

            address: address(1),

            factory:
                SLIPSTREAM_CONFIG.factories[0].address,

            token0: U,

            token1: W,

            tickSpacing: 100,

            blockNumber: BLOCK,

            active: true,

            unlocked: true

        }]

    };
}

function additional(): UnifiedSnapshot {

    return {

        summary: {

            blockNumber: BLOCK,

            blockHash: HASH,

            errors: 0,

            simulationOnly: true

        },

        pools: [{

            protocol: "Uniswap V3",

            address: address(2),

            factory: UNIFIED_CONFIG.uniswap.factory,

            token0: U,

            token1: W,

            feeTier: 500,

            blockNumber: BLOCK,

            blockHash: HASH,

            active: true,

            verified: true

        }, {

            protocol: "Aerodrome",

            address: address(3),

            factory: UNIFIED_CONFIG.aerodrome.factory,

            token0: W,

            token1: A,

            stable: false,

            blockNumber: BLOCK,

            blockHash: HASH,

            active: true,

            verified: true

        }]

    };
}

describe("Historical token pair verification", () => {

    it("accepts matching tokens", () => {

        expect(
            matchesTokenPair(U, W, U, W)
        ).toBe(true);

    });

    it("accepts reversed tokens", () => {

        expect(
            matchesTokenPair(U, W, W, U)
        ).toBe(true);

    });

    it("rejects unrelated tokens", () => {

        expect(
            matchesTokenPair(U, W, U, A)
        ).toBe(false);

    });

    it("rejects identical tokens", () => {

        expect(
            matchesTokenPair(U, U, U, U)
        ).toBe(false);

    });
});

describe("Unified protocol graph", () => {

    it("combines three protocols", () => {

        const graph = buildUnifiedGraph(
            slipstream(), additional()
        );

        expect(graph.edgeCount).toBe(6);

    });

    it("creates cross-protocol cycles", () => {

        const graph = buildUnifiedGraph(
            slipstream(), additional()
        );

        const routes = graph.enumerateCycles(U);

        expect(routes).toHaveLength(2);

        expect(
            new Set(
                routes[0].edges.map(e => e.protocol)
            ).size
        ).toBe(2);

    });

    it("creates three-protocol triangular cycles", () => {

        const extra = additional();

        extra.pools[0].token1 = A;

        const graph = buildUnifiedGraph(
            slipstream(), extra
        );

        const routes = graph.enumerateCycles(U);

        expect(routes).toHaveLength(2);

        expect(
            new Set(
                routes[0].edges.map(e => e.protocol)
            ).size
        ).toBe(3);

    });

    it("excludes inactive pools", () => {

        const extra = additional();

        extra.pools[0].active = false;

        expect(
            buildUnifiedGraph(
                slipstream(), extra
            ).edgeCount
        ).toBe(4);

    });

    it("rejects mixed blocks", () => {

        const extra = additional();

        extra.summary.blockNumber = "66959199";

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects mixed block hashes", () => {

        const extra = additional();

        extra.summary.blockHash =
            "0x" + "b".repeat(64);

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects unverified pools", () => {

        const extra = additional();

        extra.pools[0].verified = false;

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects incorrect factories", () => {

        const extra = additional();

        extra.pools[0].factory = address(99);

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects unsupported fee tiers", () => {

        const extra = additional();

        extra.pools[0].feeTier = 999;

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects duplicate pool edges", () => {

        const extra = additional();

        extra.pools.push({
            ...extra.pools[0]
        });

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects incomplete discovery", () => {

        const extra = additional();

        extra.summary.errors = 1;

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

    it("rejects non-simulation snapshots", () => {

        const extra = additional();

        extra.summary.simulationOnly = false;

        expect(() =>
            buildUnifiedGraph(slipstream(), extra)
        ).toThrow();

    });

});

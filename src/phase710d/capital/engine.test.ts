import {

    describe,

    expect,

    it,

    vi,

    beforeEach,

    afterEach

} from "vitest";

import type {

    CircularRoute,

    HistoricalQuoteProvider

} from "../routing/types";

import {
    runCapitalResearch
} from "./engine";

import {
    protectHistoricalProvider
} from "../unified/protected-provider";

const U = 1000000n;

const USDC =
    "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

const WETH =
    "0x4200000000000000000000000000000000000006";

const BLOCK = 66961043n;

const HASH = "0x" + "ab".repeat(32);

const route: CircularRoute = {

    id: "capital-test-route",

    baseToken: USDC,

    blockNumber: BLOCK,

    blockHash: HASH,

    edges: [

        {

            id: "edge-1",

            protocol: "Aerodrome",

            pool:
                "0x0000000000000000000000000000000000000001",

            factory:
                "0x0000000000000000000000000000000000000010",

            tokenIn: USDC,

            tokenOut: WETH,

            stable: false,

            blockNumber: BLOCK,

            blockHash: HASH

        },

        {

            id: "edge-2",

            protocol: "Uniswap V3",

            pool:
                "0x0000000000000000000000000000000000000002",

            factory:
                "0x0000000000000000000000000000000000000020",

            tokenIn: WETH,

            tokenOut: USDC,

            feeTier: 500,

            blockNumber: BLOCK,

            blockHash: HASH

        }
    ]
};

const provider: HistoricalQuoteProvider =
    async (edge, amountIn) => ({

        amountIn,

        amountOut:
            edge.id === "edge-1"
                ? amountIn * 1000n
                : amountIn / 1000n + 10000n,

        blockNumber: BLOCK,

        blockHash: HASH,

        qualityPassed: true

    });

beforeEach(() => {

    vi.stubEnv(
        "EXECUTION_MODE",
        "simulation"
    );

    vi.stubEnv(
        "ENABLE_AUTO_EXECUTION",
        "false"
    );

    vi.stubEnv(
        "ENABLE_FLASH_LOANS",
        "false"
    );
});

afterEach(() => {

    vi.unstubAllEnvs();

});

describe("Capital research integration", () => {

    it("evaluates multiple capital sizes", async () => {

        const r = await runCapitalResearch(

            [route],

            provider,

            {
                coarseSizes: [10n * U, 100n * U],
                maximumRefinement: 0
            }

        );

        expect(r.summary.processed).toBe(2);
        expect(r.summary.quoted).toBe(2);
    });

    it("uses exact sequential hop outputs", async () => {

        const mock = vi.fn(provider);

        await runCapitalResearch(

            [route],

            mock,

            {
                coarseSizes: [10n * U],
                maximumRefinement: 0
            }

        );

        expect(mock.mock.calls[0][1])
            .toBe(10n * U);

        expect(mock.mock.calls[1][1])
            .toBe(10000n * U);
    });

    it("records missing quotes", async () => {

        const r = await runCapitalResearch(

            [route],

            async () => null,

            {
                coarseSizes: [10n * U],
                maximumRefinement: 0
            }

        );

        expect(r.summary.noQuote).toBe(1);
        expect(r.summary.errors).toBe(0);
    });

    it("preserves quality rejection", async () => {

        const r = await runCapitalResearch(

            [route],

            async (edge, amount) => ({

                ...await provider(edge, amount)!,

                amountIn: amount,

                amountOut: amount,

                blockNumber: BLOCK,

                blockHash: HASH,

                qualityPassed: false

            }),

            {
                coarseSizes: [10n * U],
                maximumRefinement: 0
            }

        );

        expect(
            r.summary.qualityRejected
        ).toBe(1);
    });

    it("handles deterministic pool reverts", async () => {

        const protectedProvider =
            protectHistoricalProvider(
                async () => {
                    throw new Error(
                        "getAmountOut: execution reverted: !y"
                    );
                }
            );

        const r = await runCapitalResearch(

            [route],

            protectedProvider.quote,

            {
                coarseSizes: [10n * U, 100n * U],
                maximumRefinement: 0
            }

        );

        expect(r.summary.noQuote).toBe(2);
        expect(r.summary.errors).toBe(0);
    });

    it("stops on repeated infrastructure errors", async () => {

        const r = await runCapitalResearch(

            [route],

            async () => {
                throw new Error("HTTP 429");
            },

            {
                coarseSizes: [
                    1n * U,
                    10n * U,
                    100n * U,
                    1000n * U
                ]
            }

        );

        expect(r.summary.processed).toBe(3);
        expect(r.summary.errors).toBe(3);

        expect(
            r.summary.budget.circuitOpen
        ).toBe(true);
    });

    it("does not refine incomplete coarse scans", async () => {

        const r = await runCapitalResearch(

            [route],

            provider,

            {
                coarseSizes: [10n * U, 100n * U],
                maximumEvaluations: 1
            }

        );

        expect(r.summary.coarseComplete)
            .toBe(false);

        expect(r.summary.refinementCompleted)
            .toBe(0);
    });

    it("avoids duplicate route-size evaluations", async () => {

        const r = await runCapitalResearch(

            [route],

            provider,

            {
                coarseSizes: [10n * U, 100n * U],
                maximumRefinement: 20
            }

        );

        const keys = r.results.map(
            item =>
                `${item.result.routeId}:${item.result.amountIn}`
        );

        expect(new Set(keys).size)
            .toBe(keys.length);
    });

    it("enforces refinement limit", async () => {

        const r = await runCapitalResearch(

            [route],

            provider,

            {
                coarseSizes: [10n * U],
                maximumRefinement: 2
            }

        );

        expect(r.summary.refinementCompleted)
            .toBe(2);
    });

    it("rejects duplicate route IDs", async () => {

        await expect(
            runCapitalResearch(
                [route, route],
                provider
            )
        ).rejects.toThrow();
    });

    it("rejects mixed historical snapshots", async () => {

        await expect(
            runCapitalResearch(

                [
                    route,
                    {
                        ...route,
                        id: "different-block",
                        blockNumber: BLOCK + 1n
                    }
                ],

                provider

            )
        ).rejects.toThrow();
    });

    it("rejects live execution mode", async () => {

        vi.stubEnv(
            "EXECUTION_MODE",
            "live"
        );

        await expect(
            runCapitalResearch(
                [route],
                provider
            )
        ).rejects.toThrow();
    });

    it("never reports verified profit", async () => {

        const r = await runCapitalResearch(

            [route],

            provider,

            {
                coarseSizes: [10n * U],
                maximumRefinement: 0
            }

        );

        expect(r.summary.verifiedProfit)
            .toBe(false);

        expect(r.summary.executedTrades)
            .toBe(0);

        expect(r.summary.broadcastAllowed)
            .toBe(false);
    });
});

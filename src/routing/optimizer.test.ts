
import {
    describe,
    it,
    expect
} from "vitest";

import { TOKENS }
    from "../tokens";

import { LiquidityGraph }
    from "./graph";

import {
    ceilDiv,
    estimateGasWei
} from "./gas";

import { calculateProfit }
    from "./profit";

import type { PriceOracle }
    from "./price-oracle";

import type { ExecutionPlan }
    from "./types";

import { CONFIG }
    from "./config";

describe("Liquidity graph", () => {

    it("finds direct routes", () => {

        const graph =
            new LiquidityGraph();

        const routes = graph.findRoutes(
            TOKENS.USDC,
            TOKENS.WETH,
            1
        );

        expect(routes.length).toBe(2);

        expect(
            routes.every(
                route =>
                    route.hops.length === 1
            )
        ).toBe(true);
    });

    it("does not repeat tokens in routes", () => {

        const graph =
            new LiquidityGraph();

        const routes = graph.findRoutes(
            TOKENS.USDC,
            TOKENS.WETH,
            3
        );

        for (const route of routes) {

            const addresses = [

                route.hops[0]
                    .tokenIn.address
                    .toLowerCase(),

                ...route.hops.map(
                    hop =>
                        hop.tokenOut.address
                            .toLowerCase()
                )
            ];

            expect(
                new Set(addresses).size
            ).toBe(addresses.length);
        }
    });
});

describe("Gas calculations", () => {

    it("rounds costs upward", () => {

        expect(
            ceilDiv(10n, 3n)
        ).toBe(4n);
    });

    it("calculates gas cost", () => {

        expect(
            estimateGasWei(
                200000n,
                100000000n
            )
        ).toBe(20000000000000n);
    });
});

describe("Profit engine", () => {

    const oracle = {

        async getUsdPrice() {
            return 3000000000n;
        },

        async tokenToUsd(amount: bigint) {
            return amount;
        },

        async usdToToken(amount: bigint) {
            return amount;
        }

    } as unknown as PriceOracle;

    const plan: ExecutionPlan = {

        id: "test-plan",

        type: "direct",

        tokenIn: TOKENS.WETH,
        tokenOut: TOKENS.USDC,

        allocations: [],

        amountIn:
            1000000000000000000n,

        amountOut:
            3030000000n,

        gasUnits: 200000n,

        blockNumber: 1n
    };

    it("deducts all estimated costs", async () => {

        const result =
            await calculateProfit(
                plan,
                3000000000n,
                100000000n,
                oracle
            );

        expect(
            result.grossSpread
        ).toBe(30000000n);

        expect(
            result.netProfit
        ).toBe(
            result.grossSpread -
            result.gasCost -
            result.extraFees -
            result.riskBuffer
        );
    });

    it("rejects negative spreads", async () => {

        const result =
            await calculateProfit(
                plan,
                4000000000n,
                100000000n,
                oracle
            );

        expect(
            result.profitable
        ).toBe(false);
    });

    it("uses configured risk buffer", async () => {

        const result =
            await calculateProfit(
                plan,
                3000000000n,
                100000000n,
                oracle
            );

        expect(
            result.riskBuffer
        ).toBe(
            ceilDiv(
                plan.amountOut *
                CONFIG.riskBufferBps,
                10000n
            )
        );
    });
});

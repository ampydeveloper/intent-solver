import {
    describe,
    it,
    expect
} from "vitest";

import {
    buildRouteCalldata
} from "./route-calldata";

import type {
    ReplayPlan
} from "../simulation/replay-encoder";

import { TOKENS } from "../../tokens";

const fixture: ReplayPlan = {
    opportunityId: "281",
    blockNumber: "66961043",
    blockHash: "0x" + "a".repeat(64),
    input: "100000000",
    expectedOutput: "99710066",
    deadline: "1796586000",
    hops: [
        {
            dex: 0,
            tokenIn: TOKENS.USDC.address,
            tokenOut: TOKENS.WETH.address,
            fee: 500,
            stable: false,
            minAmountOut: "60000000000000000"
        },
        {
            dex: 1,
            tokenIn: TOKENS.WETH.address,
            tokenOut: TOKENS.USDC.address,
            fee: 0,
            stable: false,
            minAmountOut: "99000000"
        }
    ]
};

describe("Historical route calldata", () => {

    it("encodes a valid circular route", () => {
        const data = buildRouteCalldata(fixture);

        expect(data.startsWith("0x")).toBe(true);
        expect(data.length).toBeGreaterThan(100);
    });

    it("rejects zero capital", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                input: "0"
            })
        ).toThrow();
    });

    it("rejects excessive capital", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                input: "10001000000"
            })
        ).toThrow();
    });

    it("rejects zero deadline", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                deadline: "0"
            })
        ).toThrow();
    });

    it("rejects a single hop", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [fixture.hops[0]]
            })
        ).toThrow();
    });

    it("rejects invalid DEX", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [
                    {
                        ...fixture.hops[0],
                        dex: 99
                    },
                    fixture.hops[1]
                ]
            })
        ).toThrow();
    });

    it("rejects invalid fee tier", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [
                    {
                        ...fixture.hops[0],
                        fee: 999
                    },
                    fixture.hops[1]
                ]
            })
        ).toThrow();
    });

    it("rejects disconnected route", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [
                    fixture.hops[0],
                    {
                        ...fixture.hops[1],
                        tokenIn: TOKENS.AERO.address
                    }
                ]
            })
        ).toThrow();
    });

    it("rejects noncircular route", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [
                    fixture.hops[0],
                    {
                        ...fixture.hops[1],
                        tokenOut: TOKENS.AERO.address
                    }
                ]
            })
        ).toThrow();
    });

    it("rejects missing slippage protection", () => {
        expect(() =>
            buildRouteCalldata({
                ...fixture,
                hops: [
                    {
                        ...fixture.hops[0],
                        minAmountOut: "0"
                    },
                    fixture.hops[1]
                ]
            })
        ).toThrow();
    });

});

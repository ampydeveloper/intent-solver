import { describe, it, expect } from "vitest";

import {
    accountSimulation
} from "./accounting";

const fixture = {
    input: 1000_000000n,
    output: 1010_000000n,

    gasUsed: 500000n,
    effectiveGasPrice: 10000000n,

    l1FeeWei: 1000000000000n,

    ethPriceUsdc: 2000_000000n,

    riskBps: 20n,

    minimumProfit: 5_000000n
};

describe("Atomic simulation accounting", () => {

    it("calculates gross profit", () => {
        const r = accountSimulation(fixture);

        expect(r.gross).toBe(10_000000n);
    });

    it("calculates risk reserve", () => {
        const r = accountSimulation(fixture);

        expect(r.risk).toBe(2_000000n);
    });

    it("calculates gas cost", () => {
        const r = accountSimulation(fixture);

        expect(r.gasCost).toBe(12000n);
    });

    it("calculates net profit", () => {
        const r = accountSimulation(fixture);

        expect(r.net).toBe(7_988000n);

        expect(r.profitable).toBe(true);
    });

    it("rejects missing L1 fee", () => {
        const r = accountSimulation({
            ...fixture,
            l1FeeWei: null
        });

        expect(r.net).toBeNull();

        expect(r.profitable).toBe(false);
    });

    it("identifies losing routes", () => {
        const r = accountSimulation({
            ...fixture,
            output: 990_000000n
        });

        expect(r.profitable).toBe(false);
    });

    it("rejects invalid gas price", () => {
        expect(() =>
            accountSimulation({
                ...fixture,
                effectiveGasPrice: -1n
            })
        ).toThrow();
    });

    it("rejects invalid risk reserve", () => {
        expect(() =>
            accountSimulation({
                ...fixture,
                riskBps: 10001n
            })
        ).toThrow();
    });
});

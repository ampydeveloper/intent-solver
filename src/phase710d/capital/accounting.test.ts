import {
    describe,
    expect,
    it
} from "vitest";

import {
    CAPITAL_CONFIG,
    validateCapital
} from "./config";

import {
    accountCapital
} from "./accounting";

describe("Capital configuration", () => {

    it("accepts minimum capital", () => {
        expect(() =>
            validateCapital(1_000000n)
        ).not.toThrow();
    });

    it("accepts maximum capital", () => {
        expect(() =>
            validateCapital(10000_000000n)
        ).not.toThrow();
    });

    it("rejects zero capital", () => {
        expect(() =>
            validateCapital(0n)
        ).toThrow();
    });

    it("rejects excessive capital", () => {
        expect(() =>
            validateCapital(10001_000000n)
        ).toThrow();
    });

    it("rejects unsupported capital precision", () => {
        expect(() =>
            validateCapital(1000001n)
        ).toThrow();
    });

    it("preserves simulation restrictions", () => {

        expect(
            CAPITAL_CONFIG.simulationOnly
        ).toBe(true);

        expect(
            CAPITAL_CONFIG.autoExecution
        ).toBe(false);

        expect(
            CAPITAL_CONFIG.flashLoans
        ).toBe(false);
    });
});

describe("Capital accounting", () => {

    it("calculates positive gross", () => {

        const r = accountCapital(
            100_000000n,
            101_000000n
        );

        expect(r.gross).toBe(1_000000n);
        expect(r.grossBps).toBe(100n);
    });

    it("calculates negative gross", () => {

        const r = accountCapital(
            100_000000n,
            99_000000n
        );

        expect(r.gross).toBe(-1_000000n);
    });

    it("calculates break-even gross", () => {

        const r = accountCapital(
            100_000000n,
            100_000000n
        );

        expect(r.gross).toBe(0n);
        expect(r.positiveGross).toBe(false);
    });

    it("calculates risk buffer", () => {

        const r = accountCapital(
            100_000000n,
            101_000000n
        );

        expect(r.risk).toBe(200000n);
    });

    it("calculates optimistic net", () => {

        const r = accountCapital(
            100_000000n,
            101_000000n
        );

        expect(r.optimisticNet).toBe(800000n);
    });

    it("preserves unknown fees", () => {

        const r = accountCapital(
            100_000000n,
            101_000000n
        );

        expect(r.gasCost).toBeNull();
        expect(r.netProfit).toBeNull();
        expect(r.completeFeesKnown).toBe(false);
    });

    it("does not verify profit", () => {

        const r = accountCapital(
            100_000000n,
            120_000000n
        );

        expect(r.verifiedProfit).toBe(false);
        expect(r.broadcastAllowed).toBe(false);
    });

    it("rejects zero output", () => {

        expect(() =>
            accountCapital(100_000000n, 0n)
        ).toThrow();
    });

    it("rejects invalid risk", () => {

        expect(() =>
            accountCapital(
                100_000000n,
                101_000000n,
                -1n
            )
        ).toThrow();
    });

    it("checks minimum before fees", () => {

        const r = accountCapital(
            100_000000n,
            106_000000n
        );

        expect(
            r.passesMinimumBeforeFees
        ).toBe(true);
    });
});

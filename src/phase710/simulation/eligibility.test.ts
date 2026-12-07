import {
    describe,
    it,
    expect
} from "vitest";

import {
    evaluateCandidate
} from "./eligibility";

const fixture = {
    input: 100_000000n,
    output: 110_000000n,
    hopCount: 2,
    blockNumber: 66961043n,
    blockHash: "0x" + "a".repeat(64)
};

describe("Historical simulation eligibility", () => {

    it("accepts valid research candidates", () => {
        expect(
            evaluateCandidate(fixture)
                .researchEligible
        ).toBe(true);
    });

    it("identifies potential profit", () => {
        expect(
            evaluateCandidate(fixture)
                .profitCandidate
        ).toBe(true);
    });

    it("allows losing routes for research only", () => {
        const r = evaluateCandidate({
            ...fixture,
            output: 99_710066n
        });

        expect(r.researchEligible).toBe(true);
        expect(r.profitCandidate).toBe(false);
    });

    it("rejects zero capital", () => {
        expect(
            evaluateCandidate({
                ...fixture,
                input: 0n
            }).valid
        ).toBe(false);
    });

    it("rejects excessive capital", () => {
        expect(
            evaluateCandidate({
                ...fixture,
                input: 10001_000000n
            }).valid
        ).toBe(false);
    });

    it("rejects excessive hops", () => {
        expect(
            evaluateCandidate({
                ...fixture,
                hopCount: 4
            }).valid
        ).toBe(false);
    });

    it("rejects invalid block hash", () => {
        expect(
            evaluateCandidate({
                ...fixture,
                blockHash: "0x123"
            }).valid
        ).toBe(false);
    });

    it("rejects invalid block number", () => {
        expect(
            evaluateCandidate({
                ...fixture,
                blockNumber: 0n
            }).valid
        ).toBe(false);
    });

    it("accounts for risk reserve", () => {
        const r = evaluateCandidate(fixture);

        expect(r.risk).toBe(200000n);
        expect(r.optimisticNet).toBe(9800000n);
    });
});

import {
    describe,
    it,
    expect
} from "vitest";

import {
    evaluateProfitDecision
} from "./profit-decision";

const fixture = {

    input: 1000_000000n,

    output: 1010_000000n,

    estimatedCost: 1_000000n,

    costComplete: true,

    simulationSuccessful: true,

    blockVerified: true

};

describe("Profit decision engine", () => {

    it("accepts profitable paper candidate", () => {

        expect(
            evaluateProfitDecision(fixture)
                .decision
        ).toBe("PAPER_TRADE_CANDIDATE");

    });

    it("calculates risk-adjusted net", () => {

        expect(
            evaluateProfitDecision(fixture)
                .estimatedNet
        ).toBe(7_000000n);

    });

    it("rejects negative gross", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                output: 990_000000n
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects zero gross", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                output: fixture.input
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects incomplete fees", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                costComplete: false
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects missing gas cost", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                estimatedCost: null
            }).estimatedNet
        ).toBeNull();

    });

    it("rejects negative fees", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                estimatedCost: -1n
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects excessive gas costs", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                estimatedCost: 11_000000n
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects failed simulation", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                simulationSuccessful: false
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects unverified block", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                blockVerified: false
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects low net profit", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                output: 1004_000000n
            }).decision
        ).toBe("NO_TRADE");

    });

    it("rejects excessive capital", () => {

        expect(
            evaluateProfitDecision({
                ...fixture,
                input: 11000_000000n,
                output: 12000_000000n
            }).decision
        ).toBe("NO_TRADE");

    });

    it("never authorizes broadcasting", () => {

        expect(
            evaluateProfitDecision(fixture)
                .broadcastAllowed
        ).toBe(false);

    });

    it("never claims verified profit", () => {

        expect(
            evaluateProfitDecision(fixture)
                .verifiedProfit
        ).toBe(false);

    });

});

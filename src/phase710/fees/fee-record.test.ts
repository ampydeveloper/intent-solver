import {
    describe,
    it,
    expect
} from "vitest";

import {
    validateFeeRecord
} from "./fee-record";

function fixture() {

    const blockHash = "0x" + "a".repeat(64);

    return {

        simulationId: "1",
        opportunityId: "281",

        blockNumber: "66961043",
        blockHash,

        input: "100000000",
        output: "99710066",

        gross: "-289934",
        risk: "200000",

        calldataBytes: 516,

        estimatedNet: "-494934",

        modelDecision: "NO_TRADE",
        finalDecision: "NO_TRADE",

        diagnosticOnly: true,
        verifiedProfit: false,
        broadcastAllowed: false,

        fees: {

            blockNumber: "66961043",
            blockHash,

            l2FeeWei: "3000000000000",
            l1FeeWei: "1000000000",
            operatorFeeWei: "0",

            totalFeeWei: "3001000000000",

            totalCostUsdc: "4500",
            bufferedCostUsdc: "5000",

            envelopeBytes: 600,

            complete: true,
            estimated: true

        }
    };
}

describe("Complete fee persistence validation", () => {

    it("accepts valid fee accounting", () => {
        const result = validateFeeRecord(fixture());
        expect(result.complete).toBe(true);
    });

    it("preserves negative gross", () => {
        expect(
            validateFeeRecord(fixture()).gross
        ).toBe(-289934n);
    });

    it("preserves negative net", () => {
        expect(
            validateFeeRecord(fixture()).estimatedNet
        ).toBe(-494934n);
    });

    it("rejects incorrect gross", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            gross: "100"
        })).toThrow();
    });

    it("rejects incorrect net", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            estimatedNet: "100"
        })).toThrow();
    });

    it("rejects invalid block hash", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            blockHash: "0x123"
        })).toThrow();
    });

    it("rejects mismatched fee block", () => {
        const f = fixture();
        f.fees.blockNumber = "66959199";

        expect(() =>
            validateFeeRecord(f)
        ).toThrow();
    });

    it("rejects zero capital", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            input: "0"
        })).toThrow();
    });

    it("rejects negative risk", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            risk: "-1"
        })).toThrow();
    });

    it("rejects incorrect fee sum", () => {
        const f = fixture();
        f.fees.totalFeeWei = "1";

        expect(() =>
            validateFeeRecord(f)
        ).toThrow();
    });

    it("rejects missing L1 fee", () => {
        const f = fixture();

        expect(() => validateFeeRecord({
            ...f,
            fees: {
                ...f.fees,
                l1FeeWei: null
            }
        })).toThrow();
    });

    it("rejects incomplete fee with net", () => {
        const f = fixture();
        f.fees.complete = false;

        expect(() =>
            validateFeeRecord(f)
        ).toThrow();
    });

    it("accepts incomplete fee without net", () => {
        const f = fixture();

        const result = validateFeeRecord({
            ...f,
            estimatedNet: null,
            fees: {
                ...f.fees,
                complete: false,
                l1FeeWei: null,
                totalFeeWei: null
            }
        });

        expect(result.complete).toBe(false);
        expect(result.estimatedNet).toBeNull();
    });

    it("rejects insufficient fee buffer", () => {
        const f = fixture();
        f.fees.bufferedCostUsdc = "4000";

        expect(() =>
            validateFeeRecord(f)
        ).toThrow();
    });

    it("rejects undersized envelope", () => {
        const f = fixture();
        f.fees.envelopeBytes = 10;

        expect(() =>
            validateFeeRecord(f)
        ).toThrow();
    });

    it("rejects verified profit classification", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            verifiedProfit: true
        })).toThrow();
    });

    it("rejects broadcast permission", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            broadcastAllowed: true
        })).toThrow();
    });

    it("rejects live trade decision", () => {
        expect(() => validateFeeRecord({
            ...fixture(),
            finalDecision: "TRADE"
        })).toThrow();
    });

});

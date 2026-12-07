import { describe, it, expect } from "vitest";

import {
    calculateHistoricalGas
} from "./gas-calculator";

const fixture = {
    callGas: 450000n,
    transactionOverheadGas: 50000n,
    baseFeePerGas: 10000000n,
    priorityFeePerGas: 2000000n,
    l1FeeWei: 1000000000000n,
    operatorFeeWei: 0n,
    ethPriceUsdc: 2000_000000n
};

describe("Historical gas accounting", () => {

    it("calculates estimated transaction gas", () => {
        expect(
            calculateHistoricalGas(fixture)
                .estimatedGasUsed
        ).toBe(500000n);
    });

    it("calculates estimated gas price", () => {
        expect(
            calculateHistoricalGas(fixture)
                .estimatedGasPrice
        ).toBe(12000000n);
    });

    it("calculates L2 fee", () => {
        expect(
            calculateHistoricalGas(fixture)
                .l2FeeWei
        ).toBe(6000000000000n);
    });

    it("calculates L2 cost in USDC units", () => {
        expect(
            calculateHistoricalGas(fixture)
                .l2CostUsdc
        ).toBe(12000n);
    });

    it("includes L1 fee", () => {
        expect(
            calculateHistoricalGas(fixture)
                .totalFeeWei
        ).toBe(7000000000000n);
    });

    it("calculates total USDC cost", () => {
        expect(
            calculateHistoricalGas(fixture)
                .totalCostUsdc
        ).toBe(14000n);
    });

    it("rejects incomplete L1 accounting", () => {
        const r = calculateHistoricalGas({
            ...fixture,
            l1FeeWei: null
        });

        expect(r.complete).toBe(false);
        expect(r.totalCostUsdc).toBeNull();
    });

    it("rejects unknown operator fee", () => {
        const r = calculateHistoricalGas({
            ...fixture,
            operatorFeeWei: null
        });

        expect(r.complete).toBe(false);
    });

    it("rejects negative gas price", () => {
        expect(() =>
            calculateHistoricalGas({
                ...fixture,
                baseFeePerGas: -1n
            })
        ).toThrow();
    });

    it("rejects invalid ETH price", () => {
        expect(() =>
            calculateHistoricalGas({
                ...fixture,
                ethPriceUsdc: 0n
            })
        ).toThrow();
    });

    it("includes operator fee when applicable", () => {
        const r = calculateHistoricalGas({
            ...fixture,
            operatorFeeWei: 1000000000000n
        });

        expect(r.totalCostUsdc).toBe(16000n);
    });

    it("labels hypothetical costs as estimated", () => {
        expect(
            calculateHistoricalGas(fixture)
                .estimated
        ).toBe(true);
    });
});

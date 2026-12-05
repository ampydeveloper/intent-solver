import { describe, it, expect } from "vitest";

import {
  calculatePremium,
  calculateRepayment,
} from "./calculator";

const USDC_DECIMALS = 6;
const USDC_UNIT = 10n ** BigInt(USDC_DECIMALS);
const PREMIUM_BPS = 5n;

describe("Flash Loan Funding Calculator", () => {

  describe("calculatePremium", () => {

    it("should calculate premium for 1000 USDC", () => {
      const amount = 1000n * USDC_UNIT;

      const premium = calculatePremium(
        amount,
        PREMIUM_BPS
      );

      expect(premium).toBe(500000n);
    });

    it("should calculate premium for 10000 USDC", () => {
      const amount = 10000n * USDC_UNIT;

      const premium = calculatePremium(
        amount,
        PREMIUM_BPS
      );

      expect(premium).toBe(5000000n);
    });

    it("should calculate premium for 100000 USDC", () => {
      const amount = 100000n * USDC_UNIT;

      const premium = calculatePremium(
        amount,
        PREMIUM_BPS
      );

      expect(premium).toBe(50000000n);
    });

    it("should calculate premium for 1000000 USDC", () => {
      const amount = 1000000n * USDC_UNIT;

      const premium = calculatePremium(
        amount,
        PREMIUM_BPS
      );

      expect(premium).toBe(500000000n);
    });

    it("should return zero for zero premium rate", () => {
      const amount = 1000n * USDC_UNIT;

      expect(
        calculatePremium(amount, 0n)
      ).toBe(0n);
    });

    it("should round fractional premium upward", () => {
      const amount = 1n;

      expect(
        calculatePremium(amount, 5n)
      ).toBe(1n);
    });

    it("should handle exact premium without extra rounding", () => {
      expect(
        calculatePremium(2000n, 5n)
      ).toBe(1n);
    });

    it("should reject zero loan amount", () => {
      expect(() =>
        calculatePremium(0n, PREMIUM_BPS)
      ).toThrow();
    });

  });

  describe("calculateRepayment", () => {

    it("should calculate repayment for 1000 USDC", () => {
      const amount = 1000n * USDC_UNIT;

      const repayment = calculateRepayment(
        amount,
        PREMIUM_BPS
      );

      expect(repayment).toBe(1000500000n);
    });

    it("should calculate repayment for 10000 USDC", () => {
      const amount = 10000n * USDC_UNIT;

      const repayment = calculateRepayment(
        amount,
        PREMIUM_BPS
      );

      expect(repayment).toBe(10005000000n);
    });

    it("should calculate repayment for 100000 USDC", () => {
      const amount = 100000n * USDC_UNIT;

      const repayment = calculateRepayment(
        amount,
        PREMIUM_BPS
      );

      expect(repayment).toBe(100050000000n);
    });

    it("should calculate repayment for 1000000 USDC", () => {
      const amount = 1000000n * USDC_UNIT;

      const repayment = calculateRepayment(
        amount,
        PREMIUM_BPS
      );

      expect(repayment).toBe(1000500000000n);
    });

    it("should return principal when premium is zero", () => {
      const amount = 1000n * USDC_UNIT;

      expect(
        calculateRepayment(amount, 0n)
      ).toBe(amount);
    });

    it("should equal principal plus premium", () => {
      const amount = 50000n * USDC_UNIT;

      const premium = calculatePremium(
        amount,
        PREMIUM_BPS
      );

      const repayment = calculateRepayment(
        amount,
        PREMIUM_BPS
      );

      expect(repayment).toBe(amount + premium);
    });

    it("should reject zero loan amount", () => {
      expect(() =>
        calculateRepayment(0n, PREMIUM_BPS)
      ).toThrow();
    });

  });

});

import { describe, it, expect } from "vitest";

import type { PoolEdge } from "../routing/types";

import { TOKENS } from "../../tokens";

import { UNIFIED_CONFIG } from "./config";

import {
    validateQuoteRequest,
    validatePoolOutput
} from "./quote-validation";

import { assessAerodromeQuality }
    from "./aerodrome-quality";

const BLOCK = 66961043n;

const HASH = "0x" + "a".repeat(64);

function edge(): PoolEdge {
    return {
        id: "test",
        protocol: "Uniswap V3",
        pool: "0x1111111111111111111111111111111111111111",
        factory: UNIFIED_CONFIG.uniswap.factory,
        tokenIn: TOKENS.USDC.address,
        tokenOut: TOKENS.WETH.address,
        feeTier: 500,
        blockNumber: BLOCK,
        blockHash: HASH
    };
}

function validate(
    e = edge(),
    amount = 100_000000n
) {
    return validateQuoteRequest(
        e, amount, BLOCK, HASH
    );
}

describe("Unified quote validation", () => {

    it("accepts a valid Uniswap edge", () => {
        expect(() => validate()).not.toThrow();
    });

    it("rejects zero input", () => {
        expect(() => validate(edge(), 0n)).toThrow();
    });

    it("rejects negative input", () => {
        expect(() => validate(edge(), -1n)).toThrow();
    });

    it("rejects invalid fee tiers", () => {
        expect(() => validate({
            ...edge(),
            feeTier: 999
        })).toThrow();
    });

    it("rejects identical tokens", () => {
        expect(() => validate({
            ...edge(),
            tokenOut: TOKENS.USDC.address
        })).toThrow();
    });

    it("rejects mixed blocks", () => {
        expect(() => validate({
            ...edge(),
            blockNumber: BLOCK + 1n
        })).toThrow();
    });

    it("rejects mixed hashes", () => {
        expect(() => validate({
            ...edge(),
            blockHash: "0x" + "b".repeat(64)
        })).toThrow();
    });

    it("rejects incorrect factory", () => {
        expect(() => validate({
            ...edge(),
            factory: UNIFIED_CONFIG.aerodrome.factory
        })).toThrow();
    });

    it("accepts Aerodrome volatile pools", () => {
        expect(() => validate({
            ...edge(),
            protocol: "Aerodrome",
            factory: UNIFIED_CONFIG.aerodrome.factory,
            stable: false
        })).not.toThrow();
    });

    it("rejects missing Aerodrome pool type", () => {
        expect(() => validate({
            ...edge(),
            protocol: "Aerodrome",
            factory: UNIFIED_CONFIG.aerodrome.factory
        })).toThrow();
    });

    it("rejects invalid Slipstream spacing", () => {
        expect(() => validate({
            ...edge(),
            protocol: "Aerodrome Slipstream",
            tickSpacing: 0
        })).toThrow();
    });

    it("rejects zero output", () => {
        expect(() => validatePoolOutput(0n)).toThrow();
    });

    it("accepts positive output", () => {
        expect(() => validatePoolOutput(100n))
            .not.toThrow();
    });
});

describe("Aerodrome reference quality", () => {

    it("accepts proportional output", () => {
        const r = assessAerodromeQuality(
            10000n, 10000n, 100n, 100n
        );
        expect(r.qualityPassed).toBe(true);
    });

    it("accepts small price impact", () => {
        const r = assessAerodromeQuality(
            10000n, 9950n, 100n, 100n
        );
        expect(r.qualityPassed).toBe(true);
    });

    it("rejects excessive price impact", () => {
        const r = assessAerodromeQuality(
            10000n, 9800n, 100n, 100n
        );
        expect(r.qualityPassed).toBe(false);
    });

    it("rejects unexpected price improvement", () => {
        const r = assessAerodromeQuality(
            10000n, 10200n, 100n, 100n
        );
        expect(r.reasons).toContain(
            "UNEXPECTED_PRICE_IMPROVEMENT"
        );
    });

    it("rejects zero reference input", () => {
        expect(() => assessAerodromeQuality(
            10000n, 9000n, 0n, 100n
        )).toThrow();
    });

    it("rejects zero reference output", () => {
        expect(() => assessAerodromeQuality(
            10000n, 9000n, 100n, 0n
        )).toThrow();
    });

    it("does not claim verified profitability", () => {
        const r = assessAerodromeQuality(
            10000n, 10000n, 100n, 100n
        );
        expect(r.verifiedProfit).toBe(false);
        expect(r.fullInputConsumptionVerified)
            .toBe(false);
    });
});

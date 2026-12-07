import {
    describe,
    it,
    expect
} from "vitest";

import {
    assessQuoteQuality
} from "./quote-quality";

const Q96 = 1n << 96n;

function fixture() {

    return {

        amountIn: 1000000n,

        amountOut: 999000n,

        sqrtPriceX96Before: Q96,

        sqrtPriceX96After: Q96,

        zeroForOne: true,

        initializedTicksCrossed: 0,

        fee: 1000

    };
}

describe("Slipstream quote quality", () => {

    it("accepts expected output", () => {

        expect(
            assessQuoteQuality(fixture()).qualityPassed
        ).toBe(true);

    });

    it("calculates spot output", () => {

        expect(
            assessQuoteQuality(fixture()).spotOutput
        ).toBe(1000000n);

    });

    it("calculates fee-adjusted output", () => {

        expect(
            assessQuoteQuality(fixture())
                .feeAdjustedSpotOutput
        ).toBe(999000n);

    });

    it("rejects excessive price deviation", () => {

        const result = assessQuoteQuality({

            ...fixture(),

            amountOut: 100000n

        });

        expect(result.qualityPassed).toBe(false);

        expect(result.reasons).toContain(
            "EXCESSIVE_PRICE_DEVIATION"
        );

    });

    it("rejects excessive tick crossings", () => {

        const result = assessQuoteQuality({

            ...fixture(),

            initializedTicksCrossed: 101

        });

        expect(result.qualityPassed).toBe(false);

    });

    it("rejects incorrect price direction", () => {

        const result = assessQuoteQuality({

            ...fixture(),

            sqrtPriceX96After: Q96 + 1n

        });

        expect(result.reasons).toContain(
            "INVALID_PRICE_DIRECTION"
        );

    });

    it("rejects zero input", () => {

        expect(() => assessQuoteQuality({

            ...fixture(),

            amountIn: 0n

        })).toThrow();

    });

    it("rejects zero output", () => {

        expect(() => assessQuoteQuality({

            ...fixture(),

            amountOut: 0n

        })).toThrow();

    });

    it("rejects invalid fee", () => {

        expect(() => assessQuoteQuality({

            ...fixture(),

            fee: 1000000

        })).toThrow();

    });

    it("rejects price boundary", () => {

        const result = assessQuoteQuality({

            ...fixture(),

            sqrtPriceX96After: 4295128740n

        });

        expect(result.reasons).toContain(
            "PRICE_BOUNDARY_REACHED"
        );

    });

    it("handles reverse direction", () => {

        const result = assessQuoteQuality({

            ...fixture(),

            zeroForOne: false

        });

        expect(result.qualityPassed).toBe(true);

    });

    it("does not claim full input consumption", () => {

        expect(
            assessQuoteQuality(fixture())
                .fullInputConsumptionVerified
        ).toBe(false);

    });

    it("does not claim verified profit", () => {

        expect(
            assessQuoteQuality(fixture()).verifiedProfit
        ).toBe(false);

    });

});

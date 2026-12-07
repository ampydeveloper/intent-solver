import {
    describe,
    it,
    expect
} from "vitest";

import {
    TOKENS
} from "../../tokens";

import {

    validateQuoteInput,

    validateQuoteOutput

} from "./quote-validation";

function fixture() {

    return {

        tokenIn: TOKENS.USDC.address,

        tokenOut: TOKENS.WETH.address,

        amountIn: 100_000000n,

        tickSpacing: 100,

        blockNumber: 66961043n

    };
}

describe("Slipstream quote input", () => {

    it("accepts valid input", () => {

        expect(
            validateQuoteInput(fixture()).amountIn
        ).toBe(100_000000n);

    });

    it("rejects zero input", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            amountIn: 0n

        })).toThrow();

    });

    it("rejects negative input", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            amountIn: -1n

        })).toThrow();

    });

    it("rejects identical tokens", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            tokenOut: TOKENS.USDC.address

        })).toThrow();

    });

    it("rejects zero spacing", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            tickSpacing: 0

        })).toThrow();

    });

    it("rejects fractional spacing", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            tickSpacing: 1.5

        })).toThrow();

    });

    it("rejects invalid block", () => {

        expect(() => validateQuoteInput({

            ...fixture(),

            blockNumber: 0n

        })).toThrow();

    });

});

describe("Slipstream quote output", () => {

    it("accepts valid output", () => {

        const result = validateQuoteOutput(

            60000000000000000n,

            3000000000000000000n,

            2,

            120000n

        );

        expect(result.amountOut).toBe(
            60000000000000000n
        );

    });

    it("rejects zero output", () => {

        expect(() => validateQuoteOutput(

            0n, 100n, 0, 100000n

        )).toThrow();

    });

    it("rejects invalid price", () => {

        expect(() => validateQuoteOutput(

            100n, 0n, 0, 100000n

        )).toThrow();

    });

    it("rejects negative tick count", () => {

        expect(() => validateQuoteOutput(

            100n, 100n, -1, 100000n

        )).toThrow();

    });

    it("rejects zero gas estimate", () => {

        expect(() => validateQuoteOutput(

            100n, 100n, 0, 0n

        )).toThrow();

    });

});

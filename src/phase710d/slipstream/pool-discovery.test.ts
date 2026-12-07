import {

    describe,

    it,

    expect

} from "vitest";

import {
    TOKENS
} from "../../tokens";

import {
    validateTickSpacings
} from "./factory";

import {
    tokenPairs
} from "./pool-discovery";

describe("Slipstream tick spacing validation", () => {

    it("accepts valid spacings", () => {

        expect(

            validateTickSpacings([
                1, 50, 100, 200, 2000
            ])

        ).toEqual([
            1, 50, 100, 200, 2000
        ]);

    });

    it("sorts tick spacings", () => {

        expect(

            validateTickSpacings([
                200, 1, 50
            ])

        ).toEqual([
            1, 50, 200
        ]);

    });

    it("removes duplicate spacings", () => {

        expect(

            validateTickSpacings([
                1, 1, 50
            ])

        ).toEqual([
            1, 50
        ]);

    });

    it("rejects empty spacings", () => {

        expect(() =>

            validateTickSpacings([])

        ).toThrow();

    });

    it("rejects zero spacing", () => {

        expect(() =>

            validateTickSpacings([0])

        ).toThrow();

    });

    it("rejects negative spacing", () => {

        expect(() =>

            validateTickSpacings([-1])

        ).toThrow();

    });

    it("rejects fractional spacing", () => {

        expect(() =>

            validateTickSpacings([1.5])

        ).toThrow();

    });

    it("rejects excessive spacing", () => {

        expect(() =>

            validateTickSpacings([16384])

        ).toThrow();

    });

    it("rejects excessive spacing count", () => {

        expect(() =>

            validateTickSpacings(
                Array.from(
                    { length: 65 },
                    (_, i) => i + 1
                )
            )

        ).toThrow();

    });

});

describe("Slipstream token pair generation", () => {

    it("creates one pair from two tokens", () => {

        expect(

            tokenPairs([
                TOKENS.USDC,
                TOKENS.WETH
            ])

        ).toHaveLength(1);

    });

    it("creates three pairs from three tokens", () => {

        expect(

            tokenPairs([
                TOKENS.USDC,
                TOKENS.WETH,
                TOKENS.AERO
            ])

        ).toHaveLength(3);

    });

    it("rejects duplicate tokens", () => {

        expect(() =>

            tokenPairs([
                TOKENS.USDC,
                TOKENS.USDC
            ])

        ).toThrow();

    });

    it("rejects a single token", () => {

        expect(() =>

            tokenPairs([
                TOKENS.USDC
            ])

        ).toThrow();

    });

    it("rejects an empty token list", () => {

        expect(() =>

            tokenPairs([])

        ).toThrow();

    });

    it("rejects a zero token address", () => {

        expect(() =>

            tokenPairs([

                TOKENS.USDC,

                {
                    ...TOKENS.WETH,

                    address:
                        "0x0000000000000000000000000000000000000000"
                }

            ])

        ).toThrow();

    });

});


import {

    describe,

    it,

    expect

} from "vitest";

import {

    calculateGasCost,

    calculateNetProfitUsd

} from "./fork-gas";

describe("Phase 6C gas accounting", () => {

    it("includes L2 and L1 fees", () => {

        const result =
            calculateGasCost({

                gasUsed: 100000n,

                gasPriceWei: 1000000000n,

                l1FeeWei: 10000000000000n,

                additionalFeeWei: 0n,

                ethPriceUsd: 3000000000n
            });

        expect(
            result.executionCostWei
        ).toBe(100000000000000n);

        expect(
            result.totalCostWei
        ).toBe(110000000000000n);

        expect(
            result.totalCostUsd
        ).toBe(330000n);
    });

    it("calculates net profit", () => {

        expect(

            calculateNetProfitUsd(

                20000000n,

                1000000n,

                250000n,

                2000000n
            )

        ).toBe(16750000n);
    });

    it("supports negative net profit", () => {

        expect(

            calculateNetProfitUsd(

                1000000n,

                2000000n,

                0n,

                0n
            )

        ).toBe(-1000000n);
    });

    it("rejects negative costs", () => {

        expect(() =>

            calculateNetProfitUsd(

                1000000n,

                -1n,

                0n,

                0n
            )

        ).toThrow();
    });

    it("rejects missing ETH price", () => {

        expect(() =>

            calculateGasCost({

                gasUsed: 100000n,

                gasPriceWei: 1n,

                l1FeeWei: 0n,

                additionalFeeWei: 0n,

                ethPriceUsd: 0n
            })

        ).toThrow();
    });
});

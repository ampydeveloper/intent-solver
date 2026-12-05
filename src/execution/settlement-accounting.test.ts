
import {
    describe,
    it,
    expect
} from "vitest";

import {
    parseUnits
} from "viem";

import {

    accountSettlement,

    type SettlementAccountingInput

} from "./settlement-accounting";

function fixture(): SettlementAccountingInput {

    return {

        generatedOutput:
            parseUnits("0.1", 18),

        requiredOutput:
            parseUnits("0.09", 18),

        executorBalanceBefore:
            parseUnits("0.02", 18),

        executorBalanceAfter:
            parseUnits("0.03", 18),

        outputTokenDecimals: 18,

        outputTokenPriceUsd:
            parseUnits("3000", 6),

        gas: {

            gasUsed: 500000n,

            gasPriceWei: 1000000000n,

            l1FeeWei: 10000000000000n,

            additionalFeeWei: 0n,

            ethPriceUsd:
                parseUnits("3000", 6)
        },

        additionalCostsUsd:
            parseUnits("0.25", 6),

        riskBufferUsd:
            parseUnits("2", 6),

        minimumProfitUsd:
            parseUnits("5", 6)
    };
}

describe("Signed settlement accounting", () => {

    it("verifies actual token surplus", () => {

        const result =
            accountSettlement(fixture());

        expect(
            result.balanceVerified
        ).toBe(true);

        expect(
            result.actualSurplus
        ).toBe(
            parseUnits("0.01", 18)
        );
    });

    it("calculates gross profit", () => {

        const result =
            accountSettlement(fixture());

        expect(
            result.grossProfitUsd
        ).toBe(
            parseUnits("30", 6)
        );
    });

    it("deducts all supplied costs", () => {

        const result =
            accountSettlement(fixture());

        expect(
            result.gasCostUsd
        ).toBe(
            parseUnits("1.53", 6)
        );

        expect(
            result.netProfitUsd
        ).toBe(
            parseUnits("26.22", 6)
        );

        expect(
            result.candidate
        ).toBe(true);
    });

    it("rejects balance mismatch", () => {

        const input = fixture();

        input.executorBalanceAfter =
            parseUnits("0.029", 18);

        const result =
            accountSettlement(input);

        expect(
            result.balanceVerified
        ).toBe(false);

        expect(
            result.candidate
        ).toBe(false);
    });

    it("rejects loss of existing funds", () => {

        const input = fixture();

        input.executorBalanceAfter =
            parseUnits("0.019", 18);

        const result =
            accountSettlement(input);

        expect(
            result.candidate
        ).toBe(false);
    });

    it("rejects insufficient net profit", () => {

        const input = fixture();

        input.minimumProfitUsd =
            parseUnits("100", 6);

        expect(
            accountSettlement(input).candidate
        ).toBe(false);
    });

    it("rejects missing token price", () => {

        const input = fixture();

        input.outputTokenPriceUsd = 0n;

        expect(() =>
            accountSettlement(input)
        ).toThrow();
    });

    it("rejects negative costs", () => {

        const input = fixture();

        input.additionalCostsUsd = -1n;

        expect(() =>
            accountSettlement(input)
        ).toThrow();
    });
});

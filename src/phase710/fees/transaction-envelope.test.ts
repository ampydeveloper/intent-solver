import {
    describe,
    it,
    expect
} from "vitest";

import {
    parseTransaction
} from "viem";

import {
    buildUnsignedEnvelope
} from "./transaction-envelope";

const fixture = {

    to:
        "0x0000000000000000000000000000000000000001" as const,

    data: "0x12345678" as const,

    nonce: 0,

    gas: 500000n,

    maxFeePerGas: 20000000n,

    maxPriorityFeePerGas: 1000000n

};

describe("Unsigned Base transaction", () => {

    it("creates EIP-1559 envelope", () => {

        const tx =
            buildUnsignedEnvelope(fixture);

        expect(tx.startsWith("0x02"))
            .toBe(true);

    });

    it("uses Base chain ID", () => {

        const tx = parseTransaction(
            buildUnsignedEnvelope(fixture)
        );

        expect(tx.chainId).toBe(8453);

    });

    it("preserves transaction calldata", () => {

        const tx = parseTransaction(
            buildUnsignedEnvelope(fixture)
        );

        expect(tx.data).toBe(fixture.data);

    });

    it("preserves gas limit", () => {

        const tx = parseTransaction(
            buildUnsignedEnvelope(fixture)
        );

        expect(tx.gas).toBe(500000n);

    });

    it("rejects invalid nonce", () => {

        expect(() =>
            buildUnsignedEnvelope({
                ...fixture,
                nonce: -1
            })
        ).toThrow();

    });

    it("rejects invalid gas limit", () => {

        expect(() =>
            buildUnsignedEnvelope({
                ...fixture,
                gas: 100n
            })
        ).toThrow();

    });

    it("rejects invalid priority fee", () => {

        expect(() =>
            buildUnsignedEnvelope({
                ...fixture,
                maxPriorityFeePerGas:
                    30000000n
            })
        ).toThrow();

    });

    it("rejects negative gas price", () => {

        expect(() =>
            buildUnsignedEnvelope({
                ...fixture,
                maxFeePerGas: -1n
            })
        ).toThrow();

    });

});

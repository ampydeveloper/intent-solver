import {
    serializeTransaction,
    getAddress,
    isHex,
    type Address,
    type Hex
} from "viem";

import { FEE_CONFIG } from "./config";

export interface EnvelopeInput {

    to: Address;

    data: Hex;

    nonce: number;

    gas: bigint;

    maxFeePerGas: bigint;

    maxPriorityFeePerGas: bigint;

}

export function buildUnsignedEnvelope(
    input: EnvelopeInput
): Hex {

    if (
        !Number.isSafeInteger(input.nonce) ||
        input.nonce < 0
    ) {
        throw new Error("Invalid nonce");
    }

    if (
        input.gas < 21000n ||
        input.gas > 30000000n
    ) {
        throw new Error("Invalid gas limit");
    }

    if (
        input.maxFeePerGas <= 0n ||
        input.maxPriorityFeePerGas < 0n ||
        input.maxPriorityFeePerGas >
            input.maxFeePerGas
    ) {
        throw new Error("Invalid transaction fees");
    }

    if (
        !isHex(input.data, { strict: true }) ||
        input.data.length % 2 !== 0
    ) {
        throw new Error("Invalid transaction data");
    }

    return serializeTransaction({

        type: "eip1559",

        chainId: FEE_CONFIG.chainId,

        to: getAddress(input.to),

        data: input.data,

        nonce: input.nonce,

        gas: input.gas,

        maxFeePerGas:
            input.maxFeePerGas,

        maxPriorityFeePerGas:
            input.maxPriorityFeePerGas,

        value: 0n

    });
}

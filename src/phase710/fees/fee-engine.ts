import type {
    Address,
    Hex
} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import {
    calculateHistoricalGas
} from "../simulation/gas-calculator";

import {
    assertHistoricalSimulation
} from "../simulation/config";

import {
    buildUnsignedEnvelope
} from "./transaction-envelope";

import {
    verifyGasOracle,
    estimateL1Fee,
    estimateOperatorFee
} from "./base-gas-oracle";

import { FEE_CONFIG } from "./config";

export interface FeeEngineInput {

    blockNumber: bigint;

    blockHash: string;

    executor: Address;

    calldata: Hex;

    nonce: number;

    measuredCallGas: bigint;

    ethPriceUsdc: bigint;

}

function ceilDiv(
    a: bigint,
    b: bigint
): bigint {

    return (a + b - 1n) / b;

}

export async function estimateHistoricalFees(
    input: FeeEngineInput
) {

    assertHistoricalSimulation();

    if (
        input.blockNumber <= 0n ||
        input.measuredCallGas <= 0n ||
        input.ethPriceUsdc <= 0n
    ) {
        throw new Error("Invalid fee input");
    }

    await verifyGasOracle(
        input.blockNumber
    );

    const block = await publicClient.getBlock({

        blockNumber: input.blockNumber

    });

    if (
        block.hash?.toLowerCase() !==
        input.blockHash.toLowerCase()
    ) {
        throw new Error("Block hash mismatch");
    }

    if (block.baseFeePerGas === null) {

        throw new Error(
            "Historical base fee unavailable"
        );

    }

    const estimatedGasUsed =

        input.measuredCallGas +

        FEE_CONFIG.gasOverhead;

    const gasLimit = ceilDiv(

        estimatedGasUsed *
        (10000n + FEE_CONFIG.gasBufferBps),

        10000n

    );

    const maxFeePerGas =

        block.baseFeePerGas * 2n +

        FEE_CONFIG.priorityFeePerGas;

    const envelope = buildUnsignedEnvelope({

        to: input.executor,

        data: input.calldata,

        nonce: input.nonce,

        gas: gasLimit,

        maxFeePerGas,

        maxPriorityFeePerGas:
            FEE_CONFIG.priorityFeePerGas

    });

    const [l1FeeWei, operatorFeeWei] =
        await Promise.all([

            estimateL1Fee(
                envelope,
                input.blockNumber
            ),

            estimateOperatorFee(
                estimatedGasUsed,
                input.blockNumber
            )

        ]);

    const fees = calculateHistoricalGas({

        callGas:
            input.measuredCallGas,

        transactionOverheadGas:
            FEE_CONFIG.gasOverhead,

        baseFeePerGas:
            block.baseFeePerGas,

        priorityFeePerGas:
            FEE_CONFIG.priorityFeePerGas,

        l1FeeWei,

        operatorFeeWei,

        ethPriceUsdc:
            input.ethPriceUsdc

    });

    const bufferedCostUsdc =

        fees.totalCostUsdc === null

            ? null

            : ceilDiv(

                fees.totalCostUsdc *
                (10000n + FEE_CONFIG.feeBufferBps),

                10000n

            );

    const confirmed = await publicClient.getBlock({

        blockNumber: input.blockNumber

    });

    if (
        confirmed.hash?.toLowerCase() !==
        input.blockHash.toLowerCase()
    ) {

        throw new Error(
            "Historical block changed"
        );

    }

    return {

        ...fees,

        blockNumber: input.blockNumber,

        blockHash: input.blockHash,

        gasLimit,

        maxFeePerGas,

        bufferedCostUsdc,

        envelopeBytes:
            (envelope.length - 2) / 2,

        complete:
            fees.complete,

        estimated: true,

        verifiedProfit: false,

        source:
            "Historical oracle and hypothetical transaction"

    };

}


import { CosignedV3DutchOrder }
    from "@uniswap/uniswapx-sdk";

import {
    getAddress,
    zeroAddress,
    type Address
} from "viem";

import type {
    RawOrder,
    NormalizedOrder
} from "./types";

const BASE_REACTOR = getAddress(
    "0x000000008a8330b5d1f43a62bf4c673a49f27ba0"
);

const MAX_UINT256 = (1n << 256n) - 1n;

export function decodeOrder(
    raw: RawOrder,
    blockNumber: bigint,
    blockTimestamp: bigint
): NormalizedOrder | null {

    try {

        if (
            raw.chainId !== 8453 ||
            raw.type !== "Dutch_V3"
        ) {
            return null;
        }

        const order = CosignedV3DutchOrder.parse(
            raw.encodedOrder,
            raw.chainId
        );

        const info = order.info;

        const reactor = getAddress(info.reactor);

        if (reactor !== BASE_REACTOR) {
            return null;
        }

        if (
            order.hash().toLowerCase() !==
            raw.orderHash.toLowerCase()
        ) {
            return null;
        }

        if (
            BigInt(info.deadline) <= blockTimestamp
        ) {
            return null;
        }

        const decayStartBlock =
            Number(info.cosignerData.decayStartBlock);

        const exclusiveFiller = getAddress(
            info.cosignerData.exclusiveFiller
        );

        // Conservative policy:
        // Do not participate in exclusive periods.
        if (
            exclusiveFiller !== zeroAddress &&
            blockNumber <= BigInt(decayStartBlock)
        ) {
            return null;
        }

        // Resolve using the SDK's block-based model.
        const resolved = order.resolve({
            timestamp: Number(blockTimestamp),
            blockNumber: Number(blockNumber)
        });

        if (resolved.outputs.length === 0) {
            return null;
        }

        const tokenIn = getAddress(
            resolved.input.token
        );

        const tokenOut = getAddress(
            resolved.outputs[0].token
        );

        // Phase 3 supports outputs denominated
        // in one token only.
        let requiredOutput = 0n;

        for (const output of resolved.outputs) {

            if (
                getAddress(output.token) !== tokenOut
            ) {
                return null;
            }

            const amount = BigInt(
                output.amount.toString()
            );

            if (amount === MAX_UINT256) {
                return null;
            }

            requiredOutput += amount;
        }

        const amountIn = BigInt(
            resolved.input.amount.toString()
        );

        return {
            id: raw.orderHash,
            chainId: raw.chainId,

            reactor,
            swapper: getAddress(info.swapper),

            tokenIn,
            tokenOut,

            amountIn,
            requiredOutput,

            deadline: info.deadline,
            decayStartBlock,
            exclusiveFiller,

            encodedOrder: raw.encodedOrder,
            signature: raw.signature,

            blockNumber,
            observedAt: Date.now()
        };

    } catch (error) {

        console.warn(
            "Order decoding failed:",
            raw.orderHash,
            error instanceof Error
                ? error.message
                : String(error)
        );

        return null;
    }
}

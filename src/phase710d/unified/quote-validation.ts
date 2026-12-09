import { getAddress, zeroAddress } from "viem";

import type { PoolEdge } from "../routing/types";

import { UNIFIED_CONFIG } from "./config";

export function validateQuoteRequest(
    edge: PoolEdge,
    amountIn: bigint,
    blockNumber: bigint,
    blockHash: string
): void {

    if (
        amountIn <= 0n ||
        amountIn >= (1n << 255n) ||
        blockNumber <= 0n
    ) {
        throw new Error("Invalid quote amount or block");
    }

    if (
        edge.blockNumber !== blockNumber ||
        edge.blockHash.toLowerCase() !==
            blockHash.toLowerCase() ||
        !/^0x[a-fA-F0-9]{64}$/.test(blockHash)
    ) {
        throw new Error("Quote snapshot mismatch");
    }

    const tokenIn = getAddress(edge.tokenIn);
    const tokenOut = getAddress(edge.tokenOut);
    const pool = getAddress(edge.pool);
    const factory = getAddress(edge.factory);

    if (
        tokenIn === tokenOut ||
        tokenIn === zeroAddress ||
        tokenOut === zeroAddress ||
        pool === zeroAddress ||
        factory === zeroAddress
    ) {
        throw new Error("Invalid pool or token address");
    }

    switch (edge.protocol) {

        case "Uniswap V3":

            if (
                factory !== UNIFIED_CONFIG.uniswap.factory ||
                edge.feeTier === undefined ||
                !UNIFIED_CONFIG.uniswap.feeTiers.includes(
                    edge.feeTier
                )
            ) {
                throw new Error("Invalid Uniswap edge");
            }

            break;

        case "Aerodrome":

            if (
                factory !== UNIFIED_CONFIG.aerodrome.factory ||
                typeof edge.stable !== "boolean"
            ) {
                throw new Error("Invalid Aerodrome edge");
            }

            break;

        case "Aerodrome Slipstream":

            if (
                !Number.isInteger(edge.tickSpacing) ||
                edge.tickSpacing! <= 0 ||
                edge.tickSpacing! > 16383
            ) {
                throw new Error("Invalid Slipstream edge");
            }

            break;

        default:

            throw new Error("Unsupported protocol");
    }
}

export function validatePoolOutput(
    amountOut: bigint
): void {

    if (
        amountOut <= 0n ||
        amountOut >= (1n << 256n)
    ) {
        throw new Error("Invalid pool output");
    }
}

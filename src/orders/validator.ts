
import {
    CosignedV3DutchOrder
} from "@uniswap/uniswapx-sdk";

import {
    getAddress,
    zeroAddress,
    parseAbi
} from "viem";

import { publicClient }
    from "../blockchain/client";

import { TOKENS } from "../tokens";

import type {
    NormalizedOrder
} from "./types";

const PERMIT2 = getAddress(
    "0x000000000022d473030f116ddee9f6b43ac78ba3"
);

const ERC20_ABI = parseAbi([
    "function balanceOf(address owner) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)"
]);

const PERMIT2_ABI = parseAbi([
    "function nonceBitmap(address owner, uint256 wordPos) view returns (uint256)"
]);

export function validateBasicOrder(
    order: NormalizedOrder
): boolean {

    if (order.chainId !== 8453) {
        return false;
    }

    if (
        order.deadline <=
        Math.floor(Date.now() / 1000)
    ) {
        return false;
    }

    if (
        order.amountIn <= 0n ||
        order.requiredOutput <= 0n
    ) {
        return false;
    }

    if (
        order.tokenIn === order.tokenOut ||
        order.swapper === zeroAddress
    ) {
        return false;
    }

    const supported = Object.values(TOKENS).map(
        token => token.address.toLowerCase()
    );

    if (
        !supported.includes(
            order.tokenIn.toLowerCase()
        ) ||
        !supported.includes(
            order.tokenOut.toLowerCase()
        )
    ) {
        return false;
    }

    return true;
}

export async function validateOnChain(
    order: NormalizedOrder
): Promise<boolean> {

    try {

        const parsed = CosignedV3DutchOrder.parse(
            order.encodedOrder,
            order.chainId
        );

        // Initial EOA signature verification.
        // Contract-wallet signatures are not
        // supported in this prototype.
        const signer = getAddress(
            parsed.getSigner(order.signature)
        );

        if (signer !== order.swapper) {
            return false;
        }

        // Skip orders with custom validation logic
        // until full reactor simulation is added.
        if (
            getAddress(
                parsed.info.additionalValidationContract
            ) !== zeroAddress
        ) {
            return false;
        }

        const nonce = BigInt(
            parsed.info.nonce.toString()
        );

        const wordPosition = nonce >> 8n;

        const bitPosition = nonce & 255n;

        const [balance, allowance, bitmap] =
            await Promise.all([

                publicClient.readContract({
                    address: order.tokenIn,
                    abi: ERC20_ABI,
                    functionName: "balanceOf",
                    args: [order.swapper],
                    blockNumber: order.blockNumber
                }),

                publicClient.readContract({
                    address: order.tokenIn,
                    abi: ERC20_ABI,
                    functionName: "allowance",
                    args: [order.swapper, PERMIT2],
                    blockNumber: order.blockNumber
                }),

                publicClient.readContract({
                    address: PERMIT2,
                    abi: PERMIT2_ABI,
                    functionName: "nonceBitmap",
                    args: [
                        order.swapper,
                        wordPosition
                    ],
                    blockNumber: order.blockNumber
                })
            ]);

        const nonceUsed =
            (bitmap & (1n << bitPosition)) !== 0n;

        if (nonceUsed) {
            return false;
        }

        if (balance < order.amountIn) {
            return false;
        }

        if (allowance < order.amountIn) {
            return false;
        }

        return true;

    } catch (error) {

        console.warn(
            "Order validation failed:",
            order.id,
            error instanceof Error
                ? error.message
                : String(error)
        );

        return false;
    }
}

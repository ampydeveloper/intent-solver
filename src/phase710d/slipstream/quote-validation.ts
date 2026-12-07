import {
    getAddress,
    zeroAddress,
    type Address
} from "viem";

export interface QuoteInput {

    tokenIn: Address;

    tokenOut: Address;

    amountIn: bigint;

    tickSpacing: number;

    blockNumber: bigint;

}

export function validateQuoteInput(
    input: QuoteInput
) {

    const tokenIn = getAddress(input.tokenIn);

    const tokenOut = getAddress(input.tokenOut);

    if (
        tokenIn === zeroAddress ||
        tokenOut === zeroAddress
    ) {
        throw new Error("Zero token address");
    }

    if (tokenIn === tokenOut) {
        throw new Error("Identical tokens");
    }

    if (
        input.amountIn <= 0n ||
        input.amountIn > (1n << 255n) - 1n
    ) {
        throw new Error("Invalid input amount");
    }

    if (
        !Number.isInteger(input.tickSpacing) ||
        input.tickSpacing <= 0 ||
        input.tickSpacing > 16383
    ) {
        throw new Error("Invalid tick spacing");
    }

    if (input.blockNumber <= 0n) {
        throw new Error("Invalid block number");
    }

    return {

        ...input,

        tokenIn,

        tokenOut

    };
}

export function validateQuoteOutput(

    amountOut: bigint,

    sqrtPriceX96After: bigint,

    initializedTicksCrossed: number,

    gasEstimate: bigint

) {

    if (amountOut <= 0n) {
        throw new Error("Zero quote output");
    }

    if (sqrtPriceX96After <= 0n) {
        throw new Error("Invalid post-swap price");
    }

    if (
        !Number.isSafeInteger(initializedTicksCrossed) ||
        initializedTicksCrossed < 0
    ) {
        throw new Error("Invalid tick crossing count");
    }

    if (gasEstimate <= 0n) {
        throw new Error("Invalid quote gas estimate");
    }

    return {

        amountOut,

        sqrtPriceX96After,

        initializedTicksCrossed,

        gasEstimate

    };
}

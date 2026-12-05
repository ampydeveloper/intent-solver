
import { parseAbi } from "viem";
import { publicClient } from "../blockchain/client";
import type { Token } from "../tokens";

const QUOTER =
    "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a";

const QUOTER_ABI = parseAbi([
    "function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)"
]);

export async function getUniswapQuote(
    tokenIn: Token,
    tokenOut: Token,
    amountIn: bigint,
    blockNumber: bigint
) {
    const feeTiers = [100, 500, 3000, 10000];

    const results = await Promise.allSettled(
        feeTiers.map(async fee => {

            const { result } =
                await publicClient.simulateContract({
                    address: QUOTER,
                    abi: QUOTER_ABI,
                    functionName: "quoteExactInputSingle",
                    args: [{
                        tokenIn: tokenIn.address,
                        tokenOut: tokenOut.address,
                        amountIn,
                        fee,
                        sqrtPriceLimitX96: 0n
                    }],
                    blockNumber
                });

            return {
                dex: "Uniswap V3",
                amountOut: result[0],
                feeTier: fee,
                quoteGasEstimate: result[3],
                blockNumber
            };
        })
    );

    const quotes = results.flatMap(result =>
        result.status === "fulfilled" &&
        result.value.amountOut > 0n
            ? [result.value]
            : []
    );

    quotes.sort((a, b) =>
        a.amountOut > b.amountOut ? -1 :
        a.amountOut < b.amountOut ? 1 : 0
    );

    return quotes[0] ?? null;
}

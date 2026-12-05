
import { parseAbi } from "viem";
import { publicClient } from "../blockchain/client";
import type { Token } from "../tokens";

const ROUTER =
    "0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43";

const FACTORY =
    "0x420DD381b31aEf6683db6B902084cB0FFECe40Da";

const ROUTER_ABI = parseAbi([
    "function getAmountsOut(uint256 amountIn, (address from, address to, bool stable, address factory)[] routes) view returns (uint256[] amounts)"
]);

export async function getAerodromeQuote(
    tokenIn: Token,
    tokenOut: Token,
    amountIn: bigint,
    blockNumber: bigint
) {

    const results = await Promise.allSettled(
        [false, true].map(async stable => {

            const amounts =
                await publicClient.readContract({
                    address: ROUTER,
                    abi: ROUTER_ABI,
                    functionName: "getAmountsOut",
                    args: [
                        amountIn,
                        [{
                            from: tokenIn.address,
                            to: tokenOut.address,
                            stable,
                            factory: FACTORY
                        }]
                    ],
                    blockNumber
                });

            return {
                dex: "Aerodrome",
                amountOut: amounts[amounts.length - 1],
                stable,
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

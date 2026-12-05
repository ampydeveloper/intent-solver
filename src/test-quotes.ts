
import { parseUnits, formatUnits } from "viem";
import { TOKENS } from "./tokens";
import { publicClient } from "./blockchain/client";
import { getUniswapQuote } from "./dex/uniswap";
import { getAerodromeQuote } from "./dex/aerodrome";

async function main() {

    const tokenIn = TOKENS.USDC;
    const tokenOut = TOKENS.WETH;

    const amountIn = parseUnits(
        "1000",
        tokenIn.decimals
    );

    const blockNumber =
        await publicClient.getBlockNumber();

    console.log("Fetching live DEX quotes...");
    console.log("Block:", blockNumber.toString());
    console.log("Input: 1000 USDC");
    console.log("--------------------------");

    const [uniswap, aerodrome] = await Promise.all([
        getUniswapQuote(
            tokenIn,
            tokenOut,
            amountIn,
            blockNumber
        ),
        getAerodromeQuote(
            tokenIn,
            tokenOut,
            amountIn,
            blockNumber
        )
    ]);

    if (uniswap) {
        console.log(
            "Uniswap:",
            formatUnits(
                uniswap.amountOut,
                tokenOut.decimals
            ),
            tokenOut.symbol
        );
    } else {
        console.log("Uniswap: No valid quote");
    }

    if (aerodrome) {
        console.log(
            "Aerodrome:",
            formatUnits(
                aerodrome.amountOut,
                tokenOut.decimals
            ),
            tokenOut.symbol
        );
    } else {
        console.log("Aerodrome: No valid quote");
    }

    if (uniswap && aerodrome) {

        const best =
            uniswap.amountOut >= aerodrome.amountOut
                ? uniswap
                : aerodrome;

        console.log("--------------------------");
        console.log("Best gross quote:", best.dex);
    }
}

main().catch(console.error);

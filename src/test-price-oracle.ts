
import { formatUnits, parseUnits } from "viem";

import { publicClient } from "./blockchain/client";
import { TOKENS } from "./tokens";

import { QuoteEngine } from "./routing/quote-engine";
import { PriceOracle } from "./routing/price-oracle";

async function main() {

    console.log("========================");
    console.log("PRICE ORACLE TEST");
    console.log("Mode: READ ONLY");
    console.log("========================");

    const chainId = await publicClient.getChainId();

    console.log("Chain ID:", chainId);

    if (chainId !== 8453) {
        throw new Error(
            `Expected Base Mainnet (8453), got ${chainId}`
        );
    }

    const block = await publicClient.getBlock();

    if (block.number === null) {
        throw new Error("Missing block number");
    }

    console.log(
        "Block:",
        block.number.toString()
    );

    const engine = new QuoteEngine(
        block.number
    );

    const oracle = new PriceOracle(engine);

    let failed = false;

    for (const token of Object.values(TOKENS)) {

        try {

            const price =
                await oracle.getUsdPrice(token);

            console.log(
                `${token.symbol}/USD:`,
                formatUnits(price, 6)
            );

        } catch (error) {

            failed = true;

            console.error(
                `Failed to price ${token.symbol}:`,
                error instanceof Error
                    ? error.message
                    : "Unknown error"
            );
        }
    }

    const amount = parseUnits("0.1", 18);

    const usdValue = await oracle.tokenToUsd(
        amount,
        TOKENS.WETH
    );

    console.log(
        "0.1 WETH reference value:",
        formatUnits(usdValue, 6)
    );

    console.log("No transactions submitted.");

    if (failed) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(error);

    process.exitCode = 1;
});

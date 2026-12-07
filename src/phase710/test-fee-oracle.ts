import "dotenv/config";

import {
    publicClient
} from "../blockchain/client";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    estimateHistoricalFees
} from "./fees/fee-engine";

import {
    getUniswapQuote
} from "../dex/uniswap";

import {
    getAerodromeQuote
} from "../dex/aerodrome";

import { TOKENS } from "../tokens";

import {
    FEE_CONFIG
} from "./fees/config";

async function main() {

    assertHistoricalSimulation();

    const blockNumber = BigInt(
        process.argv[2] || "66961043"
    );

    const block = await publicClient.getBlock({

        blockNumber

    });

    if (!block.hash) {
        throw new Error("Missing block hash");
    }

    const quotes = await Promise.all([

        getUniswapQuote(
            TOKENS.WETH,
            TOKENS.USDC,
            10n ** 18n,
            blockNumber
        ),

        getAerodromeQuote(
            TOKENS.WETH,
            TOKENS.USDC,
            10n ** 18n,
            blockNumber
        )

    ]);

    const prices = quotes
        .filter(q =>
            q !== null &&
            q.blockNumber === blockNumber &&
            q.amountOut > 0n
        )
        .map(q => q!.amountOut);

    if (prices.length !== 2) {
        throw new Error(
            "Missing historical ETH price references"
        );
    }

    const high = prices[0] > prices[1]
        ? prices[0]
        : prices[1];

    const low = prices[0] < prices[1]
        ? prices[0]
        : prices[1];

    if (
        (high - low) * 10000n >
        low * FEE_CONFIG.maximumPriceDeviationBps
    ) {
        throw new Error(
            "Historical price disagreement"
        );
    }

    const result = await estimateHistoricalFees({

        blockNumber,

        blockHash: block.hash,

        // Diagnostic envelope only.
        // Not a deployed arbitrage executor.
        executor:
            "0x0000000000000000000000000000000000000001",

        calldata: "0x12345678",

        nonce: 0,

        measuredCallGas: 450761n,

        ethPriceUsdc: high

    });

    console.log(
        JSON.stringify({

            ...result,

            diagnosticOnly: true,

            usableForTradingDecision: false

        }, (_, value) =>

            typeof value === "bigint"

                ? value.toString()

                : value,

        2)
    );

}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

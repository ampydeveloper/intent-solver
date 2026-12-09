import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    mkdir,
    readFile,
    writeFile
} from "node:fs/promises";

import {
    getAddress,
    parseUnits,
    formatUnits
} from "viem";

import {
    TOKENS
} from "../tokens";

import {
    publicClient
} from "../blockchain/client";

import {
    assertHistoricalSimulation
} from "../phase710/simulation/config";

import {
    loadQuoterDeployments
} from "./slipstream/quoter-config";

import {
    getSlipstreamQuote
} from "./slipstream/quoter";

import {
    verifyQuoter
} from "./slipstream/quoter-verifier";

import {
    assessQuoteQuality
} from "./slipstream/quote-quality";

import {
    safeError
} from "./slipstream/rpc-retry";

const TOKENS_LIST = [

    TOKENS.USDC,

    TOKENS.WETH,

    TOKENS.AERO

];

const SIZES: Record<string, string[]> = {

    USDC: ["100", "250", "500"],

    WETH: ["0.05", "0.1", "0.25"],

    AERO: ["100", "300", "1000"]

};

function json(value: unknown) {

    return JSON.stringify(

        value,

        (_, v) =>
            typeof v === "bigint"
                ? v.toString()
                : v,

        2

    );
}

async function main() {

    assertHistoricalSimulation();

    const filename = process.argv[2];

    if (!filename) {
        throw new Error("Pool state file required");
    }

    const source = JSON.parse(
        await readFile(filename, "utf8")
    );

    if (
        !Array.isArray(source.pools) ||
        source.pools.length === 0 ||
        source.pools.length > 500 ||
        source.summary.errors !== 0 ||
        source.summary.discoveryErrors !== 0
    ) {
        throw new Error("Invalid pool snapshot");
    }

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const blockNumber = BigInt(
        source.summary.blockNumber
    );

    const block = await publicClient.getBlock({

        blockNumber

    });

    if (block.hash !== source.summary.blockHash) {
        throw new Error("Block hash mismatch");
    }

    const deployments = loadQuoterDeployments();

    if (deployments.length !== 3) {
        throw new Error("Three Quoters required");
    }

    for (const deployment of deployments) {

        await verifyQuoter(

            deployment,

            blockNumber

        );

    }

    const quotes = [];

    const errors = [];

    let attempted = 0;

    for (const pool of source.pools) {

        if (
            pool.active !== true ||
            pool.unlocked !== true
        ) {
            continue;
        }

        if (BigInt(pool.blockNumber) !== blockNumber) {
            throw new Error("Pool block mismatch");
        }

        const token0 = TOKENS_LIST.find(token =>

            getAddress(token.address) ===
            getAddress(pool.token0)

        );

        const token1 = TOKENS_LIST.find(token =>

            getAddress(token.address) ===
            getAddress(pool.token1)

        );

        if (!token0 || !token1) {
            throw new Error("Unsupported token");
        }

        const deployment = deployments.find(item =>

            item.factory === getAddress(pool.factory)

        );

        if (!deployment) {
            throw new Error("Missing pool Quoter");
        }

        const directions = [

            {

                from: token0,

                to: token1,

                zeroForOne: true

            },

            {

                from: token1,

                to: token0,

                zeroForOne: false

            }

        ];

        for (const direction of directions) {

            const sizes = SIZES[direction.from.symbol];

            for (const size of sizes) {

                attempted++;

                try {

                    const amountIn = parseUnits(

                        size,

                        direction.from.decimals

                    );

                    const quote = await getSlipstreamQuote(

                        deployment,

                        getAddress(pool.address),

                        {

                            tokenIn:
                                direction.from.address,

                            tokenOut:
                                direction.to.address,

                            amountIn,

                            tickSpacing:
                                pool.tickSpacing,

                            blockNumber

                        }

                    );

                    const quality = assessQuoteQuality({

                        amountIn,

                        amountOut: quote.amountOut,

                        sqrtPriceX96Before:
                            BigInt(pool.sqrtPriceX96),

                        sqrtPriceX96After:
                            quote.sqrtPriceX96After,

                        zeroForOne:
                            direction.zeroForOne,

                        initializedTicksCrossed:
                            quote.initializedTicksCrossed,

                        fee: pool.fee

                    });

                    quotes.push({

                        ...quote,

                        tokenInSymbol:
                            direction.from.symbol,

                        tokenOutSymbol:
                            direction.to.symbol,

                        fee: pool.fee,

                        quality

                    });

                    console.log({

                        pair:
                            direction.from.symbol +
                            "/" +
                            direction.to.symbol,

                        pool: quote.pool,

                        input: size,

                        output: formatUnits(

                            quote.amountOut,

                            direction.to.decimals

                        ),

                        deviationBps:
                            quality.deviationBps.toString(),

                        qualityPassed:
                            quality.qualityPassed

                    });

                } catch (error) {

                    errors.push({

                        pool: pool.address,

                        from: direction.from.symbol,

                        to: direction.to.symbol,

                        size,

                        reason: safeError(error)

                    });

                }
            }
        }
    }

    const finalBlock = await publicClient.getBlock({

        blockNumber

    });

    if (finalBlock.hash !== block.hash) {
        throw new Error("Historical block changed");
    }

    await mkdir("data/phase710d", {

        recursive: true

    });

    const outputFile =

        `data/phase710d/bidirectional-${blockNumber}-${Date.now()}.json`;

    const summary = {

        blockNumber,

        blockHash: block.hash,

        attempted,

        successfulQuotes: quotes.length,

        qualityPassed: quotes.filter(
            quote => quote.quality.qualityPassed
        ).length,

        qualityRejected: quotes.filter(
            quote => !quote.quality.qualityPassed
        ).length,

        errors: errors.length,

        simulationOnly: true,

        executedTrades: 0,

        verifiedProfit: false

    };

    await writeFile(

        outputFile,

        json({

            summary,

            quotes,

            errors

        }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    if (
        quotes.length === 0 ||
        errors.length > 0
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {

    mkdir,

    readFile,

    writeFile

} from "node:fs/promises";

import {

    getAddress,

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
    verifyQuoter
} from "./slipstream/quoter-verifier";

import {
    getSlipstreamQuote
} from "./slipstream/quoter";

import {
    safeError
} from "./slipstream/rpc-retry";

const SIZES = [

    100n,

    250n,

    500n,

    1000n,

    2500n,

    5000n,

    10000n

];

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
        source.pools.length > 500
    ) {
        throw new Error("Invalid pool state file");
    }

    if (
        source.summary.errors !== 0 ||
        source.summary.discoveryErrors !== 0
    ) {
        throw new Error("Incomplete pool state snapshot");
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

    if (deployments.length === 0) {
        throw new Error("No Quoter deployments configured");
    }

    for (const deployment of deployments) {

        const verified = await verifyQuoter(

            deployment,

            blockNumber

        );

        console.log("VERIFIED QUOTER", json(verified));

    }

    const usdc = getAddress(TOKENS.USDC.address);

    const quotes = [];

    const errors = [];

    let attempted = 0;

    let skippedPools = 0;

    for (const pool of source.pools) {

        if (
            pool.active !== true ||
            pool.unlocked !== true
        ) {
            continue;
        }

        const token0 = getAddress(pool.token0);

        const token1 = getAddress(pool.token1);

        if (
            token0 !== usdc &&
            token1 !== usdc
        ) {
            continue;
        }

        const tokenOut =
            token0 === usdc ? token1 : token0;

        const outputToken = [

            TOKENS.WETH,

            TOKENS.AERO

        ].find(token =>

            getAddress(token.address) === tokenOut

        );

        if (!outputToken) {
            continue;
        }

        const deployment = deployments.find(item =>

            item.factory === getAddress(pool.factory)

        );

        if (!deployment) {

            skippedPools++;

            continue;

        }

        for (const size of SIZES) {

            attempted++;

            try {

                const quote = await getSlipstreamQuote(

                    deployment,

                    getAddress(pool.address),

                    {

                        tokenIn: usdc,

                        tokenOut,

                        amountIn: size * 1000000n,

                        tickSpacing: pool.tickSpacing,

                        blockNumber

                    }

                );

                quotes.push({

                    ...quote,

                    tokenOutSymbol: outputToken.symbol,

                    feeBps: pool.feeBps

                });

                console.log({

                    factory: deployment.name,

                    pool: quote.pool,

                    inputUSDC: size.toString(),

                    output: formatUnits(

                        quote.amountOut,

                        outputToken.decimals

                    ),

                    token: outputToken.symbol,

                    tickSpacing: quote.tickSpacing,

                    ticksCrossed:
                        quote.initializedTicksCrossed

                });

            } catch (error) {

                errors.push({

                    pool: pool.address,

                    inputUSDC: size.toString(),

                    reason: safeError(error)

                });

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

        `data/phase710d/quotes-${blockNumber}-${Date.now()}.json`;

    const summary = {

        blockNumber,

        blockHash: block.hash,

        verifiedQuoters: deployments.length,

        attempted,

        successfulQuotes: quotes.length,

        skippedPools,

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
        errors.length > 0 ||
        skippedPools > 0
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

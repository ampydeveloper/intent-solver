import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    readFile,
    writeFile,
    mkdir
} from "node:fs/promises";

import {
    getAddress
} from "viem";

import {
    publicClient
} from "../blockchain/client";

import {
    assertHistoricalSimulation
} from "../phase710/simulation/config";

import {
    readPoolState
} from "./slipstream/pool-state";

import {
    safeError
} from "./slipstream/rpc-retry";

import {
    SLIPSTREAM_CONFIG
} from "./slipstream/config";

function json(value: unknown): string {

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
        throw new Error("Discovery filename required");
    }

    const source = JSON.parse(
        await readFile(filename, "utf8")
    );

    if (
        !Array.isArray(source.pools) ||
        source.pools.length === 0 ||
        source.pools.length > 500
    ) {
        throw new Error("Invalid pool discovery file");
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
        throw new Error("Historical block hash mismatch");
    }

    const results = [];

    const errors = [];

    for (const pool of source.pools) {

        if (
            pool.verified !== true ||
            pool.activeLiquidity !== true
        ) {
            continue;
        }

        try {

            const factory = getAddress(pool.factory);

            if (
                !SLIPSTREAM_CONFIG.factories.some(
                    item => item.address === factory
                )
            ) {
                throw new Error("Unknown pool factory");
            }

            if (
                BigInt(pool.blockNumber) !== blockNumber
            ) {
                throw new Error("Pool block mismatch");
            }

            const state = await readPoolState(

                getAddress(pool.address),

                blockNumber

            );

            if (state.factory !== factory) {
                throw new Error("Factory mismatch");
            }

            if (
                state.tickSpacing !== pool.tickSpacing
            ) {
                throw new Error("Tick spacing mismatch");
            }

            if (
                state.liquidity !== BigInt(pool.liquidity)
            ) {
                throw new Error("Historical liquidity mismatch");
            }

            results.push({

                ...state,

                token0: pool.token0,

                token1: pool.token1

            });

            console.log({

                pool: state.address,

                feeBps: state.feeBps,

                tick: state.tick,

                active: state.active

            });

        } catch (error) {

            errors.push({

                pool: pool.address,

                reason: safeError(error)

            });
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

        `data/phase710d/pool-states-${blockNumber}-${Date.now()}.json`;

    const summary = {

        blockNumber,

        blockHash: block.hash,

        discovered: source.pools.length,

        discoveryErrors: source.summary.errors,

        inspected: results.length,

        errors: errors.length,

        simulationOnly: true,

        verifiedProfit: false

    };

    await writeFile(

        outputFile,

        json({

            summary,

            pools: results,

            errors

        }),

        { mode: 0o600 }

    );

    console.table(

        results.map(pool => ({

            pool: pool.address,

            spacing: pool.tickSpacing,

            feeBps: pool.feeBps,

            tick: pool.tick,

            liquidity: pool.liquidity.toString(),

            unlocked: pool.unlocked

        }))

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    if (
        errors.length > 0 ||
        results.length === 0 ||
        source.summary.errors > 0
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

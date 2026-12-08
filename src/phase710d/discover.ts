import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    mkdir,
    writeFile
} from "node:fs/promises";

import {
    publicClient
} from "../blockchain/client";

import {
    TOKENS
} from "../tokens";

import {
    assertHistoricalSimulation
} from "../phase710/simulation/config";

import {
    SLIPSTREAM_CONFIG
} from "./slipstream/config";

import {

    verifyFactory,

    getRegisteredFactories

} from "./slipstream/factory";

import {
    discoverFactoryPools
} from "./slipstream/pool-discovery";

import {
    safeError
} from "./slipstream/rpc-retry";

import type {

    VerifiedFactory,

    DiscoveredPool,

    DiscoveryError

} from "./slipstream/types";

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

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const blockNumber = BigInt(
        process.argv[2] ?? "66961043"
    );

    if (blockNumber <= 0n) {
        throw new Error("Invalid block");
    }

    const block = await publicClient.getBlock({

        blockNumber

    });

    if (!block.hash) {
        throw new Error("Missing block hash");
    }

    const registered = await getRegisteredFactories(
        blockNumber
    );

    console.log("REGISTERED FACTORIES");

    console.table(
        registered.map(address => ({ address }))
    );

    const factories: VerifiedFactory[] = [];

    const pools: DiscoveredPool[] = [];

    const errors: DiscoveryError[] = [];

    const tokens = [

        TOKENS.USDC,

        TOKENS.WETH,

        TOKENS.AERO

    ];

    let checked = 0;

    let missing = 0;

    for (const candidate of SLIPSTREAM_CONFIG.factories) {

        try {

            const factory = await verifyFactory(

                candidate.name,

                candidate.address,

                blockNumber

            );

            factories.push(factory);

            console.log("VERIFIED FACTORY");

            console.log(json(factory));

            const result = await discoverFactoryPools(

                factory,

                tokens

            );

            checked += result.checked;

            missing += result.missing;

            pools.push(...result.pools);

            errors.push(...result.errors);

        } catch (error) {

            errors.push({

                factory: candidate.address,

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

    const uniquePools = [

        ...new Map(

            pools.map(pool => [

                pool.address.toLowerCase(),

                pool

            ])

        ).values()

    ];

    console.log("DISCOVERED SLIPSTREAM POOLS");

    console.table(

        uniquePools.map(pool => ({

            factory: pool.factory,

            pool: pool.address,

            token0: pool.token0,

            token1: pool.token1,

            spacing: pool.tickSpacing,

            liquidity: pool.liquidity.toString(),

            active: pool.activeLiquidity

        }))

    );

    const summary = {

        blockNumber,

        blockHash: block.hash,

        registeredFactories: registered.length,

        configuredFactories:
            SLIPSTREAM_CONFIG.factories.length,

        verifiedFactories: factories.length,

        checked,

        missing,

        discoveredPools: uniquePools.length,

        activePools: uniquePools.filter(
            pool => pool.activeLiquidity
        ).length,

        errors: errors.length,

        simulationOnly: true,

        executedTrades: 0,

        verifiedProfit: false

    };

    await mkdir("data/phase710d", {

        recursive: true

    });

    const filename =

        "data/phase710d/slipstream-" +

        blockNumber.toString() +

        "-" +

        Date.now() +

        ".json";

    await writeFile(

        filename,

        json({

            summary,

            registered,

            factories,

            pools: uniquePools,

            errors

        }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        filename

    }));

    if (
        factories.length === 0 ||
        errors.length > 0
    ) {

        process.exitCode = 1;

    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    mkdir,
    writeFile
} from "node:fs/promises";

import { publicClient }
    from "../blockchain/client";

import { TOKENS } from "../tokens";

import { assertHistoricalSimulation }
    from "../phase710/simulation/config";

import {
    safeError,
    withRpcRetry
} from "./slipstream/rpc-retry";

import { UNIFIED_CONFIG }
    from "./unified/config";

import { TOKEN_ABI }
    from "./unified/abi";

import { discoverUniswapPool }
    from "./unified/uniswap-discovery";

import { discoverAerodromePool }
    from "./unified/aerodrome-discovery";

import type { HistoricalPool }
    from "./unified/types";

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
        throw new Error("Wrong chain");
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

    const blockHash = block.hash;

    const tokens = [

        TOKENS.USDC,

        TOKENS.WETH,

        TOKENS.AERO

    ];

    const contracts = [

        UNIFIED_CONFIG.uniswap.factory,

        UNIFIED_CONFIG.uniswap.quoter,

        UNIFIED_CONFIG.aerodrome.factory,

        UNIFIED_CONFIG.aerodrome.router,

        ...tokens.map(t => t.address)

    ];

    for (const address of contracts) {

        const code = await withRpcRetry(() =>
            publicClient.getBytecode({
                address,
                blockNumber
            })
        );

        if (!code || code === "0x") {
            throw new Error(
                `Missing historical code: ${address}`
            );
        }
    }

    for (const token of tokens) {

        const decimals = await withRpcRetry(() =>

            publicClient.readContract({

                address: token.address,

                abi: TOKEN_ABI,

                functionName: "decimals",

                blockNumber

            })
        );

        if (decimals !== token.decimals) {
            throw new Error(
                `Token decimals mismatch: ${token.symbol}`
            );
        }
    }

    const pools: HistoricalPool[] = [];

    const errors: {

        protocol: string;

        pair: string;

        configuration: string;

        reason: string;

    }[] = [];

    let checked = 0;

    let missing = 0;

    async function check(

        protocol: string,

        pair: string,

        configuration: string,

        operation: () =>
            Promise<HistoricalPool | null>

    ) {

        checked++;

        try {

            const pool = await operation();

            if (!pool) {

                missing++;

                return;
            }

            pools.push(pool);

            console.log({

                protocol,

                pair,

                configuration,

                pool: pool.address,

                active: pool.active

            });

        } catch (error) {

            errors.push({

                protocol,

                pair,

                configuration,

                reason: safeError(error)

            });
        }
    }

    for (let i = 0; i < tokens.length; i++) {

        for (let j = i + 1; j < tokens.length; j++) {

            const a = tokens[i];

            const b = tokens[j];

            const pair = `${a.symbol}/${b.symbol}`;

            for (
                const fee of
                UNIFIED_CONFIG.uniswap.feeTiers
            ) {

                await check(

                    "Uniswap V3",

                    pair,

                    String(fee),

                    () => discoverUniswapPool(

                        a.address,

                        b.address,

                        fee,

                        blockNumber,

                        blockHash

                    )
                );
            }

            for (
                const stable of
                UNIFIED_CONFIG.aerodrome.stableModes
            ) {

                await check(

                    "Aerodrome",

                    pair,

                    stable ? "stable" : "volatile",

                    () => discoverAerodromePool(

                        a.address,

                        b.address,

                        stable,

                        blockNumber,

                        blockHash

                    )
                );
            }
        }
    }

    const unique = new Set(
        pools.map(p => p.address.toLowerCase())
    );

    if (unique.size !== pools.length) {
        throw new Error("Duplicate discovered pools");
    }

    const finalBlock = await publicClient.getBlock({
        blockNumber
    });

    if (finalBlock.hash !== blockHash) {
        throw new Error("Historical block changed");
    }

    const summary = {

        blockNumber,

        blockHash,

        checked,

        missing,

        discovered: pools.length,

        active: pools.filter(p => p.active).length,

        uniswapPools: pools.filter(
            p => p.protocol === "Uniswap V3"
        ).length,

        aerodromePools: pools.filter(
            p => p.protocol === "Aerodrome"
        ).length,

        errors: errors.length,

        simulationOnly: true,

        executedTrades: 0,

        verifiedProfit: false

    };

    await mkdir("data/phase710d", {
        recursive: true
    });

    const outputFile =
        `data/phase710d/unified-pools-${blockNumber}-${Date.now()}.json`;

    await writeFile(

        outputFile,

        json({ summary, pools, errors }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    if (
        errors.length > 0 ||
        pools.filter(p => p.active).length === 0
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

import { protectHistoricalProvider } from "./unified/protected-provider";
import { verifyBaseChain } from "./slipstream/chain-reader";
import { readHistoricalBlock } from "./slipstream/block-reader";
import "dotenv/config";

import {
    mkdir,
    readFile,
    writeFile
} from "node:fs/promises";

import { formatUnits } from "viem";

import { TOKENS } from "../tokens";

import { publicClient }
    from "../blockchain/client";

import { assertHistoricalSimulation }
    from "../phase710/simulation/config";

import { buildUnifiedGraph }
    from "./unified/graph";

import { evaluateCircularRoute }
    from "./routing/evaluator";

import { HistoricalQuoteCache }
    from "./routing/quote-cache";

import { createUnifiedProvider }
    from "./unified/provider";

import { safeError }
    from "./slipstream/rpc-retry";

const SIZES = [100_000000n];

const MAXIMUM_ERRORS = 3;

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
    const additionalFile = process.argv[3];

    if (!filename || !additionalFile) {
        throw new Error("Pool snapshot required");
    }

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const snapshot = JSON.parse(
        await readFile(filename, "utf8")
    );

    const additional = JSON.parse(
        await readFile(additionalFile, "utf8")
    );

    const graph = buildUnifiedGraph(
        snapshot, additional
    );

    const blockNumber = graph.blockNumber;

    const blockHash = graph.blockHash;

    const block = await readHistoricalBlock(blockNumber);

    if (block.hash !== blockHash) {
        throw new Error("Block hash mismatch");
    }

    const routes = graph.enumerateCycles(

        TOKENS.USDC.address,

        3,

        5000

    );

    if (routes.length === 0) {
        throw new Error("No circular routes");
    }

    const provider = await createUnifiedProvider(

        snapshot.pools,

        blockNumber,

        blockHash

    );

    const protectedProvider =
        protectHistoricalProvider(provider);

    const cache = new HistoricalQuoteCache(
        protectedProvider.quote
    );

    const results: Awaited<
        ReturnType<typeof evaluateCircularRoute>
    >[] = [];

    const errors: {

        routeId: string;

        amountIn: bigint;

        reason: string;

    }[] = [];

    let processed = 0;

    let consecutiveErrors = 0;

    let stoppedEarly = false;

    const total = routes.length * SIZES.length;

    console.log({

        blockNumber: blockNumber.toString(),

        routes: routes.length,

        sizes: SIZES.map(
            size => formatUnits(size, 6)
        ),

        plannedEvaluations: total

    });

    scan:
    for (const amountIn of SIZES) {

        for (const route of routes) {

            try {

                const result =
                    await evaluateCircularRoute(

                        route,

                        amountIn,

                        (edge, amount) =>
                            cache.quote(edge, amount)

                    );

                results.push(result);

                consecutiveErrors = 0;

            } catch (error) {

                consecutiveErrors++;

                errors.push({

                    routeId: route.id,

                    amountIn,

                    reason: safeError(error)

                });
            }

            processed++;

            if (
                processed % 25 === 0 ||
                processed === total
            ) {

                console.log({

                    processed,

                    total,

                    errors: errors.length,

                    cache: cache.stats()

                });
            }

            if (
                consecutiveErrors >= MAXIMUM_ERRORS
            ) {

                stoppedEarly = true;

                break scan;

            }
        }
    }

    const quoted = results.filter(

        result => result.status === "quoted"

    );

    quoted.sort((a, b) =>

        a.gross > b.gross

            ? -1

            : a.gross < b.gross

                ? 1

                : 0

    );

    const positive = quoted.filter(
        result => result.gross > 0n
    );

    const finalBlock =
        await readHistoricalBlock(blockNumber);

    if (finalBlock.hash !== blockHash) {
        throw new Error("Historical block changed");
    }

    const summary = {

        blockNumber,

        blockHash,

        structuralRoutes: routes.length,

        plannedEvaluations: total,

        processed,

        quoted: quoted.length,

        qualityRejected: results.filter(

            r => r.status === "quality_rejected"

        ).length,

        noQuote: results.filter(

            r => r.status === "no_quote"

        ).length,

        positiveGross: positive.length,

        negativeGross: quoted.filter(

            r => r.gross < 0n

        ).length,

        zeroGross: quoted.filter(

            r => r.gross === 0n

        ).length,

        bestGross: quoted[0]?.gross ?? null,

        errors: errors.length,

        stoppedEarly,

        cache: cache.stats(),

        quoteFailures: protectedProvider.stats(),

        simulationOnly: true,

        atomicExecutionVerified: false,

        completeFeesKnown: false,

        executedTrades: 0,

        verifiedProfit: false

    };

    await mkdir("data/phase710d", {

        recursive: true

    });

    const outputFile =

        `data/phase710d/unified-quotes-${blockNumber}-${Date.now()}.json`;

    await writeFile(

        outputFile,

        json({

            summary,

            results,

            errors

        }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    console.table(

        quoted.slice(0, 10).map(result => ({

            hops: result.legs.length,

            inputUSDC:
                formatUnits(result.amountIn, 6),

            outputUSDC:
                formatUnits(result.amountOut, 6),

            grossUSDC:
                formatUnits(result.gross, 6),

            grossBps:
                result.grossBps.toString()

        }))

    );

    if (
        stoppedEarly ||
        errors.length > 0 ||
        quoted.length === 0
    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

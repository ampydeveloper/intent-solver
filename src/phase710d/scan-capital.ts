import "dotenv/config";

import {
    mkdir,
    readFile,
    writeFile,
    rename
} from "node:fs/promises";

import {
    formatUnits
} from "viem";

import { TOKENS } from "../tokens";

import {
    verifyBaseChain
} from "./slipstream/chain-reader";

import {
    readHistoricalBlock
} from "./slipstream/block-reader";

import {
    safeError
} from "./slipstream/rpc-retry";

import {
    buildUnifiedGraph
} from "./unified/graph";

import {
    createUnifiedProvider
} from "./unified/provider";

import {
    protectHistoricalProvider
} from "./unified/protected-provider";

import {
    HistoricalQuoteCache
} from "./routing/quote-cache";

import {
    assertCapitalSimulation
} from "./capital/config";

import {
    runCapitalResearch
} from "./capital/engine";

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

    assertCapitalSimulation();

    const stateFile = process.argv[2];

    const unifiedFile = process.argv[3];

    const mode = process.argv[4] ?? "pilot";

    if (
        !stateFile ||
        !unifiedFile ||
        !["pilot", "full"].includes(mode)
    ) {
        throw new Error(
            "Usage: scan-capital <state> <unified> [pilot|full]"
        );
    }

    await verifyBaseChain();

    const snapshot = JSON.parse(

        await readFile(stateFile, "utf8")

    );

    const additional = JSON.parse(

        await readFile(unifiedFile, "utf8")

    );

    const graph = buildUnifiedGraph(

        snapshot,

        additional

    );

    const blockNumber = graph.blockNumber;

    const blockHash = graph.blockHash;

    const block =
        await readHistoricalBlock(blockNumber);

    if (
        block.hash.toLowerCase() !==
            blockHash.toLowerCase()
    ) {
        throw new Error("Historical hash mismatch");
    }

    const routes = graph.enumerateCycles(

        TOKENS.USDC.address,

        3,

        5000

    );

    if (routes.length === 0) {
        throw new Error("No circular routes");
    }

    const provider =
        await createUnifiedProvider(

            snapshot.pools,

            blockNumber,

            blockHash

        );

    const protectedProvider =
        protectHistoricalProvider(provider);

    const cache =
        new HistoricalQuoteCache(

            protectedProvider.quote

        );

    const pilot = mode === "pilot";

    console.log({

        mode,

        blockNumber: blockNumber.toString(),

        routes: routes.length,

        simulationOnly: true

    });

    const report = await runCapitalResearch(

        routes,

        (edge, amount) =>
            cache.quote(edge, amount),

        {

            coarseSizes: pilot
                ? [10_000000n, 100_000000n]
                : undefined,

            maximumCandidates:
                pilot ? 10 : undefined,

            maximumRounds:
                pilot ? 2 : undefined,

            maximumRefinement:
                pilot ? 150 : undefined,

            maximumEvaluations:
                pilot ? 6000 : undefined,

            onProgress: progress => {

                console.log({

                    ...progress,

                    cache: cache.stats(),

                    quoteFailures:
                        protectedProvider.stats()

                });
            }
        }
    );

    const finalBlock =
        await readHistoricalBlock(blockNumber);

    if (
        finalBlock.hash.toLowerCase() !==
            blockHash.toLowerCase()
    ) {
        throw new Error(
            "Historical snapshot changed"
        );
    }

    const summary = {

        ...report.summary,

        mode,

        cache: cache.stats(),

        quoteFailures:
            protectedProvider.stats()

    };

    await mkdir(

        "data/phase710d",

        { recursive: true }

    );

    const outputFile =

        `data/phase710d/capital-${mode}-${blockNumber}-${Date.now()}.json`;

    const temporaryFile =
        `${outputFile}.tmp`;

    await writeFile(

        temporaryFile,

        json({

            ...report,

            summary

        }),

        {
            mode: 0o600,
            flag: "wx"
        }

    );

    await rename(
        temporaryFile,
        outputFile
    );

    console.log(json({

        ...summary,

        outputFile

    }));

    console.table(

        report.rankings.optimisticNet
            .slice(0, 10)
            .map(candidate => ({

                routeId:
                    candidate.routeId,

                inputUSDC:
                    formatUnits(
                        candidate.accounting.input,
                        6
                    ),

                outputUSDC:
                    formatUnits(
                        candidate.accounting.output,
                        6
                    ),

                grossUSDC:
                    formatUnits(
                        candidate.accounting.gross,
                        6
                    ),

                optimisticNetUSDC:
                    formatUnits(
                        candidate.accounting.optimisticNet,
                        6
                    ),

                grossPpm:
                    candidate.accounting
                        .grossPpm.toString()

            }))

    );

    if (

        !summary.coarseComplete ||

        summary.errors > 0 ||

        summary.budget.circuitOpen ||

        summary.quoted === 0

    ) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

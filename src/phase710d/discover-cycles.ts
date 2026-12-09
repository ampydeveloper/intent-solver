import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    readFile,
    writeFile,
    mkdir
} from "node:fs/promises";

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
    buildSlipstreamGraph
} from "./routing/slipstream-graph";

import {
    safeError
} from "./slipstream/rpc-retry";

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
        throw new Error("Pool snapshot required");
    }

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const snapshot = JSON.parse(
        await readFile(filename, "utf8")
    );

    const graph = buildSlipstreamGraph(snapshot);

    const block = await publicClient.getBlock({

        blockNumber: graph.blockNumber

    });

    if (block.hash !== graph.blockHash) {
        throw new Error("Historical block mismatch");
    }

    const routes = graph.enumerateCycles(

        TOKENS.USDC.address,

        3,

        5000

    );

    const twoHop = routes.filter(
        route => route.edges.length === 2
    );

    const threeHop = routes.filter(
        route => route.edges.length === 3
    );

    const crossFactory = routes.filter(route =>

        new Set(
            route.edges.map(edge => edge.factory)
        ).size > 1

    );

    const summary = {

        blockNumber: graph.blockNumber,

        blockHash: graph.blockHash,

        directedEdges: graph.edgeCount,

        totalRoutes: routes.length,

        twoHopRoutes: twoHop.length,

        threeHopRoutes: threeHop.length,

        crossFactoryRoutes: crossFactory.length,

        quotedRoutes: 0,

        simulationOnly: true,

        executedTrades: 0,

        verifiedProfit: false

    };

    const finalBlock = await publicClient.getBlock({

        blockNumber: graph.blockNumber

    });

    if (finalBlock.hash !== block.hash) {
        throw new Error("Historical block changed");
    }

    await mkdir("data/phase710d", {

        recursive: true

    });

    const outputFile =

        `data/phase710d/cycles-${graph.blockNumber}-${Date.now()}.json`;

    await writeFile(

        outputFile,

        json({

            summary,

            routes

        }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    if (routes.length === 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

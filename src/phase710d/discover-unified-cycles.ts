import { verifyBaseChain } from "./slipstream/chain-reader";
import "dotenv/config";

import {
    readFile,
    writeFile,
    mkdir
} from "node:fs/promises";

import { TOKENS } from "../tokens";

import { publicClient }
    from "../blockchain/client";

import { assertHistoricalSimulation }
    from "../phase710/simulation/config";

import { buildUnifiedGraph }
    from "./unified/graph";

import { UNIFIED_CONFIG }
    from "./unified/config";

import { safeError }
    from "./slipstream/rpc-retry";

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

    const [slipstreamFile, additionalFile] =
        process.argv.slice(2);

    if (!slipstreamFile || !additionalFile) {

        throw new Error(
            "Both historical snapshots are required"
        );
    }

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong chain");
    }

    const slipstream = JSON.parse(
        await readFile(slipstreamFile, "utf8")
    );

    const additional = JSON.parse(
        await readFile(additionalFile, "utf8")
    );

    const graph = buildUnifiedGraph(

        slipstream,

        additional

    );

    const block = await publicClient.getBlock({

        blockNumber: graph.blockNumber

    });

    if (block.hash !== graph.blockHash) {
        throw new Error("Historical hash mismatch");
    }

    const routes = graph.enumerateCycles(

        TOKENS.USDC.address,

        UNIFIED_CONFIG.maximumHops,

        UNIFIED_CONFIG.maximumRoutes

    );

    const distribution: Record<string, number> = {};

    let crossProtocol = 0;

    let threeProtocol = 0;

    for (const route of routes) {

        const protocols = new Set(

            route.edges.map(e => e.protocol)

        );

        if (protocols.size > 1) {
            crossProtocol++;
        }

        if (protocols.size === 3) {
            threeProtocol++;
        }

        const key = route.edges.map(
            e => e.protocol
        ).join(" -> ");

        distribution[key] =
            (distribution[key] ?? 0) + 1;
    }

    const finalBlock = await publicClient.getBlock({

        blockNumber: graph.blockNumber

    });

    if (finalBlock.hash !== graph.blockHash) {
        throw new Error("Historical block changed");
    }

    const summary = {

        blockNumber: graph.blockNumber,

        blockHash: graph.blockHash,

        directedEdges: graph.edgeCount,

        totalRoutes: routes.length,

        twoHopRoutes: routes.filter(
            r => r.edges.length === 2
        ).length,

        threeHopRoutes: routes.filter(
            r => r.edges.length === 3
        ).length,

        crossProtocolRoutes: crossProtocol,

        threeProtocolRoutes: threeProtocol,

        sameProtocolRoutes:
            routes.length - crossProtocol,

        quotedRoutes: 0,

        simulationOnly: true,

        executedTrades: 0,

        verifiedProfit: false

    };

    await mkdir("data/phase710d", {
        recursive: true
    });

    const outputFile =
        `data/phase710d/unified-cycles-${graph.blockNumber}-${Date.now()}.json`;

    await writeFile(

        outputFile,

        json({
            summary,
            distribution,
            routes
        }),

        { mode: 0o600 }

    );

    console.log(json({

        ...summary,

        outputFile

    }));

    console.table(distribution);

    if (routes.length === 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(safeError(error));

    process.exitCode = 1;

});

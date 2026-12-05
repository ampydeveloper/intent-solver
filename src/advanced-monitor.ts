
import "dotenv/config";

import {
    mkdir,
    appendFile
} from "node:fs/promises";

import { TOKENS }
    from "./tokens";

import { loadOrders }
    from "./orders/order-manager";

import { routeOptimizer }
    from "./routing/optimizer";

import { CONFIG }
    from "./routing/config";

import { formatUnits }
    from "viem";

let running = true;

const configuredInterval = Number(
    process.env.ADVANCED_POLL_INTERVAL_MS ||
    "15000"
);

const INTERVAL =
    Number.isFinite(configuredInterval) &&
    configuredInterval >= 1000
        ? configuredInterval
        : 15000;

const uniqueCandidates =
    new Set<string>();

const stats = {
    scans: 0,
    ordersReceived: 0,
    ordersEvaluated: 0,
    routesEvaluated: 0,
    candidateObservations: 0,
    errors: 0
};

process.on("SIGINT", () => {

    console.log(
        "\nStopping advanced solver..."
    );

    running = false;
});

function sleep(ms: number) {

    return new Promise<void>(resolve =>
        setTimeout(resolve, ms)
    );
}

function findToken(address: string) {

    return Object.values(TOKENS).find(
        token =>
            token.address.toLowerCase() ===
            address.toLowerCase()
    );
}

async function scan() {

    stats.scans++;

    console.log(
        "\nScan #" + stats.scans,
        new Date().toISOString()
    );

    const orders = await loadOrders();

    stats.ordersReceived += orders.length;

    const rows = [];

    for (const order of orders) {

        if (!running) break;

        if (
            order.deadline <=
                Math.floor(Date.now() / 1000) ||
            Date.now() - order.observedAt >
                CONFIG.maxQuoteAgeMs
        ) {
            continue;
        }

        const tokenIn =
            findToken(order.tokenIn);

        const tokenOut =
            findToken(order.tokenOut);

        if (!tokenIn || !tokenOut) {
            continue;
        }

        try {

            const results =
                await routeOptimizer.optimize(
                    tokenIn,
                    tokenOut,
                    order.amountIn,
                    order.requiredOutput,
                    order.blockNumber
                );

            if (results.length === 0) {
                continue;
            }

            if (
                order.deadline <=
                    Math.floor(Date.now() / 1000) ||
                Date.now() - order.observedAt >
                    CONFIG.maxQuoteAgeMs
            ) {
                continue;
            }

            stats.ordersEvaluated++;
            stats.routesEvaluated +=
                results.length;

            const best = results[0];

            if (best.profit.profitable) {

                stats.candidateObservations++;

                uniqueCandidates.add(
                    order.id.toLowerCase()
                );

                console.log(
                    "\nPOSITIVE NET ESTIMATE:",
                    "$" +
                    best.profit.netProfitUsd
                        .toFixed(4)
                );
            }

            const record = {

                orderId: order.id,

                pair:
                    tokenIn.symbol + "/" +
                    tokenOut.symbol,

                strategy: best.plan.type,

                route: best.plan.id,

                amountIn: formatUnits(
                    order.amountIn,
                    tokenIn.decimals
                ),

                requiredOutput: formatUnits(
                    order.requiredOutput,
                    tokenOut.decimals
                ),

                expectedOutput: formatUnits(
                    best.plan.amountOut,
                    tokenOut.decimals
                ),

                estimatedGasUsd:
                    best.profit.estimatedGasUsd,

                estimatedProfitUsd:
                    best.profit.netProfitUsd,

                candidate:
                    best.profit.profitable,

                blockNumber:
                    order.blockNumber.toString(),

                timestamp:
                    new Date().toISOString(),

                mode: "simulation"
            };

            await appendFile(
                "logs/advanced-opportunities.jsonl",
                JSON.stringify(record) + "\n",
                "utf8"
            );

            rows.push({

                Pair: record.pair,

                Strategy: record.strategy,

                Routes: results.length,

                Input: record.amountIn,

                NetUSD:
                    record.estimatedProfitUsd
                        .toFixed(4),

                Status: record.candidate
                    ? "CANDIDATE"
                    : "SKIP"
            });

        } catch (error) {

            stats.errors++;

            console.error(
                "Optimization failed:",
                order.id,
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }
    }

    console.table(rows);

    console.table({
        ...stats,
        uniqueCandidates:
            uniqueCandidates.size,
        realizedProfitUsd: 0
    });
}

async function main() {

    await mkdir("logs", {
        recursive: true
    });

    console.log("============================");
    console.log("INTENT SOLVER v0.4");
    console.log("ADVANCED ROUTE OPTIMIZATION");
    console.log("Network: Base");
    console.log("Mode: READ ONLY");
    console.log("============================");

    let consecutiveErrors = 0;

    while (running) {

        try {

            await scan();

            consecutiveErrors = 0;

        } catch (error) {

            stats.errors++;
            consecutiveErrors++;

            console.error(
                "Scan error:",
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        if (running) {

            const delay = Math.min(
                120000,
                INTERVAL *
                Math.pow(
                    2,
                    Math.min(
                        consecutiveErrors,
                        3
                    )
                )
            );

            await sleep(delay);
        }
    }

    console.log("Solver stopped.");

    console.table(stats);
}

main().catch(error => {

    console.error(
        "Fatal error:",
        error.message
    );

    process.exitCode = 1;
});

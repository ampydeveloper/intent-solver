
import "dotenv/config";

import {
    mkdir,
    appendFile
} from "node:fs/promises";

import { loadOrders }
    from "./orders/order-manager";

import { evaluateOrder }
    from "./orders/evaluator";

const configuredInterval = Number(
    process.env.ORDER_POLL_INTERVAL_MS ||
    "5000"
);

const POLL_INTERVAL =
    Number.isFinite(configuredInterval) &&
    configuredInterval >= 1000
        ? configuredInterval
        : 5000;

let running = true;

const stats = {
    scans: 0,
    ordersEvaluated: 0,
    candidateObservations: 0,
    errors: 0
};

process.on("SIGINT", () => {

    console.log("\nStopping solver...");

    running = false;
});

function sleep(ms: number) {

    return new Promise<void>(resolve =>
        setTimeout(resolve, ms)
    );
}

async function scan() {

    stats.scans++;

    console.log(
        "\nScan:",
        stats.scans,
        new Date().toISOString()
    );

    const orders = await loadOrders();

    const rows = [];

    for (const order of orders) {

        if (!running) {
            break;
        }

        try {

            const result =
                await evaluateOrder(order);

            if (!result) {
                continue;
            }

            stats.ordersEvaluated++;

            if (result.candidate) {

                stats.candidateObservations++;

                console.log(
                    "POSITIVE SPREAD CANDIDATE:",
                    result.orderId
                );
            }

            await appendFile(
                "logs/intent-evaluations.jsonl",
                JSON.stringify(result) + "\n",
                "utf8"
            );

            rows.push({

                Pair: result.pair,

                Input: result.amountIn,

                Required: result.requiredOutput,

                Quoted: result.quotedOutput,

                DEX: result.dex,

                Gross: result.grossSpread,

                AfterBuffer:
                    result.spreadAfterBuffer,

                Status: result.candidate
                    ? "CANDIDATE"
                    : "SKIP"
            });

        } catch (error) {

            stats.errors++;

            console.error(
                "Evaluation error:",
                order.id,
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }
    }

    console.table(rows);

    console.log("Session statistics:");

    console.table(stats);
}

async function main() {

    await mkdir("logs", {
        recursive: true
    });

    console.log("============================");
    console.log("INTENT SOLVER v0.3");
    console.log("Network: Base");
    console.log("Protocol: UniswapX Dutch V3");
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
                "Scan failed:",
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        if (running) {

            const delay = Math.min(
                60000,
                POLL_INTERVAL *
                Math.pow(
                    2,
                    Math.min(consecutiveErrors, 4)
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

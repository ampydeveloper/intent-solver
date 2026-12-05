
import "dotenv/config";
import { PAIRS } from "./pairs";
import { compareQuotes } from "./dex/quote-manager";

const configuredInterval = Number(
    process.env.POLL_INTERVAL_MS || "10000"
);

const INTERVAL =
    Number.isFinite(configuredInterval) &&
    configuredInterval >= 1000
        ? configuredInterval
        : 10000;

let running = true;

process.on("SIGINT", () => {
    console.log("\nStopping monitor...");
    running = false;
});

function sleep(ms: number) {
    return new Promise<void>(resolve =>
        setTimeout(resolve, ms)
    );
}

async function scan() {

    const rows = [];

    for (const pair of PAIRS) {

        if (!running) break;

        try {

            const result = await compareQuotes(pair);

            if (!result) {
                console.log(
                    "No fresh quotes:",
                    pair.tokenIn.symbol,
                    pair.tokenOut.symbol
                );

                continue;
            }

            rows.push({
                Pair: result.pair,
                Input: result.input,
                BestDEX: result.bestDex,
                Output: result.bestOutput,
                Difference: result.difference ?? "N/A",
                Spread: result.spreadPercent !== null
                    ? result.spreadPercent + "%"
                    : "N/A",
                Quotes: result.validQuotes,
                Latency: result.latencyMs + "ms"
            });

        } catch (error) {

            console.error(
                "Quote error:",
                pair.tokenIn.symbol,
                pair.tokenOut.symbol,
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }
    }

    console.log(
        "\nScan time:",
        new Date().toLocaleString()
    );

    console.table(rows);
}

async function main() {

    console.log("==============================");
    console.log("INTENT SOLVER - PHASE 2");
    console.log("Network: Base");
    console.log("Mode: READ ONLY");
    console.log("==============================");

    while (running) {

        await scan();

        if (running) {
            await sleep(INTERVAL);
        }
    }
}

main().catch(console.error);

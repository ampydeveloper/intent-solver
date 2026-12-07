
import "dotenv/config";

import {
    mkdir,
    readFile,
    writeFile
} from "node:fs/promises";

import { resolve } from "node:path";

import { publicClient } from "../blockchain/client";
import { database } from "../phase7a/db";

import {
    SIMULATION_CONFIG,
    assertHistoricalSimulation
} from "./simulation/config";

import {
    buildHistoricalExecution
} from "./simulation/execution-builder";

import {
    encodeReplayPlan,
    type ReplayPlan
} from "./simulation/replay-encoder";

import {
    parseReplayOutput
} from "./simulation/replay-parser";

import {
    runFoundry
} from "./simulation/foundry-runner";

// ========================================
// JSON SERIALIZATION
// ========================================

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

// ========================================
// HISTORICAL REPLAY WORKER
// ========================================

async function main() {

    assertHistoricalSimulation();

    const filename = process.argv[2];

    if (!filename) {
        throw new Error(
            "Usage: replay-worker.ts <prepared-json>"
        );
    }

    const prepared = JSON.parse(
        await readFile(filename, "utf8")
    ) as ReplayPlan[];

    if (
        !Array.isArray(prepared) ||
        prepared.length === 0 ||
        prepared.length > SIMULATION_CONFIG.batchSize
    ) {
        throw new Error("Invalid prepared batch");
    }

    // ====================================
    // CHAIN VALIDATION
    // ====================================

    if (
        await publicClient.getChainId() !== 8453
    ) {
        throw new Error("Wrong blockchain");
    }

    const pool = database();

    const runId = Date.now().toString();

    const logDir = resolve(
        "logs/phase710/simulations"
    );

    await mkdir(logDir, { recursive: true });

    const results = [];

    let failures = 0;

    try {

        for (const saved of prepared) {

            // ============================
            // FAILURE LIMIT
            // ============================

            if (
                failures >=
                SIMULATION_CONFIG.maximumFailures
            ) {
                console.error(
                    "Failure limit reached; stopping batch"
                );

                break;
            }

            try {

                // ========================
                // OPPORTUNITY VALIDATION
                // ========================

                if (
                    typeof saved.opportunityId !== "string" ||
                    !/^[0-9]{1,19}$/.test(
                        saved.opportunityId
                    )
                ) {
                    throw new Error(
                        "Invalid opportunity ID"
                    );
                }

                // ========================
                // DATABASE LOOKUP
                // ========================

                const query = await pool.query(`
                    SELECT
                        o.id,
                        o.payload,
                        s.block_number,
                        s.block_hash
                    FROM p710_opportunities o
                    JOIN p710_market_snapshots s
                        ON s.id = o.snapshot_id
                    WHERE o.id = $1
                      AND o.status = 'estimate'
                `, [saved.opportunityId]);

                if (query.rows.length !== 1) {
                    throw new Error(
                        "Stored opportunity not found"
                    );
                }

                const row = query.rows[0];

                // ========================
                // REBUILD EXECUTION PLAN
                // ========================

                const rebuilt = buildHistoricalExecution({
                    id: String(row.id),
                    blockNumber: String(row.block_number),
                    blockHash: row.block_hash,
                    payload: row.payload
                });

                // ========================
                // HISTORICAL BLOCK CHECK
                // ========================

                const block = await publicClient.getBlock({
                    blockNumber: rebuilt.blockNumber
                });

                if (
                    block.hash?.toLowerCase() !==
                    rebuilt.blockHash.toLowerCase()
                ) {
                    throw new Error(
                        "Historical block hash mismatch"
                    );
                }

                const plan = JSON.parse(json({
                    ...rebuilt,
                    deadline: block.timestamp + 60n
                })) as ReplayPlan;

                // ========================
                // ENCODE REPLAY PLAN
                // ========================

                const encoded = encodeReplayPlan(plan);

                // ========================
                // SIMULATION LOG PATH
                // ========================

                const logPath = resolve(
                    logDir,
                    "replay-" +
                    runId + "-" +
                    plan.opportunityId + ".log"
                );

                // ========================
                // FOUNDRY SIMULATION
                // ========================

                const execution = await runFoundry({

                    args: [
                        "test",
                        "--match-contract",
                        "HistoricalArbitrageReplayTest",
                        "--match-test",
                        "testHistoricalReplay",
                        "-vvv"
                    ],

                    timeoutMs: SIMULATION_CONFIG.timeoutMs,

                    logPath,

                    env: {
                        ...process.env,

                        HISTORICAL_REPLAY_ENABLED: "true",

                        EXECUTION_MODE: "simulation",

                        ENABLE_AUTO_EXECUTION: "false",

                        ENABLE_FLASH_LOANS: "false",

                        BASE_FORK_BLOCK:
                            plan.blockNumber,

                        HISTORICAL_PLAN_DATA:
                            encoded,

                        NO_COLOR: "1"
                    }
                });

                const output = execution.output;

                // ========================
                // FOUNDRY FAILURE CHECK
                // ========================

                if (!execution.success) {

                    console.error(
                        "Foundry execution failed. Log:",
                        execution.logPath
                    );

                    throw new Error(
                        "Foundry failed; see " +
                        execution.logPath
                    );
                }

                // ========================
                // TEST RESULT VALIDATION
                // ========================

                if (
                    !/\[PASS\]\s+testHistoricalReplay\(\)/
                        .test(output)
                ) {
                    throw new Error(
                        "Replay test did not pass"
                    );
                }

                // ========================
                // PARSE SIMULATION OUTPUT
                // ========================

                const result = parseReplayOutput(output);

                // ========================
                // ACCOUNTING VERIFICATION
                // ========================

                if (
                    result.block !==
                        BigInt(plan.blockNumber) ||

                    result.input !==
                        BigInt(plan.input) ||

                    result.expectedOutput !==
                        BigInt(plan.expectedOutput)
                ) {
                    throw new Error(
                        "Replay result mismatch"
                    );
                }

                // ========================
                // BLOCK RECONFIRMATION
                // ========================

                const confirmedBlock =
                    await publicClient.getBlock({
                        blockNumber: rebuilt.blockNumber
                    });

                if (
                    confirmedBlock.hash?.toLowerCase() !==
                    rebuilt.blockHash.toLowerCase()
                ) {
                    throw new Error(
                        "Historical block changed"
                    );
                }

                // ========================
                // SUCCESS RECORD
                // ========================

                const record = {
                    opportunityId: plan.opportunityId,
                    blockHash: plan.blockHash,
                    hops: plan.hops.length,
                    status: "simulated",
                    ...result,
                    logPath
                };

                results.push(record);

                console.log(json(record));

            } catch (error) {

                // ========================
                // FAILURE RECORD
                // ========================

                failures++;

                const record = {
                    opportunityId:
                        saved?.opportunityId ?? null,

                    status: "error",

                    reason:
                        error instanceof Error
                            ? error.message.split("\n")[0]
                            : "Unknown replay error",

                    verifiedProfit: false
                };

                results.push(record);

                console.error(json(record));
            }
        }

    } finally {

        await pool.end();
    }

    // ====================================
    // SAVE SIMULATION RESULTS
    // ====================================

    const outputFile = resolve(
        "data/phase710/simulations",
        "replayed-" + runId + ".json"
    );

    await mkdir(
        resolve("data/phase710/simulations"),
        { recursive: true }
    );

    await writeFile(
        outputFile,
        json(results),
        { mode: 0o600 }
    );

    // ====================================
    // FINAL SUMMARY
    // ====================================

    console.log({
        requested: prepared.length,
        processed: results.length,
        simulated: results.filter(
            r => r.status === "simulated"
        ).length,
        failures,
        verifiedProfit: 0,
        outputFile
    });

    if (failures > 0) {
        process.exitCode = 1;
    }
}

// ========================================
// ENTRY POINT
// ========================================

main().catch(error => {

    console.error(
        error instanceof Error
            ? error.message.split("\n")[0]
            : "Replay worker failed"
    );

    process.exitCode = 1;
});

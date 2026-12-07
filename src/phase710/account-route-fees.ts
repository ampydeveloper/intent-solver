import "dotenv/config";

import { database } from "../phase7a/db";

import { publicClient } from "../blockchain/client";

import {
    mkdir,
    writeFile
} from "node:fs/promises";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    buildHistoricalExecution
} from "./simulation/execution-builder";

import type {
    ReplayPlan
} from "./simulation/replay-encoder";

import {
    buildRouteCalldata
} from "./fees/route-calldata";

import {
    estimateHistoricalFees
} from "./fees/fee-engine";

import {
    evaluateProfitDecision
} from "./fees/profit-decision";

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

    if (await publicClient.getChainId() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const pool = database();

    const results = [];

    let failed = 0;

    try {

        const query = await pool.query(`

            SELECT

                sim.id AS simulation_id,

                sim.opportunity_id,

                sim.block_number,

                sim.block_hash,

                sim.input_units,

                sim.output_units,

                sim.gross_units,

                sim.measured_call_gas,

                sim.eth_price_usdc_units,

                opp.payload AS opportunity_payload,

                snap.block_hash AS snapshot_hash,

                snap.block_number AS snapshot_block

            FROM p710_simulations sim

            JOIN p710_opportunities opp

                ON opp.id = sim.opportunity_id

            JOIN p710_market_snapshots snap

                ON snap.id = opp.snapshot_id

            WHERE sim.status = 'simulated'

              AND sim.accounting_version = 'v1-partial'

            ORDER BY sim.id ASC

            LIMIT 100

        `);

        if (query.rows.length === 0) {
            throw new Error(
                "No simulation records found. Run phase710:account first."
            );
        }

        for (const row of query.rows) {

            try {

                if (
                    String(row.block_number) !==
                    String(row.snapshot_block) ||

                    row.block_hash.toLowerCase() !==
                    row.snapshot_hash.toLowerCase()
                ) {
                    throw new Error(
                        "Simulation snapshot mismatch"
                    );
                }

                const rebuilt = buildHistoricalExecution({

                    id: String(row.opportunity_id),

                    blockNumber:
                        String(row.block_number),

                    blockHash:
                        row.block_hash,

                    payload:
                        row.opportunity_payload

                });

                const block =
                    await publicClient.getBlock({

                        blockNumber:
                            rebuilt.blockNumber

                    });

                if (
                    block.hash?.toLowerCase() !==
                    rebuilt.blockHash.toLowerCase()
                ) {
                    throw new Error(
                        "Historical block mismatch"
                    );
                }

                const input =
                    BigInt(row.input_units);

                const output =
                    BigInt(row.output_units);

                if (
                    input !== rebuilt.input ||
                    output <= 0n ||
                    output - input !==
                        BigInt(row.gross_units)
                ) {
                    throw new Error(
                        "Simulation accounting mismatch"
                    );
                }

                const plan = JSON.parse(json({

                    ...rebuilt,

                    deadline: block.timestamp + 60n

                })) as ReplayPlan;

                const calldata =
                    buildRouteCalldata(plan);

                const fees =
                    await estimateHistoricalFees({

                        blockNumber:
                            rebuilt.blockNumber,

                        blockHash:
                            rebuilt.blockHash,

                        // Representative destination only.
                        // No deployed executor is assumed.
                        executor:
                            "0x1111111111111111111111111111111111111111",

                        calldata,

                        nonce: 0,

                        measuredCallGas:
                            BigInt(row.measured_call_gas),

                        ethPriceUsdc:
                            BigInt(row.eth_price_usdc_units)

                    });

                const decision =
                    evaluateProfitDecision({

                        input,

                        output,

                        estimatedCost:
                            fees.bufferedCostUsdc,

                        costComplete:
                            fees.complete,

                        simulationSuccessful: true,

                        blockVerified: true

                    });

                const record = {

                    simulationId:
                        String(row.simulation_id),

                    opportunityId:
                        String(row.opportunity_id),

                    blockNumber:
                        rebuilt.blockNumber,

                    blockHash:
                        rebuilt.blockHash,

                    hops:
                        plan.hops.length,

                    calldataBytes:
                        (calldata.length - 2) / 2,

                    input,

                    output,

                    gross:
                        decision.gross,

                    risk:
                        decision.risk,

                    fees,

                    estimatedNet:
                        decision.estimatedNet,

                    modelDecision:
                        decision.decision,

                    reasons:
                        decision.reasons,

                    // Still a representative envelope.
                    finalDecision:
                        "NO_TRADE",

                    diagnosticOnly: true,

                    verifiedProfit: false,

                    broadcastAllowed: false

                };

                results.push(record);

                console.log(json({

                    opportunityId:
                        record.opportunityId,

                    hops:
                        record.hops,

                    calldataBytes:
                        record.calldataBytes,

                    envelopeBytes:
                        fees.envelopeBytes,

                    gross:
                        record.gross,

                    estimatedCost:
                        fees.bufferedCostUsdc,

                    estimatedNet:
                        record.estimatedNet,

                    decision:
                        record.finalDecision

                }));

            } catch (error) {

                failed++;

                console.error({

                    opportunityId:
                        String(row.opportunity_id),

                    reason:
                        error instanceof Error
                            ? error.message
                            : String(error)

                });

            }

        }

    } finally {

        await pool.end();

    }

    await mkdir(
        "data/phase710/fees",
        { recursive: true }
    );

    const filename =
        "data/phase710/fees/route-fees-" +
        Date.now() +
        ".json";

    await writeFile(
        filename,
        json(results),
        { mode: 0o600 }
    );

    console.log({

        accounted: results.length,

        failed,

        completeFeeModels:
            results.filter(r => r.fees.complete).length,

        paperCandidates:
            results.filter(
                r => r.modelDecision ===
                    "PAPER_TRADE_CANDIDATE"
            ).length,

        executedTrades: 0,

        verifiedProfit: false,

        filename

    });

    if (failed > 0) {
        process.exitCode = 1;
    }

}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

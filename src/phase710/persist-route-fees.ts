import "dotenv/config";

import { readFile } from "node:fs/promises";

import { database } from "../phase7a/db";

import { publicClient } from "../blockchain/client";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    validateFeeRecord,
    FEE_MODEL_VERSION
} from "./fees/fee-record";

function decimal(value: bigint | null) {
    return value === null ? null : value.toString();
}

async function main() {

    assertHistoricalSimulation();

    const filename = process.argv[2];

    if (!filename) {
        throw new Error(
            "Usage: phase710:persist-fees <route-fees.json>"
        );
    }

    const source: unknown = JSON.parse(
        await readFile(filename, "utf8")
    );

    if (
        !Array.isArray(source) ||
        source.length === 0 ||
        source.length > 100
    ) {
        throw new Error("Invalid fee record batch");
    }

    if (await publicClient.getChainId() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const pool = database();

    let inserted = 0;
    let duplicates = 0;
    let failed = 0;

    try {

        for (const raw of source) {

            try {

                const r = validateFeeRecord(raw);

                const block = await publicClient.getBlock({
                    blockNumber: r.blockNumber
                });

                if (
                    block.hash?.toLowerCase() !== r.blockHash
                ) {
                    throw new Error("Canonical block mismatch");
                }

                const result = await pool.query(`

                    INSERT INTO p710_fee_models (

                        simulation_id,
                        opportunity_id,
                        block_number,
                        block_hash,
                        model_version,

                        input_units,
                        output_units,
                        gross_units,
                        risk_units,

                        l2_fee_wei,
                        l1_fee_wei,
                        operator_fee_wei,
                        total_fee_wei,

                        estimated_cost_units,
                        buffered_cost_units,
                        estimated_net_units,

                        calldata_bytes,
                        envelope_bytes,

                        cost_complete,
                        model_decision,
                        payload

                    )

                    SELECT

                        sim.id,
                        sim.opportunity_id,
                        sim.block_number,
                        LOWER(sim.block_hash),

                        $5,

                        $6,
                        $7,
                        $8,
                        $9,

                        $10,
                        $11,
                        $12,
                        $13,

                        $14,
                        $15,
                        $16,

                        $17,
                        $18,

                        $19,
                        $20,
                        $21::jsonb

                    FROM p710_simulations sim

                    WHERE sim.id = $1

                      AND sim.opportunity_id = $2

                      AND sim.block_number = $3

                      AND LOWER(sim.block_hash) = $4

                      AND sim.status = 'simulated'

                      AND sim.accounting_version = 'v1-partial'

                      AND sim.input_units = $6::numeric

                      AND sim.output_units = $7::numeric

                      AND sim.gross_units = $8::numeric

                    ON CONFLICT (
                        simulation_id,
                        model_version
                    ) DO NOTHING

                    RETURNING id

                `, [

                    r.simulationId.toString(),
                    r.opportunityId.toString(),
                    r.blockNumber.toString(),
                    r.blockHash,

                    FEE_MODEL_VERSION,

                    r.input.toString(),
                    r.output.toString(),
                    r.gross.toString(),
                    r.risk.toString(),

                    decimal(r.l2Fee),
                    decimal(r.l1Fee),
                    decimal(r.operatorFee),
                    decimal(r.totalFee),

                    decimal(r.estimatedCost),
                    decimal(r.bufferedCost),
                    decimal(r.estimatedNet),

                    r.calldataBytes,
                    r.envelopeBytes,

                    r.complete,
                    r.modelDecision,
                    JSON.stringify(raw)

                ]);

                if (result.rowCount === 1) {

                    inserted++;

                } else {

                    const existing = await pool.query(`

                        SELECT
                            payload = $3::jsonb AS identical

                        FROM p710_fee_models

                        WHERE simulation_id = $1

                          AND model_version = $2

                    `, [

                        r.simulationId.toString(),
                        FEE_MODEL_VERSION,
                        JSON.stringify(raw)

                    ]);

                    if (
                        existing.rowCount === 1 &&
                        existing.rows[0].identical === true
                    ) {

                        duplicates++;

                    } else {

                        throw new Error(
                            "Parent mismatch or conflicting fee model"
                        );

                    }
                }

            } catch (error) {

                failed++;

                console.error(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );
            }
        }

    } finally {

        await pool.end();

    }

    console.log({

        records: source.length,

        inserted,

        duplicates,

        failed,

        modelVersion: FEE_MODEL_VERSION,

        executedTrades: 0,

        verifiedProfit: false

    });

    if (failed > 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

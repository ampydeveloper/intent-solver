import "dotenv/config";

import { database } from "../phase7a/db";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    FEE_MODEL_VERSION
} from "./fees/fee-record";

async function main() {

    assertHistoricalSimulation();

    const pool = database();

    try {

        const summary = await pool.query(`

            SELECT

                COUNT(*) AS records,

                COUNT(DISTINCT block_number)
                    AS historical_blocks,

                COUNT(*) FILTER (
                    WHERE cost_complete
                ) AS complete_cost_records,

                COUNT(*) FILTER (
                    WHERE NOT cost_complete
                ) AS incomplete_cost_records,

                COUNT(*) FILTER (
                    WHERE gross_units > 0
                ) AS positive_gross,

                COUNT(*) FILTER (
                    WHERE estimated_net_units > 0
                ) AS positive_estimated_net,

                COUNT(*) FILTER (
                    WHERE estimated_net_units < 0
                ) AS negative_estimated_net,

                COUNT(*) FILTER (
                    WHERE final_decision = 'NO_TRADE'
                ) AS rejected_trades,

                COUNT(*) FILTER (
                    WHERE verified_profit
                ) AS verified_profit_records

            FROM p710_fee_models

            WHERE model_version = $1

        `, [FEE_MODEL_VERSION]);

        console.log("COMPLETE FEE SUMMARY");

        console.table(summary.rows);

        const records = await pool.query(`

            SELECT

                opportunity_id AS opportunity,

                block_number AS block,

                ROUND(input_units / 1000000, 6)
                    AS input_usdc,

                ROUND(gross_units / 1000000, 6)
                    AS gross_usdc,

                ROUND(risk_units / 1000000, 6)
                    AS risk_usdc,

                ROUND(buffered_cost_units / 1000000, 6)
                    AS fee_usdc,

                ROUND(estimated_net_units / 1000000, 6)
                    AS estimated_net_usdc,

                calldata_bytes,

                envelope_bytes,

                cost_complete,

                final_decision

            FROM p710_fee_models

            WHERE model_version = $1

            ORDER BY estimated_net_units DESC NULLS LAST

            LIMIT 100

        `, [FEE_MODEL_VERSION]);

        console.log("HISTORICAL FEE MODELS");

        console.table(records.rows);

        console.log({

            modelVersion: FEE_MODEL_VERSION,

            mode: "simulation",

            executedTrades: 0,

            actualProfit: null,

            verifiedProfit: false,

            note:
                "Representative transaction fee estimates only"

        });

    } finally {

        await pool.end();

    }
}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

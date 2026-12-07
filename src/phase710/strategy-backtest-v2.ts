import "dotenv/config";

import { database } from "../phase7a/db";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    FEE_MODEL_VERSION
} from "./fees/fee-record";

const MINIMUM_NET = 5_000000n;
const MAXIMUM_CAPITAL = 10000_000000n;
const MAXIMUM_FEE = 10_000000n;

async function main() {

    assertHistoricalSimulation();

    const pool = database();

    try {

        const result = await pool.query(`

            WITH ranked AS (

                SELECT

                    *,

                    ROW_NUMBER() OVER (

                        PARTITION BY block_number

                        ORDER BY

                            estimated_net_units DESC,

                            buffered_cost_units ASC,

                            id ASC

                    ) AS candidate_rank

                FROM p710_fee_models

                WHERE model_version = $1

                  AND cost_complete = TRUE

                  AND estimated_net_units IS NOT NULL

                  AND diagnostic_only = TRUE

                  AND verified_profit = FALSE

                  AND broadcast_allowed = FALSE

                  AND input_units <= $2::numeric

                  AND buffered_cost_units <= $3::numeric

            )

            SELECT

                opportunity_id,

                block_number,

                input_units,

                gross_units,

                risk_units,

                buffered_cost_units,

                estimated_net_units

            FROM ranked

            WHERE candidate_rank = 1

            ORDER BY block_number ASC

        `, [

            FEE_MODEL_VERSION,

            MAXIMUM_CAPITAL.toString(),

            MAXIMUM_FEE.toString()

        ]);

        let eligibleSamples = 0;

        let hypotheticalNet = 0n;

        const rows = result.rows.map(row => {

            const net = BigInt(row.estimated_net_units);

            const eligible = net >= MINIMUM_NET;

            if (eligible) {

                eligibleSamples++;

                hypotheticalNet += net;

            }

            return {

                opportunity: row.opportunity_id,

                block: row.block_number,

                gross_units: row.gross_units,

                fee_units: row.buffered_cost_units,

                risk_units: row.risk_units,

                estimated_net_units:
                    row.estimated_net_units,

                research_candidate: eligible,

                final_decision: "NO_TRADE"

            };
        });

        console.log(
            "CONSERVATIVE HISTORICAL STRATEGY V2"
        );

        console.table(rows);

        console.log({

            sampledBlocks: result.rows.length,

            eligibleResearchSamples: eligibleSamples,

            rejectedSamples:
                result.rows.length - eligibleSamples,

            hypotheticalNetUnits:
                hypotheticalNet.toString(),

            minimumNetUnits:
                MINIMUM_NET.toString(),

            executedTrades: 0,

            actualProfit: null,

            verifiedProfit: false,

            broadcastAllowed: false,

            note:
                "Retrospective best-per-block selection; " +
                "not an executable or realized strategy"

        });

    } finally {

        await pool.end();

    }
}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

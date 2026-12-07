import "dotenv/config";

import { database } from "../phase7a/db";

import {
    assertHistoricalSimulation
} from "./simulation/config";

async function main() {

    assertHistoricalSimulation();

    const pool = database();

    try {
        const result = await pool.query(`
            WITH ranked AS (
                SELECT
                    sim.*,

                    ROW_NUMBER() OVER (
                        PARTITION BY sim.block_hash
                        ORDER BY
                            (
                                opp.payload->>'gross'
                            )::numeric DESC,
                            sim.opportunity_id ASC,
                            sim.id ASC
                    ) AS position

                FROM p710_simulations sim

                JOIN p710_opportunities opp
                    ON opp.id = sim.opportunity_id

                WHERE sim.status = 'simulated'
                  AND sim.accounting_version =
                      'v1-partial'
                  AND sim.estimated_l2_cost_units
                      IS NOT NULL
            )

            SELECT
                COUNT(*) AS sampled_blocks,

                COUNT(*) FILTER (
                    WHERE gross_units > 0
                ) AS positive_gross_blocks,

                COUNT(*) FILTER (
                    WHERE gross_units < 0
                ) AS negative_gross_blocks,

                SUM(input_units) / 1000000
                    AS hypothetical_turnover_usdc,

                SUM(gross_units) / 1000000
                    AS gross_usdc,

                SUM(estimated_l2_cost_units) / 1000000
                    AS estimated_l2_cost_usdc,

                SUM(risk_units) / 1000000
                    AS risk_reserve_usdc,

                SUM(
                    gross_units -
                    estimated_l2_cost_units -
                    risk_units
                ) / 1000000
                    AS partial_net_usdc,

                COUNT(*) FILTER (
                    WHERE cost_complete = TRUE
                ) AS complete_cost_records

            FROM ranked
            WHERE position = 1
        `);

        console.log("HISTORICAL RESEARCH BACKTEST");
        console.table(result.rows);

        console.log({
            mode: "simulation",
            selection:
                "Highest stored gross quote per sampled block",
            actualTradingProfit: null,
            completeNetProfit: null,
            limitations: [
                "Independent historical fork states",
                "Incomplete transaction fees",
                "No competition or inclusion model",
                "No continuous capital model",
                "Selected replay sample only"
            ]
        });

    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

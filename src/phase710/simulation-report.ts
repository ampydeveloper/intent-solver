import "dotenv/config";

import { database } from "../phase7a/db";

async function main() {
    const pool = database();

    try {
        const summary = await pool.query(`
            SELECT
                COUNT(*) AS simulations,

                COUNT(DISTINCT block_hash)
                    AS historical_blocks,

                COUNT(*) FILTER (
                    WHERE gross_units > 0
                ) AS positive_gross,

                COUNT(*) FILTER (
                    WHERE gross_units < 0
                ) AS negative_gross,

                COUNT(*) FILTER (
                    WHERE quote_matched = TRUE
                ) AS matched_quotes,

                COUNT(*) FILTER (
                    WHERE cost_complete = TRUE
                ) AS complete_cost_records,

                COUNT(*) FILTER (
                    WHERE net_units IS NOT NULL
                ) AS verified_net_records

            FROM p710_simulations
            WHERE status = 'simulated'
              AND accounting_version = 'v1-partial'
        `);

        console.log("SIMULATION SUMMARY");
        console.table(summary.rows);

        const routes = await pool.query(`
            SELECT
                opportunity_id,
                block_number,

                input_units / 1000000
                    AS input_usdc,

                output_units / 1000000
                    AS output_usdc,

                gross_units / 1000000
                    AS gross_usdc,

                estimated_l2_cost_units / 1000000
                    AS estimated_l2_usdc,

                risk_units / 1000000
                    AS risk_usdc,

                (
                    gross_units -
                    estimated_l2_cost_units -
                    risk_units
                ) / 1000000
                    AS partial_net_usdc,

                measured_call_gas,
                quote_matched,
                cost_complete

            FROM p710_simulations
            WHERE status = 'simulated'
              AND accounting_version = 'v1-partial'
            ORDER BY gross_units DESC
            LIMIT 100
        `);

        console.log("HISTORICAL SIMULATIONS");
        console.table(routes.rows);

        console.log(
            "Partial net excludes unverified fees."
        );

    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

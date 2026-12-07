import "dotenv/config";

import {
    database
} from "../phase7a/db";

import {
    assertHistoricalSimulation
} from "./simulation/config";

import {
    FEE_CONFIG
} from "./fees/config";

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

            ),

            decisions AS (

                SELECT *,

                    CASE

                        WHEN gross_units IS NULL

                            THEN 'NO_TRADE_INVALID'

                        WHEN gross_units <= 0

                            THEN 'NO_TRADE_NEGATIVE_GROSS'

                        WHEN cost_complete IS NOT TRUE

                            THEN 'NO_TRADE_INCOMPLETE_FEES'

                        WHEN estimated_net_units IS NULL

                            THEN 'NO_TRADE_UNKNOWN_NET'

                        WHEN estimated_net_units <
                            $1::numeric

                            THEN 'NO_TRADE_LOW_PROFIT'

                        ELSE 'REQUIRES_REVIEW'

                    END AS decision

                FROM ranked

                WHERE position = 1

            )

            SELECT

                decision,

                COUNT(*) AS blocks,

                SUM(gross_units) / 1000000

                    AS observed_gross_usdc

            FROM decisions

            GROUP BY decision

            ORDER BY decision

        `, [

            FEE_CONFIG.minimumProfit.toString()

        ]);

        console.log(
            "CONSERVATIVE HISTORICAL STRATEGY"
        );

        console.table(result.rows);

        console.log({

            mode: "simulation",

            executedTrades: 0,

            actualProfit: null,

            verifiedProfit: false,

            selection:
                "One stored candidate per sampled block",

            note:
                "Observed gross is diagnostic, not realized P&L"

        });

    } finally {

        await pool.end();

    }

}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;

});

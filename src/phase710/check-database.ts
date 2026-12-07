import "dotenv/config";

import { database } from "../phase7a/db";

async function main() {

    const pool = database();

    try {

        const connection = await pool.query(`
            SELECT
                current_database() AS database,
                current_user AS username,
                current_schema() AS schema,
                inet_server_addr() AS server,
                inet_server_port() AS port
        `);

        console.log("DATABASE CONNECTION");
        console.table(connection.rows);

        const counts = await pool.query(`
            SELECT
                'market_snapshots' AS name,
                COUNT(*) AS records
            FROM p710_market_snapshots

            UNION ALL

            SELECT
                'opportunities',
                COUNT(*)
            FROM p710_opportunities

            UNION ALL

            SELECT
                'simulations',
                COUNT(*)
            FROM p710_simulations
        `);

        console.log("DATABASE RECORDS");
        console.table(counts.rows);

        const versions = await pool.query(`
            SELECT
                accounting_version,
                status,
                COUNT(*) AS records
            FROM p710_simulations
            GROUP BY accounting_version, status
        `);

        console.log("ACCOUNTING VERSIONS");
        console.table(versions.rows);

    } finally {

        await pool.end();

    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});

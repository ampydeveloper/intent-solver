import { database } from "../../phase7a/db";
import { assertHistoricalSimulation } from "./config";

export interface StoredOpportunity {
    id: string;
    blockNumber: string;
    blockHash: string;
    payload: unknown;
}

export async function loadCandidates(
    limit = 10
): Promise<StoredOpportunity[]> {

    assertHistoricalSimulation();

    if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new Error("Invalid batch size");
    }

    const pool = database();

    try {
        const result = await pool.query(`
            WITH candidates AS (
                SELECT DISTINCT ON (
                    s.block_hash,
                    o.payload->>'input',
                    o.payload->'legs'
                )
                    o.id,
                    s.block_number,
                    s.block_hash,
                    o.payload
                FROM p710_opportunities o
                JOIN p710_market_snapshots s
                    ON s.id = o.snapshot_id
                WHERE o.status = 'estimate'
                ORDER BY
                    s.block_hash,
                    o.payload->>'input',
                    o.payload->'legs',
                    o.id DESC
            )
            SELECT *
            FROM candidates
            ORDER BY
                (payload->>'gross')::numeric DESC,
                block_number DESC,
                id DESC
            LIMIT $1
        `, [limit]);

        return result.rows.map(row => ({
            id: String(row.id),
            blockNumber: String(row.block_number),
            blockHash: row.block_hash,
            payload: row.payload
        }));

    } finally {
        await pool.end();
    }
}

import { database } from "../../phase7a/db";
import { assertHistoricalSimulation } from "./config";

export interface AccountedReplay {
    opportunityId: string;
    blockNumber: bigint;
    blockHash: string;

    input: bigint;
    output: bigint;
    gross: bigint;
    risk: bigint;

    callGas: bigint;
    estimatedTxGas: bigint;
    baseFee: bigint;
    ethPrice: bigint;
    estimatedL2Cost: bigint;

    quoteMatched: boolean;

    payload: unknown;
}

export async function saveAccountedReplay(
    result: AccountedReplay
) {
    assertHistoricalSimulation();

    if (
        result.input <= 0n ||
        result.output <= 0n ||
        result.gross !==
            result.output - result.input ||
        result.risk < 0n ||
        result.callGas <= 0n ||
        result.estimatedL2Cost < 0n
    ) {
        throw new Error("Invalid simulation accounting");
    }

    const pool = database();

    try {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            // Serialize accounting imports.
            await client.query(
                "SELECT pg_advisory_xact_lock(710006)"
            );

            const opportunity = await client.query(`
                SELECT o.id
                FROM p710_opportunities o
                JOIN p710_market_snapshots s
                    ON s.id = o.snapshot_id
                WHERE o.id = $1
                  AND s.block_number = $2
                  AND lower(s.block_hash) = lower($3)
                  AND o.status = 'estimate'
                  AND o.payload->>'input' = $4
            `, [
                result.opportunityId,
                result.blockNumber.toString(),
                result.blockHash,
                result.input.toString()
            ]);

            if (opportunity.rows.length !== 1) {
                throw new Error(
                    "Simulation opportunity mismatch"
                );
            }

            const existing = await client.query(`
                SELECT id
                FROM p710_simulations
                WHERE opportunity_id = $1
                  AND lower(block_hash) = lower($2)
                  AND accounting_version = 'v1-partial'
            `, [
                result.opportunityId,
                result.blockHash
            ]);

            if (existing.rows.length > 0) {
                await client.query("COMMIT");
                return "duplicate";
            }

            await client.query(`
                INSERT INTO p710_simulations (
                    opportunity_id,
                    block_number,
                    block_hash,
                    status,
                    input_units,
                    output_units,
                    gross_units,
                    risk_units,
                    gas_units,
                    net_units,
                    payload,
                    measured_call_gas,
                    estimated_tx_gas,
                    historical_base_fee,
                    eth_price_usdc_units,
                    estimated_l2_cost_units,
                    accounting_version,
                    cost_complete,
                    quote_matched
                )
                VALUES (
                    $1,$2,$3,'simulated',
                    $4,$5,$6,$7,
                    NULL,NULL,$8,
                    $9,$10,$11,$12,$13,
                    'v1-partial',FALSE,$14
                )
            `, [
                result.opportunityId,
                result.blockNumber.toString(),
                result.blockHash,
                result.input.toString(),
                result.output.toString(),
                result.gross.toString(),
                result.risk.toString(),

                JSON.stringify(
                    result.payload,
                    (_, value) =>
                        typeof value === "bigint"
                            ? value.toString()
                            : value
                ),

                result.callGas.toString(),
                result.estimatedTxGas.toString(),
                result.baseFee.toString(),
                result.ethPrice.toString(),
                result.estimatedL2Cost.toString(),
                result.quoteMatched
            ]);

            await client.query("COMMIT");

            return "inserted";

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;

        } finally {
            client.release();
        }

    } finally {
        await pool.end();
    }
}

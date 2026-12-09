CREATE TABLE IF NOT EXISTS p710_simulations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    opportunity_id BIGINT NOT NULL
        REFERENCES p710_opportunities(id),

    block_number BIGINT NOT NULL,

    block_hash TEXT NOT NULL,

    status TEXT NOT NULL CHECK (
        status IN (
            'simulated',
            'reverted',
            'rejected',
            'error'
        )
    ),

    input_units NUMERIC(78,0),

    output_units NUMERIC(78,0),

    gross_units NUMERIC(78,0),

    gas_units NUMERIC(78,0),

    risk_units NUMERIC(78,0),

    net_units NUMERIC(78,0),

    payload JSONB NOT NULL,

    simulated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        net_units IS NULL
        OR (
            status = 'simulated'
            AND gross_units IS NOT NULL
            AND gas_units IS NOT NULL
            AND risk_units IS NOT NULL
            AND net_units =
                gross_units - gas_units - risk_units
        )
    )
);

CREATE INDEX IF NOT EXISTS p710_simulation_status_idx
ON p710_simulations(status);

CREATE INDEX IF NOT EXISTS p710_simulation_block_idx
ON p710_simulations(block_number);

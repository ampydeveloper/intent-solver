CREATE TABLE IF NOT EXISTS p710_fee_models (

    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    simulation_id BIGINT NOT NULL
        REFERENCES p710_simulations(id),

    opportunity_id BIGINT NOT NULL
        REFERENCES p710_opportunities(id),

    block_number BIGINT NOT NULL,

    block_hash TEXT NOT NULL,

    model_version TEXT NOT NULL,

    input_units NUMERIC(78,0) NOT NULL,

    output_units NUMERIC(78,0) NOT NULL,

    gross_units NUMERIC(78,0) NOT NULL,

    risk_units NUMERIC(78,0) NOT NULL,

    l2_fee_wei NUMERIC(78,0),

    l1_fee_wei NUMERIC(78,0),

    operator_fee_wei NUMERIC(78,0),

    total_fee_wei NUMERIC(78,0),

    estimated_cost_units NUMERIC(78,0),

    buffered_cost_units NUMERIC(78,0),

    estimated_net_units NUMERIC(78,0),

    calldata_bytes INTEGER NOT NULL,

    envelope_bytes INTEGER NOT NULL,

    cost_complete BOOLEAN NOT NULL DEFAULT FALSE,

    diagnostic_only BOOLEAN NOT NULL DEFAULT TRUE,

    verified_profit BOOLEAN NOT NULL DEFAULT FALSE,

    broadcast_allowed BOOLEAN NOT NULL DEFAULT FALSE,

    model_decision TEXT NOT NULL,

    final_decision TEXT NOT NULL DEFAULT 'NO_TRADE',

    payload JSONB NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (simulation_id, model_version),

    CHECK (input_units > 0),

    CHECK (output_units > 0),

    CHECK (risk_units >= 0),

    CHECK (gross_units = output_units - input_units),

    CHECK (calldata_bytes > 0),

    CHECK (envelope_bytes >= calldata_bytes),

    CHECK (l2_fee_wei IS NULL OR l2_fee_wei >= 0),

    CHECK (l1_fee_wei IS NULL OR l1_fee_wei >= 0),

    CHECK (operator_fee_wei IS NULL OR operator_fee_wei >= 0),

    CHECK (estimated_cost_units IS NULL
        OR estimated_cost_units >= 0),

    CHECK (buffered_cost_units IS NULL
        OR buffered_cost_units >= 0),

    CHECK (
        NOT cost_complete
        OR (
            l2_fee_wei IS NOT NULL
            AND l1_fee_wei IS NOT NULL
            AND operator_fee_wei IS NOT NULL
            AND total_fee_wei IS NOT NULL
            AND estimated_cost_units IS NOT NULL
            AND buffered_cost_units IS NOT NULL
            AND estimated_net_units IS NOT NULL
        )
    ),

    CHECK (
        total_fee_wei IS NULL
        OR (
            l2_fee_wei IS NOT NULL
            AND l1_fee_wei IS NOT NULL
            AND operator_fee_wei IS NOT NULL
            AND total_fee_wei =
                l2_fee_wei + l1_fee_wei + operator_fee_wei
        )
    ),

    CHECK (
        estimated_net_units IS NULL
        OR (
            cost_complete
            AND buffered_cost_units IS NOT NULL
            AND estimated_net_units =
                gross_units - risk_units - buffered_cost_units
        )
    ),

    CHECK (diagnostic_only = TRUE),

    CHECK (verified_profit = FALSE),

    CHECK (broadcast_allowed = FALSE),

    CHECK (final_decision = 'NO_TRADE')

);

CREATE INDEX IF NOT EXISTS p710_fee_models_block_idx
    ON p710_fee_models(block_number);

CREATE INDEX IF NOT EXISTS p710_fee_models_net_idx
    ON p710_fee_models(estimated_net_units DESC);

CREATE INDEX IF NOT EXISTS p710_fee_models_complete_idx
    ON p710_fee_models(cost_complete);

CREATE INDEX IF NOT EXISTS p710_fee_models_decision_idx
    ON p710_fee_models(model_decision);


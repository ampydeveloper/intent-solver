ALTER TABLE p710_simulations
    ADD COLUMN IF NOT EXISTS measured_call_gas
        NUMERIC(78,0),

    ADD COLUMN IF NOT EXISTS estimated_tx_gas
        NUMERIC(78,0),

    ADD COLUMN IF NOT EXISTS historical_base_fee
        NUMERIC(78,0),

    ADD COLUMN IF NOT EXISTS eth_price_usdc_units
        NUMERIC(78,0),

    ADD COLUMN IF NOT EXISTS estimated_l2_cost_units
        NUMERIC(78,0),

    ADD COLUMN IF NOT EXISTS accounting_version
        TEXT NOT NULL DEFAULT 'legacy',

    ADD COLUMN IF NOT EXISTS cost_complete
        BOOLEAN NOT NULL DEFAULT FALSE,

    ADD COLUMN IF NOT EXISTS quote_matched
        BOOLEAN,

    ADD COLUMN IF NOT EXISTS estimated_net_units
        NUMERIC(78,0);

CREATE INDEX IF NOT EXISTS p710_accounting_version_idx
    ON p710_simulations(accounting_version);

CREATE INDEX IF NOT EXISTS p710_replay_lookup_idx
    ON p710_simulations(
        opportunity_id,
        block_hash,
        accounting_version
    );

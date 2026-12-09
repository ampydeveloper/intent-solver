CREATE TABLE IF NOT EXISTS p78_history (
 chain_id integer NOT NULL CHECK(chain_id=8453), order_id text NOT NULL,
 fill_block bigint NOT NULL CHECK(fill_block>0), tx_hash text NOT NULL,
 created_at timestamptz NOT NULL, filled_at timestamptz NOT NULL,
 payload jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(chain_id,order_id)
);
CREATE TABLE IF NOT EXISTS p78_receipts (
 tx_hash text PRIMARY KEY, block_hash text NOT NULL, block_number bigint NOT NULL,
 gas_used numeric(78,0) NOT NULL, effective_gas_price numeric(78,0) NOT NULL,
 l1_fee numeric(78,0), success boolean NOT NULL, checked_at timestamptz DEFAULT now()
);

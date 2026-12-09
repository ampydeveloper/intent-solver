CREATE TABLE IF NOT EXISTS p79_eligibility (
 chain_id integer NOT NULL, order_id text NOT NULL, reference_block bigint NOT NULL,
 block_hash text NOT NULL, status text NOT NULL CHECK(status IN ('excluded','unverified')),
 reason text NOT NULL, checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(chain_id,order_id,block_hash),
 FOREIGN KEY(chain_id,order_id) REFERENCES p78_history(chain_id,order_id)
);
CREATE TABLE IF NOT EXISTS p79_fixture_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, reference_block bigint NOT NULL,
 block_hash text NOT NULL, status text NOT NULL CHECK(status IN ('passed','failed')),
 log_path text NOT NULL, checked_at timestamptz NOT NULL DEFAULT now()
);

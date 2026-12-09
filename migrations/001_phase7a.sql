CREATE TABLE IF NOT EXISTS p7_orders (
 chain_id integer NOT NULL, order_id text NOT NULL, first_seen timestamptz NOT NULL DEFAULT now(),
 signed_order text NOT NULL, signature text NOT NULL, PRIMARY KEY(chain_id,order_id));
CREATE TABLE IF NOT EXISTS p7_observations (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, chain_id integer NOT NULL, order_id text NOT NULL,
 block_number numeric(78,0) NOT NULL, block_hash text NOT NULL, block_time timestamptz NOT NULL,
 observed_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL CHECK(status IN ('no_route','rejected','estimate','simulated','simulation_failed','error')),
 payload jsonb NOT NULL, gross_usd numeric(30,6), cost_usd numeric(30,6), risk_usd numeric(30,6), net_usd numeric(30,6),
 CHECK(net_usd IS NULL OR net_usd = gross_usd-cost_usd-risk_usd),
 FOREIGN KEY(chain_id,order_id) REFERENCES p7_orders(chain_id,order_id), UNIQUE(chain_id,order_id,block_hash));
CREATE INDEX IF NOT EXISTS p7_obs_time ON p7_observations(observed_at,id);
CREATE TABLE IF NOT EXISTS p7_risk (name text PRIMARY KEY, failures integer NOT NULL DEFAULT 0, opened_at timestamptz, trial_until timestamptz);
INSERT INTO p7_risk(name) VALUES ('simulation') ON CONFLICT DO NOTHING;

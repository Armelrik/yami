CREATE TABLE IF NOT EXISTS demo_orders(
 id uuid PRIMARY KEY, owner text NOT NULL, payload jsonb NOT NULL,
 created bigint NOT NULL, confirmed bigint
);
CREATE INDEX IF NOT EXISTS demo_owner ON demo_orders(owner, confirmed DESC);
CREATE TABLE IF NOT EXISTS demo_events(
 order_id uuid NOT NULL REFERENCES demo_orders(id) ON DELETE CASCADE,
 step integer NOT NULL, status text NOT NULL, at bigint NOT NULL,
 PRIMARY KEY(order_id, step)
);
CREATE TABLE IF NOT EXISTS accounts(
 id text PRIMARY KEY, phone text NOT NULL UNIQUE,
 role text NOT NULL DEFAULT 'client', restaurant integer, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
 token text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS login_codes(
 phone text PRIMARY KEY, code text NOT NULL, expires bigint NOT NULL,
 attempts integer NOT NULL, sent bigint NOT NULL,
 window_start bigint NOT NULL, window_count integer NOT NULL
);
CREATE TABLE IF NOT EXISTS demo_deliveries(
 order_id uuid PRIMARY KEY REFERENCES demo_orders(id) ON DELETE CASCADE,
 courier text NOT NULL REFERENCES accounts(id)
);

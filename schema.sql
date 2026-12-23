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

CREATE TABLE IF NOT EXISTS demo_orders(
 id uuid PRIMARY KEY, owner text NOT NULL, payload jsonb NOT NULL,
 created bigint NOT NULL, confirmed bigint
);
CREATE INDEX IF NOT EXISTS demo_owner ON demo_orders(owner, confirmed DESC);

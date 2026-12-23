CREATE TABLE IF NOT EXISTS accounts(
 id text PRIMARY KEY, phone text NOT NULL UNIQUE,
 role text NOT NULL DEFAULT 'client', restaurant integer, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS staff_access(
 account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 password text NOT NULL, restaurant_id text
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
CREATE TABLE IF NOT EXISTS rate_limits(
 name text PRIMARY KEY, hits integer NOT NULL, expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS images(
 id text PRIMARY KEY, data text NOT NULL
);
CREATE TABLE IF NOT EXISTS settings(
 id integer PRIMARY KEY, payload text NOT NULL
);
CREATE TABLE IF NOT EXISTS restaurants(
 id text PRIMARY KEY, name text NOT NULL, image text NOT NULL,
 is_open integer NOT NULL DEFAULT 0, archived integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS dishes(
 id text PRIMARY KEY, restaurant text NOT NULL REFERENCES restaurants(id),
 name text NOT NULL, price integer NOT NULL, category integer NOT NULL, image text NOT NULL,
 available integer NOT NULL DEFAULT 1, archived integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS orders(
 id text PRIMARY KEY, owner text NOT NULL, restaurant text NOT NULL REFERENCES restaurants(id),
 customer text NOT NULL, phone text NOT NULL, address text NOT NULL,
 payload text NOT NULL, created bigint NOT NULL, confirmed bigint
);
CREATE INDEX IF NOT EXISTS orders_owner ON orders(owner, confirmed DESC);
CREATE INDEX IF NOT EXISTS orders_restaurant ON orders(restaurant, confirmed DESC);
CREATE TABLE IF NOT EXISTS order_events(
 order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 step integer NOT NULL, status text NOT NULL, at bigint NOT NULL,
 PRIMARY KEY(order_id, step)
);
CREATE TABLE IF NOT EXISTS deliveries(
 order_id text PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
 courier text NOT NULL REFERENCES accounts(id)
);
INSERT INTO restaurants(id,name,image,created) VALUES
 ('0','Chez Awa','/6.webp',0),('1','Le Maquis','/7.webp',1),('2','Chez Fati','/8.webp',2)
ON CONFLICT DO NOTHING;
INSERT INTO dishes(id,restaurant,name,price,category,image,created) VALUES
 ('0','0','Riz gras au poulet',2500,1,'/0.webp',0),
 ('1','1','Poulet bicyclette',4000,2,'/1.webp',1),
 ('2','2','Attiéké poisson',2000,2,'/2.webp',2),
 ('3','1','Pizza pepperoni',4500,3,'/3.webp',3),
 ('4','0','Jus de bissap',500,4,'/4.webp',4),
 ('5','2','Gâteau au chocolat',1200,5,'/5.webp',5)
ON CONFLICT DO NOTHING;

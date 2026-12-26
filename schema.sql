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
CREATE TABLE IF NOT EXISTS promos(
 code text PRIMARY KEY, kind text NOT NULL, value integer NOT NULL, minimum integer NOT NULL,
 max_uses integer, expires bigint, active integer NOT NULL DEFAULT 1, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS promo_uses(
 code text NOT NULL REFERENCES promos(code), phone text NOT NULL,
 order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 PRIMARY KEY(code, phone)
);
CREATE INDEX IF NOT EXISTS promo_uses_order ON promo_uses(order_id);
CREATE TABLE IF NOT EXISTS reviews(
 order_id text PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
 restaurant text NOT NULL REFERENCES restaurants(id), rating integer NOT NULL,
 comment text NOT NULL, hidden integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS reviews_restaurant ON reviews(restaurant, created DESC);
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS zone text;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS hours text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS total integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS dishes integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS note text;
CREATE TABLE IF NOT EXISTS dish_requests(
 id text PRIMARY KEY, restaurant text NOT NULL REFERENCES restaurants(id), dish text NOT NULL,
 name text NOT NULL, price integer NOT NULL, category integer NOT NULL, image text NOT NULL,
 description text NOT NULL, refused integer NOT NULL DEFAULT 0, note text NOT NULL DEFAULT '', created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS push_devices(
 endpoint text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 session text NOT NULL, keys text NOT NULL, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS client_devices(
 endpoint text PRIMARY KEY, owner text NOT NULL, keys text NOT NULL, created bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS settlements(
 id text PRIMARY KEY, kind text NOT NULL, target text NOT NULL, amount integer NOT NULL,
 note text NOT NULL, author text NOT NULL, cancelled integer NOT NULL DEFAULT 0, created bigint NOT NULL
);
ALTER TABLE dishes ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE dishes ADD COLUMN IF NOT EXISTS options text;
ALTER TABLE dish_requests ADD COLUMN IF NOT EXISTS options text;
ALTER TABLE staff_access ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE order_events ADD COLUMN IF NOT EXISTS ready bigint;
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS pay integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS gift integer;
CREATE UNIQUE INDEX IF NOT EXISTS orders_gift ON orders(owner, gift);
ALTER TABLE settlements ADD COLUMN IF NOT EXISTS turn integer;
CREATE UNIQUE INDEX IF NOT EXISTS settlements_turn ON settlements(kind, target, turn);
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
INSERT INTO restaurants(id,name,image,created,zone,description) VALUES
 ('3','Chez Mariam','',3,'Koulouba','Tô, sauces et plats du pays mijotés chaque matin.'),
 ('4','Le Coin Braisé','',4,'Gounghin','Viandes et poissons braisés au charbon, accompagnements maison.'),
 ('5','Burger du Faso','',5,'Zone du Bois','Burgers, sandwichs et frites à partager.'),
 ('6','La Pause Fraîche','',6,'Ouaga 2000','Petits-déjeuners, jus pressés et douceurs lactées.'),
 ('7','Pizza Karité','',7,'Patte d’Oie','Pizzas garnies à la commande.')
ON CONFLICT DO NOTHING;
INSERT INTO dishes(id,restaurant,name,price,category,image,created,description) VALUES
 ('6','3','Tô sauce gombo',1000,6,'',6,'Pâte de maïs, sauce gombo et viande de bœuf.'),
 ('7','3','Tô sauce oseille',1000,6,'',7,'Pâte de mil, feuilles d’oseille et poisson fumé.'),
 ('8','3','Babenda',1200,6,'',8,'Feuilles, riz concassé, arachide et soumbala.'),
 ('9','3','Ragoût d’igname',1500,6,'',9,'Igname, tomate, légumes et bœuf.'),
 ('10','3','Riz sauce arachide',1200,1,'',10,'Riz blanc, sauce arachide et bœuf.'),
 ('11','3','Haricots et riz',800,1,'',11,'Benga, riz, huile et oignons.'),
 ('12','4','Poulet braisé entier',6000,2,'',12,'Poulet mariné, oignons, tomate et piment à part.'),
 ('13','4','Carpe braisée',4500,2,'',13,'Carpe entière, attiéké et crudités.'),
 ('14','4','Brochettes de bœuf',1500,2,'',14,'Cinq brochettes, oignons et épices.'),
 ('15','4','Mouton au four',3500,2,'',15,'Portion de mouton, oignons et moutarde.'),
 ('16','4','Alloco',1000,2,'',16,'Bananes plantains frites et sauce tomate pimentée.'),
 ('17','4','Jus de gingembre maison',700,4,'',17,'Gingembre, citron et sucre de canne.'),
 ('18','5','Burger bœuf classique',2500,7,'',18,'Bœuf, fromage, salade, tomate et oignon.'),
 ('19','5','Burger poulet croustillant',2800,7,'',19,'Poulet pané, fromage, salade et sauce maison.'),
 ('20','5','Sandwich poulet avocat',2000,7,'',20,'Pain, poulet, avocat et tomate.'),
 ('21','5','Chawarma bœuf',2000,7,'',21,'Galette, bœuf, crudités et sauce à l’ail.'),
 ('22','5','Frites',1000,7,'',22,'Pommes de terre frites, sauce au choix.'),
 ('23','6','Omelette et pain',1000,8,'',23,'Deux œufs, oignon, tomate et pain.'),
 ('24','6','Bouillie de petit mil',600,8,'',24,'Petit mil, sucre et citron.'),
 ('25','6','Galettes de mil',500,8,'',25,'Portion de cinq galettes sucrées.'),
 ('26','6','Dégué',800,5,'',26,'Yaourt, couscous de mil et sucre.'),
 ('27','6','Salade de fruits',1200,5,'',27,'Fruits frais de saison.'),
 ('28','6','Jus de gingembre',500,4,'',28,'Gingembre, ananas et citron.'),
 ('29','6','Jus de tamarin',500,4,'',29,'Tamarin et sucre.'),
 ('30','7','Pizza margherita',3500,3,'',30,'Tomate, mozzarella et basilic.'),
 ('31','7','Pizza poulet braisé',5000,3,'',31,'Poulet, poivron, oignon et mozzarella.'),
 ('32','7','Pizza végétarienne',4000,3,'',32,'Tomate, poivron, oignon, olives et mozzarella.'),
 ('33','7','Pizza thon',4500,3,'',33,'Thon, oignon, olives et mozzarella.')
ON CONFLICT DO NOTHING;
UPDATE dishes SET description='Riz à la tomate, cuisse de poulet et oignons.' WHERE id='0' AND name='Riz gras au poulet' AND description IS NULL;
UPDATE dishes SET description='Poulet fermier grillé, oignons et crudités.' WHERE id='1' AND name='Poulet bicyclette' AND description IS NULL;
UPDATE dishes SET description='Semoule de manioc, poisson grillé et tomates.' WHERE id='2' AND name='Attiéké poisson' AND description IS NULL;
UPDATE dishes SET description='Tomate, mozzarella et pepperoni.' WHERE id='3' AND name='Pizza pepperoni' AND description IS NULL;
UPDATE dishes SET description='Fleurs d’hibiscus, menthe et sucre.' WHERE id='4' AND name='Jus de bissap' AND description IS NULL;
UPDATE dishes SET description='Part de gâteau au chocolat et noisettes.' WHERE id='5' AND name='Gâteau au chocolat' AND description IS NULL;
-- Photos des exemples, posées seulement si le nom est d’origine et la photo absente.
UPDATE restaurants SET image='/resto-'||id||'.webp' WHERE image='' AND (id,name) IN (VALUES
 ('3','Chez Mariam'),('4','Le Coin Braisé'),('5','Burger du Faso'),('6','La Pause Fraîche'),
 ('7','Pizza Karité'));
UPDATE dishes SET image='/plat-'||id||'.webp' WHERE image='' AND (id,name) IN (VALUES
 ('6','Tô sauce gombo'),('7','Tô sauce oseille'),('8','Babenda'),('9','Ragoût d’igname'),
 ('10','Riz sauce arachide'),('11','Haricots et riz'),('12','Poulet braisé entier'),('13','Carpe braisée'),
 ('14','Brochettes de bœuf'),('15','Mouton au four'),('16','Alloco'),('17','Jus de gingembre maison'),
 ('18','Burger bœuf classique'),('19','Burger poulet croustillant'),('20','Sandwich poulet avocat'),('21','Chawarma bœuf'),
 ('22','Frites'),('23','Omelette et pain'),('24','Bouillie de petit mil'),('25','Galettes de mil'),
 ('26','Dégué'),('27','Salade de fruits'),('28','Jus de gingembre'),('29','Jus de tamarin'),
 ('30','Pizza margherita'),('31','Pizza poulet braisé'),('32','Pizza végétarienne'),('33','Pizza thon'));
-- Choix des exemples, posés seulement si le plat n’en a jamais eu.
UPDATE dishes SET options='[{"name":"Taille","kind":"one","choices":[{"name":"Moyenne","price":0},{"name":"Grande","price":1500}]},{"name":"Suppléments","kind":"many","choices":[{"name":"Fromage","price":500},{"name":"Olives","price":300},{"name":"Piment","price":0}]}]' WHERE options IS NULL AND (id,name) IN (VALUES ('30','Pizza margherita'),('31','Pizza poulet braisé'),('32','Pizza végétarienne'),('33','Pizza thon'));
UPDATE dishes SET options='[{"name":"Accompagnement","kind":"one","choices":[{"name":"Attiéké","price":0},{"name":"Riz blanc","price":0},{"name":"Alloco","price":500}]},{"name":"Suppléments","kind":"many","choices":[{"name":"Sauce pimentée","price":0},{"name":"Portion d’oignons","price":200}]}]' WHERE options IS NULL AND (id,name) IN (VALUES ('12','Poulet braisé entier'),('13','Carpe braisée'),('15','Mouton au four'));
UPDATE dishes SET options='[{"name":"Suppléments","kind":"many","choices":[{"name":"Fromage","price":300},{"name":"Œuf","price":200},{"name":"Frites","price":700}]}]' WHERE options IS NULL AND (id,name) IN (VALUES ('18','Burger bœuf classique'),('19','Burger poulet croustillant'));
UPDATE dishes SET options='[{"name":"Suppléments","kind":"many","choices":[{"name":"Attiéké","price":500},{"name":"Alloco","price":700},{"name":"Piment","price":0}]}]' WHERE options IS NULL AND (id,name) IN (VALUES ('1','Poulet bicyclette'));

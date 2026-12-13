ALTER TABLE "sub_outlets" ADD COLUMN "outlet_stock" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sub_outlets_one_outlet_stock" ON "sub_outlets" ("outlet_id") WHERE "outlet_stock";--> statement-breakpoint
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
UPDATE sub_outlets s SET name = 'Main Sub Outlet'
WHERE lower(s.name) = 'main store' AND s.active
  AND NOT EXISTS (SELECT 1 FROM sub_outlets m WHERE m.outlet_id = s.outlet_id AND lower(m.name) = 'main sub outlet');--> statement-breakpoint
WITH outlet_actors AS (
  SELECT o.id, coalesce(o.created_by,
    (SELECT s.created_by FROM sub_outlets s WHERE s.outlet_id = o.id ORDER BY s.created_at LIMIT 1),
    (SELECT m.user_id FROM memberships m WHERE m.outlet_id = o.id ORDER BY m.created_at LIMIT 1)) AS actor
  FROM outlets o
), locations AS (
  INSERT INTO sub_outlets (outlet_id, name, outlet_stock, product_stock_enabled, created_by)
  SELECT o.id, CASE WHEN EXISTS (SELECT 1 FROM sub_outlets s WHERE s.outlet_id = o.id AND lower(s.name) = 'outlet stock')
    THEN 'Outlet Stock ' || o.id::text ELSE 'Outlet Stock' END, true, true, o.actor
  FROM outlet_actors o WHERE o.actor IS NOT NULL
  UNION ALL
  SELECT o.id, 'Main Sub Outlet', false, false, o.actor
  FROM outlet_actors o WHERE o.actor IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM sub_outlets s WHERE s.outlet_id = o.id AND lower(s.name) = 'main sub outlet')
  RETURNING id, outlet_id, created_by
)
INSERT INTO units (outlet_id, sub_outlet_id, name, symbol, created_by)
SELECT l.outlet_id, l.id, u.name, u.symbol, l.created_by
FROM locations l CROSS JOIN (VALUES ('Kilogram', 'kg'), ('Gram', 'gm'), ('Litre', 'ltr'),
  ('Millilitre', 'ml'), ('Piece', 'pcs'), ('Packet', 'pkt')) AS u(name, symbol);

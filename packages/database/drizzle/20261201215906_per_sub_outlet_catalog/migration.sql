DROP INDEX "categories_outlet_name_unique";--> statement-breakpoint
DROP INDEX "items_outlet_code_unique";--> statement-breakpoint
DROP INDEX "items_outlet_name_idx";--> statement-breakpoint
DROP INDEX "suppliers_outlet_name_idx";--> statement-breakpoint
DROP INDEX "units_outlet_symbol_unique";--> statement-breakpoint
DROP INDEX "purchases_supplier_invoice_unique";--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD COLUMN "to_item_id" uuid;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "invoice_no";--> statement-breakpoint
ALTER TABLE "purchases" ALTER COLUMN "supplier_id" DROP NOT NULL;--> statement-breakpoint
-- ===========================================================================
-- Split each outlet's shared catalog into one catalog per sub-outlet.
--  * units and categories: copied to every sub-outlet
--  * items and suppliers: kept by the first sub-outlet that used them, copied
--    into any other sub-outlet that also used them
--  * every row that points at an item/unit/supplier is repointed to the copy
--    that belongs to its own sub-outlet
-- ===========================================================================
CREATE TEMP TABLE so_order ON COMMIT DROP AS
  SELECT id, outlet_id, row_number() OVER (PARTITION BY outlet_id ORDER BY created_at, lower(name)) AS rn FROM sub_outlets;--> statement-breakpoint

-- Units and categories: originals go to the first sub-outlet, copies to the rest.
UPDATE units u SET sub_outlet_id = so.id FROM so_order so WHERE so.outlet_id = u.outlet_id AND so.rn = 1;--> statement-breakpoint
CREATE TEMP TABLE unit_map ON COMMIT DROP AS
  SELECT u.id AS old_id, u.sub_outlet_id AS sub_id, u.id AS new_id FROM units u
  UNION ALL
  SELECT u.id, so.id, gen_random_uuid() FROM units u JOIN so_order so ON so.outlet_id = u.outlet_id AND so.rn > 1;--> statement-breakpoint
INSERT INTO units (id, outlet_id, sub_outlet_id, name, symbol, created_by, created_at)
  SELECT m.new_id, u.outlet_id, m.sub_id, u.name, u.symbol, u.created_by, u.created_at FROM unit_map m JOIN units u ON u.id = m.old_id WHERE m.new_id <> m.old_id;--> statement-breakpoint

UPDATE categories c SET sub_outlet_id = so.id FROM so_order so WHERE so.outlet_id = c.outlet_id AND so.rn = 1;--> statement-breakpoint
CREATE TEMP TABLE category_map ON COMMIT DROP AS
  SELECT c.id AS old_id, c.sub_outlet_id AS sub_id, c.id AS new_id FROM categories c
  UNION ALL
  SELECT c.id, so.id, gen_random_uuid() FROM categories c JOIN so_order so ON so.outlet_id = c.outlet_id AND so.rn > 1;--> statement-breakpoint
INSERT INTO categories (id, outlet_id, sub_outlet_id, name, created_by, created_at)
  SELECT m.new_id, c.outlet_id, m.sub_id, c.name, c.created_by, c.created_at FROM category_map m JOIN categories c ON c.id = m.old_id WHERE m.new_id <> m.old_id;--> statement-breakpoint

-- Items: which sub-outlets use each item.
CREATE TEMP TABLE item_use ON COMMIT DROP AS
  SELECT DISTINCT item_id, sub_id FROM (
    SELECT item_id, sub_outlet_id AS sub_id FROM stock_movements
    UNION SELECT item_id, sub_outlet_id FROM stock_balances
    UNION SELECT item_id, sub_outlet_id FROM stock_snapshots_daily
    UNION SELECT item_id, sub_outlet_id FROM alert_state
    UNION SELECT item_id, sub_outlet_id FROM wastage_entries
    UNION SELECT item_id, sub_outlet_id FROM adjustments
    UNION SELECT pl.item_id, p.sub_outlet_id FROM purchase_lines pl JOIN purchases p ON p.id = pl.purchase_id
    UNION SELECT l.item_id, c.sub_outlet_id FROM stock_count_lines l JOIN stock_counts c ON c.id = l.stock_count_id
    UNION SELECT l.item_id, t.from_sub_outlet_id FROM transfer_lines l JOIN transfers t ON t.id = l.transfer_id
    UNION SELECT l.item_id, t.to_sub_outlet_id FROM transfer_lines l JOIN transfers t ON t.id = l.transfer_id WHERE t.to_sub_outlet_id IS NOT NULL
  ) u;--> statement-breakpoint
INSERT INTO item_use
  SELECT i.id, so.id FROM items i JOIN so_order so ON so.outlet_id = i.outlet_id AND so.rn = 1
  WHERE NOT EXISTS (SELECT 1 FROM item_use x WHERE x.item_id = i.id);--> statement-breakpoint
CREATE TEMP TABLE item_map ON COMMIT DROP AS
  SELECT DISTINCT ON (u.item_id) u.item_id AS old_id, u.sub_id, u.item_id AS new_id
  FROM item_use u JOIN so_order so ON so.id = u.sub_id ORDER BY u.item_id, so.rn;--> statement-breakpoint
INSERT INTO item_map
  SELECT u.item_id, u.sub_id, gen_random_uuid() FROM item_use u
  WHERE NOT EXISTS (SELECT 1 FROM item_map m WHERE m.old_id = u.item_id AND m.sub_id = u.sub_id);--> statement-breakpoint
INSERT INTO items (id, outlet_id, sub_outlet_id, code, name, category_id, base_unit_id, low_stock_alert, par_level, active, deleted_at, created_by, created_at)
  SELECT m.new_id, i.outlet_id, m.sub_id, i.code, i.name, cm.new_id, um.new_id, i.low_stock_alert, i.par_level, i.active, i.deleted_at, i.created_by, i.created_at
  FROM item_map m JOIN items i ON i.id = m.old_id
  JOIN category_map cm ON cm.old_id = i.category_id AND cm.sub_id = m.sub_id
  JOIN unit_map um ON um.old_id = i.base_unit_id AND um.sub_id = m.sub_id
  WHERE m.new_id <> m.old_id;--> statement-breakpoint
-- The original item rows move to their home sub-outlet and its unit/category copies.
UPDATE items i SET sub_outlet_id = m.sub_id, category_id = cm.new_id, base_unit_id = um.new_id
  FROM item_map m, category_map cm, unit_map um
  WHERE m.old_id = i.id AND m.new_id = i.id AND cm.old_id = i.category_id AND cm.sub_id = m.sub_id AND um.old_id = i.base_unit_id AND um.sub_id = m.sub_id;--> statement-breakpoint

-- Transfer lines: the receiver's item is the receiving sub-outlet's copy (computed before the sender side is repointed).
UPDATE transfer_lines l SET to_item_id = m.new_id
  FROM transfers t, item_map m
  WHERE t.id = l.transfer_id AND t.type = 'SUB_OUTLET' AND t.status = 'ACCEPTED' AND m.old_id = l.item_id AND m.sub_id = t.to_sub_outlet_id;--> statement-breakpoint
UPDATE transfer_lines l SET item_id = m.new_id
  FROM transfers t, item_map m
  WHERE t.id = l.transfer_id AND m.old_id = l.item_id AND m.sub_id = t.from_sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint

-- Repoint every per-sub-outlet row to its own item copy.
UPDATE stock_movements x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE stock_balances x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE stock_snapshots_daily x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE alert_state x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE wastage_entries x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE adjustments x SET item_id = m.new_id FROM item_map m WHERE m.old_id = x.item_id AND m.sub_id = x.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE purchase_lines x SET item_id = m.new_id FROM purchases p, item_map m WHERE p.id = x.purchase_id AND m.old_id = x.item_id AND m.sub_id = p.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE purchase_lines x SET unit_id = um.new_id FROM purchases p, unit_map um WHERE p.id = x.purchase_id AND um.old_id = x.unit_id AND um.sub_id = p.sub_outlet_id AND um.new_id <> um.old_id;--> statement-breakpoint
UPDATE stock_count_lines x SET item_id = m.new_id FROM stock_counts c, item_map m WHERE c.id = x.stock_count_id AND m.old_id = x.item_id AND m.sub_id = c.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint

-- Suppliers: kept by the first sub-outlet that bought from them, copied to the others.
CREATE TEMP TABLE sup_use ON COMMIT DROP AS SELECT DISTINCT supplier_id, sub_outlet_id AS sub_id FROM purchases WHERE supplier_id IS NOT NULL;--> statement-breakpoint
INSERT INTO sup_use SELECT s.id, so.id FROM suppliers s JOIN so_order so ON so.outlet_id = s.outlet_id AND so.rn = 1 WHERE NOT EXISTS (SELECT 1 FROM sup_use x WHERE x.supplier_id = s.id);--> statement-breakpoint
CREATE TEMP TABLE sup_map ON COMMIT DROP AS
  SELECT DISTINCT ON (u.supplier_id) u.supplier_id AS old_id, u.sub_id, u.supplier_id AS new_id
  FROM sup_use u JOIN so_order so ON so.id = u.sub_id ORDER BY u.supplier_id, so.rn;--> statement-breakpoint
INSERT INTO sup_map SELECT u.supplier_id, u.sub_id, gen_random_uuid() FROM sup_use u WHERE NOT EXISTS (SELECT 1 FROM sup_map m WHERE m.old_id = u.supplier_id AND m.sub_id = u.sub_id);--> statement-breakpoint
INSERT INTO suppliers (id, outlet_id, sub_outlet_id, name, phone, payment_terms, account_holder, bank_name, account_number, ifsc, branch, payment_qr, payment_qr_type, active, created_by, created_at)
  SELECT m.new_id, s.outlet_id, m.sub_id, s.name, s.phone, s.payment_terms, s.account_holder, s.bank_name, s.account_number, s.ifsc, s.branch, s.payment_qr, s.payment_qr_type, s.active, s.created_by, s.created_at
  FROM sup_map m JOIN suppliers s ON s.id = m.old_id WHERE m.new_id <> m.old_id;--> statement-breakpoint
UPDATE suppliers s SET sub_outlet_id = m.sub_id FROM sup_map m WHERE m.old_id = s.id AND m.new_id = s.id;--> statement-breakpoint
UPDATE purchases p SET supplier_id = m.new_id FROM sup_map m WHERE m.old_id = p.supplier_id AND m.sub_id = p.sub_outlet_id AND m.new_id <> m.old_id;--> statement-breakpoint
-- Supplier materials: each supplier copy links to its own sub-outlet's copies of the same items.
CREATE TEMP TABLE si_old ON COMMIT DROP AS SELECT * FROM supplier_items;--> statement-breakpoint
DELETE FROM supplier_items;--> statement-breakpoint
INSERT INTO supplier_items (outlet_id, supplier_id, item_id)
  SELECT DISTINCT si.outlet_id, sm.new_id, im.new_id FROM si_old si
  JOIN sup_map sm ON sm.old_id = si.supplier_id
  JOIN item_map im ON im.old_id = si.item_id AND im.sub_id = sm.sub_id;--> statement-breakpoint

ALTER TABLE "categories" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "units" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_sub_outlet_name_unique" ON "categories" ("sub_outlet_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "items_sub_outlet_code_unique" ON "items" ("sub_outlet_id","code");--> statement-breakpoint
CREATE INDEX "items_sub_outlet_name_idx" ON "items" ("sub_outlet_id","name");--> statement-breakpoint
CREATE INDEX "suppliers_sub_outlet_name_idx" ON "suppliers" ("sub_outlet_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "units_sub_outlet_symbol_unique" ON "units" ("sub_outlet_id",lower("symbol"));--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_to_item_id_items_id_fkey" FOREIGN KEY ("to_item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");
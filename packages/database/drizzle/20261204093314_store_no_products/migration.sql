-- Outlet Store holds raw materials only. Refuse to run while it still holds
-- product stock, rather than hiding that stock: issue or write it off first.
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM stock_balances b JOIN items i ON i.id = b.item_id JOIN sub_outlets s ON s.id = b.sub_outlet_id
    WHERE s.outlet_stock AND i.kind = 'PRODUCT' AND b.qty_on_hand <> 0
  ) THEN
    RAISE EXCEPTION 'Outlet Store still holds product stock. Issue or write it off before running this migration.';
  END IF;
END $$;--> statement-breakpoint
UPDATE sub_outlets SET product_stock_enabled = false WHERE outlet_stock;--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD CONSTRAINT "sub_outlets_store_no_products" CHECK (not ("outlet_stock" and "product_stock_enabled"));
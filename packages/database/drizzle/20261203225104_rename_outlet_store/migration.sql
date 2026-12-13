-- Custom SQL migration file, put your code below! --
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
UPDATE sub_outlets SET name = 'Outlet Store' WHERE outlet_stock;

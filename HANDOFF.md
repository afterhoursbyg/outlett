# Handoff — Outlett

Multi-tenant inventory + sales + payroll app for restaurants, bakeries and cafés. See [README.md](README.md) for setup, demo logins and the full feature list.

> **Read first:** [AGENTS.md](AGENTS.md) — this Next.js version has breaking changes. Check `node_modules/next/dist/docs/` before writing Next code.

## Architecture and stack

- Dashboard (3000), Billing (3001) and Captain (3002) use React, Vite, React Router, TanStack Query and Tailwind. Each frontend is a PWA.
- Next.js runs the route-only API (3003). HTTP handlers live in `apps/api/src/app/api` and business logic in `apps/api/src/server/services`.
- `packages/database` owns PostgreSQL, Drizzle migrations, schema and tenant transactions. `packages/auth` owns Better Auth and role permissions. The API resolves session and outlet scope before invoking the services.
- `packages/api-client`, `packages/types` and `packages/validators` are shared by the frontends. Billing and Captain reuse `packages/order-ui`.
- Turborepo runs tasks across the pnpm workspace. See the README for same-origin API proxying, PWA hosting and database commands.

## Implemented

- Outlets with sub-outlets and an **Outlet Store** (purchasing catalog, raw materials only); shared items/units/categories, per-sub-outlet stock.
- Purchases, vendors (bank details + QR), transfers (raw materials issued; products sent with accept/reject-return), wastage with approval, stock counts, daily closing with lock/reopen, reports, low-stock alerts, notifications, record logs.
- Sales: one entry per sub-outlet per day (Cash/UPI/Card/Other); edits go through an accountant-approved request.
- Salaries (payments, advances, pay requests, staff self-view), team/roles, PIN lockout.
- Menu: per-sub-outlet dishes with recipes.
- Role-based sidebar (`apps/dashboard/src/components/app/app-shell.tsx`); accountants, inventory managers and sub-outlet staff get a flat nav.

- Menu: Items (categories rail + sortable table, short codes, logs) and Categories pages under a Menu dropdown.
- Billing: `dining_tables`, `orders`, `order_items` (`services/billing.ts`): dine-in/pick-up/delivery orders, KOTs, discount, print bill, settle by Cash/UPI/Card/Other (single mode or split), cancel with reason, live orders, day reports, item on/off.
- Billing opens the counter layout. Captain opens the tables-first layout with filters and Send KOT. Both use permissions assigned by the owner.
- Billing and Captain use TanStack Query in `packages/order-ui/src/lib/billing-client.tsx`. Query keys are scoped by outlet and sub-outlet. Order mutations invalidate order queries and Item on/off updates optimistically.
- Dashboard Biller app tab: each person's row has a settings icon that opens their billing permissions (`components/billing/permission-settings.tsx`); Team no longer edits them. Permission `menu:onoff` was added.
- Dashboard Reports tab (`/reports`, permission `reports:read`): Day end summary and Other reports (a catalog of 23 billing reports grouped like Petpooja, date range, search, CSV). The list is `packages/core/src/lib/report-catalog.ts`; one SQL query per report key lives in `services/billing-reports.ts`. Favourites are stored in the browser (localStorage).
- Orders carry `persons`, `note` and `tip`. Menu item and category ordering is shared across Dashboard, Billing and Captain.
- Role CASHIER was renamed to BILLER (enum value renamed in place).

## Progress

Phase one is feature-complete per README; work is in polish. Latest changes this session:
- Menu moved above Inventory in the sidebar (own `menuItem` in `app-shell.tsx`; hidden in Outlet Store and for accountants).
- Removed the Note input from the Record a sale form (`apps/dashboard/src/components/sales/sales.tsx`). The `note` column and validator stay (optional), so old notes still show in accountant request review.

Most of the repo is uncommitted (only the two initial commits exist). Nothing from this session was visually verified in a browser; `tsc` showed no errors in the touched files.

## Key decisions

- Every stock change goes through `postMovementInTx` (`apps/api/src/server/services/stock.ts`): one transaction, locked balance row, Postgres decimal math, closing-lock and negative-stock checks, audit row.
- Closing is computed from the ledger; tomorrow's opening = today's closing.
- Saved sales are immutable except via approved edit requests.
- Outlet IDs are numeric; legacy `/o/<slug>` URLs redirect to `/outlet/<slug>`.
- Billing lives in its own app. Bills do not post to Sales or deduct stock yet; taxes, service charge, online payments and customer ordering are not built.
- A snapshot of the pre-monorepo working tree is kept at git ref `refs/backup/pre-monorepo`.

## Key files

- `packages/database/src/schema.ts`, `packages/database/drizzle/` (many hand-named migrations), `apps/api/scripts/seed-demo.ts`, `apps/api/scripts/bootstrap-admin.ts`
- `apps/api/src/server/services/` (sales, stock, transfers, salaries, menu, closing, …)
- `apps/dashboard/src/app/outlet/[outletSlug]/` (inventory, sales, menu, salaries, team, sub-outlets, my-salary, profile)
- `apps/dashboard/src/components/{app,billing,inventory,menu,salaries,sales,shared}`, `packages/order-ui/src/components/` (shell, order-screen), `packages/ui/src`
- `apps/dashboard/src/lib/inventory-nav.ts` (sidebar groups), `packages/validators/src/`

## Pending / known issues

- No commits for the bulk of the work; `drizzle/20261127141747_charming_sabra` is deleted in the working tree (replaced by newer migrations) — confirm that is intended.
- `.cursor/`, `.gemini/`, `tmp/` and `tsconfig.tsbuildinfo` are untracked; decide whether to gitignore them.
- No automated tests exist; verification is typecheck, lint and manual use of the demo data.
- Menu item has an "Item recipes" reference under Inventory in a code comment; confirm the nav wording still matches.

## Next steps

0. Billing was verified by typecheck, lint, build, a service-level script and a signed-in HTTP smoke test only: click through both layouts in a browser (tablet as a waiter, desktop as a biller), including printing. Not built from the Petpooja reference: KOT-number search, Hold, Alerts, Store, online orders, cash flow/expenses, in-app settings, taxes.

1. `pnpm install && docker compose up -d && pnpm db:setup && pnpm dev:all`, then sign in as Owner and check the sidebar order (Dashboard → Menu → Inventory → Sales …) in expanded, collapsed-rail and mobile views.
2. Open Sales → Record a sale and confirm saving and editing work without the note field.
3. Run `pnpm typecheck && pnpm lint && pnpm build`.
4. Review `git status`, add ignores for tool folders, then commit in logical chunks.
5. Decide whether to drop the unused `note` column from sales (needs a migration) or keep it.

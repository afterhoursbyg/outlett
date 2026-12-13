# Outlett Inventory

A tenant-isolated inventory application for restaurants, bakeries and cafés.
The React frontends use Vite, React Router, TanStack Query and Tailwind CSS. The API uses Next.js Route Handlers, Better Auth, Drizzle and PostgreSQL.

## Getting started

```bash
cp .env.example .env.local   # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
docker compose up -d         # Postgres 17 on 127.0.0.1:5433
pnpm install
pnpm db:setup                # migrate + platform admin + demo data
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in to the demo
outlet **Maya Foods** (Outlet ID `1001`, sub-outlets Main Sub Outlet and
Maya Sweets). The owner password is `Outlett-Demo-2026!`. The default demo staff PIN is `246810`.

| Who | Login | Sees |
| --- | --- | --- |
| Owner | `priya@outlett.local` | Everything |
| Inventory manager | `meena` | Stock, Outlet Purchases, Transfers, Wastage, Closing |
| Accountant | `sunil` | Payroll, Outlet Purchases, Vendors |
| Platform admin | Outlet ID `ADMIN`, `admin` | `/admin`, any outlet read-only |

## Repository layout

Turborepo runs the four apps in one pnpm workspace. Use Node 22.12 or newer.

| Path | Role | Local port |
| --- | --- | --- |
| `apps/dashboard` | Inventory, sales, payroll, menu, team and billing settings PWA | 3000 |
| `apps/billing` | Counter POS, orders, KOTs, bills and settlement PWA | 3001 |
| `apps/captain` | Tables-first order taking and KOT PWA | 3002 |
| `apps/api` | Next.js Route Handlers, session guards and business services | 3003 |
| `packages/database` | Drizzle connection, schema, tenant transactions and migrations | |
| `packages/auth` | Better Auth configuration, browser client and permission rules | |
| `packages/types` | Shared data contracts | |
| `packages/validators` | Shared Zod schemas | |
| `packages/api-client` | HTTP transport for frontend queries and mutations | |
| `packages/ui`, `packages/order-ui` | Shared UI and Billing/Captain screens | |
| `packages/core` | Browser-safe formatting, list and report helpers | |

`pnpm dev` starts all four apps. Use `pnpm dev:dashboard`, `pnpm dev:billing`
or `pnpm dev:captain` to start one frontend with the API.

### API and deployment

- Each frontend sends same-origin requests to `/api`. Vite proxies them to port
  3003 during development and preview. Override the target with `OUTLETT_API_TARGET`.
- Session cookies are scoped to the frontend hostname. Separate production
  subdomains have independent logins and sub-outlet selections. The local apps
  share a login when they are opened on the same hostname across ports.
- Deploy each frontend's `dist/` on its own origin. Route `/api/*` to the same
  Next.js API, preserve the original Host and Origin, and serve `index.html`
  for SPA deep links. Serve the PWAs over HTTPS and revalidate `/sw.js` on requests.
- Set `BETTER_AUTH_URL` to the API's public origin and include the three frontend
  origins in `BETTER_AUTH_TRUSTED_ORIGINS`. Configure the dashboard's app links
  through `VITE_BILLING_URL` and `VITE_CAPTAIN_URL`.
- For LAN development, add the LAN hostname or IP with each frontend port
  (3000, 3001, and 3002) to `BETTER_AUTH_TRUSTED_ORIGINS` in `.env.local`.
  Restart the API after changing these values.
- The API reads Better Auth sessions and derives the outlet and sub-outlet scope
  on the server. Dashboard reads and operation endpoints live under
  `/api/dashboard`; the counter and captain share `/api/outlet` reads and
  `/api/billing/orders` write operations.
- The PWAs provide an offline landing page. Orders and stock data require a
  connection. The service workers cache the offline page only.

### Billing and Captain

Use Billing for the counter and Captain for the tables-first layout. Existing
outlet credentials and the permissions assigned in **Team** and **Biller app**
continue to apply in both frontends. Tables are configured in **Biller app →
Tables**. Billing and Captain use the same floor, KOT and order data.

`pnpm db:seed` only adds Maya Foods and does nothing if it already exists.

## Authentication setup

`pnpm admin:bootstrap` creates (or promotes) the first platform administrator
from the `BOOTSTRAP_ADMIN_*` variables in `.env.local`. It is idempotent.
Platform administrators sign in with outlet code `ADMIN` and can open any
outlet dashboard read-only from `/admin`. Owners provision staff at
`/outlet/[outletSlug]/team`.

## What works today

Dashboards live at `/outlet/<slug>` (old `/o/<slug>` links redirect).

- **Sub-outlets.** Each outlet starts with Main Sub Outlet and can add more
  receiving locations. Sub-outlets keep their own stock, wastage and daily
  closing. Staff are shared at the outlet level.
- **Outlet Store.** Select Outlet Store in the location switcher to manage
  the purchasing catalog. All new purchases are posted there. Earlier
  sub-outlet purchases are available in the purchase archives.
- **Shared catalog.** Raw materials, products, units and categories are one
  list per outlet, shared by every sub-outlet. Each sub-outlet keeps its own
  stock of them. Outlet Store holds raw materials only, never products.
- **Transfers.** Choose what to transfer, and only those items are listed:
  - *Raw materials* are issued from Outlet Store to any active sub-outlet. The
    stock leaves Outlet Store and arrives in the sub-outlet in one step. A
    purchase can also be issued on in full as it is posted (*Issue purchase*).
  - *Products* go from one sub-outlet with product stock to another. They
    leave the sender at once and join the receiver's stock when the receiver
    accepts; a rejection (with a reason) sends them back.
  The transfer log records the source, destination, sender, date and quantities.
- **Sales.** Each sub-outlet records one sale per day, split into Cash, UPI,
  Card and Other. Billers enter their own sub-outlet's sale; owners and
  managers can enter any. Once saved, a day can only change
  through an edit request that the accountant approves or rejects. Every save,
  request and decision is kept in the day's Logs.
- **Daily closing.** Per sub-outlet register computed from the ledger:
  opening + purchased + transfer in − transfer out − historical kitchen use − wastage ±
  other = closing. Tomorrow's opening is today's closing. *Close day* locks the
  date; owners can reopen.
- **Items, categories, units.** Automatic item codes (RM001…), one low stock
  alert, par level, opening stock. A deactivated item with zero stock can be
  deleted; if it has history it is hidden but kept for past records.
- **Vendors.** Phone, payment terms, raw materials supplied, bank
  details (holder, account number, IFSC, bank, branch) and a payment QR
  image (PNG/JPEG/WebP, ≤ 1 MB, served only to signed-in outlet members).
- **Purchases** have a date, optional vendor and lines; no invoice number.
- Wastage (with approval threshold; staff reports always wait for an inventory manager, manager or owner), stock, reports.

Every stock change goes through `postMovementInTx` in
`apps/api/src/server/services/stock.ts`: one transaction, balance row locked, decimal
math in Postgres, closing-lock and negative-stock checks, audit row.

## Commands

```bash
pnpm dev          # local development
pnpm typecheck    # TypeScript validation
pnpm lint         # ESLint validation
pnpm build        # production build
pnpm db:generate  # generate a migration from schema changes
pnpm db:migrate   # apply pending migrations
pnpm db:studio    # inspect local data
pnpm admin:bootstrap # create or promote the first platform admin
pnpm db:seed      # load demo outlets and 30 days of activity
pnpm db:setup     # migrate + bootstrap + seed
```


## Dine-in menus and realtime

Run `pnpm db:migrate` against the configured database for the menu details and
Dine-in QR settings. Owners and managers can enable **Dine-in QR** in **Menu
items** for the current location, then download a code per active table. Guest
menus show the available prices, variants, tags and spice ratings. The QR opens
a browse-only menu on the Dashboard origin, so generate printed codes from the
public Dashboard URL.

In development the API uses an in-process event stream. For multi-instance
deployments, configure the Cloudflare Durable Object relay:

```bash
pnpm --filter @outlett/realtime relay:deploy
pnpm --filter @outlett/realtime exec wrangler secret put REALTIME_SECRET
```

Set `OUTLETT_REALTIME_URL` to the Worker origin and
`OUTLETT_REALTIME_SECRET` to the same secret on the API. The API issues
short-lived connection tickets to authenticated outlet members. Clients receive
change signals and refetch authorized API data.

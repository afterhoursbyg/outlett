# Outlett Inventory

A tenant-isolated inventory application for restaurants, bakeries and cafés.
The React frontends use Vite, React Router, TanStack Query and Tailwind CSS. The API uses Express, Better Auth, Drizzle and PostgreSQL.

## Getting started

Copy `.env.example` to `.env.local` and set `POSTGRES_PASSWORD`, `POSTGRES_APP_PASSWORD`, and `BETTER_AUTH_SECRET` to distinct random values. Set `BOOTSTRAP_ADMIN_EMAIL` and a password of at least 12 characters for the local administrator. To reuse an existing local PostgreSQL volume, keep its original owner credentials.

```bash
pnpm install
pnpm dev
```

With a fresh database, open a second terminal to create the local administrator
and load demo data.

```bash
docker compose --env-file .env.local run --rm --build tools sh -ec 'pnpm admin:bootstrap && pnpm db:seed'
```

Open [http://localhost:3001](http://localhost:3001) and sign in to the demo
outlet **Maya Foods** (a random Outlet ID printed by the seed command, sub-outlets Main Sub Outlet and
Maya Sweets). The owner password is `Outlett-Demo-2026!`. The default demo staff PIN is `246810`.

| Who | Login | Sees |
| --- | --- | --- |
| Owner | `priya@outlett.local` | Everything |
| Inventory manager | `meena` | Stock, Outlet Purchases, Transfers, Wastage, Closing |
| Accountant | `sunil` | Payroll, Outlet Purchases, Vendors |
| Platform admin | Outlet ID `000000`, `admin` | `/admin`, any outlet read-only |

## Repository layout

Turborepo runs four frontends and an API in one pnpm workspace. Use Node 22.12 or newer.

| Path | Role | Local port |
| --- | --- | --- |
| `apps/dashboard` | Inventory, sales, payroll, menu, team and billing settings PWA | 3001 |
| `apps/billing` | Counter POS, orders, KOTs, bills and settlement PWA | 3002 |
| `apps/captain` | Tables-first order taking and KOT PWA | 3003 |
| `apps/dinein` | Public Dine-in QR menu | 3004 |
| `apps/api` | Express, Better Auth, Socket.IO and business services | 4000 via Nginx |
| `packages/database` | Drizzle connection, schema, tenant transactions and migrations | |
| `packages/auth` | Better Auth configuration, browser client and permission rules | |
| `packages/types` | Shared data contracts | |
| `packages/validators` | Shared Zod schemas | |
| `packages/api-client` | HTTP transport for frontend queries and mutations | |
| `packages/ui`, `packages/order-ui` | Shared UI and Billing/Captain screens | |
| `packages/core` | Browser-safe formatting, list and report helpers | |

`pnpm dev` starts the Docker backend, waits for it, then starts all four Vite servers. Use `pnpm dev:dashboard`, `pnpm dev:billing`, `pnpm dev:captain`, or `pnpm dev:dine-in` for one frontend with the backend. Pressing Ctrl+C stops Vite. The containers keep running until you run `docker compose --env-file .env.local stop`. Omit `--env-file .env.local` if using `.env`.

### Feature architecture

| Where | What belongs there |
| --- | --- |
| `apps/dashboard/src/app` | Dashboard shell, providers, and route registration. |
| `apps/dashboard/src/features/<feature>` | Dashboard routes, pages, API calls, and UI for a business area. |
| `packages/order-ui/src/features/<feature>` | Workflows used in Billing and Captain, including orders, floor, bills, and availability. |
| `apps/captain/src/features/appearance` | Captain's appearance settings and theme. Billing and Captain each have one entry point and build. |
| `src/shared` within Dashboard or Order UI | UI, session state, and data helpers that multiple features can use. |
| `apps/api/src/modules/<domain>` | Routes, controllers, validation, business logic, and database access within one Express server. |

Frontend app code composes features. Features use shared code, and shared code
has no dependency on app composition or feature internals. Frontend lint checks
these import boundaries. Keep new feature-specific files next to the page or
workflow that uses them.

To trace a salary edit, start at Dashboard's `features/payroll/routes.tsx`,
follow the salary screen to `features/payroll/api.ts`, then open
`apps/api/src/modules/payroll/routes.ts` to find the controller and server
operation. See the [backend architecture guide](apps/api/README.md) for the
server layers.

### API and deployment

- `pnpm dev` starts all four local frontends. Use `pnpm dev:dine-in` to run only the guest frontend and its backend. The API and Better Auth use `http://localhost:4000` by default, and Dine-in QR links use `http://localhost:3004`.
- Each frontend connects directly to the API origin in `VITE_API_URL`.
- The API issues host-only cookies and separates sessions by frontend origin,
  including between local apps on different ports.
- Deploy each frontend's `dist/` on its own HTTPS origin with static SPA
  fallback and `/sw.js` revalidation. Use HTTPS origins on the same site as the
  production API. See [deployment setup](DEPLOYMENT.md).
- Set `BETTER_AUTH_URL` to the API's public origin and include the three staff frontend
  origins in `BETTER_AUTH_TRUSTED_ORIGINS`. Keep the Dine-in origin out of that list. Configure the dashboard's app links
  through `VITE_BILLING_URL` and `VITE_CAPTAIN_URL`.
- For LAN development, add the LAN hostname or IP with each frontend port
  (3001, 3002, and 3003) to `BETTER_AUTH_TRUSTED_ORIGINS` in `.env.local`.
  Set `OUTLETT_HTTP_BIND` to the LAN address and point `VITE_API_URL` and
  `BETTER_AUTH_URL` to the API on that same host. Recreate the Compose services
  and restart the frontend development servers.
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

The demo seed adds menus, tables, a running dine-in KOT, and a settled takeaway
bill at both Maya Foods locations. Sign in with the seeded Outlet ID and demo
PIN (`246810` by default). Use `biller` in Billing or `captain` in Captain for
Main Sub Outlet. Use `sweets_biller` or `sweets_captain` for Maya Sweets.

To add the billing fixtures to an existing local Maya Foods demo, run
`docker compose run --rm --build tools pnpm db:seed` from the repo root.
Use `--env-file .env.local` after `docker compose` if you use `.env.local`.

## Authentication setup

Run `pnpm admin:bootstrap` in the Compose tools service to provision a platform
administrator from the `BOOTSTRAP_ADMIN_*` variables. Existing administrator
credentials are preserved.
Platform administrators sign in with outlet code `000000` and can open any
outlet dashboard read-only from `/admin`. Owners provision staff at
`/outlet/[outletSlug]/team`.

Apply database migrations before deploying the six-digit sign-in form. Outlets
with legacy IDs receive new IDs. Find them in the admin panel and share them
with the affected teams. Staff keep their usernames and credentials.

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
  alert and par level. Raw materials and products start at zero. Authorized users
  can use Edit stock on the Stock tab to post a logged adjustment. A deactivated item with zero stock can be
  deleted; if it has history it is hidden but kept for past records.
- **Vendors.** Phone, payment terms, raw materials supplied, bank
  details (holder, account number, IFSC, bank, branch) and a payment QR
  image (PNG/JPEG/WebP, ≤ 1 MB, served only to signed-in outlet members).
- **Purchases** have a date, optional vendor and lines; no invoice number.
- Wastage (with approval threshold; staff reports always wait for an inventory manager, manager or owner), stock, reports.

Every stock change goes through `postMovementInTx` in
`apps/api/src/modules/inventory/services/stock.ts`: one transaction, balance row locked, decimal
math in Postgres, closing-lock and negative-stock checks, audit row.

## Commands

```bash
pnpm dev          # start the Docker backend and frontend Vite servers
pnpm build        # build all apps
pnpm lint         # run workspace lint
pnpm typecheck    # run workspace type checks
```

Local Compose applies migrations during startup. Use the Compose tools service for local administrator bootstrap and demo seeds. Production pulls the published API image and runs migrations as a one-off job. See the [deployment guide](DEPLOYMENT.md) for VPS commands and backups.


## Dine-in menus and realtime

Compose applies the migrations for menu details and Dine-in QR settings. Owners and managers can enable **Dine-in QR** in **Menu
items** for the current location, then download a code per active table. Guest
menus show the available prices, variants, tags and spice ratings. The QR opens
a browse-only menu on the Dashboard origin, so generate printed codes from the
public Dashboard URL.

Express serves Socket.IO at `/socket.io/` on the API origin. Billing and
Captain authenticate with their existing session cookie and join the authorized
outlet's room. Order changes refresh the floor, live orders, order detail and
bills. Menu and availability changes refresh the ordering menu and item
availability. The apps refetch on reconnect to pick up missed changes.

The VPS Compose stack runs one Express process with Socket.IO's in-memory adapter. See [deployment](DEPLOYMENT.md) for the Nginx WebSocket configuration
and guidance for running multiple processes.

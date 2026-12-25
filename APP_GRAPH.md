# Outlett app graph

Read this first to find the relevant entry points. Paths are relative to the repo root. The linked routes, schemas, and services are the source of truth for implementation details.

```mermaid
flowchart LR
  Guest["Dine-in Vite SPA"] --> Client["api-client · HTTP and realtime"]
  Dash["Dashboard Vite SPA"] -. "Legacy QR redirect" .-> Guest
  Billing["Billing Vite SPA"] --> OrderUI["Shared order-ui"]
  Captain["Captain Vite SPA"] --> OrderUI
  Dash --> Client
  OrderUI --> Client
  Dash --> UI["ui · components / core · utilities"]
  OrderUI --> UI
  Client <-->|HTTP and Socket.IO| API["API · Express"]
  API --> Auth["auth · sessions, scopes and permissions"]
  API --> DB["database · Drizzle and PostgreSQL"]
  Auth --> DB
  API --> Contract["types and validators"]
  Dash --> Contract
  OrderUI --> Contract
```

## Entry points

| Surface | Start here | Scope |
| --- | --- | --- |
| Dashboard · port 3001 | [app/routes.tsx](apps/dashboard/src/app/routes.tsx), [outlet-layout.tsx](apps/dashboard/src/app/outlet-layout.tsx), [app-shell.tsx](apps/dashboard/src/app/app-shell.tsx), [sidebar.ts](apps/dashboard/src/app/sidebar.ts) | Outlet management under `/outlet/:outletSlug`, with the top bar and sidebar in the app shell, plus platform admin and account flows |
| Dine-in guest menu · port 3004 | [main.tsx](apps/dinein/src/main.tsx), [guest-menu.tsx](apps/dinein/src/guest-menu.tsx) | Public `/dine-in/:tableId` on a standalone Vite app. [Legacy Dashboard links](apps/dashboard/src/features/menu/legacy-dine-in-redirect.tsx) redirect here. |
| Billing · port 3002 | [main.tsx](apps/billing/src/main.tsx), [shared routes](packages/order-ui/src/app/routes.tsx) | POS mode for billers, with floor, live orders, order editor, operations, availability, and bills |
| Captain · port 3003 | [main.tsx](apps/captain/src/main.tsx), [captain-app.tsx](apps/captain/src/captain-app.tsx), [shared routes](packages/order-ui/src/app/routes.tsx) | Captain mode for waiters, with shared order screens and Captain appearance settings |
| API and Better Auth · port 4000 | [server.ts](apps/api/src/server.ts), [express-app.ts](apps/api/src/server/express-app.ts), [module registry](apps/api/src/modules/index.ts) | Express route registration, session cookies, origin policy, HTTP and Socket.IO |
| Data | [schema.ts](packages/database/src/schema.ts), [with-outlet.ts](packages/database/src/with-outlet.ts), [migrations](packages/database/drizzle/) | PostgreSQL schema, outlet-scoped transactions, and migration history |

## Feature ownership

Dashboard features live under `apps/dashboard/src/features/`. Shared Billing and Captain features live under `packages/order-ui/src/features/`. API modules live under `apps/api/src/modules/`, each with a `routes.ts` entry point.

| Domain | Frontend features | API module and path family | Data and behavior |
| --- | --- | --- | --- |
| Account and sign-in | Dashboard `auth`, `profile`, shared `auth` | `auth` · `/api/auth/*`, dashboard account and sign-in, billing sign-in | Better Auth user/session/account records and origin-specific cookies |
| Platform administration | Dashboard `admin` | `admin` · `/api/dashboard/admin` | Platform-level administration and outlet provisioning |
| Outlet overview and settings | Dashboard `overview`, `profile`, outlet layout | `outlets` · dashboard home and outlet session, overview, orders, profile, sub-outlets | Outlets, settings, locations, membership scope |
| Staff | Dashboard `team` | `team` · dashboard outlet team and team operations | Memberships, roles, assigned locations |
| Inventory | Dashboard `inventory`, `notifications` | `inventory` · dashboard outlet inventory and inventory operations | Items, units, categories, vendors, purchases, transfers, wastage, adjustments, stock counts, balances, movements, snapshots, notifications, logs |
| Menu and recipes | Dashboard `menu` | `menu` · dashboard menu operations, outlet menu, inventory recipes | Menu categories, variants, items, recipe lines, tables and QR setup |
| Guest ordering | Dine-in guest menu, shared `floor/dine-in-panel.tsx` | `menu` · `/api/dine-in/:tableId`; `billing` · `/api/billing/dine-in/:operation` | Open dine-in orders unlock QR-enabled tables. Staff can lock the table and review requests before sending a KOT. |
| Staff orders and checkout | Shared `floor`, `orders`, `operations`, `bills`, `availability` | `billing` · `/api/outlet/:outletSlug/*` and `/api/billing/orders/:operation` | Dine-in, pickup and delivery, KOTs, order lines, billing, settlement, availability and stock usage |
| Billing access | Dashboard `billing/permission-settings.tsx`, `billing/biller-app-page.tsx`; shared `auth` | `billing` · dashboard biller-app operations and billing home/outlet session | Independent Billing and Captain permissions and location assignments for outlet members |
| Sales | Dashboard `sales` | `sales` · dashboard outlet sales and sales operations | Daily sales and edit requests |
| Reporting | Dashboard `reports`, shared `bills` | `reporting` · dashboard all reports and day-end; `billing` · bills and sales statistics | Aggregates over sales, inventory and billing records |
| Payroll | Dashboard `payroll` | `payroll` · dashboard salaries and my-salary | Salary payments, advances and approval requests |

## Request paths and shared code

- **Dashboard reads and writes** go from a feature's `api.ts` or outlet layout through [api-client](packages/api-client/src/index.ts) to the relevant module's route and controller. Operation schemas unpack input before operations and services apply business rules. Shared request validation is in [validators](packages/validators/src/) and response contracts are in [types](packages/types/src/).
- **Access** starts in [API auth session resolution](apps/api/src/modules/auth/session.ts). [Dashboard role permissions](packages/auth/src/permissions.ts), [billing grants](packages/auth/src/billing-permissions.ts), and [server authorization helpers](packages/auth/src/context.ts) govern access. Billing session responses feed [the shared session hook](packages/order-ui/src/shared/outlet-session.tsx). Standalone apps read an [independent assignment](apps/api/src/modules/billing/repositories/app-assignments.ts) for the member, app, and location. Owners grant or revoke app access in Dashboard → Billing while the member retains their Dashboard role. Successful assignment and permission saves emit an outlet-scoped session change after commit. Billing and Captain refetch their session on that event and when their realtime connection reconnects.
- **Owner app PINs** can be set when granting Billing or Captain access and managed in the owner's outlet profile. Each PIN is scoped to one assignment. Billing and Captain verify it after normal account sign-in and bind verification to the authenticated session. Changing a PIN invalidates earlier verification for that assignment. Staff accounts use their existing profile PIN form.
- **Pickup and delivery** are automatic for active Billing staff with app access. The permission checklist manages the other grants. Captain is dine-in only, including its floor, live orders, lookup, order details, and bills. [Billing context](apps/api/src/modules/billing/context.ts) also limits legacy Staff sessions on the Captain origin, and the [billing service](apps/api/src/modules/billing/services/billing.ts) scopes reads and writes to the available order types. Dine-in ordering uses `order:take`.
- **Sub-outlet Dine-in** is configured under Dashboard → Sub-outlets → Settings and defaults to enabled. When off, Billing opens the item screen for pickup and delivery, Billers with `bill:generate` bill directly from the cart in one transaction, and Captain and guest QR ordering are unavailable at that location. The setting preserves tables and history. Close active dine-in orders before switching off. Changes emit a Billing and Captain session refresh.
- **Sub-outlet Pickup and Delivery** default to enabled and can be switched off independently in Dashboard → Sub-outlets → Settings. Billing hides disabled options for new orders. Orders already started can still be finished and remain in order history. Changes refresh Billing sessions.
- **Sub-outlet Live view** defaults to enabled. Turning it off in Dashboard → Sub-outlets → Settings hides Billing Live view and Captain Pending bills, and blocks the shared live-orders endpoint for that location. Changes refresh both app sessions.
- **Billing bill filters** show Dine In, Pick Up, and Delivery only when enabled for the sub-outlet. The order-type bar appears only when at least two order types are enabled. If the active filter disappears, the list returns to the first page of All.
- **Printed bills in Billing** show a receipt-shaped settlement icon on the table card and a Settle Bill button on the order screen. Both open the [shared payment-mode dialog](packages/order-ui/src/features/orders/printed-bill-settlement.tsx) with cash change or the settlement amount and save the tip with the payment in one settlement transaction. The expandable bill details panel has a full-width charcoal gray background and a standard divider above the total. The surrounding order footer and discount editor follow the app theme, and the toggle stays light. Bill details and the total summary use a consistent amount font size.
- **Inventory catalog** lets Inventory Managers manage raw materials, inventory categories, and units, including their record logs. Products and menu management use the existing item permission.
- **Inventory item lists** use one catalog response per route. Search, filters, sorting, and pagination use URL state and run locally. Record-log panels mount when opened.
- **Inventory stock** starts at zero for new raw materials in Outlet Store and new products in the sub-outlet that creates them. The [Stock tab](apps/dashboard/src/features/inventory/stock-page.tsx) lets users with adjustment approval permission enter the first quantity and total cost of a raw material in Outlet Store. The raw materials table supports a category filter. Subsequent raw material edits require a new on-hand quantity and a reason. The [adjustment service](apps/api/src/modules/inventory/services/stock-adjustments.ts) records the difference in the ledger and captures the reason in the adjustment and movement audit record. [Stock logs](apps/api/src/modules/inventory/services/stock-logs.ts) show the reason, actor, time, movement, and before and after quantities.
- **Orders and stock** flow through [order operations](apps/api/src/modules/billing/operations/orders.ts) and the billing service. [Stock usage](apps/api/src/modules/billing/services/stock-usage.ts) connects billing to inventory movements. [Order repository](apps/api/src/modules/billing/repositories/orders.ts) reads order details in KOT sequence. The Billing and Captain order screens show unsent items below all existing KOT groups.
- **Menu taxes** are outlet-scoped named rates managed under Dashboard Menu → Taxes. The item editor assigns multiple rates through a searchable checkbox dropdown. Composite foreign keys scope each assignment to the item’s outlet. Billing adds the selected rates and snapshots the combined rate on each order line. Rate edits refresh the combined rate for future order lines. A referenced tax cannot be deleted.
- **Menu item creation** starts in [the Dashboard menu list](apps/dashboard/src/features/menu/menu.tsx) and uses [the shared item editor](apps/dashboard/src/features/menu/menu-item-editor.tsx) for details, area availability, and variants. The [shared form dropdown](packages/ui/src/search-dropdown.tsx) filters options as the user types. On touch devices, tapping the trigger opens the choices without automatically focusing the search input. Several-item mode saves one item at a time through the existing menu API. An item’s Dine-in QR display name can be set after creation.
- **Item recipes** use the shared Dashboard pagination, search, and sort controls in [the recipe table](apps/dashboard/src/features/menu/recipes-page.tsx). Selecting a recipe or following a menu item’s recipe link opens [the ingredients panel](apps/dashboard/src/features/menu/recipe-ingredients.tsx), where authorized staff can edit and save the recipe.
- **Guest ordering** flows from the guest menu through [guest controller](apps/api/src/modules/menu/controllers/dine-in.ts) to table-scoped request state. The guest menu shows the lowest available variant price and the combined quantity for each item. The quantity buttons open a variant sheet for items with variants. Each variant has its own quantity control and cart row. **Place Order** submits the cart for staff review. [Staff review service](apps/api/src/modules/billing/services/dine-in-ordering.ts) uses the open order to enable guest ordering automatically, honors a manual lock for that order, and shares the KOT transaction for staff approval. Printing a bill closes the automatic ordering window.
- **Realtime** flows from [billing change events](apps/api/src/modules/billing/changes.ts) through the [API socket server](apps/api/src/server/socket-server.ts) and [client subscription](packages/api-client/src/realtime.ts) to [React Query invalidation](packages/order-ui/src/features/orders/billing-realtime.tsx). Table additions, deletions, and on/off changes refresh the live floor. Table name and area edits, menu category edits, menu sort order, inventory units, and inventory categories refresh in the Dashboard tab that saves them without a socket broadcast. Other screens pick them up on normal reads, including reloads. Shared outlet read helpers and query keys are in [outlet-api.ts](packages/order-ui/src/shared/outlet-api.ts).
- **Presentation and utilities** live in [ui](packages/ui/src/) for reusable components and [core](packages/core/src/) for shared utilities such as formatting and list parameters.
- **Mobile form controls** use 16 px text via the [shared theme](packages/ui/src/theme.css) to prevent focus-triggered zoom while preserving pinch-to-zoom.

## Development and deployment

- [Root package scripts](package.json) coordinate pnpm and Turbo. [Workspace catalog](pnpm-workspace.yaml) pins shared dependencies. [dev-backend.sh](scripts/dev-backend.sh) starts local backend infrastructure.
- API tests live beside server helpers in [apps/api/src/server](apps/api/src/server/). App and package scripts define build, lint, and typecheck commands.
- [DEPLOYMENT.md](DEPLOYMENT.md) covers production. Cloudflare serves four separate Vite builds as static assets. `outlett-dinein` owns `dinein.outlett.in`; publishing Dashboard or Dine-in requires the completed domain transfer. The [Cloudflare validator](deploy/validate-cloudflare.py) checks exact custom domains and static assets. Dine-in rollout verifies guest API isolation and the published guest SPA and CSP. The [Vite build environment](scripts/vite-build-env.mjs) isolates local environment files from production frontend builds. Docker Compose on Lightsail runs Nginx, the API on internal port 3000, and PostgreSQL. [Cloudflare CI](.github/workflows/cloudflare.yml) and [API image CI](.github/workflows/api-image.yml) are separate workflows.

- The replacement [validation and candidate workflow](.github/workflows/ci.yml) extends the Worker dependency planner to cover the API and tests PostgreSQL 17 upgrades. The gated [production coordinator](.github/workflows/release-production.yml) and [rollback workflow](.github/workflows/rollback-production.yml) share a production queue. The [host deployment service](deploy/vps/) pins API releases to validated GHCR digests and checks migration history through a read-only PostgreSQL role before approving candidate execution with owner credentials, and the [migration approval CLI](deploy/ci/approve.mjs) reviews the live journal and dispatches a pinned release through a separate restricted operator SSH command. The [release runbook](deploy/PRODUCTION_RELEASES.md) covers setup, backup verification, and cutover.

- The [historical 54-migration database reset runbook](deploy/maintenance/PRODUCTION_DATA_RESET.md) documents the operator-approved procedure for clearing disposable production data while preserving platform administrator authentication and database infrastructure.

## Maintenance

On each prompt in this repo, start here and use the closest linked entry point. Before finishing work, check any affected entries and update this graph in the same change when routes, modules, ownership, contracts, permissions, data flows, or deployment change. For prompts that leave the graph accurate, keep the file as-is.

# Outlett deployment context

Outlett is a restaurant inventory, sales, payroll and ordering system in a pnpm 12.23.0 / Turborepo workspace. Use Node.js 22.12 or newer, per the repository README. This file describes the repository for deployment planning and contains no environment values or credentials.

## Applications

| Path | Runtime and role | Local port | Production output |
| --- | --- | --- | --- |
| `apps/dashboard` | Vite React SPA/PWA for owners, inventory and payroll, team management, billing settings | 3001 | `apps/dashboard/dist/` |
| `apps/billing` | Vite React SPA/PWA for counter orders and settlement | 3002 | `apps/billing/dist/` |
| `apps/captain` | Vite React SPA/PWA for tables and KOTs | 3003 | `apps/captain/dist/` |
| `apps/dinein` | Public QR menu | 3004 | `apps/dinein/dist/` |
| `apps/api` | Express routes, Better Auth, and PostgreSQL-backed business services | 4000 | `apps/api/dist/server.cjs`, served by Node.js |

## Repository structure

| Path | Contents |
| --- | --- |
| `apps/api/src/modules/` | Feature modules with route registration, controllers, schemas, services and repositories |
| `apps/api/src/server/` | Sessions, access checks, dashboard loaders, operations, services, and realtime integration |
| `apps/api/scripts/` | Platform admin bootstrap and optional demo seeding |
| `apps/dashboard/src/main.tsx` | Dashboard browser route definitions |
| `apps/{dashboard,billing,captain}/public/` | PWA service workers, manifests, icons and offline pages |
| `packages/order-ui/` | Shared Billing and Captain routes and screens |
| `packages/api-client/` | Fetch transport, React Router helpers and realtime client |
| `packages/auth/` | Better Auth settings and permission rules |
| `packages/database/` | Drizzle schema, database pool and tenant transactions |
| `packages/database/drizzle/` | Versioned PostgreSQL migrations |
| `packages/types/`, `packages/validators/` | Shared contracts and Zod validation |
| `packages/ui/`, `packages/core/` | UI primitives and browser-safe helpers |
| `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json` | Workspace packages, dependency versions and task orchestration |
| `docker-compose.yaml`, `compose.production.yaml` | Separate local and production stacks for Express, Socket.IO, PostgreSQL and Nginx. Production terminates TLS in Nginx. |
| `deploy/docker/` | Nginx configuration and container database entrypoint. |
| `deploy/backup/`, `deploy/certbot/` | Host backup units, backup script and Certbot deploy hook. |
| `deploy/cloudflare-plan.mjs` | Selects affected static frontends in Cloudflare CI. |
| `.env.example` | Environment variable names and local examples |

## Hosting contract

- Build the whole workspace with `pnpm build`, or run `pnpm --filter @outlett/<app> build` for an individual deployable app. Start the backend with Docker Compose. Local Nginx publishes port 4000. The production image exposes internal port 3000 to Nginx.
- Host the four SPA builds as assets-only Workers with `single-page-application` fallback. Browsers send API requests directly to the origin in `VITE_API_URL`.
- Serve production apps and the API over HTTPS on the same site. Set `BETTER_AUTH_URL` to the API origin and list the exact staff frontend origins in production `ALLOWED_ORIGINS`. Dine-in uses the separate guest API policy. Cookies are host-only on the API and named separately for each frontend origin.
- Revalidate `/sw.js` using `public/_headers`. The service workers cache the offline page and leave API traffic to the network.
- Socket.IO uses the existing billing session cookies and authorizes the outlet and app mode on each connection.
- Local Compose applies migrations before Express starts and uses the on-demand tools service for administrator bootstrap. Production runs migration and bootstrap commands from the published image before starting the API. See [the production runbook](DEPLOYMENT.md). Seed demo data only in local development.

## Environment variables

| Variable | Scope |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` | Compose PostgreSQL owner and migration credentials. |
| `POSTGRES_APP_PASSWORD` | Password for the restricted runtime role, configured by the migration job. Local Compose also uses it to construct the runtime URL. |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL` | Production PostgreSQL URLs for the restricted runtime and the database owner, respectively. |
| `BETTER_AUTH_URL` | API. Public API origin. |
| `JWT_SECRET`, `BETTER_AUTH_SECRET` | Private auth secret in production and local Compose, respectively. |
| `ALLOWED_ORIGINS`, `BETTER_AUTH_TRUSTED_ORIGINS` | Comma-separated exact frontend origins in production and local Compose, respectively. |
| `VITE_BILLING_URL`, `VITE_CAPTAIN_URL` | Dashboard build. Public frontend origins used for outgoing app links. |
| `VITE_API_URL` | Public API origin for the four Vite apps. Production builds use explicit environment overrides or the public defaults. Root `.env` files supply local Vite settings. |
| `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | Platform administrator bootstrap job. |
| `DEMO_PASSWORD`, `DEMO_PIN` | Optional overrides passed to a local demo seed run. |

## API endpoints

The list below comes from the Express route registrations composed in `apps/api/src/modules/index.ts`. Segments in braces are path parameters. The Better Auth catch-all delegates its subroutes to the installed library and configured username and two-factor plugins.

| HTTP method | Route |
| --- | --- |
| GET, POST | `/api/auth/{...all}` |
| GET | `/api/billing/home` |
| POST | `/api/billing/orders/{operation}` |
| POST | `/api/billing/sign-in/{operation}` |
| GET | `/api/dashboard/account/profile` |
| POST | `/api/dashboard/admin/{operation}` |
| GET | `/api/dashboard/admin` |
| POST | `/api/dashboard/biller-app/{operation}` |
| GET | `/api/dashboard/home` |
| POST | `/api/dashboard/inventory/{operation}` |
| POST | `/api/dashboard/menu/{operation}` |
| GET | `/api/dashboard/outlet/{outletSlug}/biller-app` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/categories` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/closing` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/products` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/purchases/invoice/{date}` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/purchases` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/raw-materials` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/recipes` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/reports` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/stock` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/transfers` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/units` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/vendors/{supplierId}/qr` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/vendors` |
| GET | `/api/dashboard/outlet/{outletSlug}/inventory/wastage` |
| GET | `/api/dashboard/outlet/{outletSlug}/menu/categories` |
| GET | `/api/dashboard/outlet/{outletSlug}/menu/items` |
| GET | `/api/dashboard/outlet/{outletSlug}/my-salary` |
| GET | `/api/dashboard/outlet/{outletSlug}/overview` |
| GET | `/api/dashboard/outlet/{outletSlug}/profile` |
| GET | `/api/dashboard/outlet/{outletSlug}/reports/all/{report}` |
| GET | `/api/dashboard/outlet/{outletSlug}/reports/all` |
| GET | `/api/dashboard/outlet/{outletSlug}/reports/day-end` |
| GET | `/api/dashboard/outlet/{outletSlug}/salaries` |
| GET | `/api/dashboard/outlet/{outletSlug}/sales` |
| GET | `/api/dashboard/outlet/{outletSlug}/session` |
| GET | `/api/dashboard/outlet/{outletSlug}/sub-outlets` |
| GET | `/api/dashboard/outlet/{outletSlug}/team` |
| POST | `/api/dashboard/salaries/{operation}` |
| POST | `/api/dashboard/sales/{operation}` |
| POST | `/api/dashboard/sign-in/{operation}` |
| POST | `/api/dashboard/team/{operation}` |
| GET | `/api/dine-in/{tableId}` |
| GET | `/api/outlet/{outletSlug}/availability` |
| GET | `/api/outlet/{outletSlug}/bills` |
| GET | `/api/outlet/{outletSlug}/floor` |
| GET | `/api/outlet/{outletSlug}/live` |
| GET | `/api/outlet/{outletSlug}/menu` |
| GET | `/api/outlet/{outletSlug}/orders/{orderId}/logs` |
| GET | `/api/outlet/{outletSlug}/orders/{orderId}` |
| GET | `/api/outlet/{outletSlug}/session` |

### Registered operation endpoints

Each name below replaces `{operation}` in the indicated POST route. Requests use JSON positional argument arrays or multipart form data through the shared API client.

#### `/api/billing/orders/{operation}`

- `/api/billing/orders/sendKotAction`
- `/api/billing/orders/updateDetailsAction`
- `/api/billing/orders/shiftTableAction`
- `/api/billing/orders/changeItemAction`
- `/api/billing/orders/packingAction`
- `/api/billing/orders/tipAction`
- `/api/billing/orders/discountAction`
- `/api/billing/orders/billAction`
- `/api/billing/orders/settleAction`
- `/api/billing/orders/editBillAction`
- `/api/billing/orders/cancelAction`
- `/api/billing/orders/switchSubOutletAction`
- `/api/billing/orders/setItemAvailabilityAction`
- `/api/billing/orders/findOrderAction`

#### `/api/billing/sign-in/{operation}`

- `/api/billing/sign-in/checkOutletCode`
- `/api/billing/sign-in/resolveSignedInDestination`

#### `/api/dashboard/admin/{operation}`

- `/api/dashboard/admin/createOutletWithOwner`
- `/api/dashboard/admin/createOutletUser`
- `/api/dashboard/admin/suspendOutlet`

#### `/api/dashboard/biller-app/{operation}`

- `/api/dashboard/biller-app/saveTableAction`
- `/api/dashboard/biller-app/toggleTableAction`
- `/api/dashboard/biller-app/deleteTableAction`
- `/api/dashboard/biller-app/saveBillingPermissionsAction`
- `/api/dashboard/biller-app/setBillingRoleAction`

#### `/api/dashboard/inventory/{operation}`

- `/api/dashboard/inventory/createItemAction`
- `/api/dashboard/inventory/toggleItemAction`
- `/api/dashboard/inventory/createSupplierAction`
- `/api/dashboard/inventory/updateSupplierAction`
- `/api/dashboard/inventory/toggleSupplierAction`
- `/api/dashboard/inventory/postPurchaseAction`
- `/api/dashboard/inventory/editPurchaseDayAction`
- `/api/dashboard/inventory/loadPurchaseDayLinesAction`
- `/api/dashboard/inventory/loadPurchaseDayLogsAction`
- `/api/dashboard/inventory/logWastageAction`
- `/api/dashboard/inventory/decideWastageAction`
- `/api/dashboard/inventory/updateItemAction`
- `/api/dashboard/inventory/deleteItemAction`
- `/api/dashboard/inventory/createCategoryAction`
- `/api/dashboard/inventory/renameCategoryAction`
- `/api/dashboard/inventory/deleteCategoryAction`
- `/api/dashboard/inventory/createUnitAction`
- `/api/dashboard/inventory/updateUnitAction`
- `/api/dashboard/inventory/deleteUnitAction`
- `/api/dashboard/inventory/selectSubOutletAction`
- `/api/dashboard/inventory/createSubOutletAction`
- `/api/dashboard/inventory/renameSubOutletAction`
- `/api/dashboard/inventory/toggleSubOutletAction`
- `/api/dashboard/inventory/deleteSubOutletAction`
- `/api/dashboard/inventory/sendTransferAction`
- `/api/dashboard/inventory/sendProductTransferAction`
- `/api/dashboard/inventory/acceptTransferAction`
- `/api/dashboard/inventory/rejectTransferAction`
- `/api/dashboard/inventory/closeDayAction`
- `/api/dashboard/inventory/reopenDayAction`
- `/api/dashboard/inventory/getNotificationsAction`
- `/api/dashboard/inventory/setProductStockAction`
- `/api/dashboard/inventory/loadRecordLogsAction`
- `/api/dashboard/inventory/respondToIssueAction`
- `/api/dashboard/inventory/confirmReturnAction`

#### `/api/dashboard/menu/{operation}`

- `/api/dashboard/menu/setDineInQrAction`
- `/api/dashboard/menu/createMenuItemAction`
- `/api/dashboard/menu/updateMenuItemAction`
- `/api/dashboard/menu/toggleMenuItemAction`
- `/api/dashboard/menu/deleteMenuItemAction`
- `/api/dashboard/menu/saveRecipeAction`
- `/api/dashboard/menu/createMenuCategoryAction`
- `/api/dashboard/menu/renameMenuCategoryAction`
- `/api/dashboard/menu/deleteMenuCategoryAction`
- `/api/dashboard/menu/reorderMenuAction`

#### `/api/dashboard/salaries/{operation}`

- `/api/dashboard/salaries/loadMySalaryLogsAction`
- `/api/dashboard/salaries/loadSalaryLogsAction`
- `/api/dashboard/salaries/setMonthlySalaryAction`
- `/api/dashboard/salaries/settleSalaryAction`
- `/api/dashboard/salaries/markSalaryUnpaidAction`
- `/api/dashboard/salaries/addAdvanceAction`
- `/api/dashboard/salaries/editAdvanceAction`
- `/api/dashboard/salaries/deleteAdvanceAction`
- `/api/dashboard/salaries/decideRequestAction`

#### `/api/dashboard/sales/{operation}`

- `/api/dashboard/sales/saveSaleAction`
- `/api/dashboard/sales/decideSaleRequestAction`

#### `/api/dashboard/sign-in/{operation}`

- `/api/dashboard/sign-in/checkOutletCode`
- `/api/dashboard/sign-in/resolveSignedInDestination`

#### `/api/dashboard/team/{operation}`

- `/api/dashboard/team/createStaffUser`
- `/api/dashboard/team/unlockStaffUser`
- `/api/dashboard/team/resetStaffPin`
- `/api/dashboard/team/updateStaffMember`

### Routing notes

- Billing/Captain bootstrap routes pass `mode=pos` or `mode=captain`. Billing accepts assigned Billers and Captain accepts assigned Waiters/Captains with explicit permissions. Both share the same outlet order data. The API exposes Socket.IO at `/socket.io/`, with WebSocket and HTTP polling transports.
- Dashboard overview supports `salesDate` and optional `salesEnd` in ISO date format. The selected day or range is inclusive and uses the India business date.
- `GET /api/dine-in/{tableId}` supplies the public QR menu.

## Browser routes

### Dine-in

- `/dine-in/:tableId` on `dinein.outlett.in`

### Dashboard

- `/`
- `/account/profile`
- `/admin`
- `/dine-in/:tableId` redirects to the Dine-in app
- `/sign-in`
- `/o/*`
- `/outlet/:outletSlug`
- `/outlet/:outletSlug/reports`
- `/outlet/:outletSlug/inventory/items`
- `/outlet/:outletSlug/inventory/suppliers/*`
- `/outlet/:outletSlug/biller-app`
- `/outlet/:outletSlug/inventory/categories`
- `/outlet/:outletSlug/inventory/closing`
- `/outlet/:outletSlug/inventory`
- `/outlet/:outletSlug/inventory/products`
- `/outlet/:outletSlug/inventory/purchases`
- `/outlet/:outletSlug/inventory/raw-materials`
- `/outlet/:outletSlug/inventory/recipes`
- `/outlet/:outletSlug/inventory/reports`
- `/outlet/:outletSlug/inventory/stock`
- `/outlet/:outletSlug/inventory/transfers`
- `/outlet/:outletSlug/inventory/units`
- `/outlet/:outletSlug/inventory/vendors`
- `/outlet/:outletSlug/inventory/wastage`
- `/outlet/:outletSlug/menu/categories`
- `/outlet/:outletSlug/menu/items`
- `/outlet/:outletSlug/menu`
- `/outlet/:outletSlug/my-salary`
- `/outlet/:outletSlug/profile`
- `/outlet/:outletSlug/reports/all/:report`
- `/outlet/:outletSlug/reports/all`
- `/outlet/:outletSlug/reports/day-end`
- `/outlet/:outletSlug/salaries`
- `/outlet/:outletSlug/sales`
- `/outlet/:outletSlug/sub-outlets`
- `/outlet/:outletSlug/team`

### Billing and Captain

- `/`
- `/sign-in`
- `/no-access`
- `/outlet/:outletSlug`
- `/outlet/:outletSlug/live`
- `/outlet/:outletSlug/operations`
- `/outlet/:outletSlug/items`
- `/outlet/:outletSlug/bills`
- `/outlet/:outletSlug/order`
- `/outlet/:outletSlug/order/:orderId`
- `/outlet/:outletSlug/settings` (Captain only)

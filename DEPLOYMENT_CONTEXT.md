# Outlett deployment context

Outlett is a restaurant inventory, sales, payroll and ordering system in a pnpm 12.23.0 / Turborepo workspace. Use Node.js 22.12 or newer, per the repository README. This file describes the repository for deployment planning and contains no environment values or credentials.

## Applications

| Path | Runtime and role | Local port | Production output |
| --- | --- | --- | --- |
| `apps/dashboard` | Vite React SPA/PWA for owners, inventory and payroll, team management, billing settings, and the public QR menu | 3000 | `apps/dashboard/dist/` |
| `apps/billing` | Vite React SPA/PWA for counter orders and settlement | 3001 | `apps/billing/dist/` |
| `apps/captain` | Vite React SPA/PWA for tables and KOTs | 3002 | `apps/captain/dist/` |
| `apps/api` | Next.js Route Handlers, Better Auth, and PostgreSQL-backed business services | 3003 | `apps/api/.next/`, served by `next start` |
| `apps/realtime` | Optional Cloudflare Worker and Durable Object for multi-instance change notifications | Wrangler | `apps/realtime/wrangler.toml` configuration |

## Repository structure

| Path | Contents |
| --- | --- |
| `apps/api/src/app/api/` | HTTP route handlers |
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
| `docker-compose.yaml` | Local PostgreSQL 17 only, bound to `127.0.0.1:5433` |
| `.env.example` | Environment variable names and local examples |

## Hosting contract

- Build the whole workspace with `pnpm build`, or run `pnpm --filter @outlett/<app> build` for an individual deployable app. Start the API with `pnpm --filter @outlett/api start`. Its start script uses port 3003.
- Host the three SPA builds on separate HTTPS origins. On each origin, proxy `/api/*` to the same API before applying the SPA fallback. Preserve the original Host and Origin for auth and origin checks. Serve existing static assets directly and fall back to `index.html` for browser routes.
- Vite's `OUTLETT_API_TARGET` is a **development/preview** proxy setting. Frontend production bundles call relative `/api` URLs and require the hosting proxy or rewrite.
- Cookies are host-scoped. Separate frontend hostnames have independent sessions. The production auth service needs the configured public API origin and all frontend origins in its trusted origins list.
- Revalidate each app's `/sw.js`. Its offline page is cached, while order and inventory data require a connection.
- The outlet event stream uses server-sent events without the Worker. If proxying it, allow long-lived streaming responses and avoid buffering. The optional Worker uses signed WebSocket URLs for subscriptions.
- Apply the checked-in migrations using `pnpm db:migrate`. Provision the first platform admin with `pnpm admin:bootstrap`. `pnpm db:setup` also seeds demo data. Keep demo seeding separate from a live database.

## Environment variables

| Variable | Scope |
| --- | --- |
| `DATABASE_URL` | API and migration/bootstrap jobs. PostgreSQL connection string. |
| `BETTER_AUTH_URL` | API. Public API origin. |
| `BETTER_AUTH_SECRET` | API. Private random secret shared by API instances. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | API. Comma-separated frontend origins with scheme and any port. |
| `VITE_BILLING_URL`, `VITE_CAPTAIN_URL` | Dashboard build. Public frontend origins used for outgoing app links. |
| `OUTLETT_API_TARGET` | Optional Vite dev/preview proxy target. |
| `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_OUTLET_ID`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | Platform administrator bootstrap job. |
| `DEMO_PASSWORD`, `DEMO_PIN` | Optional demo seed job. |
| `OUTLETT_REALTIME_URL`, `OUTLETT_REALTIME_SECRET` | Optional API relay configuration. |
| `REALTIME_SECRET` | Optional Worker secret, matching the API relay secret. |

## API endpoints

The list below comes from the Next.js route handlers. Segments in braces are path parameters. The Better Auth catch-all delegates its subroutes to the installed library and configured username and two-factor plugins.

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
| GET | `/api/outlet/{outletSlug}/events` |
| GET | `/api/outlet/{outletSlug}/events/ticket` |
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

- Billing/Captain bootstrap routes pass `mode=pos` or `mode=captain`. Billing accepts assigned Billers and Captain accepts assigned Waiters/Captains with explicit permissions. Both share the same outlet order data.
- Dashboard overview supports `salesDate` and optional `salesEnd` in ISO date format. The selected day or range is inclusive and uses the India business date.
- `GET /api/dine-in/{tableId}` supplies the public QR menu.
- `GET /api/outlet/{outletSlug}/events` is the SSE stream. `GET /api/outlet/{outletSlug}/events/ticket` issues a signed relay connection URL when configured.
- Optional Worker endpoints are `POST /publish/{outletId}` with a signed header and `GET /listen/{outletId}?expires=…&signature=…` with a WebSocket upgrade. These live on the Worker origin.

## Browser routes

### Dashboard

- `/`
- `/account/profile`
- `/admin`
- `/dine-in/:tableId`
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

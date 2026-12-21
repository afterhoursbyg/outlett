# Express API modules

`src/server.ts` starts the Node.js process. `src/server/express-app.ts` installs shared origin checks, security headers, health checks, error handling and request streaming. It mounts the features listed in `src/modules/index.ts`.

Each feature uses the layers it needs.

| Layer | Responsibility |
| --- | --- |
| `routes.ts` | Registers HTTP paths and methods with Express. |
| `controllers/` | Reads request inputs, validates them, calls an application operation or query, and returns an HTTP response. |
| `schemas/` | Defines the request envelope for JSON and multipart operations. Reusable domain schemas live in `@outlett/validators`. |
| `operations/`, `queries/` | Resolves the caller, coordinates the use case, and shapes the result consumed by the frontend. |
| `services/` | Applies business rules and authorization, and coordinates transactions and cross-module work. |
| `repositories/` | Reads and writes PostgreSQL records. Helpers participating in a larger transaction receive its Drizzle transaction. |

For example, the billing controller validates a KOT request. A billing operation resolves the caller and schedules realtime publishing after the response. The billing service commits the order transaction. Billing order reads use an order repository, and inventory closing uses a repository for ledger reads and bulk snapshot writes. Keep transaction ownership visible in the service, and pass the active transaction through to repository helpers.

Auth owns the request session and outlet context. Modules share permission rules through `@outlett/auth`, tenant-scoped transactions through `@outlett/database`, and frontend contracts through `@outlett/types`. Contract projections that reference API code use type-only exports.

`src/server/socket-server.ts` attaches Socket.IO to the API HTTP server.
Billing owns socket authorization and publishes change notifications after
successful writes. Socket.IO uses the authorized outlet room, and clients
fetch the updated data through the regular HTTP endpoints.

From the repository root, run `pnpm --filter @outlett/api test` and `pnpm --filter @outlett/api build`. See the [VPS deployment guide](../../DEPLOYMENT.md) for the Compose stack, Nginx configuration, and database setup.

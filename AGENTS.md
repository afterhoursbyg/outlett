<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## App graph

Read [APP_GRAPH.md](APP_GRAPH.md) at the start of each prompt in this repo and use it to locate the relevant code. Before finishing, check the affected entries and update the graph when the work changes anything it describes.

## Database schema changes

Include a properly generated Drizzle migration and its snapshot with every schema change. Run `pnpm db:generate` against the repository schema and review the generated SQL, constraints, tenant policies, and deployment compatibility. Preserve applied migration files and snapshots. Use a follow-up migration for corrections. Run Drizzle's migration history check and test both a fresh install and an upgrade from the previous applied migrations on disposable PostgreSQL 17 with representative data. Record the verification and any required maintenance window or backfill in the change summary. Production migration approvals require explicit operator review through the release procedure in [deploy/PRODUCTION_RELEASES.md](deploy/PRODUCTION_RELEASES.md).

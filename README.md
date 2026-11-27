# Outlett Inventory

A Next.js inventory application backed by PostgreSQL and Drizzle ORM. The UI
uses Tailwind CSS and shadcn conventions with centralized light-blue design
tokens in `src/app/globals.css`.

## Getting started

Create the local environment file and start PostgreSQL:

```bash
cp .env.example .env.local
docker compose up -d
```

Generate and apply database migrations, then start the app:

```bash
pnpm db:generate
pnpm db:migrate
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project foundation

- `docker-compose.yaml` runs the local PostgreSQL 17 database.
- `drizzle.config.ts` configures versioned migrations in `drizzle/`.
- `src/db/index.ts` exports the shared database client.
- `src/db/schema.ts` contains the Drizzle models.
- `components.json` configures shadcn components.
- `src/app/globals.css` is the single source of truth for colors and radii.

## Commands

```bash
pnpm dev          # local development
pnpm typecheck    # TypeScript validation
pnpm lint         # ESLint validation
pnpm build        # production build
pnpm db:generate  # generate a migration from schema changes
pnpm db:migrate   # apply pending migrations
pnpm db:studio    # inspect local data
```

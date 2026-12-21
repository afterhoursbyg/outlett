FROM node:24-bookworm-slim AS tools
WORKDIR /outlett
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api ./apps/api
COPY packages ./packages
COPY deploy/docker/database-url.mjs deploy/docker/with-database.sh ./deploy/docker/
RUN --mount=type=cache,target=/pnpm/store,sharing=locked pnpm --filter @outlett/api... install --frozen-lockfile --store-dir /pnpm/store
ENTRYPOINT ["sh", "/outlett/deploy/docker/with-database.sh"]

FROM tools AS build
RUN pnpm --filter @outlett/api build
RUN pnpm --filter @outlett/api exec esbuild scripts/migrate.ts scripts/bootstrap-admin.ts ../../packages/database/scripts/configure-runtime-role.mjs \
    --bundle --platform=node --target=node22 --format=cjs --external:pg-native --out-extension:.js=.cjs --outdir=dist --entry-names='[name]' \
    && cp -R packages/database/drizzle /migrations \
    && find /migrations -type f ! -name migration.sql -delete

FROM node:24-alpine AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 NODE_OPTIONS=--max-old-space-size=320
WORKDIR /outlett
COPY --from=build /outlett/apps/api/dist/server.cjs* /outlett/apps/api/dist/migrate.cjs /outlett/apps/api/dist/bootstrap-admin.cjs /outlett/apps/api/dist/configure-runtime-role.cjs ./
COPY --from=build /migrations ./migrations
COPY deploy/docker/api-package.json ./package.json
COPY deploy/docker/database-url.mjs deploy/docker/with-database.sh deploy/docker/migrate.sh ./
USER node
EXPOSE 3000
ENTRYPOINT ["sh", "/outlett/with-database.sh"]
CMD ["node", "--enable-source-maps", "server.cjs"]

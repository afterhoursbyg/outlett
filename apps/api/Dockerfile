FROM node:24-bookworm-slim AS tools
WORKDIR /outlett
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/auth/package.json ./packages/auth/
COPY packages/core/package.json ./packages/core/
COPY packages/database/package.json ./packages/database/
COPY packages/order-ui/package.json ./packages/order-ui/
COPY packages/types/package.json ./packages/types/
COPY packages/ui/package.json ./packages/ui/
COPY packages/validators/package.json ./packages/validators/
RUN --mount=type=cache,target=/pnpm/store,sharing=locked pnpm --filter @outlett/api... install --frozen-lockfile --store-dir /pnpm/store
COPY tsconfig.base.json ./
COPY apps/api ./apps/api
COPY packages ./packages
COPY deploy/docker/database-url.mjs deploy/docker/with-database.sh ./deploy/docker/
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

# Preserve the npm-based legacy runtime while validating the slimmer release image.
FROM runtime AS release
# Identify the second rollback-drill candidate in OCI image metadata.
LABEL in.outlett.release-purpose="rollback-drill"
USER root
RUN apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
USER node

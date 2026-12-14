# syntax=docker/dockerfile:1
# Build context: repository root.

FROM node:24-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/tools/package.json apps/tools/
RUN npm ci --ignore-scripts && npm rebuild sharp
COPY . .
RUN npx ng build tools --configuration production
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-slim AS runtime
ENV NODE_ENV=production \
    TOOLS_PORT=4000 \
    REDIRECTOR_HTTP_PORT=4100 \
    DB_MIGRATE_ON_BOOT=true \
    DB_MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/dist/tools ./dist/tools
COPY --from=build /repo/tools/urls/server-shared/db/migrations ./drizzle
USER node
EXPOSE 4000 4100
COPY apps/tools/healthcheck.mjs ./healthcheck.mjs
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD node healthcheck.mjs
CMD ["node", "dist/tools/server/server.mjs"]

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
    PORT=4100 \
    DB_MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/dist/tools ./dist/tools
COPY --from=build /repo/apps/tools/drizzle ./drizzle
USER node
EXPOSE 4100
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/tools/server/server.mjs"]

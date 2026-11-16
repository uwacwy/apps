# syntax=docker/dockerfile:1
# Build context: repository root.

FROM node:24-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/donate/package.json apps/donate/
RUN npm ci --ignore-scripts && npm rebuild sharp
COPY . .
RUN npx ng build donate --configuration production
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-slim AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    DATA_DIR=/data \
    DB_MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/dist/donate ./dist/donate
COPY --from=build /repo/apps/donate/drizzle ./drizzle
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/donate/server/server.mjs"]

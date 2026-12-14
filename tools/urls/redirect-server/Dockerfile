# syntax=docker/dockerfile:1
# Build context: repository root.
FROM node:24-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/tools/package.json apps/tools/
RUN npm ci --ignore-scripts && npm rebuild sharp
COPY . .
RUN npm run build:urls-redirect
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-slim AS runtime
ENV NODE_ENV=production REDIRECTOR_HTTP_PORT=4100
WORKDIR /app
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/dist/urls-redirect ./dist/urls-redirect
USER node
EXPOSE 4100
# node:http preserves the Host header required by the public routes.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD node -e "const host=(process.env.SHORT_HOSTS||'').split(',').map(h=>h.trim()).find(Boolean)||new URL(process.env.REDIRECTOR_SITE_URL||'http://s.localhost:4100').hostname;require('node:http').get('http://127.0.0.1:'+process.env.REDIRECTOR_HTTP_PORT+'/health',{headers:{host}},r=>process.exit(r.statusCode===200?0:1)).on('error',e=>{console.error(e);process.exit(1)})"
CMD ["node", "dist/urls-redirect/main.mjs"]

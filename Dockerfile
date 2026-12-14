# One image: Node server (MCP + dashboard API) serving the built React dashboard.
FROM node:24-slim
RUN npm install -g pnpm@12.18.0
WORKDIR /app

# Dependencies first, for layer caching.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile

COPY server server
COPY web web
COPY seed seed
RUN pnpm --filter agent-cafe-web build && pnpm --filter agent-cafe-server build

ENV NODE_ENV=production \
    WEB_DIST=/app/web/dist \
    PORT=8080
EXPOSE 8080
# Liveness only (no database call), so a database blip doesn't restart-loop the container.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3   CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# Never run as root.
USER node
WORKDIR /app/server
# Applies pending migrations on boot (set RUN_MIGRATIONS=false to migrate as a separate step), then serves.
CMD ["node", "dist/src/index.js"]

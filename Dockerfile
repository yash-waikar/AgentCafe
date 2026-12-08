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
WORKDIR /app/server
# Applies pending migrations on boot, then serves.
CMD ["node", "dist/src/index.js"]

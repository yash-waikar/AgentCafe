import { existsSync } from "node:fs";
import path from "node:path";
import { hostHeaderValidation } from "@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import express from "express";
import type { Config } from "./config.js";
import { dashboardRouter } from "./dashboard/routes.js";
import type { Db } from "./db/pool.js";
import type { Embedder } from "./embeddings/embedder.js";
import type { Logger } from "./logging.js";
import { errorFields } from "./logging.js";
import { accessLog, limitByIp, RateLimiter, securityHeaders } from "./http/security.js";
import { mcpMethodNotAllowed, mcpPostHandler } from "./mcp/route.js";

export interface AppDeps {
  db: Db;
  config: Config;
  embedder: Embedder;
  logger: Logger;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", deps.config.TRUST_PROXY);
  app.use(securityHeaders({ https: deps.config.COOKIE_SECURE }));
  app.use(accessLog(deps.logger));

  // Liveness: the process is up. Readiness: it can reach the database.
  app.get("/healthz", (_req, res) => void res.json({ status: "ok", embedding_model: deps.embedder.model }));
  app.get("/readyz", async (_req, res) => {
    try {
      await deps.db.query("SELECT 1");
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });

  const mcpGuards = deps.config.ALLOWED_HOSTS.length ? [hostHeaderValidation(deps.config.ALLOWED_HOSTS)] : [];
  app.post("/mcp", ...mcpGuards, express.json({ limit: "256kb" }), mcpPostHandler(deps));
  app.get("/mcp", mcpMethodNotAllowed);
  app.delete("/mcp", mcpMethodNotAllowed);

  app.use("/api", express.json({ limit: "64kb" }), cookieParser(), dashboardRouter(deps));

  const webDist = deps.config.WEB_DIST ?? path.resolve(process.cwd(), "../web/dist");
  if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api|mcp|healthz|readyz).*/, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  }

  // Never echo or log error messages: body-parser errors quote the request body.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number }).status ?? 500;
    deps.logger.error("http_error", { http_status: status, ...errorFields(err) });
    if (res.headersSent) return;
    res.status(status).json({ error: status === 500 ? "Internal server error." : "Bad request." });
  });

  return app;
}

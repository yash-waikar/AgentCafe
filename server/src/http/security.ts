import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { Logger } from "../logging.js";

/** Security headers on every response. HSTS only when the deployment is HTTPS (secure cookies). */
export function securityHeaders(opts: { https: boolean }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // React and motion set inline styles
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (opts.https) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  };
}

/**
 * Fixed-window counter, in memory. It protects one instance; with several instances each keeps its
 * own count, so the effective limit is (limit x instances). Move to a shared store if that matters.
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 50_000,
  ) {
    setInterval(() => this.sweep(), Math.min(windowMs, 60_000)).unref();
  }

  /** Count one attempt. Returns seconds to wait when over the limit, else 0. */
  take(key: string, now = Date.now()): number {
    let h = this.hits.get(key);
    if (!h || h.resetAt <= now) {
      if (this.hits.size >= this.maxKeys) this.sweep(now);
      if (this.hits.size >= this.maxKeys) this.hits.delete(this.hits.keys().next().value as string);
      h = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, h);
    }
    h.count++;
    return h.count > this.limit ? Math.ceil((h.resetAt - now) / 1000) : 0;
  }

  private sweep(now = Date.now()) {
    for (const [k, h] of this.hits) if (h.resetAt <= now) this.hits.delete(k);
  }
}

/** 429 middleware keyed by client IP (set `trust proxy` so this is the real client, not the proxy). */
export function limitByIp(limiter: RateLimiter) {
  return (req: Request, res: Response, next: NextFunction) => {
    const wait = limiter.take(req.ip ?? "unknown");
    if (!wait) return next();
    res.setHeader("Retry-After", String(wait));
    res.status(429).json({ error: "Too many attempts. Try again later." });
  };
}

/** Request id on every response, and one access-log line per request (path only, never the query string or body). */
export function accessLog(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction) => {
    const id = randomUUID();
    res.setHeader("X-Request-Id", id);
    const start = process.hrtime.bigint();
    const path = req.originalUrl.split("?")[0] ?? ""; // captured now: mounted routers rewrite req.path
    res.on("finish", () => {
      if (path === "/healthz" || path === "/readyz") return;
      logger.info("http_request", {
        request_id: id,
        method: req.method,
        path,
        http_status: res.statusCode,
        duration_ms: Math.round(Number(process.hrtime.bigint() - start) / 1e6),
      });
    });
    next();
  };
}

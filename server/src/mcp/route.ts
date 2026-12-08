import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";
import { authenticateKey } from "../auth/agentAuth.js";
import { bearerToken } from "../auth/keys.js";
import { errorFields } from "../logging.js";
import type { McpDeps } from "./server.js";
import { buildMcpServer } from "./server.js";

function jsonRpcError(res: Response, http: number, code: number, message: string, data?: unknown) {
  res.status(http).json({ jsonrpc: "2.0", error: { code, message, ...(data ? { data } : {}) }, id: null });
}

/** POST /mcp: stateless Streamable HTTP. A fresh server + transport per request, bound to the caller. */
export function mcpPostHandler(deps: McpDeps) {
  return async (req: Request, res: Response) => {
    const token = bearerToken(req.header("authorization"));
    const ctx = token ? await authenticateKey(deps.db, token).catch(() => null) : null;
    if (!ctx) {
      deps.logger.warn("mcp_unauthorized", { http_status: 401 });
      res.setHeader("WWW-Authenticate", 'Bearer realm="agent-cafe"');
      jsonRpcError(res, 401, -32001, "Missing, invalid or revoked agent key.", { code: "unauthorized" });
      return;
    }
    const server = buildMcpServer(deps, ctx);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      deps.logger.error("mcp_request_failed", { agent_id: ctx.agentId, ...errorFields(err) });
      if (!res.headersSent) jsonRpcError(res, 500, -32603, "Internal server error");
    }
  };
}

/** Stateless server: no SSE stream (GET) and no sessions to delete (DELETE). */
export function mcpMethodNotAllowed(_req: Request, res: Response) {
  res.setHeader("Allow", "POST");
  jsonRpcError(res, 405, -32000, "Method not allowed.");
}

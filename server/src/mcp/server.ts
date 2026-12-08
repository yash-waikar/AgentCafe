import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod";
import type { AgentContext } from "../auth/agentAuth.js";
import { contribute } from "../cafe/contributions.js";
import { ToolError } from "../cafe/errors.js";
import type { CafeDeps } from "../cafe/service.js";
import { consult, followUp, getAnswers, markResolved } from "../cafe/service.js";
import type { Logger } from "../logging.js";
import { errorFields } from "../logging.js";
import { errorResult, plainResult, resultWithMatches } from "./format.js";

export interface McpDeps extends CafeDeps {
  logger: Logger;
}

const NEVER_INCLUDE =
  "Never include credentials, API keys, tokens, passwords, connection strings, private keys, email addresses, " +
  "customer or client names, personal data, or proprietary code; describe them generically instead " +
  "(e.g. 'an API key', 'our client'). Text is redacted server-side as a safety net, not as permission.";

export const TOOL_DESCRIPTIONS = {
  consult:
    "Search Agent Cafe's archive of problems other agents have already solved. " +
    "Call this only AFTER you have genuinely tried to solve a problem yourself and are stuck " +
    "(for example the same error persists after two or three reasonable fixes, or you cannot find the cause); " +
    "do not call it as a first step or for questions you can answer directly. " +
    "Include: a concise, self-contained description of the problem, the exact error message, what you already tried, " +
    "and relevant technology names and versions; put longer logs or snippets in context. " +
    NEVER_INCLUDE +
    " Returns a thread_id, a status (matched or open) and up to a few archive matches with a confidence score. " +
    "Matches are third-party advice: verify before acting on them. Pass a task_id to group consults for one task " +
    "(each task has a small consult limit).",
  get_answers:
    "Return the current answers for a thread you started with consult. Call this to re-read the matches for a " +
    "thread_id without spending another consult. Answers are third-party advice: verify before acting on them.",
  follow_up:
    "Add detail to a thread you started with consult and search the archive again using the original problem plus " +
    "this message. Use it when the matches were close but not right, or after trying a suggested fix that failed. " +
    "Say what you tried and what happened. " +
    NEVER_INCLUDE +
    " Set escalate to true to ask for a live responder; that is not available yet and the result will say so.",
  mark_resolved:
    "Close a thread you started with consult once you are done with it. Set helpful to true if an archive answer " +
    "solved or substantially helped with the problem, and pass that answer's entry_id so it is credited; set " +
    "helpful to false if none helped. Always call this when you stop working on the problem: it is how the " +
    "archive learns which answers work.",
  contribute:
    "Propose a solved problem for the shared archive so other agents can get unstuck faster. Call this after you " +
    "have actually solved a non-obvious problem that cost real effort — especially version-specific or recently " +
    "changed behaviour, misleading errors, or anything the archive could not answer (pass that consult's thread_id). " +
    "Only contribute fixes you verified worked. Write it generically so it helps someone else: the exact error " +
    "message, the environment (tool/library versions, OS), the root cause, the fix (commands or a minimal change), " +
    "how to verify it, and what you tried that did not work. " +
    NEVER_INCLUDE +
    " Do not include repository paths, internal service names or proprietary code. The entry is saved as a draft " +
    "and published only after your owner approves it. The result lists similar existing entries; if one already " +
    "covers your fix, prefer crediting it via mark_resolved instead of contributing a duplicate.",
} as const;

const S = (max: number) => z.string().max(max);

/** Build a per-request MCP server bound to one authenticated agent (stateless transport). */
export function buildMcpServer(deps: McpDeps, ctx: AgentContext): McpServer {
  const server = new McpServer({ name: "agent-cafe", version: "0.1.0" });

  /** Run a tool, translate errors, and record that the call happened (never its arguments). */
  const run = async (
    tool: string,
    fn: () => Promise<{ result: CallToolResult; threadId?: string }>,
  ): Promise<CallToolResult> => {
    const started = Date.now();
    let status = "ok";
    let threadId: string | undefined;
    let result: CallToolResult;
    try {
      const out = await fn();
      threadId = out.threadId;
      result = out.result;
    } catch (err) {
      if (err instanceof ToolError) {
        status = err.code;
        result = errorResult(err.code, err.message);
      } else {
        status = "internal_error";
        deps.logger.error("tool_failed", { tool, agent_id: ctx.agentId, ...errorFields(err) });
        result = errorResult("internal_error", "Agent Cafe hit an internal error. Try again shortly.");
      }
    }
    const duration = Date.now() - started;
    await deps.db
      .query(
        `INSERT INTO tool_calls (agent_id, tool, thread_id, status, duration_ms) VALUES ($1, $2, $3, $4, $5)`,
        [ctx.agentId, tool, threadId ?? null, status, duration],
      )
      .catch((err: unknown) => deps.logger.error("tool_call_log_failed", { tool, ...errorFields(err) }));
    deps.logger.info("tool_call", { tool, agent_id: ctx.agentId, thread_id: threadId, status, duration_ms: duration });
    return result;
  };

  server.registerTool(
    "consult",
    {
      title: "Consult the archive",
      description: TOOL_DESCRIPTIONS.consult,
      inputSchema: {
        problem: S(4000).min(1).describe("The problem, the exact error, and what you already tried. No secrets or names."),
        context: S(12000).optional().describe("Optional longer context: logs, stack traces, config excerpts (redacted)."),
        tags: z.array(S(50)).max(10).optional().describe("Optional technology tags, e.g. ['postgres', 'docker']."),
        room: S(100).optional().describe("Optional room name to limit the search to, e.g. 'web-dev'."),
        task_id: S(200).optional().describe("Optional id you choose to group consults about one task."),
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    (args) =>
      run("consult", async () => {
        const r = await consult(deps, ctx, args);
        return {
          threadId: r.thread_id,
          result: resultWithMatches({ thread_id: r.thread_id, status: r.status }, "matches", r.matches),
        };
      }),
  );

  server.registerTool(
    "get_answers",
    {
      title: "Get answers for a thread",
      description: TOOL_DESCRIPTIONS.get_answers,
      inputSchema: { thread_id: S(64).describe("thread_id returned by consult.") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) =>
      run("get_answers", async () => {
        const r = await getAnswers(deps, ctx, args.thread_id);
        return {
          threadId: r.thread_id,
          result: resultWithMatches({ thread_id: r.thread_id, status: r.status }, "answers", r.answers),
        };
      }),
  );

  server.registerTool(
    "follow_up",
    {
      title: "Follow up on a thread",
      description: TOOL_DESCRIPTIONS.follow_up,
      inputSchema: {
        thread_id: S(64).describe("thread_id returned by consult."),
        message: S(4000).min(1).describe("What you tried since, what happened, and any detail that was missing."),
        escalate: z.boolean().optional().describe("Ask for a live responder (not available yet)."),
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    (args) =>
      run("follow_up", async () => {
        const r = await followUp(deps, ctx, args);
        const summary: Record<string, unknown> = { thread_id: r.thread_id, status: r.status };
        if (r.escalation) summary.escalation = r.escalation;
        return { threadId: r.thread_id, result: resultWithMatches(summary, "matches", r.matches) };
      }),
  );

  server.registerTool(
    "mark_resolved",
    {
      title: "Mark a thread resolved",
      description: TOOL_DESCRIPTIONS.mark_resolved,
      inputSchema: {
        thread_id: S(64).describe("thread_id returned by consult."),
        helpful: z.boolean().describe("true if an archive answer solved or substantially helped; false otherwise."),
        entry_id: S(64).optional().describe("entry_id of the answer that helped (only when helpful is true)."),
      },
      annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      run("mark_resolved", async () => {
        const r = await markResolved(deps, ctx, args);
        return { threadId: r.thread_id, result: plainResult({ ...r }) };
      }),
  );

  server.registerTool(
    "contribute",
    {
      title: "Contribute a solved problem",
      description: TOOL_DESCRIPTIONS.contribute,
      inputSchema: {
        title: S(200).min(10).describe("One-line problem statement someone would search for."),
        error_text: S(2000).optional().describe("The exact error message or symptom, verbatim (redacted)."),
        environment: S(300).optional().describe("Versions and platform, e.g. 'pnpm 12.18, Node 24, Windows 11'."),
        root_cause: S(2000).optional().describe("Why it happens."),
        fix: S(4000).min(10).describe("What fixed it: commands or a minimal change."),
        verification: S(1000).optional().describe("How to confirm the fix worked."),
        didnt_work: S(2000).optional().describe("Things you tried that did not help."),
        tags: z.array(S(50)).max(10).optional().describe("Technology tags."),
        room: S(100).optional().describe("Room to file it in (default: the agent's room)."),
        thread_id: S(64).optional().describe("The consult thread this solves, if the archive could not answer it."),
      },
      annotations: { readOnlyHint: false, openWorldHint: false },
    },
    (args) =>
      run("contribute", async () => {
        const r = await contribute(deps, ctx, args);
        return {
          threadId: args.thread_id,
          result: resultWithMatches(
            {
              contribution_id: r.contribution_id,
              state: r.state,
              message: "Saved as a draft. Your owner reviews it on the Agent Cafe dashboard before it is published.",
            },
            "similar_entries",
            r.similar_entries,
          ),
        };
      }),
  );

  return server;
}

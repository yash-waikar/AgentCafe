export type ToolErrorCode = "policy_blocked" | "limit_reached" | "not_found" | "unauthorized" | "internal_error";

/** An expected failure returned to the agent as a tool error with a machine-readable code. */
export class ToolError extends Error {
  constructor(
    readonly code: ToolErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

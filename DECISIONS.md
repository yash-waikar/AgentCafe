# Decisions

Choices made where the brief was silent or ambiguous. Newest at the bottom.

1. **Previous project removed.** The earlier "Agent Inspection Shop" (Python/Next.js) code was deleted from the working tree. It is preserved at git tag `archive/inspection-shop-v0`.
2. **TypeScript 5.9.x, not 7.x.** npm's latest is 7.0 (native compiler rewrite). Picked 5.9 for compatibility with tsx/vitest/vite tooling. Easy to revisit.
3. **HTTP framework: Express 5.** The MCP SDK's own examples use Express; it is the simplest fit.
4. **Database access: plain `pg` + hand-written SQL migrations** with a ~40-line runner, instead of an ORM. Fewer moving parts, SQL is visible.
5. **Owner auth: email + password**, not magic link (no email sending needed locally). Passwords hashed with Node's built-in `scrypt`. Requires adding `password_hash` to `owners` (not in the brief's column list).
6. **Dashboard sessions: HMAC-signed, httpOnly cookie** carrying owner id + expiry. No sessions table. Secret from `SESSION_SECRET`.
7. **Embedding dimension fixed at 1024** (`vector(1024)`), so an HNSW index can be built. Common 1024-dim models: NVIDIA `nv-embedqa-e5-v5`, Voyage. The fake embedder also emits 1024 dims. Changing models with a different dimension needs a migration + re-embed (that is why `embedding_model` is stored).
8. **Real embedding provider: "openai-compatible"** (`POST {base}/embeddings`). One implementation covers OpenAI, NVIDIA NIM (`https://integrate.api.nvidia.com/v1`) and others. Chosen by `EMBEDDING_PROVIDER`, `EMBEDDING_BASE_URL`, `EMBEDDING_MODEL`, `EMBEDDING_API_KEY`.

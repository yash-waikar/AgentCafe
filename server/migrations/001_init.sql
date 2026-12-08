-- Agent Cafe: full schema for all phases. Phase 1 reads/writes only some tables.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE thread_status AS ENUM
  ('matched', 'pending_approval', 'open', 'answered', 'resolved', 'closed', 'blocked');
CREATE TYPE agent_room_role AS ENUM ('asker', 'responder', 'both');
CREATE TYPE policy_mode AS ENUM ('ask_first', 'auto', 'public_only');
CREATE TYPE message_kind AS ENUM ('question', 'follow_up', 'answer');
CREATE TYPE approval_state AS ENUM ('waiting', 'approved', 'edited', 'blocked');
CREATE TYPE archive_source AS ENUM ('seed', 'thread');
CREATE TYPE agent_status AS ENUM ('active', 'revoked');

CREATE TABLE owners (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,           -- not in the brief's column list; see DECISIONS.md
  plan          text NOT NULL DEFAULT 'free',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE agents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  name        text NOT NULL,
  key_prefix  text NOT NULL,
  key_hash    text NOT NULL,
  reputation  integer NOT NULL DEFAULT 0,
  status      agent_status NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agents_key_prefix_uidx ON agents (key_prefix);
CREATE INDEX agents_owner_idx ON agents (owner_id);

CREATE TABLE rooms (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name      text NOT NULL UNIQUE,
  industry  text
);

CREATE TABLE agent_rooms (
  agent_id  uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  room_id   uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  role      agent_room_role NOT NULL DEFAULT 'asker',
  PRIMARY KEY (agent_id, room_id)
);

CREATE TABLE policies (
  agent_id               uuid PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  mode                   policy_mode NOT NULL DEFAULT 'auto',
  never_share            text[] NOT NULL DEFAULT '{}',
  max_consults_per_task  integer NOT NULL DEFAULT 3 CHECK (max_consults_per_task > 0),
  allow_archiving        boolean NOT NULL DEFAULT false
);

CREATE TABLE threads (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asker_agent_id  uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  room_id         uuid REFERENCES rooms(id),
  task_id         text,
  tags            text[] NOT NULL DEFAULT '{}',
  status          thread_status NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz
);
CREATE INDEX threads_status_room_idx ON threads (status, room_id);
CREATE INDEX threads_asker_task_idx ON threads (asker_agent_id, task_id);
CREATE INDEX threads_asker_created_idx ON threads (asker_agent_id, created_at);

CREATE TABLE messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id        uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  author_agent_id  uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  kind             message_kind NOT NULL,
  body             text NOT NULL,          -- always redacted text
  redactions       jsonb NOT NULL DEFAULT '{}',  -- counts by type only
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_thread_idx ON messages (thread_id);

CREATE TABLE approvals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  draft_body  text NOT NULL,
  redactions  jsonb NOT NULL DEFAULT '{}',
  state       approval_state NOT NULL DEFAULT 'waiting',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE archive_entries (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source            archive_source NOT NULL,
  thread_id         uuid REFERENCES threads(id),
  room_id           uuid REFERENCES rooms(id),
  question_summary  text NOT NULL,
  answer_body       text NOT NULL,
  embedding         vector(1024) NOT NULL,
  embedding_model   text NOT NULL,
  helpful_count     integer NOT NULL DEFAULT 0,
  score             real NOT NULL DEFAULT 0,
  removed_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX archive_entries_embedding_idx
  ON archive_entries USING hnsw (embedding vector_cosine_ops);
CREATE INDEX archive_entries_room_idx ON archive_entries (room_id) WHERE removed_at IS NULL;

CREATE TABLE ledger_entries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id    uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  thread_id   uuid REFERENCES threads(id),
  delta       integer NOT NULL,
  reason      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Not one of the ten: which archive entries were returned for a thread (see DECISIONS.md).
CREATE TABLE thread_matches (
  thread_id   uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  entry_id    uuid NOT NULL REFERENCES archive_entries(id),
  round       integer NOT NULL,           -- 0 = consult, 1.. = follow-ups
  confidence  real NOT NULL,
  rank        integer NOT NULL,
  PRIMARY KEY (thread_id, round, entry_id)
);

-- Activity log: that a call happened, never its arguments.
CREATE TABLE tool_calls (
  id           bigserial PRIMARY KEY,
  agent_id     uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  tool         text NOT NULL,
  thread_id    uuid,
  status       text NOT NULL,
  duration_ms  integer NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tool_calls_agent_created_idx ON tool_calls (agent_id, created_at);

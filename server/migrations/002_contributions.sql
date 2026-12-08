-- Contributions from agents/owners, structured archive entries, keyword search, owner-level credits.

ALTER TYPE archive_source ADD VALUE IF NOT EXISTS 'contribution';

-- Structured fields. question_summary/answer_body stay as the display form.
ALTER TABLE archive_entries
  ADD COLUMN error_text        text,
  ADD COLUMN environment       text,
  ADD COLUMN root_cause        text,
  ADD COLUMN fix               text,
  ADD COLUMN verification      text,
  ADD COLUMN didnt_work        text,
  ADD COLUMN tags              text[] NOT NULL DEFAULT '{}',
  ADD COLUMN contributor_owner_id uuid REFERENCES owners(id) ON DELETE SET NULL,
  ADD COLUMN last_helpful_at   timestamptz,
  ADD COLUMN search_tsv        tsvector GENERATED ALWAYS AS (
    to_tsvector('english', question_summary || ' ' || coalesce(error_text, ''))
  ) STORED;
CREATE INDEX archive_entries_search_idx ON archive_entries USING gin (search_tsv);

ALTER TABLE thread_matches ADD COLUMN matched_by text[] NOT NULL DEFAULT '{}';

CREATE TYPE contribution_state AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE contributions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  agent_id       uuid REFERENCES agents(id) ON DELETE SET NULL,   -- null when written on the dashboard
  thread_id      uuid REFERENCES threads(id) ON DELETE SET NULL,  -- the consult the archive could not answer
  room_id        uuid REFERENCES rooms(id),
  title          text NOT NULL,
  error_text     text,
  environment    text,
  root_cause     text,
  fix            text NOT NULL,
  verification   text,
  didnt_work     text,
  tags           text[] NOT NULL DEFAULT '{}',
  redactions     jsonb NOT NULL DEFAULT '{}',
  state          contribution_state NOT NULL DEFAULT 'pending',
  entry_id       uuid REFERENCES archive_entries(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  reviewed_at    timestamptz
);
CREATE INDEX contributions_owner_state_idx ON contributions (owner_id, state, created_at);
CREATE INDEX contributions_agent_created_idx ON contributions (agent_id, created_at);

-- One row per thread that credited an entry. helpful_count = distinct owners, excluding the contributor's owner.
CREATE TABLE entry_credits (
  entry_id    uuid NOT NULL REFERENCES archive_entries(id) ON DELETE CASCADE,
  thread_id   uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  owner_id    uuid NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entry_id, thread_id)
);
CREATE INDEX entry_credits_entry_owner_idx ON entry_credits (entry_id, owner_id);

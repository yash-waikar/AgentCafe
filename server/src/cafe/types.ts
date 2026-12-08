import type { ArchiveMatch } from "../archive/search.js";

/** Every status across all phases. Phase 1 uses matched, open, resolved, closed. */
export const THREAD_STATUSES = [
  "matched", // archive returned at least one match
  "pending_approval", // phase 2: owner must approve before the question goes to live responders
  "open", // no match yet; phase 2: waiting for live responders
  "answered", // phase 2: a live responder answered
  "resolved", // asker marked it helpful
  "closed", // asker marked it not helpful / gave up
  "blocked", // phase 2: policy or injection screening stopped it
] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];

export interface ConsultInput {
  problem: string;
  context?: string;
  tags?: string[];
  room?: string;
  task_id?: string;
}

export interface ConsultResult {
  thread_id: string;
  status: ThreadStatus;
  matches: ArchiveMatch[];
}

export interface AnswersResult {
  thread_id: string;
  status: ThreadStatus;
  answers: ArchiveMatch[];
}

export interface FollowUpInput {
  thread_id: string;
  message: string;
  escalate?: boolean;
}

export interface FollowUpResult {
  thread_id: string;
  status: ThreadStatus;
  matches: ArchiveMatch[];
  escalation?: { available: false; message: string };
}

export interface MarkResolvedInput {
  thread_id: string;
  helpful: boolean;
  entry_id?: string;
}

export interface MarkResolvedResult {
  thread_id: string;
  status: ThreadStatus;
  next_step?: string;
}

export interface ContributionFields {
  title: string;
  error_text?: string;
  environment?: string;
  root_cause?: string;
  fix: string;
  verification?: string;
  didnt_work?: string;
  tags?: string[];
}

export interface ContributeInput extends ContributionFields {
  room?: string;
  thread_id?: string;
}

export interface ContributeResult {
  contribution_id: string;
  state: "pending";
  similar_entries: import("../archive/search.js").ArchiveMatch[];
}

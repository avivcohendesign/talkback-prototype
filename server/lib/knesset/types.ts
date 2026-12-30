/*
 * The sync boundary (D-24). Phase 1 fixes these SHAPES; Track A owns this
 * folder and fills in the logic (runSync, the OData client, the diff).
 *
 * The sync is a pure module: no imports from Hono, `c.env`, or Workers-only
 * APIs. `fetch` and the DB writer are injected, so the same code can run in
 * the Worker (POST /api/internal/sync) or, as a fallback, in a Node runner.
 */

/** A committee row as the sync writes it (public.committees). */
export type CommitteeUpsert = {
  id: number;
  knesset_num: number;
  name: string;
  type_id: number | null;
  type_desc: string | null;
  category_desc: string | null;
  parent_committee_id: number | null;
  start_date: string | null;
  finish_date: string | null;
  source_updated_at: string | null;
};

/** A session row as the sync writes it (public.sessions). */
export type SessionUpsert = {
  id: number;
  committee_id: number;
  knesset_num: number;
  number: number | null;
  starts_at: string;
  finished_at: string | null;
  location: string | null;
  note: string | null;
  knesset_status_id: number;
  is_classified: boolean;
  snapshot_public: boolean;
  source_updated_at: string | null;
};

/** An agenda item row as the sync writes it (public.session_items). */
export type SessionItemUpsert = {
  id: number;
  session_id: number;
  item_id: number;
  ordinal: number;
  name: string;
  item_type_id: number;
  item_status_id: number | null;
  removed_at: string | null;
  source_updated_at: string | null;
};

export type SyncSnapshot = {
  knesset_num: number;
  committees: CommitteeUpsert[];
  sessions: SessionUpsert[];
  items: SessionItemUpsert[];
};

export interface SyncWriter {
  startRun(): Promise<number>;
  publish(runId: number, snapshot: SyncSnapshot): Promise<number>;
  /** Sets topics and groups again from each session's saved text (spec 16). */
  refreshTags(runId: number): Promise<void>;
  fail(runId: number, reason: string): Promise<boolean>;
}

export type SyncLog = (
  message: string,
  details?: Record<string, unknown>,
) => void;

export type SyncDeps = {
  subrequests?: () => number;
  fetch: typeof fetch;
  db: SyncWriter;
  log: SyncLog;
};

/** The JSON body of a successful POST /api/internal/sync. */
export type SyncResult = {
  run_id: number;
  knesset_num: number;
  committees_upserted: number;
  sessions_upserted: number;
  items_upserted: number;
  sessions_changed: number;
  subrequests: number;
  duration_ms: number;
};

/** Track A implements this in server/lib/knesset/ (D-24). */
export type RunSync = (deps: SyncDeps, now: Date) => Promise<SyncResult>;

/** Max outbound subrequests (OData + Supabase) per run (D-24). */
export const SYNC_SUBREQUEST_BUDGET = 40;

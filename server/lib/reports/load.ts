import { committeeXHandle } from "@shared/committeeHandles";
import { sessionSourceUrl } from "@shared/knesset";
import { reportLockAt } from "@shared/participation";
import {
  reportViewerSchema,
  type ReportData,
  type ReportViewer,
  type SessionReport,
} from "@shared/schemas/report";
import type { Bindings } from "../../env";
import { lockReport } from "./lock";
import {
  isLockDue,
  isReportPublic,
  loadLiveReport,
  loadReportSession,
  minParticipants,
  publicDelivery,
  reportTitle,
  type Db,
  type ReportSession,
} from "./session";

const NOTHING: ReportData = {
  participants_count: 0,
  talkbacks_count: 0,
  qualifying_talkbacks_count: 0,
  ranked_points: [],
};

/**
 * The public report, or null when the public can't see it. Locks it first when
 * it's due. `userId` is the verified caller, if any, and only fills `viewer`.
 * Throws when the database fails.
 */
export async function loadReport(
  env: Bindings,
  db: Db,
  id: number,
  { origin, userId }: { origin: string; userId?: string },
): Promise<SessionReport | null> {
  let session = await loadReportSession(db, id);
  if (!session || !isReportPublic(session, env)) return null;

  if (isLockDue(session)) {
    await lockReport(env, db, id, origin);
    // Read it again: it's locked now, maybe emailed, or just got cancelled.
    session = await loadReportSession(db, id);
    if (!session || !isReportPublic(session, env)) return null;
  }

  const stored = session.session_reports;
  if (stored)
    return {
      ...describe(session, stored),
      state: stored.status,
      delivery: publicDelivery(session, env),
      viewer: userId ? await storedViewer(db, id, userId) : null,
    };

  // Cancelled before the lock: there is no report, and there won't be one.
  if (session.is_cancelled)
    return { ...describe(session, NOTHING), state: "insufficient_data" };

  const live = await loadLiveReport(db, id);
  const enough =
    live.participants_count >= minParticipants(env) &&
    live.qualifying_talkbacks_count >= 1;
  if (!enough)
    return {
      ...describe(session, { ...live, ranked_points: [] }),
      state: "early_draft",
    };
  return {
    ...describe(session, live),
    state: "live_draft",
    viewer: userId ? await liveViewer(db, id, userId, live) : null,
  };
}

function describe(session: ReportSession, data: ReportData) {
  const stored = session.session_reports;
  return {
    session: {
      id: session.id,
      committee_id: session.committee_id,
      committee_name: session.committees.name,
      title: reportTitle(session),
      note: session.note,
      starts_at: session.starts_at,
      lock_at: reportLockAt(session.starts_at).toISOString(),
      is_cancelled: session.is_cancelled,
      source_url: sessionSourceUrl(session.committee_id, session.id),
      rescheduled_after_lock:
        stored !== null &&
        Date.parse(stored.locked_session_starts_at) !==
          Date.parse(session.starts_at),
      locked_session_starts_at: stored?.locked_session_starts_at ?? null,
    },
    participants_count: data.participants_count,
    talkbacks_count: data.talkbacks_count,
    qualifying_talkbacks_count: data.qualifying_talkbacks_count,
    locked_at: stored?.locked_at ?? null,
    top: data.ranked_points,
    delivery: null,
    committee_x_handle: committeeXHandle(session.committee_id),
    viewer: null,
  };
}

/** What the locked report says about this user. Never reads anyone else's row. */
async function storedViewer(
  db: Db,
  sessionId: number,
  userId: string,
): Promise<ReportViewer | null> {
  const { data, error } = await db
    .from("session_report_participants")
    .select("role_tier,authored_top5_ids,supported_top5_ids")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load the viewer's part");
  return data
    ? reportViewerSchema.parse({ ...data, live_top5_match_ids: [] })
    : null;
}

/** The same for a draft, from this user's own suggestions and votes. */
async function liveViewer(
  db: Db,
  sessionId: number,
  userId: string,
  live: ReportData,
): Promise<ReportViewer | null> {
  const [mine, votes] = await Promise.all([
    db
      .from("talkbacks")
      .select("id")
      .eq("session_id", sessionId)
      .eq("author_id", userId),
    db
      .from("talkback_votes")
      .select("talkback_id,vote,talkbacks!inner(session_id)")
      .eq("user_id", userId)
      .eq("talkbacks.session_id", sessionId),
  ]);
  if (mine.error || votes.error)
    throw new Error("Could not load the viewer's part");
  if (!mine.data.length && !votes.data.length) return null;

  const written = new Set(mine.data.map((row) => row.id));
  const supported = new Set(
    votes.data
      .filter((row) => row.vote === "support")
      .map((row) => row.talkback_id),
  );
  const ids = live.ranked_points.map((point) => point.talkback_id);
  const authored_top5_ids = ids.filter((id) => written.has(id));
  const supported_top5_ids = ids.filter((id) => supported.has(id));
  return {
    role_tier: authored_top5_ids.length
      ? "authored_in_top5"
      : supported_top5_ids.length
        ? "supported_in_top5"
        : "participated_only",
    authored_top5_ids,
    supported_top5_ids,
    live_top5_match_ids: ids.filter(
      (id) => written.has(id) || supported.has(id),
    ),
  };
}

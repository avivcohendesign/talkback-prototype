import { compareTalkbacks, reportLockAt } from "@shared/participation";

/*
 * Plays the part of the report functions in
 * supabase/migrations/20261219160000_committee_reports.sql for route tests. The
 * real ones are covered by supabase/tests/report_checks.sql.
 *
 *     createFakeSupabase(tables, undefined, undefined, fakeReportRpc(tables));
 */

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type TalkbackRow = {
  id: string;
  session_id: number;
  author_id: string;
  body: string;
  support_count: number;
  oppose_count: number;
  unsure_count: number;
  score: number;
  created_at: string;
};

export function fakeReportRpc(tables: Tables) {
  const talkbacksOf = (id: unknown) =>
    ((tables.talkbacks ?? []) as TalkbackRow[]).filter(
      (t) => t.session_id === id,
    );
  const votesOf = (id: unknown) => {
    const ids = talkbacksOf(id).map((t) => t.id);
    return (tables.talkback_votes ?? []).filter((v) =>
      ids.includes(v.talkback_id as string),
    );
  };
  const peopleOf = (id: unknown) => [
    ...new Set([
      ...talkbacksOf(id).map((t) => t.author_id),
      ...votesOf(id).map((v) => v.user_id as string),
    ]),
  ];

  function reportData(id: unknown) {
    const people = peopleOf(id).length;
    const qualifying = talkbacksOf(id)
      .filter((t) => t.support_count >= 1)
      .sort(compareTalkbacks);
    return {
      participants_count: people,
      talkbacks_count: talkbacksOf(id).length,
      qualifying_talkbacks_count: qualifying.length,
      ranked_points: qualifying.slice(0, 5).map((t, i) => ({
        rank: i + 1,
        talkback_id: t.id,
        text: t.body,
        support_count: t.support_count,
        oppose_count: t.oppose_count,
        unsure_count: t.unsure_count,
        score: t.score,
        support_pct: Math.min(
          100,
          Math.round((t.support_count / people) * 100),
        ),
        source_talkback_ids: [t.id],
      })),
    };
  }

  function lock(id: unknown, minimum: number) {
    const answer = (outcome: string, report: Row | null = null) => ({
      outcome,
      newly_locked: outcome === "newly_locked",
      report,
    });
    const session = tables.sessions!.find((s) => s.id === id);
    if (!session || session.is_classified) return answer("not_found");
    const reports = (tables.session_reports ??= []);
    const existing = reports.find((r) => r.session_id === id);
    if (existing) return answer("already_locked", existing);
    if (session.is_cancelled) return answer("cancelled");
    const startsAt = session.starts_at as string;
    if (Date.now() < reportLockAt(startsAt).getTime()) return answer("not_due");

    const data = reportData(id);
    const enough =
      data.participants_count >= minimum && data.qualifying_talkbacks_count > 0;
    const locked_at = new Date().toISOString();
    const report = {
      session_id: id,
      status: enough ? "locked" : "insufficient_data",
      locked_at,
      locked_session_starts_at: startsAt,
      ...data,
      ranked_points: enough ? data.ranked_points : [],
    };
    reports.push(report);
    const top = report.ranked_points.map((point) => point.talkback_id);
    for (const user_id of peopleOf(id)) {
      const authored = talkbacksOf(id)
        .filter((t) => t.author_id === user_id && top.includes(t.id))
        .map((t) => t.id);
      const supported = votesOf(id)
        .filter((v) => v.user_id === user_id && v.vote === "support")
        .map((v) => v.talkback_id as string)
        .filter((talkbackId) => top.includes(talkbackId));
      (tables.session_report_participants ??= []).push({
        session_id: id,
        user_id,
        role_tier: authored.length
          ? "authored_in_top5"
          : supported.length
            ? "supported_in_top5"
            : "participated_only",
        authored_top5_ids: authored,
        supported_top5_ids: supported,
        locked_at,
      });
    }
    return answer("newly_locked", report);
  }

  return (name: string, args: Row): unknown => {
    switch (name) {
      case "session_report_data":
        return reportData(args.p_session_id);
      case "lock_session_report":
        return lock(args.p_session_id, args.p_min_participants as number);
      case "due_report_sessions":
        return tables
          .sessions!.filter(
            (s) =>
              Date.now() >= reportLockAt(s.starts_at as string).getTime() &&
              s.snapshot_public &&
              !s.is_classified &&
              !s.is_cancelled &&
              !(tables.session_reports ?? []).some(
                (r) => r.session_id === s.id,
              ),
          )
          .map((s) => s.id)
          .slice(0, args.p_limit as number);
      // Covered by supabase/tests/notification_checks.sql.
      case "enqueue_report_locked_notifications":
        return 0;
      default:
        throw new Error("Unexpected RPC");
    }
  };
}

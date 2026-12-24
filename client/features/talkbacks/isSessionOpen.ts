import { isParticipationOpen } from "@shared/participation";
import type { SessionDetail } from "@shared/schemas/sessions";

/** Can people still post, vote and delete on this session? */
export const isSessionOpen = (
  session: Pick<SessionDetail, "is_cancelled" | "starts_at" | "report_status">,
  now: Date,
) =>
  isParticipationOpen(
    { ...session, has_report: Boolean(session.report_status) },
    now,
  );

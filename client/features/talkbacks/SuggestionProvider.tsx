import { MAX_TALKBACKS_PER_SESSION, reportLockAt } from "@shared/participation";
import { useRef, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../../lib/auth";
import { useNow } from "../../lib/useNow";
import { useSession } from "../sessions/hooks";
import { useMyParticipation, useSessionTalkbacks } from "./hooks";
import { isSessionOpen } from "./isSessionOpen";
import { savePoint } from "./pendingPoint";
import {
  SuggestionContext,
  type SuggestionForm,
  type Writing,
} from "./suggestion";

/** See Writing. The same cached queries as the page, so it adds no request. */
function useWriting(sessionId: number, now: Date): Writing {
  const { data: session } = useSession(sessionId);
  const { data: list } = useSessionTalkbacks(sessionId);
  const mine = useMyParticipation(sessionId);
  const { user, loading } = useAuth();

  if (!session) return { state: "loading", what: "session" };
  if (session.is_cancelled) return { state: "cancelled" };
  if (session.report_status === "locked") return { state: "locked" };
  if (!isSessionOpen(session, now)) return { state: "closed" };
  // The list brings the posting switch.
  if (!list) return { state: "loading", what: "list" };
  if (!list.posting_enabled) return { state: "switched-off" };
  if (loading) return { state: "loading", what: "sign-in" };
  if (!user) return { state: "signed-out" };
  // Also after a failed refresh: the older data may be wrong by now.
  if (!mine.data || mine.isError) return { state: "loading", what: "mine" };
  const left = MAX_TALKBACKS_PER_SESSION - mine.data.talkback_ids.length;
  if (left <= 0) return { state: "full" };
  return { state: "open", left, closesAt: reportLockAt(session.starts_at) };
}

/** Around the slots of SessionDetailPage. See suggestion.ts. */
export function SuggestionProvider({
  sessionId,
  children,
}: {
  sessionId: number;
  children: ReactNode;
}) {
  const now = useNow(15_000);
  const writing = useWriting(sessionId, now);
  const form = useRef<SuggestionForm>(null);
  const navigate = useNavigate();

  function suggest(point: string | null) {
    if (writing.state !== "signed-out") return form.current?.start(point);
    savePoint({ session_id: sessionId, point });
    void navigate("/signin", {
      state: { from: `/sessions/${sessionId}#talkbacks-heading` },
    });
  }

  return (
    <SuggestionContext value={{ now, writing, form, suggest }}>
      {children}
    </SuggestionContext>
  );
}

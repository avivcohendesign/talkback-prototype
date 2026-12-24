import type { SessionReport } from "@shared/schemas/report";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * /api/sessions/:id/report from the browser. Owner: Track C.
 * Sending the report is staff-only (curl), not a hook.
 */

export const reportKeys = {
  /**
   * With a login the report also says what the reader did, so it's kept under
   * "private", which is cleared when the account changes.
   */
  one: (sessionId: number, userId?: string) =>
    userId
      ? (["private", "reports", sessionId, userId] as const)
      : (["reports", sessionId] as const),
};

/** The session's report is out of date, for a guest and for a logged-in reader. */
export function invalidateReport(queryClient: QueryClient, sessionId: number) {
  for (const queryKey of [
    ["reports", sessionId],
    ["private", "reports", sessionId],
  ])
    void queryClient.invalidateQueries({ queryKey });
}

export function useSessionReport(sessionId: number | undefined) {
  const { user, loading } = useAuth();
  return useQuery({
    queryKey: reportKeys.one(sessionId ?? 0, user?.id),
    queryFn: ({ signal }) =>
      api<SessionReport>(`/api/sessions/${sessionId}/report`, {
        signal,
        expectedUserId: user?.id,
      }),
    refetchOnWindowFocus: true,
    // A draft changes with every vote. A locked report doesn't.
    refetchInterval: ({ state }) =>
      state.data?.state === "early_draft" || state.data?.state === "live_draft"
        ? 30_000
        : false,
    enabled: sessionId !== undefined && !loading,
  });
}

import type { SessionExplanation } from "@shared/schemas/explanations";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * /api/sessions/:id/explanation from the browser. Owner: Track B.
 */

export const explanationKeys = {
  all: ["explanations"] as const,
  one: (sessionId: number) => ["explanations", sessionId] as const,
};

export function useSessionExplanation(sessionId: number | undefined) {
  return useQuery({
    queryKey: explanationKeys.one(sessionId ?? 0),
    queryFn: ({ signal }) =>
      api<SessionExplanation>(`/api/sessions/${sessionId}/explanation`, {
        signal,
      }),
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    gcTime: 0,
    enabled: sessionId !== undefined,
  });
}

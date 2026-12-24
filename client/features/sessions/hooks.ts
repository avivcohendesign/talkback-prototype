import type {
  SessionListItem,
  SessionDetail,
  SessionListQuery,
} from "@shared/schemas/sessions";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * /api/sessions from the browser. Owner: Track A.
 * Only Mine requires a login.
 */

export const sessionKeys = {
  all: ["sessions"] as const,
  mine: (id: string | undefined) => ["private", "sessions", id] as const,
  list: (query: SessionListQuery, id?: string) =>
    query.mine
      ? ([...sessionKeys.mine(id), query] as const)
      : (["sessions", "list", query] as const),
  one: (id: number) => ["sessions", id] as const,
};

/** Builds ?from=..&committee_id=1&committee_id=2 from a list query. */
export function sessionListSearch(query: SessionListQuery): string {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  for (const id of query.committee_id ?? []) {
    params.append("committee_id", String(id));
  }
  for (const id of query.topic_id ?? []) params.append("topic_id", id);
  if (query.mine) params.set("mine", "true");
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** The feed. Pass `enabled: false` until the query is ready. */
export function useSessions(
  query: SessionListQuery = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  const { user, loading } = useAuth();
  return useQuery({
    queryKey: sessionKeys.list(query, user?.id),
    queryFn: ({ signal }) =>
      api<SessionListItem[]>(`/api/sessions${sessionListSearch(query)}`, {
        signal,
        expectedUserId: query.mine ? (user?.id ?? null) : undefined,
      }),
    refetchOnWindowFocus: true,
    refetchInterval: 120_000,
    enabled: enabled && (!query.mine || (!loading && Boolean(user))),
  });
}

/** One session with its agenda. `undefined` while the id isn't valid. */
export function useSession(id: number | undefined) {
  return useQuery({
    queryKey: sessionKeys.one(id ?? 0),
    queryFn: ({ signal }) =>
      api<SessionDetail>(`/api/sessions/${id}`, { signal }),
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    enabled: id !== undefined,
  });
}

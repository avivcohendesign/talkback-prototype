import { ACTIVITY_PAGE_SIZE, type Activity } from "@shared/schemas/activity";
import { useInfiniteQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * /api/me/activity from the browser (specs/13-personal-area.md). Owner: Track C.
 * Needs a login. Under "private", which is cleared when the account changes.
 */

export const activityKeys = {
  all: ["private", "activity"] as const,
  user: (id: string | undefined) => ["private", "activity", id] as const,
};

/** After writing, deleting or voting: the open sessions may have changed. */
export function invalidateActivity(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: activityKeys.all });
}

/** Each page is a page of the history. The rest is the same on all of them. */
export function useActivity() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: activityKeys.user(user?.id),
    queryFn: ({ signal, pageParam }) =>
      api<Activity>(
        `/api/me/activity?limit=${ACTIVITY_PAGE_SIZE}&offset=${pageParam}`,
        { signal, expectedUserId: user?.id ?? null },
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.history.has_more ? pages.length * ACTIVITY_PAGE_SIZE : undefined,
    refetchOnWindowFocus: true,
    // A session that is being locked moves to the history soon.
    refetchInterval: ({ state }) =>
      state.data?.pages[0]?.open_sessions.some((s) => s.is_locking_pending)
        ? 60_000
        : false,
    enabled: Boolean(user),
  });
}

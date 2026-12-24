import { compareTalkbacks, enteredTop5 } from "@shared/participation";
import type {
  CreateTalkbackInput,
  MyParticipation,
  SessionTalkbacks,
  Talkback,
} from "@shared/schemas/talkbacks";
import type { VoteValue } from "@shared/schemas/votes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../../components";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { invalidateActivity } from "../activity/hooks";
import { invalidateReport } from "../report/hooks";
import { sessionKeys } from "../sessions/hooks";
import { isGone, isRefusal } from "./errors";

/*
 * Talkbacks and votes from the browser. Owner: Track C.
 *
 *   useSessionTalkbacks   public   GET /api/sessions/:id/talkbacks
 *   useMyParticipation    login    GET /api/talkbacks/mine?session_id=
 *   the mutations         login    POST/DELETE /api/talkbacks, PUT/DELETE .../vote
 *
 * After posting or deleting, the session's talkback list, "mine", the report
 * and the Personal Area are out of date, so all are invalidated. The first two
 * are also updated right away, so the screen doesn't wait for the refetch.
 *
 * A vote only updates those two, and doesn't refetch: the list is ranked, so a
 * refetch would move the cards under the user's finger. The exception is a vote
 * that overlapped a load: see useVoteCache.
 */

export const talkbackKeys = {
  all: ["talkbacks"] as const,
  forSession: (sessionId: number) =>
    ["talkbacks", "session", sessionId] as const,
  mine: (sessionId: number) => ["private", "talkbacks", sessionId] as const,
};

/**
 * Without a connection, fail at once and say so. By default the request would
 * wait silently and be sent whenever the connection returns.
 */
const FAIL_OFFLINE = "always";

/**
 * Every talkback on a session, in D-15 order, and whether posting and voting
 * are switched on. Anonymous: no author fields (D-12).
 */
export function useSessionTalkbacks(sessionId: number | undefined) {
  return useQuery({
    queryKey: talkbackKeys.forSession(sessionId ?? 0),
    queryFn: ({ signal }) =>
      api<SessionTalkbacks>(`/api/sessions/${sessionId}/talkbacks`, { signal }),
    enabled: sessionId !== undefined,
  });
}

/** Which talkbacks are mine and how I voted. Only when logged in. */
export function useMyParticipation(sessionId: number | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...talkbackKeys.mine(sessionId ?? 0), user?.id],
    queryFn: ({ signal }) =>
      api<MyParticipation>(`/api/talkbacks/mine?session_id=${sessionId}`, {
        signal,
        expectedUserId: user?.id ?? null,
      }),
    enabled: sessionId !== undefined && Boolean(user),
  });
}

function useInvalidateSession() {
  const queryClient = useQueryClient();
  return (sessionId: number) => {
    void queryClient.invalidateQueries({
      queryKey: talkbackKeys.forSession(sessionId),
    });
    void queryClient.invalidateQueries({
      queryKey: talkbackKeys.mine(sessionId),
    });
    invalidateReport(queryClient, sessionId);
    invalidateActivity(queryClient);
  };
}

/**
 * Changes the loaded list and "mine" together, without a request.
 *
 * - Leaves alone what isn't loaded, so it never recreates the cache of someone
 *   who signed out.
 * - Leaves alone what failed to load again. A change would clear the error, and
 *   old data would pass for current.
 * - Keeps the time of the last real load, so that useVoteCache can tell a load
 *   from a change made here.
 */
function useUpdateSession() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  function change<T>(queryKey: readonly unknown[], changed: (data: T) => T) {
    const state = queryClient.getQueryState<T>(queryKey);
    if (state?.data === undefined || state.status === "error") return;
    queryClient.setQueryData<T>(queryKey, changed(state.data), {
      updatedAt: state.dataUpdatedAt,
    });
  }

  return (
    sessionId: number,
    changeList: (talkbacks: Talkback[]) => Talkback[],
    changeMine: (mine: MyParticipation) => MyParticipation,
  ) => {
    change<SessionTalkbacks>(talkbackKeys.forSession(sessionId), (list) => ({
      ...list,
      talkbacks: changeList(list.talkbacks),
    }));
    change([...talkbackKeys.mine(sessionId), user?.id], changeMine);
  };
}

export function useCreateTalkback() {
  const invalidate = useInvalidateSession();
  const update = useUpdateSession();
  const { user } = useAuth();
  return useMutation({
    mutationKey: ["private", "create-talkback", user?.id],
    networkMode: FAIL_OFFLINE,
    mutationFn: (input: CreateTalkbackInput) =>
      api<Talkback>("/api/talkbacks", {
        method: "POST",
        body: input,
        expectedUserId: user?.id ?? null,
      }),
    onSuccess: (created, { session_id }) => {
      update(
        session_id,
        (talkbacks) => [...talkbacks, created].sort(compareTalkbacks),
        (mine) => ({
          ...mine,
          talkback_ids: [...mine.talkback_ids, created.id],
        }),
      );
      invalidate(session_id);
    },
  });
}

export function useDeleteTalkback(sessionId: number) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateSession();
  const update = useUpdateSession();
  const { user } = useAuth();
  return useMutation({
    mutationKey: ["private", "delete-talkback", user?.id],
    networkMode: FAIL_OFFLINE,
    mutationFn: (talkbackId: string) =>
      api<void>(`/api/talkbacks/${talkbackId}`, {
        method: "DELETE",
        expectedUserId: user?.id ?? null,
      }),
    onSuccess: (_nothing, talkbackId) => {
      update(
        sessionId,
        (talkbacks) => talkbacks.filter(({ id }) => id !== talkbackId),
        (mine) => ({
          ...mine,
          talkback_ids: mine.talkback_ids.filter((id) => id !== talkbackId),
        }),
      );
      invalidate(sessionId);
    },
    // Participation closed while the page was open.
    onError: (error) => {
      if (isRefusal(error))
        void queryClient.invalidateQueries({
          queryKey: sessionKeys.one(sessionId),
        });
    },
  });
}

/**
 * One suggestion after my vote moved from `before` to `after`. The counts may
 * already be without `before`, when it was removed in another tab.
 */
function moveVote(
  talkback: Talkback,
  before: VoteValue | undefined,
  after: VoteValue | null,
): Talkback {
  const count = (vote: VoteValue) =>
    Math.max(0, talkback[`${vote}_count`] - Number(before === vote)) +
    Number(after === vote);
  const support_count = count("support");
  const oppose_count = count("oppose");
  return {
    ...talkback,
    support_count,
    oppose_count,
    unsure_count: count("unsure"),
    score: support_count - oppose_count,
  };
}

/** How things were when a vote was sent. */
type Sent = {
  vote?: VoteValue;
  listVersion?: number;
  loads: (number | null)[];
};

/**
 * What casting and removing a vote share.
 *
 * A load of the list or of "mine" that overlaps a vote is a problem: nothing in
 * its answer says whether the vote is already in it. So the vote never changes
 * a list that is newer than the one it started from, even when the numbers are
 * the same: someone else's vote may have cancelled out mine. After an overlap
 * both are loaded again. That may move the cards, but so did the first load.
 */
function useVoteCache(sessionId: number) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateSession();
  const update = useUpdateSession();
  const { user } = useAuth();
  const toast = useToast();
  const listKey = talkbackKeys.forSession(sessionId);
  const mineKey = [...talkbackKeys.mine(sessionId), user?.id];

  const listed = () =>
    queryClient.getQueryData<SessionTalkbacks>(listKey)?.talkbacks ?? [];

  /**
   * Which load the list came from: the time of the last one that succeeded. A
   * change made here doesn't count, see useUpdateSession.
   */
  const listVersion = () => queryClient.getQueryState(listKey)?.dataUpdatedAt;

  /**
   * When the list and "mine" were last loaded. `null` for one that is loading
   * now, or that failed the last time.
   */
  const lastLoads = () =>
    [listKey, mineKey].map((queryKey) => {
      const state = queryClient.getQueryState(queryKey);
      return state?.status === "success" && state.fetchStatus === "idle"
        ? state.dataUpdatedAt
        : null;
    });

  return {
    /** Before sending. `saved` gets this back when the server confirms. */
    start: (talkbackId: string): Sent => ({
      vote: queryClient
        .getQueryData<MyParticipation>(mineKey)
        ?.votes.find((v) => v.talkback_id === talkbackId)?.vote,
      listVersion: listVersion(),
      loads: lastLoads(),
    }),

    /** The server confirmed. `null` means my vote was removed. */
    saved(talkbackId: string, vote: VoteValue | null, sent: Sent) {
      const isSameList = listVersion() === sent.listVersion;
      const before = listed();
      const loads = lastLoads();
      const overlapped = loads.some(
        (time, i) => time === null || time !== sent.loads[i],
      );
      update(
        sessionId,
        // Every card stays in its place, also when its rank changed.
        (talkbacks) =>
          isSameList
            ? talkbacks.map((t) =>
                t.id === talkbackId ? moveVote(t, sent.vote, vote) : t,
              )
            : talkbacks,
        ({ votes, ...rest }) => ({
          ...rest,
          votes: [
            ...votes.filter((v) => v.talkback_id !== talkbackId),
            ...(vote ? [{ talkback_id: talkbackId, vote }] : []),
          ],
        }),
      );
      if (vote === "support" && enteredTop5(before, listed(), talkbackId))
        toast.add({
          title: "ההצבעה שלך העלתה את הנקודה ל-5 המובילות — כרגע בתוך הדו״ח",
        });
      // This also restarts a load that is still on its way. It isn't enough to
      // cancel it: it may bring other news, such as that voting was closed.
      if (overlapped) invalidate(sessionId);
      else {
        invalidateReport(queryClient, sessionId);
        invalidateActivity(queryClient);
      }
    },

    /** The page was out of date about this suggestion, so load it again. */
    failed(error: Error, talkbackId: string) {
      if (isGone(error)) {
        update(
          sessionId,
          (talkbacks) => talkbacks.filter(({ id }) => id !== talkbackId),
          (mine) => mine,
        );
        invalidate(sessionId);
      } else if (isRefusal(error)) {
        invalidate(sessionId);
        void queryClient.invalidateQueries({
          queryKey: sessionKeys.one(sessionId),
        });
      }
    },
  };
}

/** Cast or change my vote (upsert). */
export function useCastVote(sessionId: number) {
  const cache = useVoteCache(sessionId);
  const { user } = useAuth();
  return useMutation({
    mutationKey: ["private", "cast-vote", user?.id],
    networkMode: FAIL_OFFLINE,
    onMutate: ({ talkbackId }) => cache.start(talkbackId),
    mutationFn: ({
      talkbackId,
      vote,
    }: {
      talkbackId: string;
      vote: VoteValue;
    }) =>
      api<void>(`/api/talkbacks/${talkbackId}/vote`, {
        method: "PUT",
        body: { vote },
        expectedUserId: user?.id ?? null,
      }),
    onSuccess: (_nothing, { talkbackId, vote }, sent) =>
      cache.saved(talkbackId, vote, sent),
    onError: (error, { talkbackId }) => cache.failed(error, talkbackId),
  });
}

export function useRemoveVote(sessionId: number) {
  const cache = useVoteCache(sessionId);
  const { user } = useAuth();
  return useMutation({
    mutationKey: ["private", "remove-vote", user?.id],
    networkMode: FAIL_OFFLINE,
    onMutate: cache.start,
    mutationFn: (talkbackId: string) =>
      api<void>(`/api/talkbacks/${talkbackId}/vote`, {
        method: "DELETE",
        expectedUserId: user?.id ?? null,
      }),
    onSuccess: (_nothing, talkbackId, sent) =>
      cache.saved(talkbackId, null, sent),
    onError: cache.failed,
  });
}

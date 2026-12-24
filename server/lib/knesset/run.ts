import { collectStableKnesset } from "./source";
import { SYNC_SUBREQUEST_BUDGET, type RunSync } from "./types";

export function requestBudget(fetcher: typeof fetch, reserveFinish = false) {
  let count = 0;
  const deadline = AbortSignal.timeout(90_000);
  const limited =
    (limit: number, signal: AbortSignal): typeof fetch =>
    (input, init) => {
      if (count >= limit) throw new Error("Sync request budget exhausted");
      signal.throwIfAborted();
      count++;
      return fetcher(input, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.any(
          [signal, AbortSignal.timeout(10_000), init?.signal].filter(
            (value): value is AbortSignal => Boolean(value),
          ),
        ),
      });
    };
  const finishFetch: typeof fetch = (input, init) =>
    limited(SYNC_SUBREQUEST_BUDGET, AbortSignal.timeout(10_000))(input, init);
  return {
    fetch: limited(SYNC_SUBREQUEST_BUDGET - Number(reserveFinish), deadline),
    finishFetch,
    count: () => count,
  };
}

export const runSync: RunSync = async (deps, now) => {
  const started = Date.now();
  const runId = await deps.db.startRun();
  let phase = "source";
  try {
    const source = await collectStableKnesset(deps.fetch, now);
    phase = "publication";
    const changed = await deps.db.publish(runId, source);
    // Two requests plus the slot reserved for failure handling.
    try {
      const remaining = SYNC_SUBREQUEST_BUDGET - (deps.subrequests?.() ?? 0);
      if (remaining >= 3) await deps.db.assignTopics(runId, source);
      else deps.log("Skipped topic assignment: request budget", { runId });
    } catch {
      deps.log("Topic assignment failed after publication", { runId });
    }
    return {
      run_id: runId,
      knesset_num: source.knesset_num,
      committees_upserted: source.committees.length,
      sessions_upserted: source.sessions.length,
      items_upserted: source.items.length,
      sessions_changed: changed,
      subrequests: deps.subrequests?.() ?? 0,
      duration_ms: Date.now() - started,
    };
  } catch (error) {
    try {
      if (!(await deps.db.fail(runId, `Failed during ${phase}`))) {
        deps.log("Sync failure could not update an active lease", { runId });
      }
    } catch {
      deps.log("Could not record sync failure", { runId });
    }
    throw error;
  }
};

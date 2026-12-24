import { MockAiProvider } from "../ai/mock";
import type { SessionExplainInput, TopicOption } from "../ai/types";
import type { SyncSnapshot } from "./types";

// Use only the verified snapshot. Never select a provider from runtime settings.
export async function prepareTopics(
  snapshot: SyncSnapshot,
  topics: TopicOption[],
) {
  const classifier = new MockAiProvider();
  const committees = new Map(snapshot.committees.map((c) => [c.id, c.name]));
  const inputs = new Map<number, SessionExplainInput>();
  for (const session of snapshot.sessions) {
    if (session.id <= 0 || session.is_classified || !session.snapshot_public)
      continue;
    inputs.set(session.id, {
      committeeName: committees.get(session.committee_id) ?? "",
      startsAt: session.starts_at,
      items: [],
      note: null,
    });
  }
  for (const item of snapshot.items) {
    if (item.removed_at !== null) continue;
    inputs.get(item.session_id)?.items.push({
      name: item.name,
      itemTypeId: item.item_type_id,
    });
  }

  const assignments = [];
  for (const [session_id, input] of inputs) {
    // An empty list explicitly clears old automatic labels for a removed agenda.
    assignments.push({
      session_id,
      topics: await classifier.classifyTopics(input, topics),
    });
  }
  return assignments;
}

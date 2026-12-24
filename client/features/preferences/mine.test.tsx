import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { sessionKeys, sessionListSearch, useSessions } from "../sessions/hooks";
import { useUpdatePreferences } from "./hooks";

vi.mock("../../lib/auth", () => ({
  useAuth: () => ({ user: { id: "alice" }, loading: false }),
}));
vi.mock("../../lib/api", () => ({
  api: async (_url: string, options: { body: unknown }) => options.body,
}));

it("reads only the active user's Mine cache and invalidates all their Mine filters on save", async () => {
  const client = new QueryClient();
  const query = { mine: true };
  const alice = sessionKeys.list(query, "alice");
  const filtered = sessionKeys.list({ ...query, committee_id: [42] }, "alice");
  const bob = sessionKeys.list(query, "bob");
  const everyone = sessionKeys.list({});
  expect(alice[0]).toBe("private");
  expect(sessionListSearch(query)).toBe("?mine=true");
  for (const key of [alice, filtered, bob, everyone])
    client.setQueryData(key, []);
  client.setQueryData(bob, [{ id: 1 }]);
  let save: ReturnType<typeof useUpdatePreferences>["mutateAsync"];
  function Probe() {
    const sessions = useSessions(query);
    save = useUpdatePreferences().mutateAsync;
    return <span>{sessions.data?.length}</span>;
  }
  expect(
    renderToString(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  ).toBe("<span>0</span>");
  await save!({ topic_ids: ["education"], committee_ids: [] });
  for (const key of [alice, filtered])
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  for (const key of [bob, everyone])
    expect(client.getQueryState(key)?.isInvalidated).toBe(false);
  client.clear();
});

import type { SessionDetail } from "@shared/schemas/sessions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../lib/api";
import { sessionKeys } from "../sessions/hooks";
import { ExplanationPanel } from "./ExplanationPanel";
import { explanationKeys } from "./hooks";

/* The first render of every explanation state, from a filled query cache. */

const ID = 101;
const NO_AGENDA =
  "טרם פורסם סדר יום מפורט לישיבה זו — ההסבר הפשוט יופק אוטומטית ברגע שהכנסת תעדכן את הנושאים.";
const PENDING = "ההסבר הפשוט לישיבה זו ממתין לעיבוד ויופיע בסנכרון הקרוב.";
const NONE = "אין כרגע הסבר עדכני לישיבה הזו.";
const FAILED = "לא הצלחנו לטעון את ההסבר.";

vi.mock("../../lib/auth", () => ({
  useAuth: () => ({ user: null, loading: false }),
}));
vi.mock("../../lib/api", () => ({
  api: vi.fn(),
  ApiRequestError: class extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

let client: QueryClient;
const setSession = (changes: Partial<SessionDetail> = {}) =>
  client.setQueryData(sessionKeys.one(ID), {
    id: ID,
    is_cancelled: false,
    starts_at: "2999-01-01T07:00:00Z",
    items: [],
    ...changes,
  });
const item = (removed_at: string | null = null) => ({
  id: 1,
  item_id: 1,
  ordinal: 1,
  name: "הצעת חוק",
  item_type_id: 2,
  item_status_id: null,
  removed_at,
});
const failExplanation = (error: Error) =>
  client
    .fetchQuery({
      queryKey: explanationKeys.one(ID),
      queryFn: () => Promise.reject(error),
      gcTime: Infinity,
    })
    .catch(() => {});
const missing = () =>
  failExplanation(new ApiRequestError(404, "not_found", "None."));
const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ExplanationPanel sessionId={ID} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  client = new QueryClient({
    // Keeps the cached error on first render instead of showing a refetch.
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
});

describe("ExplanationPanel", () => {
  it("says the agenda isn't published when there are no active items", async () => {
    await missing();
    setSession();
    expect(render()).toContain(NO_AGENDA);
    setSession({ items: [item("2026-12-01T10:00:00Z")] });
    expect(render()).toContain(NO_AGENDA);
  });

  it("says the explanation is pending when there is an agenda", async () => {
    await missing();
    setSession({ items: [item()] });
    const html = render();
    expect(html).toContain(PENDING);
    expect(html).not.toContain('role="alert"');
  });

  it("promises nothing for a cancelled or past session", async () => {
    await missing();
    for (const changes of [
      { is_cancelled: true },
      { starts_at: "2020-01-01T07:00:00Z" },
    ]) {
      setSession({ items: [item()], ...changes });
      const html = render();
      expect(html).toContain(NONE);
      expect(html).not.toContain(PENDING);
    }
  });

  it("keeps loading apart from a missing explanation", async () => {
    setSession({ items: [item()] });
    expect(render()).toContain("טוען את ההסבר");
    client.removeQueries({ queryKey: sessionKeys.one(ID) });
    await missing();
    const html = render();
    expect(html).toContain("טוען את ההסבר");
    expect(html).not.toContain(NONE);
  });

  it("keeps a server or network error apart from a missing explanation", async () => {
    setSession({ items: [item()] });
    for (const error of [
      new ApiRequestError(500, "database_error", "Broken."),
      new TypeError("Failed to fetch"),
    ]) {
      await failExplanation(error);
      const html = render();
      expect(html).toContain(FAILED);
      expect(html).not.toContain(PENDING);
    }
  });

  it("shows the explanation when there is one", () => {
    setSession({ items: [item()] });
    client.setQueryData(explanationKeys.one(ID), {
      session_id: ID,
      summary_he: "מה על השולחן?\nהצעה לשנות את החוק.",
    });
    const html = render();
    expect(html).toContain("הצעה לשנות את החוק.");
    expect(html).not.toContain(PENDING);
  });
});

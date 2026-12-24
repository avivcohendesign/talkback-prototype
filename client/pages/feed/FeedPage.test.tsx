import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { sessionKeys } from "../../features/sessions/hooks";
import { topicKeys } from "../../features/topics/hooks";
import FeedPage from "./FeedPage";
import { defaultFeedFilters } from "./filters";

vi.mock("../../lib/auth", () => ({
  useAuth: () => ({ user: null, loading: false }),
}));
vi.mock("../../lib/api", () => ({ api: vi.fn() }));

it("shows the public week, filters and stale notice without using cached Mine results", () => {
  const client = new QueryClient();
  const { from, to } = defaultFeedFilters();
  client.setQueryData(sessionKeys.list({ from, to }), []);
  client.setQueryData(sessionKeys.list({ from, to, mine: true }, "reader"), [
    { id: 501 },
  ]);
  client.setQueryData(topicKeys.all, [
    { id: "education", name_he: "חינוך", sort_order: 3 },
  ]);
  client.setQueryData(["snapshot-freshness"], { status: "stale" });
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <FeedPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  client.clear();

  expect(html).toMatch(/aria-selected="true"[^>]*>הכול/);
  expect(html).toMatch(/aria-selected="false"[^>]*>שלי/);
  expect(html).toContain("0 ישיבות");
  expect(html).toContain("אין ישיבות שמתאימות לסינון שנבחר");
  expect(html).toContain("ייתכן שסדרי היום אינם מעודכנים");
  for (const day of [from, to]) {
    expect(html).toContain(
      `<time dateTime="${day}" dir="ltr">${day.split("-").reverse().join(".")}</time>`,
    );
  }
  expect(html).toContain("כל הוועדות");
  expect(html).toContain("חינוך");
  expect(html).toContain("איפוס סינון");
});

it.each([
  ["/", "false"],
  ["/?view=mine", "true"],
  ["/?view=other", "false"],
])("%s opens the right tab", (path, mine) => {
  const client = new QueryClient();
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <FeedPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  client.clear();
  expect(html).toMatch(new RegExp(`aria-selected="${mine}"[^>]*>שלי`));
  expect(html.includes("כדי לראות ישיבות לפי תחומי העניין שלך")).toBe(
    mine === "true",
  );
});

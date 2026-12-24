import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { committeeKeys } from "../committees/hooks";
import { topicKeys } from "../topics/hooks";
import { preferenceKeys } from "./hooks";
import { PreferenceEditor } from "./PreferenceEditor";

vi.mock("../../lib/auth", () => ({
  useAuth: () => ({ user: { id: "alice" } }),
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

it("waits for the signed-in user's preferences and shows only their selections", () => {
  const client = new QueryClient();
  const render = () =>
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <PreferenceEditor />
      </QueryClientProvider>,
    );
  client.setQueryData(topicKeys.all, [
    { id: "health", name_he: "בריאות" },
    { id: "education", name_he: "חינוך" },
  ]);
  client.setQueryData(committeeKeys.list(), [{ id: 42, name: "ועדת החינוך" }]);
  client.setQueryData(preferenceKeys.user("bob"), {
    topic_ids: ["health"],
    committee_ids: [],
  });
  expect(render()).toContain("טוענים את ההעדפות שלך");
  client.setQueryData(preferenceKeys.user("alice"), {
    topic_ids: ["education"],
    committee_ids: [42],
  });
  const html = render();
  expect(html).toContain("ועדת החינוך");
  expect(html.match(/aria-checked="(true|false)"/g)).toEqual([
    'aria-checked="false"',
    'aria-checked="true"',
    'aria-checked="true"',
  ]);
  expect(html).toContain("ניקוי הבחירות");
  expect(html).toContain("<summary>ועדות (1)</summary>");
  expect(html).not.toContain("<details open");
  expect(html).toContain("<legend>נושאים (1)</legend>");
  expect(html).toContain("שמירת העדפות");
  client.clear();
});

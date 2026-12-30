import type { SessionListItem } from "@shared/schemas/sessions";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { SessionCard, SessionList } from "./SessionCard";

const session: SessionListItem = {
  id: 42,
  committee_id: 3,
  committee_name: "ועדת החינוך",
  knesset_num: 26,
  number: null,
  starts_at: "2026-12-01T07:00:00Z",
  finished_at: null,
  location: null,
  note: null,
  knesset_status_id: 192,
  is_cancelled: false,
  is_demo: false,
  change_state: "updated",
  changed_fields: ["agenda"],
  changed_at: "2026-11-30T07:00:00Z",
  source_url: null,
  topic_ids: [],
  report_status: null,
};

function renderCard(
  data: SessionListItem,
  asOf = Date.parse(data.starts_at) - 1,
) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <SessionCard
        session={data}
        asOf={asOf}
        topics={[
          { id: "health", name_he: "בריאות" },
          { id: "housing", name_he: "דיור ובינוי" },
          { id: "transport", name_he: "תחבורה" },
        ].map((topic, i) => ({ ...topic, examples_he: null, sort_order: i }))}
      />
    </MemoryRouter>,
  );
}

it("shows the agenda, committee, Israel time and detail link", () => {
  const html = renderCard({
    ...session,
    agenda: [
      {
        id: 1,
        item_id: 2,
        ordinal: 1,
        item_type_id: 11,
        item_status_id: null,
        removed_at: null,
        name: "תקציב החינוך",
      },
    ],
  });
  expect(html).toMatch(/<h2[^>]*>תקציב החינוך<\/h2>/);
  expect(html).toContain(session.committee_name);
  expect(html).toContain("09:00");
  expect(html).toContain('href="/sessions/42"');
  expect(html).toContain("עודכנה");
});

it("shows only persisted labels in catalog order and omits empty labels", () => {
  const html = renderCard({
    ...session,
    topic_ids: ["transport", "unknown", "health"],
  });
  expect(html).toMatch(/בריאות.*תחבורה/);
  expect(html).not.toContain("דיור ובינוי");
  expect(html).not.toContain("unknown");
  expect(renderCard(session)).not.toContain('aria-label="נושאים"');
});

it("keeps long agendas, every topic and the Israel calendar date across midnight", () => {
  const name = "דיון בהיערכות הרשויות המקומיות לשינויים בתחבורה הציבורית "
    .repeat(6)
    .trim();
  const item = {
    id: 1,
    item_id: 2,
    ordinal: 1,
    item_type_id: 11,
    item_status_id: null,
    removed_at: null,
    name,
  };
  const html = renderCard({
    ...session,
    starts_at: "2026-11-30T22:30:00Z",
    agenda: [item, { ...item, id: 2, ordinal: 2, name: "סיכום והחלטות" }],
    topic_ids: ["housing", "health", "transport"],
  });
  expect(html).toContain(name);
  expect(html).toContain("סיכום והחלטות");
  expect(html).toMatch(/בריאות.*דיור ובינוי.*תחבורה/);
  expect(html).toContain('<bdi dir="ltr">01|12|26</bdi>');
  expect(html).toContain("ג׳");
  expect(html).toContain('<bdi dir="ltr">00:30</bdi>');
});

it("keeps summer midnight consistent in the visible and accessible Israel time", () => {
  const html = renderCard({ ...session, starts_at: "2026-06-30T21:00:00Z" });
  expect(html).toContain('<bdi dir="ltr">01|07|26</bdi>');
  expect(html).toContain('<bdi dir="ltr">00:00</bdi>');
  expect(html).toMatch(/<time[^>]*aria-label="[^"]*00:00"/);
});

it("shows a single category only when the catalog resolves a topic", () => {
  expect(renderCard({ ...session, topic_ids: ["health"] })).toContain(
    ">בריאות</span>",
  );
  expect(renderCard(session)).not.toContain("בריאות");
});

it("prioritizes cancellation and handles missing agendas", () => {
  const html = renderCard({
    ...session,
    is_cancelled: true,
    knesset_status_id: 193,
  });
  expect(html).toContain("בוטלה");
  expect(html).not.toContain("עודכנה");
  expect(html).toContain("סדר היום טרם פורסם");
  expect(renderCard(session, Date.parse(session.starts_at))).not.toContain(
    "עודכנה",
  );
});

it("links to the report only once it's locked", () => {
  const locked = renderCard({ ...session, report_status: "locked" });
  expect(locked).toContain("הדו״ח כבר נחתם");
  expect(locked).toContain('href="/sessions/42/report"');
  for (const report_status of [null, "insufficient_data"] as const)
    expect(renderCard({ ...session, report_status })).not.toContain("דו״ח");
});

it("groups sessions across Israeli midnight and retains server order", () => {
  const starts = [
    "2026-11-30T21:59:00Z",
    "2026-11-30T22:00:00Z",
    "2026-12-01T07:00:00Z",
  ];
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <SessionList
        sessions={starts.map((starts_at, i) => ({
          ...session,
          id: i + 1,
          starts_at,
        }))}
        asOf={0}
      />
    </MemoryRouter>,
  );
  expect(html.match(/<section/g)).toHaveLength(2);
  expect(html).toMatch(
    /2026-11-30".*href="\/sessions\/1".*2026-12-01".*href="\/sessions\/2".*href="\/sessions\/3"/,
  );
});

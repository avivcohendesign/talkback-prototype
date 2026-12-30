import type {
  ExplanationContent,
  SessionExplanation,
} from "@shared/schemas/explanations";
import type { SessionDetail } from "@shared/schemas/sessions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../lib/api";
import { sessionKeys } from "../sessions/hooks";
import { talkbackKeys } from "../talkbacks/hooks";
import { SuggestionProvider } from "../talkbacks/SuggestionProvider";
import { ExplanationPanel } from "./ExplanationPanel";
import { explanationKeys } from "./hooks";

/* The first render of every explanation state, from a filled query cache. */

const ID = 101;
const KNESSET = "https://main.knesset.gov.il/session/101";
const NO_AGENDA =
  "טרם פורסם סדר יום מפורט לישיבה זו — ההסבר הפשוט יופק אוטומטית ברגע שהכנסת תעדכן את הנושאים.";
const PENDING = "עוד אין הסבר לישיבה הזו.";
const NONE = "אין כרגע הסבר עדכני לישיבה הזו.";
const FAILED = "לא הצלחנו לטעון את ההסבר.";

let auth: { user: { id: string } | null; loading: boolean };
vi.mock("../../lib/auth", () => ({ useAuth: () => auth }));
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
    source_url: KNESSET,
    items: [],
    ...changes,
  });
const setPosting = (posting_enabled: boolean) =>
  client.setQueryData(talkbackKeys.forSession(ID), {
    posting_enabled,
    talkbacks: [],
  });
const content: ExplanationContent = {
  on_the_table: "הוועדה דנה בהתאמת התחבורה הציבורית לסטודנטים",
  impact: "מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה",
  topics: ["transport"],
  points: ["תדירות הקווים", "מחיר הנסיעה", "שעות הפעילות"],
  facts: [],
  situations: [
    {
      id: "student",
      quote: "לסטודנטים",
      connection: "שעות הפעילות יכולות לקבוע איך סטודנטים חוזרים משיעור ערב",
      points: ["קווים לקמפוס", "מחיר הנסיעה"],
      proposed: null,
    },
  ],
};
const setExplanation = (changes: Partial<SessionExplanation> = {}) =>
  client.setQueryData(explanationKeys.one(ID), {
    session_id: ID,
    summary_he: "שורות פשוטות ללשונית ישנה",
    provider: "gemini",
    content,
    fixed_id: null,
    document: null,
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
      <MemoryRouter>
        <SuggestionProvider sessionId={ID}>
          <ExplanationPanel sessionId={ID} />
        </SuggestionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
/** The texts of the buttons, in the order of the page. */
const buttons = (html: string) =>
  [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(([, text]) => text);
/** The page's text, one line for each element. */
const lines = (html: string) => html.split(/<[^>]+>/).filter(Boolean);

/** What the person chose on this device. Null: the browser can't store it. */
const choose = (...ids: string[]) => {
  const saved = JSON.stringify({ v: 1, user: null, ids });
  vi.stubGlobal("localStorage", {
    getItem: () => (ids.length ? saved : null),
    setItem: () => {},
    removeItem: () => {},
  });
};

beforeEach(() => {
  vi.unstubAllGlobals();
  auth = { user: null, loading: false };
  client = new QueryClient({
    // Keeps the cached error on first render instead of showing a refetch.
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
});

describe("without an explanation", () => {
  it("says the agenda isn't published when there are no active items", async () => {
    await missing();
    setSession();
    expect(render()).toContain(NO_AGENDA);
    setSession({ items: [item("2026-12-01T10:00:00Z")] });
    expect(render()).toContain(NO_AGENDA);
  });

  it("says there is none yet when there is an agenda, and leads to the Knesset", async () => {
    await missing();
    setSession({ items: [item()] });
    const html = render();
    expect(html).toContain(PENDING);
    expect(html).toContain(`href="${KNESSET}"`);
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
      expect(buttons(html)).toEqual(["לנסות שוב"]);
      expect(html).not.toContain(PENDING);
    }
  });
});

describe("an explanation from the title", () => {
  const QUESTION = "מה חשוב לך שהוועדה תדון בו?";
  const IDEAS = "נקודות לחשיבה";
  const OTHER = "משהו אחר";
  const CONNECTION =
    "שעות הפעילות יכולות לקבוע איך סטודנטים חוזרים משיעור ערב.";
  const CHOOSE = "מה מתאר אותך בהגדרות";

  beforeEach(() => {
    setSession({ items: [item()] });
    setPosting(true);
    setExplanation();
  });

  it("shows every part in the order of the spec", () => {
    const html = render();
    const parts = [
      "מה על השולחן?",
      "הוועדה דנה בהתאמת התחבורה הציבורית לסטודנטים.",
      "איך זה יכול להשפיע?",
      "מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה.",
      QUESTION,
      "אלה רעיונות להצעה שלך. אפשר לבחור אחד ולערוך, או לכתוב משהו אחר.",
      "לעמוד הישיבה באתר הכנסת",
    ];
    expect(lines(html).filter((line) => parts.includes(line))).toEqual(parts);
    expect(html).toContain(
      "נכתב בעזרת בינה מלאכותית, לפי סדר היום וידע כללי. ייתכנו טעויות.",
    );
    expect(html).toContain(`href="${KNESSET}"`);
    expect(html).not.toContain("שורות פשוטות");
  });

  it("21: has a button for every point, with something else after them", () => {
    const shown = buttons(render());
    expect(shown.slice(0, 3).sort()).toEqual([...content.points].sort());
    expect(shown.slice(3)).toEqual([OTHER]);
  });

  it("16: shows the points as text when no suggestion can be sent", () => {
    const expectText = () => {
      const html = render();
      expect(buttons(html)).toEqual([]);
      for (const text of [IDEAS, "תדירות הקווים"]) expect(html).toContain(text);
      for (const text of [QUESTION, "אלה רעיונות", OTHER])
        expect(html).not.toContain(text);
    };
    setPosting(false);
    expectText();
    setPosting(true);
    setSession({ starts_at: new Date(Date.now() + 60_000).toISOString() });
    expectText();
    setSession({ report_status: "locked" });
    expectText();
    // While it's still loading.
    setSession();
    auth = { user: null, loading: true };
    expectText();
    auth = { user: { id: "alice" }, loading: false };
    expectText();
    const setMine = (...talkback_ids: string[]) =>
      client.setQueryData([...talkbackKeys.mine(ID), "alice"], {
        talkback_ids,
        votes: [],
      });
    setMine("a", "b", "c");
    expectText();
    setMine("a", "b");
    expect(buttons(render())).toContain(OTHER);
  });

  it("shows a cancelled session without points", () => {
    setSession({ is_cancelled: true });
    const html = render();
    expect(html).toContain("הוועדה דנה בהתאמת התחבורה הציבורית לסטודנטים.");
    expect(html).toContain("מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה.");
    choose("student");
    const mine = render();
    expect(mine).toContain(CONNECTION);
    for (const page of [html, mine])
      for (const text of [IDEAS, QUESTION, "תדירות הקווים", "קווים לקמפוס"])
        expect(page).not.toContain(text);
  });

  it("shows a tour without points, and leaves out an empty impact", () => {
    const tour = "הוועדה יוצאת לסיור בעיר לוד.";
    setExplanation({
      content: {
        ...content,
        on_the_table: tour,
        impact: "",
        points: [],
        situations: [],
      },
    });
    const html = render();
    expect(html).toContain(tour);
    expect(buttons(html)).toEqual([]);
    for (const text of ["איך זה יכול להשפיע?", QUESTION, IDEAS])
      expect(html).not.toContain(text);
  });

  it("shows a text of the previous prompt with its own headings", () => {
    setSession();
    // It has no groups, so a choice changes nothing.
    choose("student");
    setExplanation({
      summary_he:
        "מה על השולחן?\nמחיר הנסיעה.\n\nהדיון המרכזי:\n• דעה אחת.\n• דעה שנייה.",
      content: {
        prompt: "previous",
        on_the_table: "",
        impact: "",
        topics: ["transport"],
        points: [],
        facts: [],
        situations: [],
      },
    });
    const html = render();
    expect(lines(html).slice(0, 5)).toEqual([
      "מה על השולחן?",
      "מחיר הנסיעה.",
      "הדיון המרכזי:",
      "דעה אחת.",
      "דעה שנייה.",
    ]);
    expect(html).toContain("נכתב בעזרת בינה מלאכותית");
    expect(buttons(html)).toEqual([]);
    for (const text of ["נוגע לך", CHOOSE]) expect(html).not.toContain(text);
  });

  it("1: shows a person without choices only the general text, and a way to choose", () => {
    choose();
    const html = render();
    expect(html).toContain("מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה.");
    expect(html).toContain("הדיון הזה יכול להשפיע במיוחד על קבוצות מסוימות.");
    expect(html).toContain(`href="/mine#about-me"`);
    expect(html).toContain(CHOOSE);
    for (const text of ["סטודנטים חוזרים", "קווים לקמפוס", "נוגע לך:"])
      expect(html).not.toContain(text);
  });

  it("1: shows their own group open, and the general text in a closed row", () => {
    choose("student");
    const html = render();
    const parts = [
      "נוגע לך: בחרת &quot;סטודנט/ית&quot;",
      "איך זה יכול להשפיע עליך?",
      CONNECTION,
      QUESTION,
      "קווים לקמפוס",
      OTHER,
      "ההסבר הכללי",
      "איך זה יכול להשפיע?",
      "מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה.",
      "נקודות כלליות",
    ];
    expect(lines(html).filter((line) => parts.includes(line))).toEqual(parts);
    expect(html).toMatch(/<details class="[^"]*"><summary>/);
    // Every point once, also those that the group shares with everyone.
    expect(buttons(html).filter((text) => text === "מחיר הנסיעה")).toHaveLength(
      1,
    );
    expect(html).not.toContain(CHOOSE);
  });

  it("shows only the general text when no choice is about this session", () => {
    choose("farmer");
    const html = render();
    expect(html).toContain("מספר הנסיעות יכול להשפיע על זמן ההמתנה בתחנה.");
    for (const text of [CONNECTION, "נוגע לך:", "ההסבר הכללי", CHOOSE])
      expect(html).not.toContain(text);
  });

  it("3: never names a sensitive choice", () => {
    const [student] = content.situations;
    setExplanation({
      content: { ...content, situations: [{ ...student!, id: "patient" }] },
    });
    choose("patient");
    const html = render();
    expect(lines(html)).toContain("נוגע לך");
    for (const text of ["בחרת", "מצב בריאותי", "חולים"])
      expect(html).not.toContain(text);
  });

  it("offers no choice when it can't be saved, or when it changes nothing", () => {
    // 8: this environment has no storage.
    expect(render()).not.toContain(CHOOSE);
    choose();
    setExplanation({ content: { ...content, situations: [] } });
    expect(render()).not.toContain(CHOOSE);
    // Until we know whose choices they are.
    choose("student");
    setExplanation();
    auth = { user: null, loading: true };
    const html = render();
    expect(html).not.toContain(CONNECTION);
    expect(html).not.toContain(CHOOSE);
  });
});

it("6: shows our own texts without points, and says who wrote them", () => {
  setSession({ items: [item()] });
  setPosting(true);
  for (const changes of [
    { content: null, fixed_id: "chair-election" as const },
    {
      content: {
        ...content,
        on_the_table: "",
        impact: "",
        points: [],
        situations: [],
      },
    },
  ]) {
    setExplanation({ summary_he: "טקסט קבוע.", ...changes });
    const html = render();
    expect(html).toContain("טקסט קבוע.");
    expect(html).toContain("הסבר כללי שכתב צוות האתר.");
    expect(html).toContain(`href="${KNESSET}"`);
    expect(buttons(html)).toEqual([]);
    for (const text of ["בינה מלאכותית", "על מי זה יכול להשפיע במיוחד?"])
      expect(html).not.toContain(text);
  }
});

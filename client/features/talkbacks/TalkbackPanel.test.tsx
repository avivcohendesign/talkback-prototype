import type { SessionDetail } from "@shared/schemas/sessions";
import type { MyParticipation, Talkback } from "@shared/schemas/talkbacks";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../lib/api";
import { activityKeys } from "../activity/hooks";
import { reportKeys } from "../report/hooks";
import { sessionKeys } from "../sessions/hooks";
import { failureText } from "./errors";
import {
  talkbackKeys,
  useCastVote,
  useCreateTalkback,
  useDeleteTalkback,
  useRemoveVote,
} from "./hooks";
import type { PendingPoint } from "./pendingPoint";
import { SuggestionProvider } from "./SuggestionProvider";
import { TalkbackPanel } from "./TalkbackPanel";

/*
 * The first render of every state in specs/10-session-suggestions.md and
 * specs/11-session-voting.md, from a filled query cache, and what the
 * mutations do to that cache. Typing, clicking and focus need a browser.
 */

const ID = 101;
const alice = { id: "alice", email: "" };
let auth: { user: typeof alice | null; loading: boolean };
const api = vi.hoisted(() => vi.fn());
vi.mock("../../lib/auth", () => ({ useAuth: () => auth }));
vi.mock("../../lib/api", () => ({
  api,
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

const toast = vi.hoisted(() => vi.fn());
vi.mock("../../components", async (original) => ({
  ...(await original<typeof import("../../components")>()),
  useToast: () => ({ add: toast }),
}));

const talkback = (
  id: string,
  body = "הצעה לדיון בוועדה",
  [support_count, oppose_count, unsure_count] = [7, 2, 1],
): Talkback => ({
  id,
  session_id: ID,
  body,
  support_count: support_count!,
  oppose_count: oppose_count!,
  unsure_count: unsure_count!,
  score: support_count! - oppose_count!,
  created_at: "2026-12-01T10:00:00Z",
});

let client: QueryClient;
const setSession = (changes: Partial<SessionDetail> = {}) =>
  client.setQueryData(sessionKeys.one(ID), {
    id: ID,
    is_cancelled: false,
    starts_at: "2999-01-01T07:00:00Z",
    ...changes,
  });
const setList = (talkbacks: Talkback[] = [], posting_enabled = true) =>
  client.setQueryData(talkbackKeys.forSession(ID), {
    posting_enabled,
    talkbacks,
  });
const mineKey = [...talkbackKeys.mine(ID), alice.id];
const setMine = (...talkback_ids: string[]) =>
  client.setQueryData(mineKey, { talkback_ids, votes: [] });
const setMyVotes = (votes: MyParticipation["votes"], ...ids: string[]) =>
  client.setQueryData(mineKey, { talkback_ids: ids, votes });

const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SuggestionProvider sessionId={ID}>
          <TalkbackPanel sessionId={ID} />
        </SuggestionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const CANCELLED = "הישיבה בוטלה, ולכן אי אפשר לשלוח הצעות או להצביע.";
const CLOSED = "ההשתתפות נסגרת שעתיים לפני הישיבה";
const LOCKED = "הדו״ח לוועדה כבר נחתם";
const SWITCHED_OFF = "שליחת הצעות והצבעה ייפתחו בקרוב.";
const CHECKING = "בודק את מצב ההתחברות";
const LOGGED_OUT = "כדי לשלוח הצעה או להצביע יש להתחבר";
const LOADING_MINE = "טוען את ההצעות וההצבעות שלך";
const FULL = "שלחת 3 הצעות לישיבה הזו, וזה המקסימום.";
const FORM = "פרסום ההצעה";
const STATES = [
  CANCELLED,
  CLOSED,
  LOCKED,
  SWITCHED_OFF,
  CHECKING,
  LOGGED_OUT,
  LOADING_MINE,
  FULL,
  FORM,
];

beforeEach(() => {
  client = new QueryClient();
  auth = { user: alice, loading: false };
  api.mockReset();
  toast.mockReset();
  vi.unstubAllGlobals();
});

describe("the writing area", () => {
  /** Exactly one state shows, or none. */
  const expectOnly = (expected?: string) => {
    const html = render();
    expect(STATES.filter((text) => html.includes(text))).toEqual(
      expected ? [expected] : [],
    );
    return html;
  };

  it("walks through the states in the order of the spec", () => {
    const past = "2020-01-01T07:00:00Z";
    auth = { user: null, loading: true };
    setList([], false);
    expectOnly(); // The session is still loading.
    setSession({ is_cancelled: true, starts_at: past });
    expectOnly(CANCELLED);
    setSession({ starts_at: past });
    expectOnly(CLOSED);
    setSession({ report_status: "locked" });
    expectOnly(LOCKED);
    setSession();
    expectOnly(SWITCHED_OFF);
    setList();
    expectOnly(CHECKING);
    auth = { user: null, loading: false };
    expect(expectOnly(LOGGED_OUT)).toContain('href="/signin"');
    auth = { user: alice, loading: false };
    expectOnly(LOADING_MINE);
    setMine("a", "b", "c");
    expectOnly(FULL);
    setMine("a", "b");
    expectOnly(FORM);
  });

  it("stays empty while the posting switch is unknown", () => {
    setSession();
    setMine();
    expectOnly();
  });

  it("labels the text box, and says what is left", () => {
    setSession();
    setList();
    setMine("a");
    const html = render();
    const id = /<textarea[^>]* id="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`for="${id}"`);
    expect(html).toContain("אפשר לשלוח הצעות ולהצביע עד שעתיים לפני הישיבה:");
    expect(html).toContain("נשארו לך 2 הצעות לישיבה הזו.");
    setMine("a", "b");
    expect(render()).toContain("נשארה לך הצעה אחת לישיבה הזו.");
  });

  it("opens with the point that was tapped before signing in", () => {
    const HINT = "אפשר לשנות את הפתיחה, ולהוסיף מה קורה היום או מה חסר.";
    const open = (pending: PendingPoint | null) => {
      vi.stubGlobal("sessionStorage", {
        getItem: () => JSON.stringify(pending),
      });
      return render();
    };
    setSession();
    setList();
    setMine();
    const html = open({ session_id: ID, point: "מחיר הנסיעה" });
    expect(html).toMatch(/<textarea[^>]*>חשוב לי שידברו על מחיר הנסיעה</);
    expect(html).toContain(HINT);
    for (const pending of [
      null,
      { session_id: ID, point: null },
      { session_id: ID + 1, point: "מחיר הנסיעה" },
    ]) {
      const html = open(pending);
      expect(html).toMatch(/<textarea[^>]*><\/textarea>/);
      expect(html).not.toContain(HINT);
    }
  });

  it("tells a person who chose what describes them that the words may hint at it", () => {
    const LINE = "מה שבחרת במכשיר לא מצורף להצעה.";
    setSession();
    setList();
    setMine();
    for (const ids of [[], ["student"]]) {
      vi.stubGlobal("localStorage", {
        getItem: () => JSON.stringify({ v: 1, user: null, ids }),
        setItem: () => {},
        removeItem: () => {},
      });
      expect(render().includes(LINE)).toBe(ids.length > 0);
    }
  });
});

describe("the list", () => {
  it("shows an empty state", () => {
    setList();
    expect(render()).toContain("עוד אין כאן הצעות");
  });

  it("marks only my suggestions, with a delete button, and shows everyone's counts", () => {
    setList([talkback("a"), talkback("b", "שורה ראשונה\nשורה שנייה")]);
    setMine("b");
    const [first, second] = render().split("<li").slice(1);
    expect(first).toContain("אזרח/ית");
    expect(first).not.toContain("מחיקה");
    expect(second).toContain("ההצעה שלך");
    expect(second).not.toContain("אזרח/ית");
    expect(second).toContain("מחיקה");
    expect(second).toContain("שורה ראשונה\nשורה שנייה");
    for (const card of [first!, second!])
      expect(card.replace(/<[^>]+>/g, "")).toContain(
        "תומכים 7 · מתנגדים 2 · לא בטוחים 1",
      );
    expect(render()).not.toContain("התגובות המובילות");
  });

  it("still shows everyone's suggestions when mine is missing or I'm logged out", () => {
    setList([talkback("a")]);
    for (const user of [alice, null]) {
      auth = { user, loading: false };
      const html = render();
      expect(html).toContain("הצעה לדיון בוועדה");
      expect(html).not.toContain("מחיקה");
    }
  });
});

describe("the report on the session page", () => {
  const LINE = "↑ כרגע בדו״ח";
  const BELOW = "↓ קרוב להיכנס";
  const ranked = (...supports: number[]) =>
    supports.map((n, i) => talkback(`t${i}`, `הצעה ${i}`, [n, 0, 0]));
  beforeEach(() => setSession());

  it("draws the line after the fifth suggestion, and keeps the rest", () => {
    setList(ranked(9, 8, 7, 6, 5, 4, 0));
    const cards = render().split("<li").slice(1);
    expect(cards).toHaveLength(7);
    expect(cards.map((card) => card.includes(LINE))).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((i) => i === 5),
    );
    expect(cards[5]).toContain(BELOW);
    expect(cards.map((card) => card.includes(" · כרגע בדו״ח"))).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((i) => i < 5),
    );
  });

  it("marks the cards but draws no line that would be wrong", () => {
    // A vote moved the sixth up in rank, and no card moved.
    setList(ranked(9, 8, 7, 6, 5, 6));
    expect(render()).not.toContain(LINE);
    const cards = render().split("<li").slice(1);
    expect(cards[4]).not.toContain("כרגע בדו״ח");
    expect(cards[5]).toContain("כרגע בדו״ח");
    for (const list of [ranked(0, 0), ranked(3, 2)]) {
      setList(list);
      expect(render()).not.toContain(LINE);
    }
  });

  it("links to the draft, then to the report, and not to a report that won't exist", () => {
    const DRAFT = "צפייה בטיוטת הדו״ח";
    const REPORT = "לצפייה בדו״ח";
    const links = () => [DRAFT, REPORT].filter((t) => render().includes(t));
    expect(links()).toEqual([DRAFT]);
    expect(render()).toContain(`href="/sessions/${ID}/report"`);
    setSession({ report_status: "locked" });
    expect(links()).toEqual([REPORT]);
    setSession({ report_status: "locked", is_cancelled: true });
    expect(links()).toEqual([REPORT]);
    setSession({ is_cancelled: true });
    expect(links()).toEqual([]);
    setSession({ report_status: "insufficient_data" });
    expect(links()).toEqual([]);
  });

  it("disables deleting and drops the marks once the report is locked", () => {
    setList(ranked(9, 0));
    setMine("t0");
    const button = () => /<button[^>]*>[^<]*מחיקה/.exec(render())?.[0];
    expect(button()).not.toContain('disabled=""');
    setSession({ report_status: "locked" });
    expect(button()).toContain('disabled=""');
    expect(render()).not.toContain("כרגע בדו״ח");
  });
});

describe("the voting area", () => {
  const ORDER = "ההצעות מסודרות לפי מספר התומכים פחות מספר המתנגדים.";
  const HOW = "אפשר להצביע על הצעות של אחרים ולשנות את הבחירה.";
  const GROUP = 'role="group"';
  const VOTED = "הצבעת: מתנגד/ת";
  const CANCEL = "ביטול ההצבעה";
  const past = "2020-01-01T07:00:00Z";

  /** What the cards of "voted", "new" and "own" show, besides the counts. */
  const shown = () => {
    const html = render();
    expect(html).toContain(ORDER);
    const cards = html.split("<li").slice(1);
    return cards.map((card) => {
      expect(card.replace(/<[^>]+>/g, "")).toContain("תומכים 0 · מתנגדים 0");
      return [GROUP, VOTED, CANCEL].filter((part) => card.includes(part));
    });
  };

  it("walks through the states in the order of the spec", () => {
    const none = [[], [], []];
    const lists = ["voted", "new", "own"].map((id) =>
      talkback(id, undefined, [0, 0, 0]),
    );
    auth = { user: null, loading: true };
    setList(lists, false);
    expect(shown()).toEqual(none); // The session is still loading.
    setSession({ is_cancelled: true, starts_at: past });
    expect(shown()).toEqual(none); // Checking the login.
    auth = { user: null, loading: false };
    expect(shown()).toEqual(none);
    auth = { user: alice, loading: false };
    expect(shown()).toEqual(none); // "Mine" is still loading.
    setMyVotes([{ talkback_id: "voted", vote: "oppose" }], "own");
    expect(shown()).toEqual([[VOTED], [], []]);
    setSession({ starts_at: past });
    expect(shown()).toEqual([[VOTED], [], []]);
    setSession();
    expect(shown()).toEqual([[VOTED, CANCEL], [], []]);
    expect(render()).not.toContain(HOW);
    setList(lists);
    expect(shown()).toEqual([[GROUP], [GROUP], []]);
    expect(render()).toContain(HOW);
    // Also after my 3 suggestions here.
    setMyVotes([], "own", "x", "y");
    expect(shown()).toEqual([[GROUP], [GROUP], []]);
  });

  it.each([
    ["the session", () => sessionKeys.one(ID)],
    ["mine", () => mineKey],
  ])(
    "shows only the counts after a refresh of %s failed, though older data is loaded",
    async (_, key) => {
      setSession();
      setList([talkback("voted"), talkback("new")]);
      setMyVotes([{ talkback_id: "voted", vote: "oppose" }]);
      expect(render().split(GROUP)).toHaveLength(3);
      await client.prefetchQuery({
        queryKey: key(),
        queryFn: () => Promise.reject(new Error("offline")),
        retry: false,
      });
      expect(client.getQueryData(key())).toBeDefined();
      const html = render();
      expect(html).toContain("תומכים 7");
      for (const part of [GROUP, VOTED, CANCEL, HOW])
        expect(html).not.toContain(part);
      // The writing area explains, with a retry. SessionHeader does it for
      // the session.
      expect(html.includes("לא הצלחנו לטעון את ההצעות וההצבעות שלך.")).toBe(
        key() === mineKey,
      );
    },
  );

  it("names the group, and marks only the selected button, not by colour alone", () => {
    setSession();
    setList([talkback("a")]);
    setMyVotes([{ talkback_id: "a", vote: "oppose" }]);
    const html = render();
    expect(html).toContain('aria-label="ההצבעה שלך"');
    const group = html.split(GROUP)[1]!;
    const buttons = group.split("<button").slice(1);
    expect(
      buttons.map((button) => [
        /(תומך\/ת|מתנגד\/ת|לא בטוח\/ה)/.exec(button)?.[1],
        /aria-pressed="(\w+)"/.exec(button)?.[1],
        button.includes("✓"),
      ]),
    ).toEqual([
      ["תומך/ת", "false", false],
      ["מתנגד/ת", "true", true],
      ["לא בטוח/ה", "false", false],
    ]);
    // Waits for the first vote, so that it's announced.
    expect(group).toContain('role="status"');
  });

  it("shows four-digit counts with a separator", () => {
    setList([talkback("a", undefined, [1234, 0, 0])]);
    expect(render()).toContain("תומכים 1,234");
  });
});

describe("voting", () => {
  function mutations() {
    let cast!: ReturnType<typeof useCastVote>["mutateAsync"];
    let remove!: ReturnType<typeof useRemoveVote>["mutateAsync"];
    function Probe() {
      cast = useCastVote(ID).mutateAsync;
      remove = useRemoveVote(ID).mutateAsync;
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
    return { cast, remove };
  }
  const listKey = talkbackKeys.forSession(ID);
  const list = () =>
    client.getQueryData<{ talkbacks: Talkback[] }>(listKey)!.talkbacks;
  const counts = (id: string) => {
    const t = list().find((one) => one.id === id)!;
    return [t.support_count, t.oppose_count, t.unsure_count, t.score];
  };
  const myVotes = () => client.getQueryData<MyParticipation>(mineKey)?.votes;
  const isStale = (key: readonly unknown[]) =>
    client.getQueryState(key)?.isInvalidated;

  beforeEach(() => {
    setSession();
    setList([
      talkback("a", undefined, [5, 0, 0]),
      talkback("b", undefined, [5, 0, 0]),
    ]);
    setMine("own");
    client.setQueryData(reportKeys.one(ID), {});
  });

  it("moves the counts and my vote, and leaves the cards in place", async () => {
    const { cast, remove } = mutations();
    api.mockResolvedValue(undefined);
    await cast({ talkbackId: "b", vote: "support" });
    expect(api).toHaveBeenLastCalledWith("/api/talkbacks/b/vote", {
      method: "PUT",
      body: { vote: "support" },
      expectedUserId: "alice",
    });
    expect(counts("b")).toEqual([6, 0, 0, 6]);
    expect(myVotes()).toEqual([{ talkback_id: "b", vote: "support" }]);
    await cast({ talkbackId: "b", vote: "oppose" });
    expect(counts("b")).toEqual([5, 1, 0, 4]);
    await cast({ talkbackId: "b", vote: "unsure" });
    expect(counts("b")).toEqual([5, 0, 1, 5]);
    expect(myVotes()).toEqual([{ talkback_id: "b", vote: "unsure" }]);
    await remove("b");
    expect(counts("b")).toEqual([5, 0, 0, 5]);
    expect(myVotes()).toEqual([]);

    // "b" was ahead and behind on the way, and neither card moved.
    expect(list().map((t) => t.id)).toEqual(["a", "b"]);
    expect(counts("a")).toEqual([5, 0, 0, 5]);
    expect(isStale(listKey)).toBe(false);
    expect(isStale(mineKey)).toBe(false);
    expect(isStale(reportKeys.one(ID))).toBe(true);
  });

  it("refreshes the Personal Area after a vote, and after removing one", async () => {
    const { cast, remove } = mutations();
    const key = activityKeys.user("alice");
    api.mockResolvedValue(undefined);
    client.setQueryData(key, {});
    await cast({ talkbackId: "a", vote: "oppose" });
    expect(isStale(key)).toBe(true);
    client.setQueryData(key, {});
    expect(isStale(key)).toBe(false);
    await remove("a");
    expect(isStale(key)).toBe(true);
  });

  it("says so when my support moves a suggestion into the Top 5", async () => {
    const { cast } = mutations();
    api.mockResolvedValue(undefined);
    setList(
      [9, 8, 7, 6, 5, 5].map((n, i) => talkback(`${i}`, undefined, [n, 0, 0])),
    );
    await cast({ talkbackId: "0", vote: "support" });
    await cast({ talkbackId: "5", vote: "oppose" });
    expect(toast).not.toHaveBeenCalled();
    await cast({ talkbackId: "5", vote: "support" });
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "ההצבעה שלך העלתה את הנקודה ל-5 המובילות — כרגע בתוך הדו״ח",
    });
  });

  describe("while the list or mine is loading", () => {
    /** A promise to settle by hand. */
    function later<T = void>() {
      let resolve!: (value: T) => void;
      let reject!: (error: Error) => void;
      const promise = new Promise<T>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      return { promise, resolve, reject };
    }
    const flush = () => new Promise((resolve) => setTimeout(resolve));
    const listOf = (support: number, posting_enabled = true) => ({
      posting_enabled,
      talkbacks: [
        talkback("a", undefined, [support, 0, 0]),
        talkback("b", undefined, [5, 0, 0]),
      ],
    });

    /** Shows a query on the page: invalidating it now really loads it. */
    const unsubscribe: (() => void)[] = [];
    function show(queryKey: readonly unknown[], load: () => Promise<unknown>) {
      const queryFn = vi.fn(load);
      const observer = new QueryObserver(client, {
        queryKey,
        queryFn,
        staleTime: Infinity,
        retry: false,
      });
      unsubscribe.push(observer.subscribe(() => {}));
      return queryFn;
    }
    const refresh = (queryKey: readonly unknown[]) =>
      client.invalidateQueries({ queryKey });
    afterEach(() => unsubscribe.splice(0).forEach((stop) => stop()));

    // Loaded a minute ago, so that a load in the test is always a later one.
    beforeEach(() => {
      client.setQueryData(listKey, listOf(5), {
        updatedAt: Date.now() - 60_000,
      });
    });

    /** Sends a vote that is answered only when `answer` is resolved. */
    async function sendVote(talkbackId = "a") {
      const answer = later();
      api.mockImplementationOnce(() => answer.promise);
      const { cast } = mutations();
      const saved = cast({ talkbackId, vote: "support" });
      await flush(); // The request is on its way.
      return { answer, saved };
    }

    it("keeps newer counts that already include my vote, and checks them again", async () => {
      const load = show(listKey, async () => listOf(7));
      const { answer, saved } = await sendVote();
      await refresh(listKey); // Mine and someone else's: 5 -> 7.
      expect(counts("a")).toEqual([7, 0, 0, 7]);
      answer.resolve();
      await saved;
      expect(counts("a")).toEqual([7, 0, 0, 7]);
      expect(myVotes()).toEqual([{ talkback_id: "a", vote: "support" }]);
      await flush();
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("never adds my vote to a newer count that happens to equal the old one", async () => {
      const followUp = later<unknown>();
      const load = show(listKey, () => followUp.promise);
      load.mockResolvedValueOnce(listOf(5)); // Mine was added, another removed.
      const seen: number[] = [];
      unsubscribe.push(
        client.getQueryCache().subscribe(() => seen.push(counts("a")[0]!)),
      );
      const { answer, saved } = await sendVote();
      await refresh(listKey);
      answer.resolve();
      await saved;
      await flush();
      // My vote is selected, and the follow-up refresh is still on its way.
      expect(myVotes()).toEqual([{ talkback_id: "a", vote: "support" }]);
      expect(load).toHaveBeenCalledTimes(2);
      expect(client.getQueryState(listKey)?.fetchStatus).toBe("fetching");
      expect(counts("a")).toEqual([5, 0, 0, 5]);
      followUp.resolve(listOf(5));
      await flush();
      expect(client.getQueryState(listKey)?.fetchStatus).toBe("idle");
      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set([5]));
    });

    it("adds my vote as soon as it's confirmed when no load overlapped it", async () => {
      const load = show(listKey, async () => listOf(0));
      const { answer, saved } = await sendVote();
      expect(counts("a")).toEqual([5, 0, 0, 5]);
      answer.resolve();
      await saved;
      expect(counts("a")).toEqual([6, 0, 0, 6]);
      await flush();
      expect(load).not.toHaveBeenCalled();
    });

    it("ends with the server's counts when the newer ones were without my vote", async () => {
      const load = show(listKey, async () => listOf(7));
      load.mockResolvedValueOnce(listOf(6)); // Only someone else's.
      const { answer, saved } = await sendVote();
      await refresh(listKey);
      answer.resolve();
      await saved;
      await flush();
      expect(counts("a")).toEqual([7, 0, 0, 7]);
    });

    it("counts a removed vote once when the new list is already without it", async () => {
      setMyVotes([{ talkback_id: "a", vote: "support" }]);
      show(listKey, async () => listOf(4));
      const { remove } = mutations();
      api.mockImplementationOnce(() => refresh(listKey));
      await remove("a");
      expect(counts("a")).toEqual([4, 0, 0, 4]);
      expect(myVotes()).toEqual([]);
    });

    it("drops an answer that was on its way when the vote was saved, and asks again", async () => {
      const old = later<unknown>();
      const load = show(listKey, async () => listOf(6));
      load.mockImplementationOnce(() => old.promise);
      const { answer, saved } = await sendVote();
      const refreshed = refresh(listKey);
      answer.resolve();
      await saved;
      expect(counts("a")).toEqual([6, 0, 0, 6]);
      old.resolve(listOf(5)); // From before the vote.
      await Promise.all([refreshed, flush()]);
      expect(counts("a")).toEqual([6, 0, 0, 6]);
      expect(load).toHaveBeenCalledTimes(2);
    });

    it("keeps a failed refresh of mine failed when a vote on its way succeeds", async () => {
      const load = vi.fn((): Promise<MyParticipation> => {
        return Promise.reject(new Error("offline"));
      });
      // render() gives both queries the hooks' own loaders, which use api().
      api.mockImplementation(async (path: string) =>
        path.includes("/mine") ? load() : listOf(6),
      );
      show(listKey, async () => listOf(6));
      show(mineKey, load);
      const { answer, saved } = await sendVote();
      expect(render()).toContain('role="group"');
      await refresh(mineKey);
      expect(render()).not.toContain('role="group"');
      answer.resolve();
      await saved;
      expect(client.getQueryState(mineKey)?.status).toBe("error");
      expect(render()).not.toContain('role="group"');
      await flush();
      expect(load).toHaveBeenCalledTimes(2);
      expect(render()).not.toContain('role="group"');

      // Only a load that worked brings the buttons back.
      load.mockResolvedValueOnce({
        talkback_ids: ["own"],
        votes: [{ talkback_id: "a", vote: "support" }],
      });
      await refresh(mineKey);
      expect(render()).toContain('aria-pressed="true"');
    });

    it("doesn't lose the refresh that shows voting was switched off", async () => {
      const off = later<unknown>();
      const load = show(listKey, async () => listOf(5, false));
      load.mockImplementationOnce(() => off.promise);
      const { answer, saved } = await sendVote("b");
      // Another card is refused, which refreshes the list.
      api.mockRejectedValueOnce(
        new ApiRequestError(503, "posting_disabled", "סגור"),
      );
      const { cast } = mutations();
      await expect(cast({ talkbackId: "a", vote: "oppose" })).rejects.toThrow();
      expect(load).toHaveBeenCalledTimes(1);
      answer.resolve();
      await saved;
      off.resolve(listOf(5, false));
      await flush();
      expect(client.getQueryData(listKey)).toMatchObject({
        posting_enabled: false,
      });
      expect(render()).not.toContain('role="group"');
    });

    it("loads nothing for two votes that overlap only each other", async () => {
      const loads = [
        show(listKey, async () => listOf(0)),
        show(mineKey, async () => ({ talkback_ids: [], votes: [] })),
      ];
      const first = await sendVote("a");
      const second = await sendVote("b");
      second.answer.resolve();
      await second.saved;
      first.answer.resolve();
      await first.saved;
      await flush();
      expect(counts("a")).toEqual([6, 0, 0, 6]);
      expect(counts("b")).toEqual([6, 0, 0, 6]);
      expect(myVotes()).toHaveLength(2);
      for (const load of loads) expect(load).not.toHaveBeenCalled();
    });
  });

  it("never shows a count below zero when the list and mine disagreed before the vote", async () => {
    setList([talkback("a", undefined, [0, 0, 0])]);
    setMyVotes([{ talkback_id: "a", vote: "support" }]);
    const { cast, remove } = mutations();
    api.mockResolvedValue(undefined);
    await cast({ talkbackId: "a", vote: "oppose" });
    expect(counts("a")).toEqual([0, 1, 0, -1]);
    setList([talkback("a", undefined, [0, 0, 0])]);
    await remove("a");
    expect(counts("a")).toEqual([0, 0, 0, 0]);
  });

  it("keeps the vote and the counts after a failure, and loads again only if the page was out of date", async () => {
    setMyVotes([{ talkback_id: "a", vote: "support" }]);
    const { cast, remove } = mutations();
    const keys = [listKey, mineKey, sessionKeys.one(ID)];
    const unchanged = () => {
      expect(counts("a")).toEqual([5, 0, 0, 5]);
      expect(myVotes()).toEqual([{ talkback_id: "a", vote: "support" }]);
    };
    api.mockRejectedValueOnce(new Error("offline"));
    await expect(cast({ talkbackId: "a", vote: "oppose" })).rejects.toThrow();
    unchanged();
    expect(keys.map(isStale)).toEqual([false, false, false]);

    api.mockRejectedValueOnce(
      new ApiRequestError(409, "participation_closed", "סגור"),
    );
    await expect(remove("a")).rejects.toThrow("סגור");
    unchanged();
    expect(keys.map(isStale)).toEqual([true, true, true]);
  });

  it("takes away a suggestion that no longer exists", async () => {
    const { cast } = mutations();
    api.mockRejectedValueOnce(new ApiRequestError(404, "not_found", "Gone."));
    await expect(cast({ talkbackId: "a", vote: "oppose" })).rejects.toThrow();
    expect(list().map((t) => t.id)).toEqual(["b"]);
    expect(isStale(listKey)).toBe(true);
  });

  it("never recreates the cache of someone who signed out", async () => {
    const { cast } = mutations();
    client.removeQueries({ queryKey: mineKey });
    api.mockResolvedValue(undefined);
    await cast({ talkbackId: "a", vote: "support" });
    expect(client.getQueryData(mineKey)).toBeUndefined();
  });

  it("explains a failure in the server's words only when they are for the user", () => {
    const text = (status: number, code: string) =>
      failureText(new ApiRequestError(status, code, "מהשרת"), "ברירת מחדל");
    expect(text(409, "participation_closed")).toBe("מהשרת");
    expect(text(503, "posting_disabled")).toBe("מהשרת");
    expect(text(403, "own_talkback")).toBe("מהשרת");
    expect(text(401, "unauthorized")).toContain("לא ניתן לאמת את ההתחברות");
    expect(text(500, "database_error")).toBe("ברירת מחדל");
    expect(failureText(new TypeError("fetch"), "ברירת מחדל")).toBe(
      "ברירת מחדל",
    );
  });
});

describe("posting and deleting", () => {
  function mutations() {
    let create!: ReturnType<typeof useCreateTalkback>["mutateAsync"];
    let remove!: ReturnType<typeof useDeleteTalkback>["mutateAsync"];
    function Probe() {
      create = useCreateTalkback().mutateAsync;
      remove = useDeleteTalkback(ID).mutateAsync;
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
    return { create, remove };
  }
  const ids = () =>
    client
      .getQueryData<{ talkbacks: Talkback[] }>(talkbackKeys.forSession(ID))
      ?.talkbacks.map((t) => t.id);

  it("puts a new suggestion in its ranked place and marks it mine, then removes a deleted one", async () => {
    setList([
      talkback("a", undefined, [1, 0, 0]),
      talkback("b", undefined, [0, 0, 3]),
      talkback("c", undefined, [1, 2, 0]),
    ]);
    setMine();
    const activityKey = activityKeys.user("alice");
    client.setQueryData(activityKey, {});
    const { create, remove } = mutations();
    api.mockResolvedValueOnce({
      ...talkback("new", undefined, [0, 0, 0]),
      created_at: "2026-12-02T10:00:00Z",
    });
    await create({ session_id: ID, body: "הצעה לדיון בוועדה" });
    // After the older one with the same score, before the opposed one.
    expect(ids()).toEqual(["a", "b", "new", "c"]);
    expect(client.getQueryData(mineKey)).toMatchObject({
      talkback_ids: ["new"],
    });
    for (const key of [talkbackKeys.forSession(ID), mineKey, activityKey])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);

    client.setQueryData(activityKey, {});
    api.mockResolvedValueOnce(undefined);
    await remove("new");
    expect(client.getQueryState(activityKey)?.isInvalidated).toBe(true);
    expect(ids()).toEqual(["a", "b", "c"]);
    expect(client.getQueryData(mineKey)).toMatchObject({ talkback_ids: [] });
  });

  it("changes nothing after a failure, and never recreates a cleared cache", async () => {
    setList([talkback("a")]);
    const { create } = mutations();
    const input = { session_id: ID, body: "הצעה לדיון בוועדה" };
    api.mockRejectedValueOnce(new Error("offline"));
    await expect(create(input)).rejects.toThrow("offline");
    expect(ids()).toEqual(["a"]);
    api.mockResolvedValueOnce(talkback("new"));
    await create(input);
    expect(client.getQueryData(mineKey)).toBeUndefined();
  });
});

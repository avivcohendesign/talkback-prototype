import { SITUATIONS } from "@shared/situations";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SituationPicker } from "./SituationPicker";
import {
  canStore,
  choicesIn,
  claimChoices,
  forgetChoices,
  readRaw,
  saveChoice,
} from "./situationStore";

const KEY = "talkback:situations";
let saved: Map<string, string>;
const record = () => JSON.parse(saved.get(KEY) ?? "null") as unknown;
const seen = (userId: string | null) => choicesIn(readRaw(), userId);

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
});

describe("the choices on the device", () => {
  it("6: a guest can choose, take a choice back and delete everything", () => {
    saveChoice(null, "student", true);
    saveChoice(null, "patient", true);
    expect(record()).toEqual({ v: 1, user: null, ids: ["student", "patient"] });
    saveChoice(null, "student", false);
    expect(seen(null)).toEqual(["patient"]);
    forgetChoices();
    expect(saved.size).toBe(0);
  });

  it("gives a guest's choices to the account that signs in", () => {
    saveChoice(null, "student", true);
    claimChoices("alice");
    expect(record()).toEqual({ v: 1, user: "alice", ids: ["student"] });
    claimChoices("alice");
    expect(seen("alice")).toEqual(["student"]);
  });

  it("7: never shows one account's choices to another", () => {
    saveChoice("alice", "patient", true);
    expect(seen("bob")).toEqual([]);
    // Bob's first choice, even before the record was claimed.
    saveChoice("bob", "student", true);
    expect(record()).toEqual({ v: 1, user: "bob", ids: ["student"] });
    claimChoices("alice");
    expect(saved.size).toBe(0);
  });

  it("7: keeps the choices of an expired session away from the next account", () => {
    saveChoice("alice", "patient", true);
    // Alice's session expired, and somebody goes on without signing in.
    saveChoice(null, "student", true);
    expect(record()).toMatchObject({ user: "alice" });
    claimChoices("bob");
    expect(saved.size).toBe(0);
  });

  it("counts anything else as nothing chosen", () => {
    for (const text of [
      "{",
      "null",
      '"student"',
      '{"v":2,"user":null,"ids":["student"]}',
      '{"v":1,"ids":["student"]}',
      '{"v":1,"user":null,"ids":"student"}',
      '{"v":1,"user":null,"ids":[1]}',
    ]) {
      saved.set(KEY, text);
      expect(seen(null)).toEqual([]);
    }
  });

  it("8: goes on without choices when storage is blocked", () => {
    expect(canStore()).toBe(true);
    expect(saved.size).toBe(0);
    const blocked = () => {
      throw new Error("Blocked.");
    };
    vi.stubGlobal("localStorage", {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });
    expect(canStore()).toBe(false);
    saveChoice(null, "student", true);
    forgetChoices();
    expect(seen(null)).toEqual([]);
  });
});

describe("SituationPicker", () => {
  const html = renderToStaticMarkup(
    <SituationPicker chosen={["student"]} onChange={vi.fn()} />,
  );
  const [regular, box] = html.split("מצבים אישיים יותר");

  it("offers every situation once, the sensitive ones only in the box", () => {
    const labels = (text: string) =>
      [...text.matchAll(/<label.*?<\/label>/g)].map(([label]) =>
        label.replace(/<[^>]+>/g, "").replaceAll("&quot;", '"'),
      );
    const expected = (isSensitive: boolean) =>
      SITUATIONS.filter((one) => one.sensitive === isSensitive)
        .map((one) => one.label_he)
        .sort();
    expect(labels(regular!).sort()).toEqual(expected(false));
    expect(labels(box!).sort()).toEqual(expected(true));
  });

  it("keeps the box closed, and says nothing about what is chosen in it", () => {
    expect(box).toMatch(/aria-expanded="false"/);
    expect(box).toMatch(/<div id="[^"]+" hidden=""/);
  });
});

it("asks a situation under a family, or in the closed box", () => {
  for (const { family, sensitive } of SITUATIONS)
    expect(family === null).toBe(sensitive);
});

it("lists the regular situations before the sensitive ones", () => {
  const first = SITUATIONS.findIndex((one) => one.sensitive);
  expect(SITUATIONS.slice(first).every((one) => one.sensitive)).toBe(true);
});

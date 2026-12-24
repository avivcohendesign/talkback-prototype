import { afterEach, expect, it, vi } from "vitest";
import {
  currentReturnPath,
  clearReturnPath,
  readReturnPath,
  safeReturnPath,
  saveReturnPath,
} from "./returnPath";

afterEach(() => vi.unstubAllGlobals());

it.each([
  "/mine",
  "/?view=mine",
  "/sessions/2247765",
  "/sessions/-101",
  "/sessions/5/report",
  "/committees",
  "/committees/-42",
  "/mine#notifications",
  "/mine#notification-settings",
  "/sessions/7#talkbacks-heading",
])("returns to %s", (path) => expect(safeReturnPath(path)).toBe(path));

it.each([
  undefined,
  null,
  42,
  {},
  "",
  "/",
  "/committees/0",
  "/committees/5/../signin",
  "/committees/%2F%2Fevil",
  "/committees/42?next=https://evil.example",
  "/mine/",
  "/mine?x=1",
  "/?view=all",
  "/?view=mine&next=//evil.example",
  "//?view=mine",
  "/sessions/0",
  "/sessions/abc",
  "/sessions/1.5",
  "/sessions/99999999999",
  "/sessions/5/report#//evil",
  "/sessions/5/report/extra",
  "/mine#activity?next=//evil",
  "/sessions/0/report",
  "/sessions/5/report%0a",
  "/sessions/5?next=//evil.example",
  "/sessions/5#x",
  "/sessions/5\n",
  "//evil.example/sessions/5",
  "https://evil.example/sessions/5",
  "https://evil.example",
  "javascript:alert(1)",
])("sends %j to the home page", (path) =>
  expect(safeReturnPath(path)).toBe("/"),
);

it("keeps the path over a redirect, checks it again and clears it", () => {
  const items = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  });
  expect(readReturnPath()).toBe("/");
  saveReturnPath("/sessions/5");
  expect(readReturnPath()).toBe("/sessions/5");
  clearReturnPath();
  expect(readReturnPath()).toBe("/");
  saveReturnPath("https://evil.example");
  expect(readReturnPath()).toBe("/");
});

it("goes home when storage is blocked", () => {
  const blocked = () => {
    throw new Error("SecurityError");
  };
  vi.stubGlobal("sessionStorage", {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
  });
  expect(() => saveReturnPath("/mine")).not.toThrow();
  expect(() => clearReturnPath()).not.toThrow();
  expect(readReturnPath()).toBe("/");
});

it("keeps recognized location state and discards unrelated parameters", () => {
  const from = (pathname: string, search = "", hash = "") =>
    currentReturnPath({ pathname, search, hash });
  expect(from("/mine", "?x=1", "#activity")).toBe("/mine#activity");
  expect(from("/", "?view=mine&next=//evil")).toBe("/?view=mine");
  expect(from("/sessions/8/report", "?next=//evil", "#bad")).toBe(
    "/sessions/8/report",
  );
  expect(from("//evil.example")).toBe("/");
});

import { parseKnessetId } from "@shared/knesset";

// Password sign-in carries the destination in router state. OAuth uses
// sessionStorage. Only known internal destinations can be restored.
const KEY = "return-path";

export const MINE_FEED_PATH = "/?view=mine";

const mineSections = new Set([
  "/mine#preferences",
  "/mine#activity",
  "/mine#notification-settings",
  "/mine#notifications",
  "/mine#open-sessions",
  "/mine#report-history",
]);

/** Validate the entire string, including the few suffixes that the app uses. */
export function safeReturnPath(path: unknown): string {
  if (typeof path !== "string") return "/";
  if (
    path === "/mine" ||
    mineSections.has(path) ||
    path === MINE_FEED_PATH ||
    path === "/committees"
  )
    return path;
  const match =
    /^\/(?:committees\/(-?\d+)|sessions\/(-?\d+)(?:\/report|#talkbacks-heading)?)$/.exec(
      path,
    );
  return match && parseKnessetId(match[1] ?? match[2]) !== undefined
    ? path
    : "/";
}

/** Ignore unrelated URL parameters without losing a valid originating page. */
export function currentReturnPath({
  pathname,
  search,
  hash,
}: Pick<Location, "pathname" | "search" | "hash">) {
  if (pathname === "/")
    return new URLSearchParams(search).get("view") === "mine"
      ? MINE_FEED_PATH
      : "/";
  const withAnchor = safeReturnPath(pathname + hash);
  return withAnchor === "/" ? safeReturnPath(pathname) : withAnchor;
}

// Storage can be blocked by browser settings. Signing in matters more than
// the way back, so these fail quietly and the user lands on the home page.

export function saveReturnPath(path: string) {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    // See above.
  }
}

export function readReturnPath(): string {
  try {
    return safeReturnPath(sessionStorage.getItem(KEY));
  } catch {
    return "/";
  }
}

export function clearReturnPath() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // See above.
  }
}

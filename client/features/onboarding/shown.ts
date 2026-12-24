/*
 * Whether this browser tab already showed onboarding to this person
 * (specs/15-onboarding.md, "When it opens"). It's in sessionStorage, so a
 * reload remembers it and a new tab starts over.
 *
 * Storage can be blocked by browser settings. A page that can't remember would
 * send the person into the flow again after every Back, so both functions
 * answer in the way that redirects nobody.
 */

const key = (userId: string) => `talkback:onboarding-shown:${userId}`;

/** True also when storage can't be read. */
export function wasShown(userId: string): boolean {
  try {
    return sessionStorage.getItem(key(userId)) !== null;
  } catch {
    return true;
  }
}

/** False when it couldn't be remembered. */
export function markShown(userId: string): boolean {
  try {
    sessionStorage.setItem(key(userId), "1");
    return true;
  } catch {
    return false;
  }
}

/*
 * The life situations that a person chose (specs/16-personalization.md,
 * "Privacy"). They are kept only here, in this browser: never in a request, an
 * address, a log, an error report or a notification.
 */

const KEY = "talkback:situations";

type SituationRecord = {
  v: 1;
  /** The account that the choices belong to. Null for a guest's. */
  user: string | null;
  ids: string[];
};

/** Null when nothing is saved, and for anything that isn't our record. */
function parse(raw: string | null): SituationRecord | null {
  try {
    const record = JSON.parse(raw ?? "null") as SituationRecord | null;
    return record?.v === 1 &&
      (record.user === null || typeof record.user === "string") &&
      Array.isArray(record.ids) &&
      record.ids.every((id) => typeof id === "string")
      ? record
      : null;
  } catch {
    return null;
  }
}

/** The saved text. It is compared to notice a change. */
export function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

function write(record: SituationRecord | null) {
  try {
    if (record) localStorage.setItem(KEY, JSON.stringify(record));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked or full. The choices stay as they were.
  }
  for (const listener of listeners) listener();
}

/** Calls back after every change, also one that another tab made. */
export function subscribe(listener: () => void) {
  // `key` is null when the site's whole storage was cleared.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Browser settings can block it, and then a choice would be lost at once. */
export function canStore(): boolean {
  try {
    const probe = `${KEY}:probe`;
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/**
 * The saved choices that this person may see. `userId` is null while nobody is
 * signed in, and then the record is used as it is.
 */
export function choicesIn(raw: string | null, userId: string | null): string[] {
  const record = parse(raw);
  const isTheirs =
    record &&
    (userId === null || record.user === null || record.user === userId);
  return isTheirs ? record.ids : [];
}

/**
 * Call when an account signs in, before anything is drawn for it. It takes over
 * the choices of a guest, and deletes those of another account.
 */
export function claimChoices(userId: string) {
  const record = parse(readRaw());
  if (!record || record.user === userId) return;
  write(record.user === null ? { ...record, user: userId } : null);
}

/** For "למחוק את כל הבחירות", and for signing out. */
export const forgetChoices = () => write(null);

export function saveChoice(
  userId: string | null,
  id: string,
  isChosen: boolean,
) {
  const raw = readRaw();
  const others = choicesIn(raw, userId).filter((other) => other !== id);
  write({
    v: 1,
    // While nobody is signed in, the choices of an account whose session
    // expired stay its own, so that the next account can't take them over.
    user: userId ?? parse(raw)?.user ?? null,
    ids: isChosen ? [...others, id] : others,
  });
}

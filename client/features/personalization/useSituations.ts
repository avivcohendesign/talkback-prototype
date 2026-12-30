import { useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "../../lib/auth";
import {
  canStore,
  choicesIn,
  readRaw,
  saveChoice,
  subscribe,
} from "./situationStore";

/** The block in the settings. /mine#about-me opens with it in view. */
export const ABOUT_ME_ID = "about-me";

/** What the person on this device chose under "מה מתאר אותי". */
export function useSituations() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const raw = useSyncExternalStore(subscribe, readRaw, readRaw);
  const [stores] = useState(canStore);
  const chosen = useMemo(
    // Until we know who is signed in, it may be another account's.
    () => (loading ? [] : choicesIn(raw, userId)),
    [raw, loading, userId],
  );
  return {
    /** IDs of shared/situations.ts. An old record may hold unknown ones. */
    chosen,
    /** False: offer no way to choose. */
    canChoose: stores && !loading,
    choose: (id: string, isChosen: boolean) => saveChoice(userId, id, isChosen),
  };
}

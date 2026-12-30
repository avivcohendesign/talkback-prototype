import { useState } from "react";
import { forgetChoices } from "../features/personalization/situationStore";
import { releaseDevice } from "../features/notifications/push";
import { useAuth } from "./auth";

/** Signing out from a button: what to call, and what to show meanwhile. */
export function useSignOut() {
  const { user, signOut } = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    setPending(true);
    setFailed(false);
    try {
      // First, because afterwards the server no longer knows who asks.
      if (user) await releaseDevice(user.id);
      await signOut();
      // Only here: when a session expires, the person didn't ask to leave.
      forgetChoices();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return { run, pending, failed };
}

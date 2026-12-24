// Prototype only: stands in for client/lib/supabase.ts in the prototype
// build. Every sign-in and sign-up button signs in a demo user at once, with
// no account, email or password. The signed-in state is kept in this
// browser; "sign out" also resets onboarding, so the flow can run again.
// The real file is untouched; prototype/vite.config.ts swaps this one in.
import type { Session } from "@supabase/supabase-js";

type Listener = (event: string, session: Session | null) => void;

const demoSession = {
  access_token: "prototype",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: 4_102_444_800,
  refresh_token: "prototype",
  user: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "demo@talkback.example",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-01T00:00:00Z",
  },
} as unknown as Session;

const KEY = "talkback-prototype-signed-in";
function remembered() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
function remember(on: boolean) {
  if (as) return;
  try {
    if (on) localStorage.setItem(KEY, "1");
    else {
      localStorage.removeItem(KEY);
      localStorage.removeItem("talkback-prototype-me");
    }
  } catch {
    /* private browsing: forget on reload */
  }
}

// A screen of the screen tree says who is looking: ?as=guest|user|new.
const as = new URLSearchParams(location.search).get("as");
let current: Session | null = as
  ? as === "guest"
    ? null
    : demoSession
  : remembered()
    ? demoSession
    : null;
const listeners = new Set<Listener>();

function emit(event: string) {
  for (const listener of listeners) listener(event, current);
}

function signIn() {
  current = demoSession;
  remember(true);
  emit("SIGNED_IN");
  return Promise.resolve({
    data: { session: current, user: current.user },
    error: null,
  });
}

export const supabase = {
  auth: {
    onAuthStateChange(listener: Listener) {
      listeners.add(listener);
      queueMicrotask(() => listener("INITIAL_SESSION", current));
      return {
        data: {
          subscription: { unsubscribe: () => listeners.delete(listener) },
        },
      };
    },
    getSession: () =>
      Promise.resolve({ data: { session: current }, error: null }),
    signInWithPassword: signIn,
    signUp: signIn,
    signInWithOAuth: signIn,
    signOut() {
      current = null;
      remember(false);
      emit("SIGNED_OUT");
      return Promise.resolve({ error: null });
    },
  },
};

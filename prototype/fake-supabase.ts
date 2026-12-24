// Prototype only: stands in for client/lib/supabase.ts in the prototype
// build, so the personal area opens without signing in. A demo user is
// always signed in. "Sign out" signs out until the page is reloaded.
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

let current: Session | null = demoSession;
const listeners = new Set<Listener>();

function emit(event: string) {
  for (const listener of listeners) listener(event, current);
}

function signIn() {
  current = demoSession;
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
      emit("SIGNED_OUT");
      return Promise.resolve({ error: null });
    },
  },
};

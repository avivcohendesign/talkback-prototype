/**
 * These are Worker "bindings" - values that Cloudflare hands to the server at
 * runtime. They do NOT come from a .env file.
 *
 *   - Locally, from the un-prefixed lines in  .env
 *   - In production, from the Cloudflare dashboard: your Worker -> Settings
 *     -> Variables & Secrets (added as type "Secret")
 *
 * To add a secret of your own, like an API key: add it to .env WITHOUT a
 * VITE_ prefix, add it to this type, and add it as a Secret in Cloudflare.
 * Then read it in a route with `c.env.MY_API_KEY`.
 */
export type Bindings = {
  /** Your Supabase project URL, e.g. https://abcdefgh.supabase.co */
  SUPABASE_URL: string;
  /** The SECRET key (sb_secret_...). It bypasses all database rules.
   *  Never send this to the browser. Never put it in a VITE_ variable. */
  SUPABASE_SECRET_KEY: string;

  /*
   * The values below are optional at the type level ON PURPOSE: each one may
   * be missing in a given environment, and the code that reads it decides
   * what "missing" means. The secrets fail CLOSED (503), never open.
   */

  /** Only the write sync, held by the GitHub Action. */
  SYNC_SECRET?: string;
  DIAGNOSTICS_SECRET?: string;
  EXPLANATION_SECRET?: string;
  /** Bearer secret for /api/internal/reports/* (D-19). Separate from
   *  SYNC_SECRET so a leaked sync secret can't send email. Secret. */
  REPORT_SECRET?: string;
  /** The staff inbox that receives Top 5 reports (D-19). */
  REPORT_RECIPIENT?: string;
  /** Sends the report as soon as it's locked. Only "true" means on. */
  REPORT_AUTO_SEND?: string;
  /** Fewest people for a report. Default 5, see shared/participation.ts. */
  REPORT_MIN_PARTICIPANTS?: string;
  /** The built browser app, for pages the Worker adds link previews to. */
  ASSETS?: Fetcher;
  /** Explicit opt-in to the negative-id demo data (D-21). */
  SHOW_DEMO_DATA?: string;
  /** Which AiProvider to use. Default "mock". See server/lib/ai/. */
  AI_PROVIDER?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  /** Which prompt writes: "personal" (also when unset), or "previous", the one
   *  from before specs/16-personalization.md. */
  EXPLANATION_PROMPT?: string;
  KNESSET_SYNC_WRITE?: string;
  EXPLANATION_WRITE?: string;
  /** Opens posting suggestions AND voting. Only "true" means on. */
  TALKBACK_WRITE?: string;
  /** Optional allowlist of agenda hashes, comma-separated. Unset or blank
   *  allows every public agenda. A malformed entry fails closed (503). */
  EXPLANATION_APPROVED_HASHES?: string;
  /** Generation attempts allowed per 24 hours, 1 to 100. Required. */
  EXPLANATION_DAILY_LIMIT?: string;
  SYNC_STALE_SLOTS?: string;
  /** This site's own address, where there is no request to take it from. */
  APP_URL?: string;
  /** Identifies us to the push services. Push is off without both. */
  VAPID_PUBLIC_KEY?: string;
  /** Secret. Whoever has it can send to every device. Never log it. */
  VAPID_PRIVATE_KEY?: string;
  /** "true" sends nothing, and closes the waiting pushes as skipped. */
  PUSH_DRY_RUN?: string;
  /** Which EmailProvider to use. Default "mock". See server/lib/email/. */
  EMAIL_PROVIDER?: string;
};

/** Things our own middleware adds to the request, for handlers to read. */
export type Variables = {
  user: { id: string; email: string };
};

export type AppEnv = { Bindings: Bindings; Variables: Variables };

/**
 * Every setting the browser app reads, in one place.
 *
 * Nothing else in client/ should touch `import.meta.env` directly. Keeping it
 * here means you can see the app's whole configuration on one screen, and it
 * gives you somewhere to put the "is this even set up yet?" checks below.
 *
 * Remember: everything in this file ends up inside the JavaScript sent to the
 * browser. It is all public.
 *
 * The secrets live in the same .env file, on the lines WITHOUT a VITE_
 * prefix. That prefix is the only thing keeping them apart, so never add one
 * to a secret. The server reads them - see server/env.ts.
 */

/** Text direction for the whole app. Change this and LANG together. */
export const DIRECTION: "rtl" | "ltr" = "rtl";

/** Language code for the whole app. Must match the `lang` in client/index.html. */
export const LANG = "he";

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

/**
 * False until someone fills in .env. The app uses this to show a helpful
 * "not set up yet" screen instead of crashing with a blank page.
 */
export const SUPABASE_ENABLED = Boolean(
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY,
);

/**
 * Opts into the /components gallery and /demos routes. Production hides them.
 */
export const SHOW_DEMOS =
  import.meta.env.DEV && import.meta.env.VITE_SHOW_DEMOS === "true";

/**
 * Opts into a preview of onboarding's reserved phone-verification step
 * (specs/15-onboarding.md). The step verifies nothing yet, so a production
 * build never shows it, whatever the environment says.
 */
export const SHOW_VERIFY_PREVIEW =
  import.meta.env.DEV &&
  import.meta.env.VITE_ONBOARDING_VERIFY_PREVIEW === "true";

/** Shown in the header bar and anywhere else the app names itself. */
export const APP_NAME = "טוקבק";

/** The links and credits in the header and footer. Change them to your own. */
export const COURSE_GITHUB = "https://github.com/product-jam-2027";
export const COURSE_CREDITS = "Product Jam 2027";

# טוקבק · אב-טיפוס עיצובי

> עותק עיצובי של האפליקציה, עם נתוני דוגמה, לחיצה בין כל המסכים.
> **אתר:** https://avivcohendesign.github.io/talkback-prototype/ · **עץ מסכים:** https://avivcohendesign.github.io/talkback-prototype/?tree (וגם בפיגמה, בעמוד "אפליקציה חיה")
>
> - כל שינוי שנשמר ב-`main` עולה לאתר לבד תוך דקה בערך.
> - שינויי העיצוב הם בקבצי ה-CSS המקוריים (`client/**/*.module.css`, `client/styles/tokens.css`) - אפשר להעביר אותם כמו שהם לריפו של המוצר.
> - מה שקיים רק באב-טיפוס נמצא בתיקייה `prototype/` ובקובץ `.github/workflows/prototype.yml`. קוד האפליקציה עצמו לא שונה.
> - התחברות והרשמה עובדות בלי מייל וסיסמה (כל כפתור מחבר משתמשת דמו), ואחריהן האונבורדינג. "התנתקות" מאפסת הכול כדי לעבור את הזרימה שוב. כתיבת נקודה ותמיכה לא נשמרות (אין שרת).

**For developers:** design-only copy of product-jam-2027/open-knesset. To take the design, diff `client/**/*.css` against the product repo. `prototype/` (sample data, `/api` stand-in, a demo user (any sign-in button, no credentials) replacing `client/lib/supabase.ts` in this build only, a separate Vite config) and `.github/workflows/prototype.yml` exist only here; no app logic was changed. Run locally with `npm ci && npm run prototype:dev`.

---

# Talkback (טוקבק)

Talkback is a civic-tech app for following Knesset committee meetings. The
deployed foundation includes the public feed from real Knesset data, Google and
email sign-in, and an atomic sync pipeline. Product work for preferences,
participation and reports continues on top of this baseline.

[Live site](https://open-knesset.open-knesset.workers.dev) ·
[Current foundation status](docs/PROJECT_CONTEXT.md)

## Local setup

1. Install Git and Node.js 24, as pinned in `.node-version`.
2. Clone the repository, install the locked dependencies, and copy the
   environment template.

   ```bash
   git clone https://github.com/product-jam-2027/open-knesset.git
   cd open-knesset
   npm ci
   cp .env.example .env
   ```

   In PowerShell, use `Copy-Item .env.example .env` for the last command.
   Preserve your existing `.env` if you already have one.

3. Obtain approved credentials from the team for the intended Supabase
   environment. Fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and
   `SUPABASE_SECRET_KEY`. The template derives `SUPABASE_URL` from the browser
   URL. The server secret stays in the ignored local file and never gets a
   `VITE_` prefix. Leave staff secrets empty and write flags false for ordinary
   development.
4. Run `npm run dev` and open [the local app](http://localhost:3000).
   `/api/health` checks the database connection, and `/api/freshness` reports
   the age of the last successful publication. Without Supabase credentials, you
   can work on the app shell and run the unit tests.

See [Supabase access](docs/02-supabase-setup.md) and
[Auth setup](docs/03-google-sign-in.md). To open the component gallery or demos
locally, set `VITE_SHOW_DEMOS=true` and restart the dev server. Demo data is a
separate opt-in for an isolated database.

## Daily checks

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

`npm run preview` builds and serves the production bundle locally.
`npm run deploy` publishes a Worker and belongs to the coordinated Cloudflare
release flow.

## Shared environment and team workflow

- Local UI work, unit tests, builds and read-only checks are routine. A local
  server pointed at the shared Supabase project still uses the shared data.
- Use an isolated database for write tests, seed data, test fixtures and
  destructive operations. Migrations, manual sync, account creation and Auth
  configuration in the shared project affect the team or deployed site.
  Coordinate those actions with the team before running them.
- Start each task on a personal branch from updated `main`. Open a PR, review
  changes together and wait for the required CI checks to pass. The team
  enforces this manually. Keep direct pushes off `main` and coordinate merges
  because they trigger the live deployment. Manual deploys require coordination.
- Keep secrets and environment files out of Git and PRs. Production Gemini
  generation remains disabled. The single approved provider test was private.

## Project map

- `client/` holds the browser UI and features.
- `server/` holds the Hono API on Cloudflare Workers, auth and sync.
- `shared/` holds schemas and types used by both layers.
- `supabase/` holds the migrations, fixtures and integration checks.

Read the [product scope](docs/PRODUCT.md), [architecture](docs/ARCHITECTURE.md),
[development guidance](CLAUDE.md) and
[release notes](docs/PRE_RELEASE_REMEDIATION.md) before changing shared
interfaces or release settings.

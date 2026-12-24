# 4. Deploying Talkback

The live app is the `open-knesset` Worker. Cloudflare Workers Builds tracks
`main` and runs `npm run deploy` after a merge. That command builds with Vite
and deploys using the generated `dist/server/wrangler.json`.

## Release process

1. Open a PR from a personal branch. Run the README checks locally and review
   the PR and its GitHub CI result. The team enforces this gate manually.
2. Coordinate the merge with the team because it deploys the live site. Keep
   direct pushes off `main`. Manual deploys require explicit coordination.
3. After the coordinated deployment, confirm the Worker version serving
   production and smoke-test `/api/health`, `/api/freshness`, the public feed
   and Auth. Use the [release notes](PRE_RELEASE_REMEDIATION.md) for migration
   and rollback guidance.

## Configuration boundaries

- Workers Builds gets `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and
  `VITE_SHOW_DEMOS=false`. Supply private values as Worker secrets.
- The runtime uses `SUPABASE_SECRET_KEY` and `SYNC_SECRET`. GitHub Actions uses
  the matching `SYNC_SECRET` and the approved `KNESSET_SYNC_URL`. GitHub Actions
  schedules the sync. Cloudflare Cron Triggers (`triggers` in `wrangler.jsonc`)
  run the other jobs, see `server/scheduled.ts`.
- Workers Builds on `main` writes `KNESSET_SYNC_WRITE=true` to the deploy
  artifact. Local and Preview builds default to false. Keep
  `SHOW_DEMO_DATA=false` in production.
- `EXPLANATION_WRITE=true` is set in `wrangler.jsonc`. The sync workflow then
  generates missing explanations, using an `EXPLANATION_SECRET` that matches in
  GitHub Actions and the Worker. The Worker also needs `AI_PROVIDER=gemini`,
  `GEMINI_API_KEY` and `EXPLANATION_DAILY_LIMIT`. `EXPLANATION_APPROVED_HASHES`
  is an optional allowlist; leave it unset to explain every public agenda.
- `REPORT_SECRET` and `REPORT_RECIPIENT` are Worker secrets for the committee
  reports. A Cron Trigger locks the reports that are due. With the same
  `REPORT_SECRET` in GitHub Actions, every sync does that too, as a backup.
- `APP_URL` in `wrangler.jsonc` is this site's address. Change it together with
  the domain: scheduled emails link to it, and push services see it.
- `REPORT_AUTO_SEND` (`"false"` in `wrangler.jsonc`) emails every report to
  `REPORT_RECIPIENT` as soon as it's locked. Keep it off until the first sweep
  has finished: that one also locks sessions of the past week.
- `REPORT_MIN_PARTICIPANTS` is optional: the fewest people for a report, 5 by
  default. It's temporarily `"2"` in `wrangler.jsonc` for team testing. Remove
  that line before the public launch.
- `TALKBACK_WRITE` opens posting suggestions and voting on them, together. While
  it is off, the public list, deleting your own suggestion and removing your own
  vote still work. Turning it on is a separate, approved change, after the open
  questions in [spec 10](../specs/10-session-suggestions.md#open-questions) and
  [spec 11](../specs/11-session-voting.md#open-questions) are settled.
- Keep Google OAuth and email settings aligned with the exact production
  callback and [Auth setup](03-google-sign-in.md). Coordinate changes to shared
  Auth separately.
- Wrangler configuration governs plain variables on deployment. Keep Gemini
  secrets in Worker Secrets and verify any dashboard-only variables after a
  coordinated deployment. To stop generation, set `EXPLANATION_WRITE=false`.

## Turning on push

Notifications and reminders in the app work without this. Push stays off and
hidden until the keys are set.

1. After a deploy, open the Worker in the Cloudflare dashboard. Under **Settings
   → Trigger Events** there should be three Cron Triggers, and their logs should
   say `cron finished`.
2. Run `node scripts/generate-vapid-keys.mjs` once, on your own computer. Don't
   paste the output into a chat, an issue or a commit.
3. Under **Settings → Variables and Secrets**, add both as type **Secret**:
   `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. The app now offers push. Nothing
   is sent yet, so do the next step soon.
4. Change `PUSH_DRY_RUN` to `"false"` in `wrangler.jsonc`, in a PR. A change in
   the dashboard is undone by the next deploy.
5. Turn push on for your own phone in `/mine`, and check that the next
   notification arrives.

To stop sending, set `PUSH_DRY_RUN` back to `"true"`. Keep the same keys: with
new ones everyone has to turn push on again. For local work, put your own pair
in `.env`.

See [current deployment status](PROJECT_CONTEXT.md) and the
[architecture](ARCHITECTURE.md#8-working-on-the-deployed-site).

# Talkback

Talkback is a civic-tech app for following Knesset committee meetings. The
deployed foundation serves real Knesset data and supports Google and email auth.
Public explanations, suggestions, voting and committee reports are product
tracks with separate release decisions.

- What and why, features, MVP scope: `docs/PRODUCT.md`
- Sync, access model, external services, database workflow:
  `docs/ARCHITECTURE.md`
- Feature specs: `specs/`
- Adding a resource (the five places): `docs/05-adding-a-feature.md`

Read the relevant sections before feature work. Never invent requirements: if
the docs don't answer a question, ask.

## Sources of truth

When sources disagree, the higher one wins:

1. Merged code: `supabase/migrations/`, `shared/schemas/`, `server/routes/`
2. The feature spec being implemented (`specs/`)
3. `docs/PRODUCT.md` and `docs/ARCHITECTURE.md`

Figma is the visual reference. It cannot change functional requirements. Follow
the [project principles](docs/ARCHITECTURE.md#project-principles) when adapting
a frame to the working application.

When a decision changes, update the doc it lives in, in the same PR.

## Folders

- `client/`: the React app, which runs in the browser.
  - `components/`: shared UI components. To use the local gallery, set
    `VITE_SHOW_DEMOS=true` and open `/components` in development.
  - `features/<name>/`: the hooks and forms for one kind of data
  - `pages/<section>/`: the screens, one folder per URL section, routed in
    `App.tsx`. Pages use `export default`.
  - `pages/Layout.tsx`: the header and footer around every page
  - `lib/`, `styles/` (`styles/tokens.css` holds every colour and size)
- `server/`: the Hono API on Cloudflare Workers. `routes/` are registered in
  `server/index.ts`; `middleware/`, `lib/`.
- `shared/`: Zod schemas and types imported by both the client and the server.
- `supabase/`: database migrations and seed data.
- `server/lib/knesset/`: the Worker sync, triggered by GitHub Actions. Its lease
  and publication live in PostgreSQL RPCs under `supabase/migrations/`.
- `docs/`: onboarding, architecture, product scope and release notes.

Local examples live in `features/budget`, `pages/demos` and `pages/design`.

The server runs on Cloudflare Workers, not Node: no file system, no native
modules, about 10ms of CPU per request, and nothing kept in memory between
requests.

## Commands

```bash
npm run dev         # http://localhost:3000, client and server together
npm run typecheck   # tsc -b
npm run lint        # eslint
npm run format      # prettier --write
npm test            # vitest
npm run preview     # build, then serve the built app
```

## Hard rules

- The Supabase project serves all three developers and the deployed site. Use an
  isolated database for write tests and fixtures. Shared migrations require the
  `db-migration` workflow and explicit approval. Never reset the shared
  database. Coordinate shared Auth settings and manual sync separately.
- A merge to `main` deploys automatically. Use PRs and review CI manually.
  Direct pushes to `main` are prohibited. Merge and manual deploy require
  explicit coordination and approval.
- Never read or print `.env` or `.dev.vars`. Server secrets never get a `VITE_`
  prefix and never appear in `client/`.
- Ask before adding a dependency.
- No AI attribution anywhere: no `Co-Authored-By` trailers, and no "Generated
  with Claude Code" or similar lines in commits, PRs, issues or comments.

## Conventions

- English for code, comments, docs and commit messages. Hebrew only in
  user-facing strings (UI text, error messages shown to users) and Knesset data.
- The UI is Hebrew, RTL and mobile-first. Use existing components and tokens.
  Use CSS logical properties (`margin-inline-start`, not `margin-left`). Every
  screen handles loading, error, empty and data states.
- Preserve working behavior and document provisional design choices in the
  relevant feature spec.
- Neutrality: explanations and UI copy never take a side or tell users what to
  think. Every explanation links to its Knesset source.
- Errors use `fail()` and `validate()` from `server/lib/errors.ts`. Select
  explicit columns. Use query-key factories (see `client/features/sessions/`).
  Never re-export Zod schemas from `shared/index.ts`.
- Public read routes and separately secret-protected machine or staff routes go
  above `requireAuth` in `server/index.ts`. User writes and personal data go
  below it.

## Workflow

- One task, one personal branch from updated `main`, one PR. Name the branch
  `short-kebab-name`, prefixed with the issue number if there is a GitHub issue.
- New features and changes to shared tables or APIs start with `/write-spec`.
  Bug fixes and small changes don't need a spec.
- If you change a table, schema or API another track uses, tell the team early.
- Before opening a PR, run typecheck, lint, format check, tests and build as
  listed in the README. Use `npm run preview` for UI changes.
- Use Plan mode for changes across several files. Use the Explore agent for
  broad searches and for exploring the Knesset API (large responses).

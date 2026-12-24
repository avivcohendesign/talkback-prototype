# 06 — Personalized feed

## Goal and scope

Switch between the public feed and saved interests without losing filters. Keep
the existing preference editor, cards and session response shape.

## Behavior and API

- GET /api/sessions stays public. With mine=true, require authentication,
  disable caching and read only the caller's preferences.
- Keep sessions matching a saved committee or topic after public visibility,
  date, committee and topic filters. Empty preferences return an empty list.
- Offer sign-in or a link to /mine as appropriate. Scope private queries by
  account and invalidate that account's Mine lists after saving preferences.

## Acceptance

Verify anonymous access boundaries, empty interests, untagged committee matches,
complete labels, unique ordered results, combined filters and cache isolation
with local fixtures.

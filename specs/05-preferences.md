# 05 — Interest selection and saved preferences

## Goal and scope

Signed-in readers can manage the topics and committees they follow on `/mine`
(Product §5.9). Keep account information and public feeds unchanged.
Personalized filtering is deferred to Phase 5.

## Behavior and API

- Authenticated `GET /api/me/preferences` returns the caller's `topic_ids` and
  `committee_ids`, initially empty.
- Authenticated `PUT` replaces both lists together. Use the existing Zod limits
  and reject unknown IDs and hidden demo committees before writing. Derive the
  owner exclusively from the authenticated request.
- Since [spec 16](16-personalization.md) there are 18 topics and `other`. `GET`
  leaves out a topic that isn't active any more. `PUT` still accepts it, so that
  a tab from before the change can save.
- Load the existing catalogs and saved choices. Clearing edits the draft until
  Save. Show Hebrew feedback and keep the draft on failure. Discard it when the
  account changes.

## Persistence

Keep the existing tables and contracts. The service-only
`replace_user_preferences` RPC serializes saves per account and replaces both
lists in a single transaction. PUT requires the additive migration
`20261213180923_replace_user_preferences.sql`.

## Acceptance

Check anonymous access, two-account isolation, empty and saved lists,
replacement, repeat saves, clearing, invalid selections and database errors. If
either list fails to save, both previous lists must survive.

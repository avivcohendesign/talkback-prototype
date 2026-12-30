# 03 — Automatic session topics

> Replaced by [spec 16](16-personalization.md). Topics are now chosen by Gemini,
> in the same request that writes the explanation, from a list of 18 and
> `other`. There are no keywords any more, so a session without a text for its
> present agenda has no topic. After each publication `refresh_session_tags`
> keeps the topics in step with the agenda. Manual assignments still take
> precedence.

## Goal and scope

Tag real public sessions from each successfully published snapshot using the
existing catalog and local keyword classifier. Keep publication, explanations
and the feed API unchanged.

## Behavior

- Score active agenda text. Use committee matches only to break ties.
- Keep up to three topics, or only `other` for an unmatched agenda. No active
  agenda means no automatic topics.
- Skip demo, hidden and confidential sessions. Manual assignments take
  precedence. Recompute on each publication so removed items stop matching.

## Persistence

Use one catalog read and one service-only batch RPC after publication. The RPC
shares the publication lock and verifies the latest successful run before
replacing automatic rows (`source = 'ai'`). Skip manually curated sessions
entirely. If the request budget is short or a write fails, leave the batch for
the next successful sync.

## Acceptance

Test Hebrew variants, ranking, empty agendas and visibility. Persistence must
reject stale snapshots, preserve manual rows and keep previous results on
failure. Stay within the existing request budget and never fail a published sync
because topic assignment failed.

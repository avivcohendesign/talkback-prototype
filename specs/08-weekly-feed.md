# 08 — Responsive weekly feed (Phase 6.3)

## Goal and scope

Apply the
[weekly feed](https://www.figma.com/design/th2TPG0EDpqkdVG6PFVUCG/?node-id=4-8)
and editorial controls to the existing public and Mine views. Keep preferences,
data contracts, query keys and visibility rules unchanged.

## Behavior and acceptance

- Show the selected dates and actual result count when available. Keep the
  rolling week, filters, reset, freshness and authentication guidance.
- Show the Israel calendar day and time, complete agenda or fallback, committee,
  statuses, all known topics and a detail link. Omit mock metrics.
- Group the list by Israeli calendar day in API order. Keep the complete
  per-session time and status. Use an illustrated side label for every resolved
  topic. A missing catalog must not block the agenda.
- Keep the date range and actual count in the blue masthead. Use warm paper
  around the outlined sessions, with coral on the feed tabs and day separators.
  Display the session detail link in the speech bubble. See
  [spec 09](09-unified-editorial-ui.md) for font and artwork decisions.
- Verify the nine widths from spec 07 with long Hebrew content, keyboard
  navigation and isolated public and personalized fixtures. Check loading,
  errors, empty results, missing topics and cancelled or updated sessions.

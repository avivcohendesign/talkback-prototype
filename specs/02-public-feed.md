# 02 — Public feed (personalization phase 1)

## Goal and scope

Improve the Hebrew RTL weekly board using the current public session list. Keep
the existing API, sync and detail page. Personalization is deferred.

## Behavior

1. On entry and reset, show all committees for a rolling week. Both dates are
   inclusive, so use today in Israel through today + 6 calendar days.
2. Keep committee and date controls, range validation, freshness feedback and
   loading, error and empty states. Let controls wrap on small screens.
3. Extract a session card with the agenda or a missing-agenda message,
   committee, Israel time, demo indicator and detail link. Cancellation takes
   precedence over updates. Only show updates before the start.

## Acceptance

Check the rolling week across Israel midnight and daylight saving changes.
Verify card content, status precedence and links. Check filter reset after a
reversed range and review narrow and wide layouts.

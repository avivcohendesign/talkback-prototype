# 04 — Public feed topics

## Goal and scope

Help readers find sessions by topic using persisted assignments and the existing
Hebrew catalog. Keep sync, classification and personal feeds unchanged.

Since [spec 16](16-personalization.md) the topics come from Gemini, and the
catalog has 18 of them and `other`.

## Behavior

- Add `topic_ids` to each session list item. Return all assigned IDs even when
  filtering. Untagged sessions have an empty list.
- Match any selected topic together with the committee and date filters. Reset
  restores all topics, all committees and the rolling week.
- Lead with agenda content and show known labels in catalog order. Keep the feed
  usable while the catalog loads or if it fails.

## Acceptance

Use isolated fixtures to check untagged sessions, combined filters, complete
labels, multiple matches without duplicates, visibility and reset.

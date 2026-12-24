---
name: write-spec
description:
  Write a feature spec in docs/specs/ before implementing a new feature or a
  change to a shared table or API.
argument-hint: "[feature name or issue number]"
disable-model-invocation: true
---

# Write a feature spec

A spec is a short, concrete plan for one feature, written before the code. The
developer who owns the feature writes it with you. It is reviewed together with
the code in the feature's PR; there is no separate approval step.

1. Gather context:
   - The GitHub issue (`gh issue view <number>`), if one was given.
   - The relevant sections of `docs/PRODUCT.md`, including the Scope table.
   - `docs/ARCHITECTURE.md`.
   - Existing specs in `docs/specs/`.
   - The code the feature will touch.
2. Check scope. If `docs/PRODUCT.md` marks the feature "Later" or "Not
   building", stop and tell the user.
3. Ask the user only what the docs and code don't answer, in one batch. Never
   invent requirements.
4. Write `docs/specs/NN-kebab-name.md` from [template.md](template.md), where NN
   is the next free two-digit number. Be concrete: exact tables and columns,
   routes with request and response shapes, every screen state, testable
   acceptance criteria. Write in English; Hebrew only for UI copy.
5. Fill in "Affects other tracks". If anything is listed there, tell the user to
   give the team a heads-up before building on it.
6. Stop. Don't implement. Suggest starting implementation in a fresh session:
   "Implement `docs/specs/NN-kebab-name.md`". While implementing, keep Status
   current, and set it to Implemented in the feature's PR.

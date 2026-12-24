# 09 — Shared editorial presentation

## Scope

Integrate the weekly feed, shell, committee directory and account editor. Use
[spec 07](07-editorial-foundations.md) for acceptance and
[spec 08](08-weekly-feed.md) for feed behavior. Keep the account optional,
selection drafts intact and public and private queries separate.

## Building a page

- Use a semantic main element and one h1. The shared styles set the paper, text,
  width and gutters. Use semantic colour, space and type tokens first. Reserve
  brand tokens for intentional editorial emphasis.
- Use Card, Button, Tabs, Field, Input and Checkbox. Use Checkbox with
  `variant="tile"` for interest selection and a native details/summary for
  optional groups. Keep counts and status text readable without colour.
- Use QueryState for pending, error, empty and populated data. Keep retry
  accessible, expose feedback through status or alert and retain failed edits.
- Wrap long labels. Use responsive grids with start alignment for unequal cards
  and preserve DOM order. Check focus, keyboard, RTL and all nine widths. Check
  consumers before adding variants and demonstrate them in /components.

## December editorial implementation plan

Baseline at de43011 uses a horizontal header, text-only topics, square tabs,
Rubik headings and system body text. All 725 tests, typecheck, lint and build
passed. The Windows CRLF checkout flagged 328 files in the LF format check.

1. Use the
   [weekly board](https://www.figma.com/design/th2TPG0EDpqkdVG6PFVUCG/?node-id=4-8),
   participation concept (1:1309) and topic library (5:114). Keep the 14
   persisted topic IDs and expose exploratory illustrations only in the
   development gallery.
2. Share editorial type, colour, controls and states. Use a right navigation
   rail and a modal menu on smaller screens. Keep account and bell actions.
3. Group the weekly feed by Israeli day, retain complete agendas, filters,
   All/Mine search state and real report links. The list API has no comment
   counts. Use a labelled detail link in the speech bubble. Extend the design to
   committee browsing, session detail, explanations, suggestions, votes and
   reports including print.
4. Reuse private activity, preference and notification queries on /mine. Keep
   /signin and /auth/callback outside the shell. Cover missing routes.
5. Check the nine widths in spec 07, keyboard navigation and isolated fixtures.
   Desktop and tablet arrangements remain provisional. Keep onboarding separate
   from the editorial scope when it lands. No API, provider or ranking changes.

### Typeface availability

Levit_1950 Black Extended (900) and FrankRe DL v2 AAA (400, 500, 700) require
approved web files and hosting rights before distribution. The supplied Regular
Natui is italic, so upright Regular is still needed. Use installed upright faces
where available, with Rubik/system display and Hebrew serif fallbacks. See
[Hagilda](https://hagilda.com/licenses/web/) and
[AAA](https://alefalefalef.co.il/eula/). Do not commit the desktop OTFs.

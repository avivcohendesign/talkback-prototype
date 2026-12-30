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

### Approved typography

The designers' hierarchy supersedes the type assignments in the earlier frames,
including the separate phone concept. Use the same role at every breakpoint, in
portals and in print.

| Role                  | Token                                           | Face and weight                          | Uses                                                                                            |
| --------------------- | ----------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Display               | `--font-display`                                | Levit 1950 Black Extended 900            | Page titles, banners, wordmark and decorative onboarding artwork                                |
| Secondary heading     | `--font-titles`                                 | FrankRe DL v2 AAA Medium 500 or Bold 700 | Card titles, day and section headings, report subtitles, dialogs and notification headings      |
| Reading and interface | `--font-body`, `--font-reading`, `--font-label` | Google Sans 400 to 700                   | Paragraphs, agendas, suggestions, metadata, counts, forms, labels, buttons, tabs and navigation |

Use Medium for feed card titles and Bold for section headings. FrankRe upright
Regular and Natui have no role in this hierarchy. Text that used to request
Regular now uses Google Sans. Development code samples retain monospace.

### Web fonts

`client/styles/fonts.css` registers five WOFF2 files from `client/public/fonts/`
with `font-display: swap`. The HTML preloads Levit and upright Google Sans. No
local face lookup or external stylesheet is required. Use the type roles in
`client/styles/tokens.css`. Synthetic weight and style are disabled.

- The course originals are `levit-1950-black-extended.woff2`,
  `frank-re-medium.woff2` and `frank-re-bold.woff2`. Keep desktop originals out
  of Git. Check [Hagilda](https://hagilda.com/licenses/web/) and
  [AAA](https://alefalefalef.co.il/eula/) before distribution outside the
  course.
- `google-sans.woff2` and `google-sans-italic.woff2` come from the official
  [Google Sans v14.000 family](https://github.com/google/fonts/tree/main/ofl/googlesans).
  The SIL Open Font License 1.1 is included in `google-sans-OFL.txt`. Both
  retain the variable weight axis from 400 through 700. Optical size is fixed at
  18 and grade at 0 to preserve the
  [Google Sans design](https://github.com/googlefonts/googlesans/blob/main/README.md)
  even at small sizes. Google Sans Text and Google Sans Flex are excluded.
- The Google Sans subsets retain all 87 Hebrew code points from the source,
  including letters, final forms, vowel marks and punctuation, plus Latin,
  available Arabic characters and common symbols. If a glyph is absent or a
  request fails, headings fall back to Google Sans, then the system stack. Body
  text falls back to the system stack. Browser-native control popups and
  unsupported scripts can still use platform fonts.

### Verification

Test the production preview with browser local font matching disabled. Check the
actual fonts rendering Hebrew in headings, paragraphs, labels, controls and
navigation on desktop and mobile. A computed family name alone cannot confirm
glyph coverage. Exercise the widths and both directions in spec 07. Local
emulation does not cover physical devices or a deployed CDN.

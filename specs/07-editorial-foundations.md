# 07 — Editorial foundations (Phase 6.2)

## Scope

Use `variant="editorial"` independently on Button, Card and Tabs. The component
gallery previews all three in RTL and LTR. Keep existing page defaults and Base
UI interactions. Check keyboard focus, arrow navigation, disabled and loading
states in the gallery.

## Responsive acceptance criteria for every screen

Accessibility and responsiveness are required before acceptance. Start
mobile-first and use the 393px Figma frame where available. Tablet and desktop
compositions remain provisional until the designers approve them.

- Build fluid layouts with CSS Grid and Flexbox. Introduce breakpoints where
  content needs room. Let typography and spacing scale with user settings.
- At 320px there must be no unintended horizontal scrolling. Long Hebrew labels
  and real agendas must wrap without overlap, clipping or lost actions. Let
  cards grow with their content. Never cap them at a fixed frame height. Adapt
  the same components to wider screens without duplicating the UI.
- Keep touch targets comfortably sized and separated. Preserve keyboard
  navigation, visible focus and all existing functionality at every width.
- Verify in a browser at 320, 375, 393, 430, 768, 1024, 1280, 1440 and 1920 CSS
  pixels. Check both RTL and LTR, long text, direction changes, selected and
  disabled states, and access to every control.

## Figma references and open decisions

See [spec 09](09-unified-editorial-ui.md) for the current Talkback frames,
catalog mapping and typeface licensing. The original editorial variant previews
remain available in the development gallery. The gallery includes the condensed
topic board, additional catalog icons and compact feed treatments. Check new
layout adaptations with the designers, particularly at larger widths.

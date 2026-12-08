# `tools-site` UI Conventions

This document records the page-level UI rules for `apps/tools-site`. `DESIGN.md`
has priority; the shared Prismatic Archive direction, daisyUI override rules,
motion rules, and i18n rules are in
[`content-site-ui-conventions.md`](content-site-ui-conventions.md) and are not
repeated here. This file covers only what differs or is specific to the tools.

## Surfaces

- `apps/tools-site/src/app.css` defines two surface classes on the shared
  `--archive-*` roles: `tools-panel` (the standard panel, like content-site's
  `content-card-shell`) and `tools-inset` (a sunken well, like
  `content-card-inset`). Put the radius in markup (`rounded-box`), as content-site
  does.
- Use these for cards, forms, and result tables. Do not add page-specific
  background colors or shadows; tune the `--archive-*` tokens instead.
- Page-scoped layout classes (for example `home-event-card` or
  `tracker-event-header`) live in the route's `<style>` block, not in `app.css`.

## Page layout

- Every page starts with a page header: an `h1` and a one-line description.
  The tracker keeps its `h1` visually hidden because the event header is the
  visible title.
- Home: running events as one card per tracker region (banner, region, event
  name, time left), linking to that region's tracker, then the tool cards (icon,
  name, description, feature chips, **Open** button).
- Music recommender: modes as a tablist, then from `lg` a two-column workbench
  (form panel on the start side, ranked results table on the end side). Below
  `lg` the columns stack.
- Event tracker: event header card (banner, status, name, `#id · type · region`,
  countdown on the end side), one control row (rank range, region, event,
  freshness and refresh, tool actions), then the ranking table.

## Tables that stack on phones

- Keep one `<table>` for every width; do not render a second card list for
  phones. Fold secondary columns into the primary cells instead.
- Put `container-type: inline-size` on the table wrapper and hide or show
  columns with `@container` queries, so the table reacts to its own width (the
  sidebar changes the available width). In the tracker, below `40rem` speed and
  gap move under the score; from `64rem` the reward gets its own column.
- Keep a `th scope="row"` per row and an explicit row action button with an
  accessible name; a clickable `<tr>` is only a pointer shortcut.
- While the rows load, render the same table (header and column classes
  included) with `skeleton` blocks in its cells and `aria-hidden` on it, beside
  a visually hidden status, so the column queries above shape the placeholder
  too (the tracker ranking and the Music Recommender results).

## Controls

- Every control is at least 44px: `min-h-11` for buttons, selects and inputs,
  `size-11` for icon buttons. The `touch-target` utility is not a substitute.
- Mode switchers that swap a panel use the WAI-ARIA tabs pattern with a roving
  `tabindex`. `src/lib/a11y/tablist.ts` resolves arrow, Home, and End keys and
  skips disabled tabs. Show unavailable modes as disabled tabs with a visible
  "Not available yet" suffix rather than hiding them.
- Toggles that only filter the current view (the tracker's rank range) are a
  `role="group"` of `aria-pressed` buttons, not tabs.

## Data rules

- Show only data the app already loads. When a mock or design asks for a value
  the data cannot support (for example points per hour without per-live
  overhead), leave it out and say so in the pull request rather than estimating.
- Card thumbnails use the shared `CardThumbnail` with frame, stars, and
  attribute.
- Event banners use `src/lib/components/EventBanner.svelte`. Regional asset
  hosts do not carry every banner, so a missing or failed image shows a muted
  icon in the same inset rather than a broken-image state.

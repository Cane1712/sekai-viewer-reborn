# `media-lab-site` UI Conventions

`DESIGN.md` is the contract. `media-lab-site` follows the Prismatic Archive
language described in [`../content-site-ui-conventions.md`](../content-site-ui-conventions.md)
(surface hierarchy, 44px inline controls, `tabs-border` tablists, chip rows,
focus rings, motion limits); this note records only what differs in Media Lab
and which pages already use it.

## Surfaces

- Media Lab has no `content-card-*` classes. Pages use the shared
  `--archive-*` roles from `@platform/ui-tokens/palettes.css` directly in
  markup: a panel is `rounded-2xl border border-(--archive-border-subtle)
bg-(--archive-surface-default)`, an inset row is
  `bg-(--archive-surface-sunken)`, and text uses `--archive-text-strong`,
  `--archive-text-default`, and `--archive-text-muted`.
- Page headers are an `h1` with one muted line under it, and an optional
  control (search, support link) at the inline end of the same row. The shell
  top bar is unchanged; pages add no title above the breadcrumb.
- `ViewerShell` gets `showTitle={false}` on every route, as in content-site:
  the wordmark hero is gone, so each page's own `h1` is the only one.
- A horizontally scrolling row (`overflow-x-auto`) that holds visually hidden
  (`sr-only`, absolutely positioned) text must also be `relative`. Otherwise
  that text's containing block lies outside the row, its overflow does not
  clip it, and it widens the page on phones.

## Home (`/`)

- `h1` "Media Lab" (`home.title`) with `home.tagline`, and the support link at
  the end of the header row when `PUBLIC_SUPPORT_PAGE_URL` is set.
- From `lg` a `minmax(0,1.4fr)_minmax(0,1fr)` grid, stacked below it. The
  Story Reader panel spans both rows and lists one 44px link row per
  `pickerStoryTypes` entry (`/story-reader/<type>`) in two columns. The Live2D
  and Chibi panels stack beside it, each with a heading, description, and a
  44px "Open …" link.
- The studio panels carry no model-count tag: the home page has no loader, and
  the counts would need the full Live2D catalog and the paged chibi catalog on
  every home visit.
- The 3D Asset Lab is a dashed "In preparation" strip without a link until the
  asset viewer route exists.

## Live2D studio (`/live2d`)

- `h1` (`live2d.kicker`), the summary line `live2d.modelSelector.summary` with
  the catalog's model count, and a model-name search (`role="search"`,
  `type="search"`, 44px) at the end of the header row. The search filters by
  `modelName` on the client; categories and characters without a match are
  hidden, and an empty result shows `live2d.modelSelector.noMatch`.
- The character categories (game, sub game, mob characters, from
  `getLive2dCharacterTypeKey`) are a `tabs-border` tablist with roving
  tabindex through `getRovingTabIndex` (arrows, Home, End). Its panel holds a
  horizontally scrolling chip row: `aria-pressed` buttons with the avatar, name
  and model count (the count's visible number is `aria-hidden`; a visually
  hidden "n models" names it). The selected chip is `btn-primary`, as in
  content-site's `CharacterChipRow`. Avatars use the local busts from
  `localCharacterAvatarUrl` for game characters 1–26; other characters show an
  icon.
- The selected character's `h2` carries the model count, and its models are
  link rows to `/live2d/<modelId>` (model name in medium weight, `modelBase`
  muted and monospace, a trailing arrow) in three columns from `lg`, two from
  `md`, and one below.
- Selection and search are page state, not URL state. The chosen category and character are kept while a search hides them (the page shows the first match without overwriting the choice), so clearing the search restores them. While a query is active, a polite live line announces the number of matches (`live2d.modelSelector.matchCount`); with no query and no listable model, the page shows the empty text instead of the no-match text. The loading state is a
  visually hidden status plus an `aria-hidden` skeleton of the tab row, chip
  row, and list (model rows in the row frame); the Chibi catalogue uses the same
  skeleton; catalog errors keep the alert with "Try again" and "Back to
  home".

## Card story picker (`/story-reader/card`)

- Cards use ui-shell `CardListTile`, the same tile as the site's card list
  grid (16:9 framed art with the normal/trained split on hover, title, then
  the character avatar, name, unit badges, and `#id`), in the same grid: two
  columns below `lg`, three from `lg`, and four from `xl`, with `gap-3` and
  `gap-4` from `sm`. The art loads from the JP bucket with the region bucket
  as fallback, as on the site.
- A tile is a link to its first episode in the text reader; a plain click
  opens the episode dialog instead, and modified or middle clicks follow the
  link.
- The toolbar, filters, paging, and empty and error states are unchanged;
  the first load shows a visually hidden status and an `aria-hidden` skeleton
  of the same grid and tile (16:9 art, title line, character row), as the
  site's card list does. The event picker does the same with its
  `BannerListCard` grid, and the unit, character, area talk, and special
  pickers show their own list shapes (`PickerSkeleton.svelte`). The grid has
  no sunken results field (content-site's
  `archive-results-field` is site CSS).

## Not yet redesigned

Chibi studio, the model viewers, and the story reader and pickers keep their
earlier card layouts until their designs are approved.

## Shared-component candidates

The Live2D chip row repeats content-site's `CharacterChipRow` markup locally,
because apps do not import each other. Moving a generic chip row (and a small
avatar primitive taking an image URL) to `@platform/ui-shell` would let both
apps share it.

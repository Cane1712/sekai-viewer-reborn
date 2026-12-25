# Sekai Viewer Neo — Design

This file is the design contract of `apps/sekai-viewer-neo`. Neo code conforms to it; when a
change needs something this file does not allow, change this file first, in the same pull
request. The repository root `DESIGN.md` and `docs/content-site-ui-conventions.md` do not apply
to Neo, and Neo uses neither daisyUI nor the components of `@platform/ui-shell` (only its
non-visual helpers: `env-url`, `shared-settings`, `character-colors`, `i18n-pending.css`).

## Principles

- **One site.** Everything the viewer offers lives under four entries: Now, Characters,
  Library, Me. Search is part of the Library, not an entry of its own. Tools and readers open
  as layers over the page you came from, not as other sites.
- **The game's language, drawn by us.** Project Sekai motifs (the lanes of the playfield, the
  judgment line as "now", notes as timeline items, framed cards) are drawn with CSS and SVG.
  Never ship game UI assets as decoration.
- **Plain, purposeful copy.** No filler, no invented content. A page that is not built yet
  says so in one line. No explanatory lines by default: a control, link or list carries a muted
  line under it only when its name cannot say something the visitor needs (a non-obvious
  condition, a calculation's assumptions, what a destructive action deletes, why an option is
  off). No "tap X to…" for ordinary controls, no "saved on this device" notes, no subtitle that
  repeats the title. Errors and empty states say what happened in one line. A control whose use
  its look cannot show (the clear marks) gets a labeled row and a one-time tip (`Tip`,
  `src/lib/tips/`: shown until dismissed or used, then never again in that browser,
  `neo_tips_seen`). A sheet the site opens on its own says why it opened and what each answer
  changes. Labels, headings, filter options and setting names for the visitor's own things are
  in the first person ("My servers", "My clears", "My oshi"; 我的服务器, 自分の…, 내 …);
  sentences in which the site speaks to the visitor (questions, instructions, errors) keep
  "you".
- **Fast to operate with a thumb, a mouse or a keyboard.** Every action is reachable by touch
  (44 px targets), pointer and keyboard, and every motion can be turned off.

## Color

Tokens live in `src/app.css` and switch with the `dark` class on `<html>`. Use the Tailwind
names (`bg-surf`, `text-muted`, `border-line`…), never raw hex values in markup. The values
below are the default theme (Hatsune Miku); every theme color derives its own (see Theme
color).

| Token        | Light     | Dark      | Use                                                  |
| ------------ | --------- | --------- | ---------------------------------------------------- |
| `bg`         | `#f3f8f7` | `#0b1413` | Page background                                      |
| `surf`       | `#ffffff` | `#12201e` | Rows, panels, layers                                 |
| `line`       | `#d6e4e1` | `#1e3431` | Dividers; lists are 1 px gaps over `line`            |
| `line2`      | `#b5ccc8` | `#2c4844` | Control borders                                      |
| `fg`         | `#0f2724` | `#e8f4f2` | Text                                                 |
| `muted`      | `#5a706c` | `#8fa8a4` | Secondary text, meta                                 |
| `hi`         | `#008074` | `#33ccbb` | Highlight on `bg`/`surf`: icons, ticks, focus, hover |
| `brand`      | `#33ccbb` | `#15bead` | Brand bar, the chosen option, the current entry      |
| `hero`       | `#0fbcab` | `#00ad9d` | Hero blocks                                          |
| `brand-fg`   | `#0f2724` | `#0f2724` | Text and marks on `brand` and `hero`                 |
| `brand-tint` | `#00635a` | `#00574f` | "VIEWER" in the wordmark, text on `brand`            |
| `now`        | `#e6005a` |           | "Happening now" only: countdowns, ON AIR, new marks  |
| `ap`         | `#e3b33f` | `#e3b33f` | All Perfect marks only, with `ap-fg` (`#0f2724`) ink |

- The theme color is the brand. `now` is the only other strong color (besides the news
  categories' labels, below) and means "live right now"; it is rose (`#e6005a`), coral (`#ff4d3d`) or amber (`#ffb224`), never derived from the theme
  color (see Theme color).
- News categories have fixed colors of their own (`--news-<tag>` in `src/app.css`, the same on
  every theme): the notice's label is outlined and lettered in it (`NewsTag`), and the category
  filter chips carry it as a dot. Each reads at 4.5:1 on every theme's `surf` and `bg`
  (`palette.test.ts`). Information slate, Event orange, Gacha purple, Music blue, Campaign
  green, Bug red, Update amber.
- Supporter badges have a fixed color per level (`--supporter-1` to `-4`: slate, blue, purple,
  amber), read at 4.5:1 like the news colors (see My support).
- Unit and character colors appear only as ticks (a 6 px bar or a ring), never as fills
  behind text.
- Text on `brand` and `hero` is `brand-fg` (dark ink on a light theme color, white on a dark one); text never sits on `now`.

### Theme color

Settings › Appearance › Theme color: any of the 26 characters' colors (the game's own
`colorCode`, from `@platform/ui-shell/character-colors`), grouped by unit, or a color of the
visitor's own (color picker or hex code). The default is Hatsune Miku (`#33ccbb`).

- `derivePalette()` (`src/lib/theme/palette.ts`) makes every color token from the chosen seed,
  in OKLCH, keeping its hue:
  - `brand` and `brand-fg`: the seed itself, with whichever text needs the smaller lightness
    change to reach 4.5:1 on it: the palette's dark ink (light mode `fg`) or white. A light seed
    (Mizuki, Miku, Len's yellow) keeps its own color under dark text; only a seed that is
    already dark (Luka, Toya) takes white text. Only then does the seed's lightness move, as
    little as it must, keeping its hue and as much chroma as sRGB holds.
  - In dark mode a brand under dark text steps down to OKLCH lightness 0.72
    (`DARK_BRAND_MAX_L`), so it sits calmer on the dark page without turning muddy; a brand
    under white text, or one already below 0.72, is the same in both modes.
  - `hero`: a step (0.05 L) deeper than `brand`, as far as `brand-fg` still reads on it (4.5:1).
  - `brand-tint`: marks and large text on `brand` and `hero` (3:1): the seed's bright tone
    under white text, its deep tone under dark text.
  - Markup never puts `white` on `brand` or `hero`; it uses `brand-fg` (with opacity, such as
    `text-brand-fg/80`). White stays on photos and black scrims only.
  - `hi`: the seed at the nearest lightness that reaches 4.5:1 on `bg` and `surf`.
  - Neutrals keep their lightness and take the seed's hue at a low chroma (grey for a grey
    seed).
- `palette.test.ts` checks the contrasts for all 26 colors and extreme custom colors in both
  modes, that light seeds keep their lightness under dark text and stay under the dark-mode
  cap, and that `src/app.css` ships the default palette.
- The choice is this site's own (`localStorage` `neo_theme`); the derived CSS is saved too
  (`neo_theme_css`, with the derivation's `PALETTE_VERSION`) so the head script applies it
  before first paint. The head script ignores a palette saved by another version, so a change
  to these rules (bump `PALETTE_VERSION`) never keeps an old palette.
- The `now` accent defaults to Auto: of rose, coral and amber, the one farthest from the theme
  color (`autoAccent()`, OKLab distance), so "happening now" always stands apart from the brand.
  For the default theme that is rose; the nearest any character gets is Akito's orange, 0.19 from
  rose. The saved theme CSS carries the Auto accent, so the head script sets it before first
  paint. The visitor can pin one instead (`localStorage` `neo_accent`); a pinned accent close to
  the theme color says so in its option.
- A character's page takes that character's accents (`hi`, `brand`, `hero`, `brand-fg`,
  `brand-tint`, `lane`; `.palette-scope` with `scopedPaletteStyle()`), so its tabs, chips and
  links agree with the banner; the neutrals stay the visitor's theme. On a banner filled with
  the page's own accent, its icons and judgment line take the banner's ink.

## Type

- **Display** (`font-display`): Archivo, condensed (`font-stretch-62%`), weight 900. The
  wordmark, big numbers (countdowns, points), hero titles.
- **App icon**: the wordmark stacked (SEKAI in `fg` ink, VIEWER in light `brand-tint`) over a
  judgment-line bar, on the default brand teal; the maskable icon keeps it inside the 80 %
  safe circle. The favicon is the SV monogram in the same letters on a chamfered tile. The
  letters are Archivo outlines (900, 62 % width), so the icons need no font.
- **Body** (`font-sans`): the system UI font with CJK fallbacks. Headings 900, labels 700.
- **Mono** (`font-mono`): JetBrains Mono for numbers, dates, IDs, server codes and meta lines.
- Section headings carry the `tick-heading` mark (a 5 px `hi` bar): a titled block is always
  `Section` (`meta` for a figure, `action` for a link or hint on the right, `level={2}` above a
  page's tabs, `wrap` for a title that is a sentence, such as a poll's question). Settings'
  headings, which its jump menu focuses, are the one exception.
- A text action under a block ("All cards", "Clear filters", "‹ the gacha") takes
  `textLinkClass` (`text-link.ts`); a list's result count closes its toolbar as `ListCount`.

## Shape

- Corners are square. Rounded shapes are only for color dots, avatars and unit icons (the
  game's icon on a white disc, `UnitIcon`). Unit logos stand free on the surface; in dark mode
  they sit on a white plate (the Virtual Singer logo is black).
- **Tappable elements that carry state** (the current entry, the chosen option, primary
  buttons) use the symmetric **chamfer**: top-left and bottom-right corners cut 7 px
  (`chamfer` utility). Never a parallelogram slant, never pills. Chips and tabs that are off
  sit on `surf` with a 1 px `line2` ring (`ring-1 ring-inset`), so each reads as a control on
  any surface; on, they fill with `brand`.
- Every row of tab chips is `Tabs` (`src/lib/components/content/Tabs.svelte`): buttons for
  tabs within a page (Event, Me, the character page, a virtual live's days), links for tabs
  that are pages (Library's categories on phones). A row wider than its room keeps the current
  chip centred, clamped at the ends: at once on arrival, gliding on each switch (at once with
  animations off).
- Every action button is `Button` (`src/lib/components/content/Button.svelte`; the look alone is
  `buttonClass()` in `button.ts`, for a `LayerLink` that must look like one): chamfered, bold
  `text-sm`, **primary** (brand fill) for the one main action, **secondary** (`surf` with the
  `line2` ring) otherwise; `sm` 40 px with tight padding (toolbars), `md` 40 px, `lg` 44 px (a
  sheet's or a page's main actions, show more). `href` makes it a link; `busy` runs the loading
  bar along its foot. Controls with their own shape (play buttons, difficulty and model pickers,
  the week timeline, banners' buttons) stay their own.
- An on/off setting is a `Switch` row: a chamfered 52×28 track holding a note-shaped knob
  (24×20, 5 px cut). Off: a `line2` track and a `surf` note at the start. On: a `brand` track
  and a `brand-fg` note at the end. Only the note moves (transform).
- A `clip-path` would cut an outline, so chamfered elements draw their focus ring inside
  (built into `chamfer`). It also cuts a 1 px edge off at the corners, so `chamfer` draws the
  cut edges in the ring's color (`ring-*`); a bordered chamfer sets `--chamfer-edge`.
- Lists are rows separated by 1 px of `line` (`gap-px` over `bg-line`), inside a 1 px border:
  always `RowList` (`src/lib/components/content/RowList.svelte`; `as` for `ol`/`div`/`dl`, `cols`
  for grids). A one-line row (icon or thumbnail, text, value or ›) takes `rowClass()` (`row.ts`):
  `md` 48 px, `lg` 56 px (default), `xl` 64 px, with the hover color when it opens something;
  content-library rows are `ContentRow`/`CardRow`.
- The playfield `lanes` pattern (vertical lines every 48 px) backs heroes and empty states.
- Every empty state is `Empty` (`src/lib/components/content/Empty.svelte`): one muted line in a
  `surf` box. Plain (`line` border) when a list has nothing to show or failed to load;
  `dashed` (dashed `line2` border over the lanes) when there is nothing here yet or the part
  does not apply (Me's empty tabs, an event without ranking or story, no running event).
- Nothing drawn behind a hero stands out under its text. Where the text spans the hero (below
  `md`), neither the event logo nor the drawn playfield is shown.

## Layout

| Width          | Shell                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| < 1024 px      | Brand bar (56 px) that scrolls away; fixed **dock** at the bottom                                    |
| ≥ 1024 px (lg) | Sticky header (`--shell-top`, 72 px) with the search field; left navigation (`--shell-left`, 200 px) |

- The **dock** holds the four entries, in thumb reach, at a fixed height. It has no search row:
  the Library opens with the search field at the top.
- Content pads by `--dock-space` on phones so the dock never covers it; everything respects
  the safe-area insets. A page's own bottom bar (the reader's footer) sticks just above the dock
  (`bottom: var(--dock-space)`), and to the window's bottom from `lg`.
- No page titles are added where the content already says what the page is.
- A list shows 20 items at a time: card lists on every page (`CARD_PAGE_SIZE`,
  `src/lib/card-paging.ts`; "Show more" adds 20 more) and each Library page
  (`LIBRARY_PAGE_SIZE`).

## Navigation

| Entry      | Path          | Key |
| ---------- | ------------- | --- |
| Now        | `/`           | `1` |
| Characters | `/characters` | `2` |
| Library    | `/library`    | `3` |
| Me         | `/me`         | `4` |

`src/lib/nav.ts` is the single list; the dock, the side navigation, the shortcuts and the page
transitions read it. A path belongs to an entry when it is the entry's path or below it.

### Addresses of the old sites

The old content, tools and Media Lab sites send their visitors to the same path on Neo, so each
of their paths leads somewhere (`pnpm neo:check-routes`):

| Old path                                                   | Neo                                                                                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| list pages (`/cards/jp`…)                                  | the Library tab (308)                                                                                             |
| `/tracker/<region>?eventId=<id>`                           | that event's Ranking (308); without an event, the current one's (307)                                             |
| `/music-recommender`                                       | the current event's song pick (307)                                                                               |
| `/live2d/<model>`, `/chibi/<model>`                        | the character's model viewer with that costume (308); a side character's, Characters                              |
| `/story-reader/<region>/<type>/<id>`, also below `/live2d` | the same story in the reader (307); area talks and special stories, which Neo does not have, Characters › Stories |
| `/live2d`, `/chibi`, `/story-reader`                       | Characters (308)                                                                                                  |

### Library

Find and the Library are one entry: the place to search and browse every kind of content
(`src/lib/views/library`). The address is the state: `/library?cat=…&q=…&<filters>`; no `cat`
is All. `/find` and `/find?…` redirect permanently (308) to `/library?…` with the same query.

- The **search field** is always at the top: on phones in the page (`#library-query`), from
  `lg` the header's. Typing searches the tab in view and keeps its filters (the page updates in
  place, the header's once the visitor pauses); in a category the API cannot search by name
  (Gacha, Titles, Comics) it searches All. From any other page the field (or `/`, `Ctrl K`)
  leads to All. A tab keeps the text when it can search it.
- **The text is read** (`src/lib/search`), whatever the server's language: character names in
  any of the game's languages, in either order, in kana, or cut short when only one character
  begins so ("miku", "初音未來", "ミク", "mafu"; a family name means the family), unit names and
  their common short forms, a kind of content ("cards", "カード", "歌曲"), an attribute and a
  rarity ("4★", "生日"), with or without spaces ("初音ミクのカード"). A kind opens its tab with
  the text ("miku cards" → Cards; a tab that cannot search opens only for the kind alone). Each
  tab applies the terms its filters express, its filters showing them as chosen (un-choosing
  one takes its words out of the text); the other words search names. Song, card and event
  names match in every server's language (the API's search: "happy synthesizer" finds the song
  on TW) with any other condition and sort, in All, the Songs, Cards and Events tabs and Play
  all.
  Words in quotes stay text. While typing, the characters and units the last word can begin are offered under the
  field (↓ to enter the list); choosing one writes its name.
- **Switching tabs keeps the conditions** (`library-memory.ts`): a tab opens with the
  characters (Cards and All several, Costumes and Stamps one), attribute, unit and text in
  force where it takes them, and with its own other filters and sort as it was left (not the
  page). A condition a tab does not take stays for the next tab that does. Kept for the browser
  tab's session (`sessionStorage` `neo_library_tabs`), read after the first render.
- **Tabs**: All, then the categories in four groups, Content (Cards, Songs, Events, Gacha,
  Virtual Lives), Collection (Costumes, Titles, Stamps, Comics), MySekai (Fixtures, Materials,
  Photo frames, Secret shop, Sound tracks) and Game (Missions, News): chips on phones, a list
  in the left column from `lg`. The phone's chip strip is a `Tabs` row of links.
- **All** (formerly Find): characters (several, by unit, `CharacterPicker`, with "My oshi"
  choosing every oshi at once once local data is in), attribute, and the text. Characters and
  an attribute the text names show chosen in their pickers; units, a rarity, a kind All cannot
  narrow to (muted) and the rest of the text show as removable chips with "Clear all". All always shows an overview of every
  kind, a few of each (`ALL_SECTION_SIZE`: cards 4 as framed thumbnails, one row, events, songs, gacha
  and virtual lives 3, costumes 4, stamps 6, comics 3), each from one master API request, side
  by side and streamed after the first paint, newest first. A section's "Show more" opens its
  category with the conditions that category takes. Characters narrow cards, costumes and
  stamps by character, and events and songs by the characters' units; the text searches names;
  the attribute narrows cards. A kind the API cannot narrow by a chosen condition is left out
  (gacha, virtual lives and comics with characters; gacha and comics with text; events with an
  attribute). Chosen characters also list their profile and stories. An empty section is
  hidden.
- **Categories** (Cards also takes an old All `rarity=`): a dense list on phones and a
  sortable table from `lg` (a song shows its levels as tiles in the difficulty colours, on the
  row's right (on phones only MASTER and APPEND, so the title keeps its room) and in the table's
  Levels column; the songs table keeps the title at least 12rem wide, with the composer as its
  second line below `xl` and the unit as its icon below `2xl`; songs also sort by MASTER level,
  labelled MASTER ↓ (high to low) and MASTER ↑, which that column's header toggles); costumes,
  stamps and
  comics as image grids (a comic, in Comics or All, opens the image viewer on it, stepping
  through the comics shown). A card row on phones shows the character's avatar, the rarity, the
  attribute icon and the skill icon in place of their names (each named for screen readers and
  on hover); the table shows icon and name. Every card row, and the table's last column (My
  marks), carries the card's marks as icon toggles, filled while on (`CardMarks.svelte`): Owned,
  Compare and Favorite. On phones they sit at the end of the row's second line and the release
  date follows the title; the title is the row's link, stretched over it. Owned opens the owned
  sheet (below); Compare and Favorite switch at once. Filters, as the master API supports them: Cards: character, rarity,
  attribute, unit; Songs: unit; Events: type, unit; Gacha: running now; Virtual Lives: type;
  Costumes and Stamps: character. Name search: Cards, Songs, Events, Virtual Lives, Costumes,
  Stamps.
- **MySekai, Missions and News** (`src/lib/views/extra`) keep their own conditions in the same
  address (`/library?cat=fixtures&genre=2&q=…`): filter chips above the results (no
  dropdowns), the count on the right. Fixtures, story missions and sound tracks load 48 at a time with Show
  more. Name search: Fixtures, Materials, Secret shop, Sound tracks, News. A news item opens the
  game's own notice page in a new tab; its category shows in the category's color (see Color).
  Sound tracks share one player: starting one stops the last. A photo frame opens the image
  viewer on it, stepping through every frame. Item icons sit in `ICON_GRID` (materials,
  rewards) and `FIXTURE_GRID` (fixtures): on phones four and three equal columns filling the
  width, from sm capped columns that never stretch to fill the row.
- **Fixtures' filters** fold behind the Filter button on phones (open from `lg`), as in the
  other Library tabs: genre chips, the chosen genre's sub-genre chips (when it has more than
  one), then one tag at a time (the API takes one) as unit icons, the avatar picker or series
  chips. Chip rows scroll in one line on phones and wrap wider; the series row shows two lines
  until "Show all" (opened when a series is chosen).
- The Songs tab's **Play all** queues every released song of its filter and order (Player); it
  shows only while the list has 100 songs or fewer.
- The old content site's list paths redirect permanently (308) to `/library?cat=…`, keeping the
  region and the filters Neo understands; its detail paths are served at the same URL.
  `pnpm neo:check-routes` lists any old page without a Neo page or redirect and must pass.
- A search (All with any condition, or a category with text) is saved as the last search
  (Local data); Now and Me › History offer it again.

## Layers

Details (a card, an event, a song, settings…) open as **layers** over the page instead of
navigating away (`src/lib/layers`).

- **`sheet`**: a bottom sheet on phones (each deeper sheet starts 32 px lower: 40, 72,
  104 px…), a 440 px side panel on desktops. The page stays in view under a scrim.
  A small sheet of a few blocks (Welcome, Add server, Owned, Oshi) puts them in `SheetBody`.
- **`full`**: the whole screen on phones (brand bar header); on desktops it covers the content
  area only, and the header and navigation stay usable (going to another entry leaves the
  layers behind).
- **`viewer`**: the gallery's image viewer covers the whole window on every screen, over a dark
  scrim (black, no blur), modal on desktops too. No layer header: the item's name and the
  image's label, the count, Fit / Actual size, Open original, Download and close.
- The stack lives in the history entry (`page.state.layers`, shallow routing): opening a layer
  is a new history entry, **Back closes the top layer**, and a reload keeps the stack.
  Opening a layer that is already open brings it back to the top.
- Every layer header shows the way back (the page, then each layer below) as buttons that
  close to that level, and a close button. Esc closes the top layer; clicking the scrim does
  too.
- Layers are dialogs: focus moves into the layer when it opens and returns to the element that
  opened it; everything under the top layer is `inert`; the page under layers does not scroll.
- On touch screens, dragging a layer's header down closes it (≥ 120 px, or a quick flick
  released while still moving); a shorter pull springs back. A sheet's body does the same
  once it is scrolled to the top: pulling further down, also in the touch that scrolled it
  back up, moves the sheet instead of the content (not from inside something scrolled down,
  a sideways swipe, or a slider or text field). From lg a sheet stands at the right edge
  instead: a finger (a tablet in landscape) swipes its header right to close it; a mouse does
  not drag it. The close button is always there too.
- Covered layers step back (phones: scale 0.94 and up 8 px; desktop panels: 24 px left).
- For 400 ms after a layer closes, a click outside the layers is dropped, so a tap that closed
  a layer never lands on what was under it (touch browsers send the click after the touch).

### Content layers

Game content opens as a layer with **its own URL**, which shows in the address bar while the
layer is on top. The same URL visited directly renders the same view as a full page, so every
link can be shared. Share opens the share sheet (a `share` layer): the item's picture and
name, the link with Copy, X, LINE, Facebook, Reddit, Bluesky and Weibo (each opens that site's
own share page in a new tab; nothing from them loads here; the order follows the server: JP X
and LINE first, TW LINE and Facebook, KR X, CN Weibo), Email, More (the system share sheet,
where the device has one) and a QR code of the link, drawn here dark on white.

| Layer        | Kind    | URL                                                                 |
| ------------ | ------- | ------------------------------------------------------------------- |
| Card         | `sheet` | `/card/<region>/<id>`                                               |
| Event        | `sheet` | `/event/<region>/<id>` (`?tab=rank`, `bonus`, `pick`, `story`)      |
| Song         | `sheet` | `/music/<region>/<id>`                                              |
| Gacha        | `sheet` | `/gacha/<region>/<id>`                                              |
| Gacha pool   | `sheet` | `/gacha/<region>/<id>/pool`                                         |
| Virtual Live | `sheet` | `/live/<region>/<id>`                                               |
| Costume      | `sheet` | `/costume/<region>/<id>` (`?color=`)                                |
| Unit         | `sheet` | `/unit/<region>/<unit>`                                             |
| MySekai item | `sheet` | `/mysekai/material/<region>/<id>`, `/mysekai/fixture/<region>/<id>` |
| Story reader | `full`  | `/story/<region>/<kind>/<key>` (event, card, unit, character, live) |
| Model viewer | `full`  | `/model/card-<id>`, `/model/character-<id>`                         |

- A game notice (Now › News, Library › News) opens in the news layer (a `news` sheet): the
  notice's title as its name, an "Open in a new tab" link, and the game's own page framed under
  it (`src/lib/news/`). Only the game's web view hosts load in the frame; a notice linking to
  another site (X, YouTube, the official site) opens in a new tab
  (row mark ↗, › for the layer). A click with a modifier is left to the browser.
- Links to content use `LayerLink` (`src/lib/views`): a plain click opens the layer, a
  modified click (new tab) follows the URL. Its data is the page's own load, fetched with
  `preloadData` (also on hover or focus, ahead of the click).
- The unit layer shows the unit's profile and members, then its newest events (4), cards (4,
  one row of framed thumbnails) and songs (6), each with its count and an "All …" link to the
  Library's list of the unit, then its newest virtual lives (4, those any of the unit's own
  members appear in, through the list's `character` filter) and its unit story
  (`src/lib/server/loaders/units.ts`).
- The card layer ends with its actions in one row of chips, short words only: Owned, Compare,
  Favorite, Want (filled while on; the words stay), Share, then "<name>'s cards", which opens the
  character's card list. Side stories use the same chips. Owned adds the card at once (its Owned
  section appears to edit); on an owned card it opens the owned sheet's question instead, so one tap
  never takes a card out.
- The owned sheet (`OwnCardLayer.svelte`, from a list's Owned mark or an owned card's Owned
  chip): on a card not owned, the copy's controls (`CardDetailEditor.svelte`, the same as the
  Owned section's) start fully raised at master rank 0 (or at the copy kept from before), and "Add to
  owned" saves both, then the add-server sheet may follow; on an owned card it shows the copy
  ("Lv 60 · Trained · Side stories 2/2 · MR 2") and asks: Edit (the controls, Save)
  or Remove from owned (the copy is kept for a later add). Cancel or closing changes nothing.
  Its data comes from `/api/card/<region>/<id>/own`.
- Stats (`CardStats.svelte`) show the power and its three figures at any level (slider with
  −/+ and Max), trained or not, with any side stories read and any master rank 0–5; nothing is
  saved. They start at the owned copy for an owned card, otherwise fully raised at master rank 0.
  Below lg the conditions fold into one summary button ("Lv 60 · Trained · Side stories 2/2 ·
  MR 0", Adjust); from lg they stay open beside the figures. The skill section picks its level
  (Lv 1–4, the owned copy's level or the top one first) and rewrites the description.
- For an owned card, the card layer adds an Owned section (`MyCard.svelte`) before the chips: level
  (−/+, typed, Max), training, master rank 0–5, skill level and side stories, each saved at
  once, with the thumbnail as it now looks, the power they give against the fully raised power,
  and the running event's bonus at that master rank (`/api/now/<region>/event-bonus`). A figure
  the data cannot give is left out.
- Under its events, the card layer lists the gachas that pick it up, then "Also in N gachas":
  every other gacha whose pool holds it (`gachas/<region>/list?card_id=`), newest first, 10 at a
  time with "Show more" (`fetchCardGachaPage` in `src/lib/server/loaders/cards.ts`).
- The layer opens at once, before its data is in. Until then its body shows the page-change
  effect the visitor chose (`LayerLoading.svelte`): with the panel wipe, the panel with the
  layer's name fills the body, its stripes running and the bar under the name sweeping, and
  sweeps off once the content is in (0.4 s at least, so it never just flashes; the content's
  blocks rise as it leaves); otherwise the thin running bar along the top of the body over a
  placeholder, for as long at least.
- A view's own choices (a tab, a difficulty, the trained art) live in its URL query and change
  it in place, without a new history entry.
- The page under the layers keeps its own URL in the history entry: everything about the page
  (navigation highlight, header search) reads `pageUrl()`, never the address bar.
- The header's server code is the server of what is in view: the region in the address bar (a
  card, event… open as a layer or as the page, or `?region=`), else the chosen server.
- A reload shows the top layer's URL as the page, and drops the layers it now covers.

### Gallery

The card, event and gacha layers have a Gallery section: every image of the item
(`cardGallery`, `eventGallery`, `gachaGallery` in `@platform/sekai-domain`) as tiles at their own
aspect ratio on the lanes, each labeled briefly ("Full art · Trained", "Banner"); an image that
does not load drops its tile. Card images come from JP first, then the card's region; event
images from the event's region, then JP; gacha images from the gacha's region only. A tile opens
the `viewer` layer at that image (Back closes it): fit to the screen; wheel, pinch or a double tap
zooms (to 1:1), a drag pans; ← →, the arrow buttons or a swipe step through the gallery; Open
original (new tab) and Download (fetched, else the original opens). The gallery shows the card thumbnail as the bare file, without the frame (the one
exception to framed thumbnails).

### Reader and model viewer

- Reader modes: Text, Stage and, from 64rem, Side by side (the reader header's segmented
  control; saved in `localStorage` `neo_reader`; Side by side becomes Stage on narrow screens).
  Stage plays the chapter with `@platform/live2d-story-player` in a 16:9 box as large as the
  window allows (edge to edge on phones); a tap, Space or Enter goes on, ← → step lines. Under
  it: previous and next line, the line count, Skip (after asking, it plays the rest silently and
  ends the chapter, or stops before a movie ahead, as the game does), Hide (the
  text box; a tap brings it back), the log (the lines so far; choosing one plays from it, its
  speaker button replays the line's voice) and full screen. As in the game, a tap while Auto is
  on stops Auto, Auto is kept (`neo_reader`; it starts on its own only on the stage), Fast (a
  footer chip; the game's skip mode: moves at half time, text at once, no voices, going on by
  itself) stops on a tap, and Continuous (a footer chip on the stage) opens the next chapter when
  one ends. The stage follows the game client's own timings and rules (see the workspace
  `docs/game-data-knowledge/stories-virtual-live-mysekai.md`). Full screen
  covers the window (the browser's own full screen where it has one, landscape locked where it
  can), with the count, Auto, Voice, Log, Hide, Skip and close over the stage; on a touch screen
  held upright the stage turns sideways to fill it. Esc closes the Skip question, brings hidden
  text back, closes the log, then full screen, before it closes the reader.
  Side by side keeps the text left and a sticky stage right: choosing a line plays the stage
  from it, and the stage's line is the reader's current line (highlighted, scrolled to, saved as
  reading progress). Pixi, Howler and Cubism load only when a stage opens; the stage is
  destroyed and its sound stops when the layer closes or the chapter or mode changes. A failure
  (missing files, no WebGL) offers "Read the text". Animations Off turns off the text animation.
- Model viewer: Live2D and chibi share one full layer that fills the window: the name and
  costume with the kind choice on top; from 56rem (the view's width) the motion and expression
  lists left (with a filter), the stage in the middle, and the costume, background, zoom, Save
  and Share right; narrower, the stage fills the screen over a panel: Motion and Expression
  buttons showing the current item (Motion only for chibi), Costume (a sheet), Params, Transparent
  (an icon) and Save. Motion and Expression open a picker sheet over the lower 55 % (the stage stays in view,
  the scrim is clear): the list's name, a filter (across every set), the sets as chips (the
  chosen one in front) and a 3-column grid; a tap plays the item and the sheet stays open, so
  several can be tried. A chosen motion or expression downloads before it plays: the item turns
  current at once with the running bar along its edge (`aria-busy`), on the panel button too;
  a later choice replaces an earlier one still loading, and a failed one returns to the item
  that last played and says so for 4 s.
  Motions, expressions and chibi animations are grouped by their set and named by their
  gesture (`model-labels.ts`: `w-cute11-tilthead` is "tilthead · 11" under "cute"; a unit's
  face set takes the unit's name); costumes are named from their asset words ("School uniform
  01", "Leo/need April Fools 2026"), the current (`v2_`) models first and the first-generation
  ones under their own heading. Drag moves a model, two fingers or the wheel zoom, double-click
  resets; full screen where the browser has it. For Live2D the left column switches between
  Motions and Parameters (on phones, Params opens a sheet over the lower stage, and Transparent
  is an icon): every model parameter as a slider, grouped by body part (`groupParameters`:
  head, eyes, brows, mouth, face, body, arms and hands, hair and clothes, other; the models
  have no display names, so a slider is named from its ID, `ParamEyeLOpen` → "Eye L Open";
  generated `…_ArtMesh<n>` physics chains are left out), following the motion until moved;
  a moved one holds its value over motions and physics until its reset or Reset all, and a new
  model starts free. For chibi the Parameters column (phones: the Params sheet) holds Playback
  (play/pause, next frame of 1/30 s while paused, loop, flip, speed 0.25–2×) and sliders for the
  bones its skeleton has, by Face (eye size, mouth size) and Body (head tilt, body tilt,
  shadow size) (`chibi-controls.ts`): they move the bones on top of the animation's pose each
  frame in the stage's own ticker, hold over animations and costumes until reset, and stay on
  the device. The character's avatar and name in the header open a picker of every
  character by unit; choosing one opens that character's model with the same kind and
  background. Models belong to characters, not cards
  (neither the Live2D list nor `costume2ds` names a card), so the character page opens it and
  the card layer does not; `/model/card-<id>` still opens that card's character. From 64rem a third choice, Side by side,
  shows both stages in a row, each with its own motion picker (the expression is Live2D's); the
  costume, background, zoom and Save cover both, and Save writes one PNG, Live2D on the left.
  The choice is in the URL (`kind=both`, `chibimotion`); whether Side by side opens by default
  is remembered (`localStorage` `neo_model`). Below 64rem the viewer shows the single view it
  came from. Each stage frees its Pixi app when its model changes or it leaves
  (`src/lib/views/model/stage-slot.svelte.ts`).

### Player

One audio element plays for the whole site (`src/lib/audio`), and one sound at a time: the
player, a song preview and a story voice stop each other. The queue is kept on the device
(localStorage `neo_player`), never the position: after a reload the current item waits,
stopped, at its start. Lock-screen and media keys use the Media Session API.

- While something is queued a mini-player shows: on phones a 56 px bar above the dock
  (`--player-space` raises `--dock-space`), from `lg` the foot of the navigation column. A
  progress line, the jacket, the title and version (opening the player), play/pause and next.
  It is hidden on `/player` and while the player layer is open.
- The player is a content layer (a sheet, over whatever page is open; its URL `/player` is also
  a page for a direct visit or a modified click). It has no dock entry: what plays (version chips, seek bar, shuffle, previous, play,
  next, repeat off / all / one), then the queue (tap to play, move up or down, remove, clear).
- The song layer plays the chosen version's full song through it, skipping `fillerSec`, and can
  add the song to the queue. Choosing another version while that song plays switches at the
  same point; opening the layer never changes what plays. Every version is one row of chips
  above its player (its kind, or its singers where the song has several of that kind; the row
  scrolls sideways on phones, keeping the chosen one in view). The player is one card: a Full
  song / Preview switch across it, then a large play button
  in the unit's color, a heavier seek bar with a square handle and, for the full song, add to
  queue. The preview plays its clip through the same controls; switching to Full stops it.
- A Virtual Live's MC parts are `live/<liveId>-<part>` stories, numbered in setlist order. The
  reader shows them as text only ("MC n / total", voices per line), with no stage: the game
  plays them in 3D.

### Settings

- One full layer, six groups (server and language, spoilers, appearance, animations, time
  and reminders, local data) plus keyboard and about. Changes apply at once. Where the
  deployment offers sign-in, an Account group follows Support (see Account).
- Server and language also has My servers: the servers the visitor plays (chips, several at
  once, at least one stays; `neo_played_regions`). It is the visitor's own answer, never the
  server in view: the first visit saves the server in use and opens the welcome sheet, once
  (`WelcomeLayer.svelte`): one line on what the site is, a progress bar with a segment per step,
  then the questions, one at a time, each saved at once: "Which language?" (first, so the rest
  reads in it), "Which servers do you play?" (with Settings' per-server note), "Who is your
  oshi?" ("Now shows their newest cards and birthdays"; a tick on each chosen face, their names
  below; a "Use my oshi's color" switch puts the first oshi's color on the theme at once,
  on by default only with no oshi yet and the default theme, off restores the theme found) and
  "Which reminders do you want?" (Reminders' notice and switches, as in Settings; left out
  where notifications are blocked or unsupported, decided when the sheet opens). Back, Next,
  Skip; the last step's button is Start. Leaving the servers step makes the
  server in use one of them. Restore defaults leaves My servers alone.
- Server and language ends with a Welcome guide row (icon, label, ›) that opens the welcome
  sheet again over Settings, at any time.
- Picking a server puts it in the address bar at once, then loads the page's data, so a reload
  during the load keeps it. Open content layers (a card, an event…) move to the same item on
  the new server in place (the address bar follows); the page under them follows once they
  close.
- Support is asked for in the brand color (`SupportCard.svelte`, the brand background with
  brand-fg text, chamfered): a heart, then the donation buttons (Patreon, Ko-fi and 爱发电 from
  `PUBLIC_AFDIAN_URL`, each opening a new window; one button to `/support` when none is set).
  爱发电 comes first for visitors from mainland China: `/api/visitor/country` (never cached)
  passes Cloudflare's `cf-ipcountry` on, asked once per browser session. It tops Now as a band
  whose line is one slogan picked at random each page load (`src/lib/support/slogans.ts`; the
  ad-free ones only while ads run), and whose × hides it on this device for 30 days
  (`neo_support_hidden_until`, read before first paint by `src/app.html`, which sets
  `data-support-hidden` on <html>, so it never flashes). It tops Settings too, first in the
  section list, its title leading to `/support`, with Special thanks under the buttons.
- Special thanks (`SpecialThanks.svelte`): the people of level 4 at any site, with their pictures.
  On `/support` and Now it is a block with a 2 px `--supporter-4` border over `lanes`: on
  `/support` 72 px pictures, 3 in a row on phones and 5 on desktops; on Now, under what runs at the
  same time, 48 px (56 px on desktops) in a row that scrolls sideways on phones. Its title is the
  link to `/support`, and a tap anywhere on the block follows it. One person alone stands beside their name, larger. Settings' Support card
  has a `surf` panel with 28 px pictures. Without anyone it is left out. Now's comes with the page's
  HTML, so nothing moves (`loadTopSupporters`: the last list at once; the first, or one for an old list, within 300 ms); Settings asks `/api/supporters/top`.
- A supporter's picture (`SupporterAvatar.svelte`) is round, with a ring in their level's color in
  the block; without one, or when it does not load, their level's badge takes its place. The icons of
  the sites they support at follow the name (`SupporterName.svelte`), or sit at the picture's lower
  right corner in the block. Pictures come from `/api/supporters/avatars/<id>`, never from the
  sites, whose addresses name the account.
- `/support` adds "What you get" after the donation links: no ads while signed in from
  $5 / ¥30 a month (only while ads run), the badge, the name on `/support`, and for the top tier
  the name and picture on Now and in Settings.
- Ads (`src/lib/ads/`): manual AdSense units, never Auto ads, in three places only: Now, under
  what runs at the same time; a Library list, after its 8th row on phones and under the table on
  desktops; and the end of a card, event, song or gacha (page or layer). Each is a small "Ad"
  label with "Remove ads ›" (to `/support`) above a bordered box with 100 px kept for the ad.
  The publisher and one unit per place come from `PUBLIC_ADSENSE_CLIENT` and
  `PUBLIC_ADSENSE_SLOT_NOW|LIST|DETAIL`; a place without a valid unit renders nothing, and the
  ad script loads only once a box is on screen. A box AdSense leaves unfilled collapses. The
  ad-free perk hides the boxes and keeps the script out: `neo_entitlements`
  (`{ adFree: { until } }`, see My support) is read before first paint by `src/app.html`, which
  sets `data-ad-free` on <html>. `static/ads.txt` names the publisher.
- About shows the version and credits, and links to the update log (`/updates`). It and Support
  (`/support`) are plain pages with no dock entry, titled for screen readers only.
  `/updates` lists every release newest first (`src/lib/site-updates.ts`, words in `about.json`
  under `updates.<version>.*`) and marks the running version Current: each release adds its
  entry for the version it sets. `/support` shows the donation links the deployment sets
  (`PUBLIC_PATREON_URL`, `PUBLIC_KOFI_URL`, `PUBLIC_AFDIAN_URL`: only the provider's own https link, otherwise the
  section is left out), then the supporters, then following on X and contributing on GitHub;
  every link opens a new window. Me ends with a row to `/support`.
- The supporters are one list for Patreon, Ko-fi and 爱发电, which sekai-api makes
  (`GET /supporters`, `src/lib/server/supporters.ts`): one entry a person, also when they support at
  several sites and linked them here. After Special thanks come the levels under it as rows, highest
  first, each headed by its badge and name (`src/lib/support/tiers.ts`), then "One-off support" of
  the last 90 days, without pictures. Read at most every five minutes per server; a failed read keeps
  the last list and is tried again after 30 s. An answer from before any list stays out of the edge
  cache, except Now's. It streams in after the page (a
  placeholder keeps its place); without a sekai-api, or with nobody to show, the section is left out.
- From lg the layer has three columns: the section list (the section in view is marked; a
  click scrolls to it) with the count of changed settings and "Restore defaults" (confirms,
  then resets every setting, the server included; the interface language, My servers and
  local data stay),
  the settings, and a live preview built from the server's public schedule. Phones keep one
  column.
- Time: times show in the visitor's zone or the server's; dates in the interface language's
  way (Auto) or a fixed style (Y/M/D, M/D/Y, D/M/Y, D.M.Y, Y.M.D, Y年M月D日, Y-M-D: two rows of
  four); and the clock
  as the language has it (Auto), 24-hour or 12-hour. Every date and time goes through
  `src/lib/format.ts`, which reads them (`displayFormat`, `displayTimeZone`). Saved in
  localStorage: `neo_time_zone`, `neo_date_format`, `neo_clock`.
- Reminders: an event starts (on) and ends in 1 hour (on), for every event
  of the chosen servers; the oshi's birthday at midnight (on); the oshi's new card at release
  (off); and virtual live shows the visitor asked to be reminded of (off). They cover My
  servers' events and cards; notifications name the server. They are Web Push notifications
  that arrive with the site closed: once a reminder is on and the browser allows notifications,
  the browser subscribes (`src/lib/reminders/push.ts`, service worker `src/service-worker.ts`,
  registered only then) and the switches, My servers, oshi, asked-for shows and time zone go to
  sekai-api through `/api/push/*`; sekai-api plans each reminder from the public
  `/api/schedule/<region>` and sends it once (workspace
  `docs/cross-repository/web-push-reminders.md`). Every switch off removes the subscription.
  The service worker writes the words from strings the page keeps for it in the interface
  language (English otherwise), and a tap opens the reminder's page in an open tab or a new
  one. Under the switches, one line says these settings are kept on the server while reminders
  are on. Until the browser allows notifications every reminder control (these switches, a
  virtual live's Remind me and its show slots) is disabled and shown off, the saved choices
  kept for when it does, and a notice stands above them (`NotifyGate.svelte`): not asked yet,
  "Reminders need notifications from this site" with Allow notifications (the browser's own
  question); blocked, how to allow it in the browser's site settings; a browser that can't
  receive push (iPhone or iPad Safari outside the Home Screen), to add the site to the Home
  Screen first, which the web app manifest and icons make work. A failed sync says so in one line and is tried again on the next visit. The switches are
  saved in localStorage (`neo_reminders`).

## Motion

Neo moves like the game: expressive, rhythmic, a little showy. The rule is cost, not taste:
every effect must stay cheap (below), and every effect follows settings › Animations (see Levels).
Tokens are in `src/app.css`; effects live in `src/lib/motion`.

| Token             | Value                              | Use                                              |
| ----------------- | ---------------------------------- | ------------------------------------------------ |
| `--dur-press`     | 110 ms                             | Press-down                                       |
| `--dur-quick`     | 180 ms                             | Color and opacity changes, release               |
| `--dur-layer`     | 320 ms                             | Layer movement, sliding marks                    |
| `--dur-page`      | 280 ms                             | Page transitions                                 |
| `--dur-hit`       | 380 ms                             | Tap hit effects                                  |
| `--dur-wipe`      | 480 ms                             | Page-change wipe                                 |
| `--stagger`       | 40 ms                              | Delay between items revealed one after another   |
| `--m-ease-out`    | `cubic-bezier(0.2, 0.8, 0.2, 1)`   | Things arriving                                  |
| `--m-ease-in`     | `cubic-bezier(0.4, 0, 1, 1)`       | Things leaving                                   |
| `--m-ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | Marks that settle (chosen option, current entry) |

### Effects

- **Launch** (`src/app.html`, inline so it plays before anything else loads): on every load
  (Standard), or once per browser session (`sessionStorage` `neo_intro_seen`) when the
  visitor's own effects say so (see Levels). A panel in the theme color with
  slanted stripes fills the screen; four lanes rise and the judgment line draws; a note falls
  onto it and bursts; SEKAI and VIEWER slam in from either side; at ≈ 1 s the panel leaves to
  the left along its slanted edge, and the page's own entrance (rising blocks, wordmark
  letters), held until then, plays as it is uncovered. The page loads underneath the whole
  time, and the panel doubles as the loading screen: if the page is not ready at ≈ 1 s
  (the layout sends `neo:ready` once it has started and shown its language), the stripes run
  and notes keep falling onto the line until it is, for 10 s at most. Without scripts it leaves
  at ≈ 1.6 s. Any key or tap skips it (≈ 0.2 s). It is decoration only: `aria-hidden`, no focus.
- **Page changes** (`PageSweep.svelte`, timed by `src/lib/motion/page-sweep.svelte.ts`): a
  chamfered panel in the theme color, with slanted stripes, bright edges and the
  destination's name sweeps across the content area toward the entry chosen (later entry:
  from the left; earlier entry or Back: from the right). It starts the moment the visitor
  chooses, before the next page has loaded, and covers the area in 40 % of `--dur-wipe`; it
  holds while the page loads (half of `--dur-wipe` at least, so even a page that is ready at
  once shows the panel long enough to read its name), and the pages swap beneath it. If loading takes
  over ≈ 0.35 s more, the panel shows that it waits: its stripes run and a bar under the name
  sweeps back and forth. Once the new page is in place, the panel sweeps off (42 %) and the
  new page's blocks (`data-reveal`), held while it covered them, rise one after another
  (`--stagger`, at most 8). Another choice while it covers retargets it (new name, no new
  sweep). It gives up after 15 s. The content area reports `aria-busy` while covered. With
  slide or fade, for a change that only alters the query, and while the page's data reloads
  for a new server, a new language or reset settings (`trackLoad`), a thin bar runs along
  the top of the content area from the moment it starts, for 0.35 s at least (a still bar
  with reduced motion). The header, navigation and dock stay; the current-entry mark glides
  to its new place and its label pops with a spring. Opening or closing a layer is not a page
  change: no wipe and no bar (a content layer shows its own loading, see Content layers).
- **New results on the same page** (Library, Characters): the filter, chip, tab or
  character tapped shows as chosen at once (the controls read the address being loaded,
  `pendingUrl`), so a second tap builds on the first; the results under them
  (`data-results`) dim until the new ones are in. Choosing another character on Characters
  also dims the banner and the tabs, and a ring runs around the avatar tapped (still with
  reduced motion) until their page is in.
- **Tap hits** (`hit` action): pressing a navigation entry, a choice or a primary button
  bursts a ring and four diamond shards from the point of contact, like hitting a note. One
  short-lived element per tap, at most 6 at once.
- **Falling notes**: lane backgrounds (`NoteLanes.svelte`) drop short notes down their lanes
  in a loop, at most 8 at once; they pause off screen and in background tabs.
- **Theme changes** spread the new theme in a circle from the control that changed it.
- **Wordmark**: its letters slide in from a slant on the first load; hovering or focusing it
  sweeps a glint across "VIEWER".
- **Layers** rise from the bottom on phones (360 ms) and slide in from the right on desktops
  (320 ms); exits are quicker (≈ 220 ms) and ease in. A dragged layer leaves from where the
  finger let go. On entry, the top line draws from the left and the layer's blocks rise one
  after another; the close button turns on hover.
- **Search focus**: a judgment line sweeps under the field and the `/` key hint pops away.
- **Scroll**: the phone brand bar drifts and fades as it scrolls away, and blocks marked
  `data-scroll-reveal` rise as they enter the view. Both use scroll-driven CSS animations
  (no script) where the browser supports them, and stay still where it does not.
- **Press feedback** (`press` utility): shrink to 0.96 while held, spring back on release.
- **Choices**: the chosen mark of a segmented control slides to the new option.
- **Live effects** (`live`): on a running event's ranking, the Live mark's dot pings, a bar under
  the title fills toward the next check, moved places slide to their rows (`flip`, 600 ms), scores
  roll (900 ms) and changed rows flash; the chart's lines draw in, each newest point pulses and a
  light runs along the forecasts toward the end. The event header's and the Now hero's countdown
  (`Countdown.svelte`) shows hh:mm:ss under a day left, its digits sliding as they change, and
  presses harder as the end nears without ever pulsing in size (a beat each second was dizzying at
  the hero's size): under 6 h ON AIR blinks faster; under 1 h a bar under it drains over the last
  hour (in the Now hero it replaces the event's progress bar) and slanted stripes slide behind the
  header or hero (`UrgencyStripes.svelte`); under 10 min the stripes run faster; in the last
  minute the seconds are drawn large. While the event is on air the Now hero looks like a
  broadcast: its ON AIR sends waves from the dot beside three level bars, faint notes fall down
  the lanes behind the text and burst on the progress bar as on the judgment line, on its beat,
  the `now` one on the playhead as it pings (the `notes` switch, 5 notes, `StrikeNotes.svelte`),
  and a running thing's progress (`LiveBar.svelte`: the hero, each gacha of Also running) ends in
  a diamond playhead in `now`; every 2.6 s a light runs along the part gone and the playhead pings
  as it arrives, out of step from card to card. With the switch off the numbers, the bars and the
  playhead still update, without motion.

### Cost rules

- Animate `transform` and `opacity` only. The exception is the theme spread (a one-off
  `clip-path` on the View Transition snapshot).
- No blur, no large shadows, no filters, no animated layout properties.
- Infinite animations run only while visible: they pause off screen
  (IntersectionObserver) and when the tab is hidden.
- Effects that add elements remove them when they end and cap how many run at once.
- Check with Chrome's Performance panel at 4× CPU slowdown: page changes and layers must not
  produce tasks longer than one frame.

### Levels

Settings › Animations › Level (`src/lib/motion/fx.ts`):

| Level    | Effects                                                                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Off      | None: every duration drops to ~0 (`data-motion="reduce"`), layers appear in place                                                                                                                                                                                   |
| Subtle   | Layer movement, press feedback, sliding marks and a short fade between pages; no launch                                                                                                                                                                             |
| Standard | Every effect; the launch animation on every load, as the loading screen (the default)                                                                                                                                                                               |
| Custom   | The visitor's own: launch (off / once per visit / every load), page changes (panel / slide / fade / none) and a switch for each of tap hits, falling notes, color spread, rising content, wordmark, scroll effects, layer movement, press feedback and live effects |

- Until the visitor chooses a level, it follows `prefers-reduced-motion` (Off, else
  Standard); "Follow my device's setting" returns to that. Choosing Custom starts from the
  effects of the level in use.
- **Loading screens** (a switch under Animation speed): the launch animation and the page-change panel,
  together with a layer's loading panel. Off sets launch to off and turns the panel into a fade,
  which moves the level to Custom; the thin bar still shows a load. It is disabled while motion
  is off.
- **Animation speed**: 0.75× / 1× / 1.5×. Every duration and delay is multiplied by
  `--motion-scale` (4/3, 1, 2/3), in CSS and in script.
- The head script in `src/app.html` applies all of it before first paint: `data-motion`,
  `data-fx` (the switches that are on), `data-page`, `data-intro` and `--motion-scale` on
  `<html>`. Its level table must equal `levelFx` (`fx.test.ts` checks). CSS keys each effect
  to `data-fx~="…"`; script asks `fxOn()`.
- Saved in `localStorage`: `neo_motion` (level), `neo_fx` (custom effects), `neo_speed`.
- Meaning never depends on motion.

## Keyboard

- Every control is reachable with Tab in visual order; a **skip link** leads to the main
  content. The focus ring is a 2 px `hi` outline (inside the shape on chamfered elements),
  shown for keyboard focus only.
- Choices among a few options are radio groups: one tab stop, arrow keys and Home/End move and
  choose (`Segmented.svelte`).
- **Shortcuts** (desktop). Every shortcut is an established web convention or follows a visible
  order, so it means the same in every interface language; never a letter taken from an
  English word. Single keys are ignored while typing in a field and while a layer is open, and
  settings › Keyboard turns them off (WCAG 2.1.4; `localStorage` `neo_shortcuts`).

  | Keys            | Action                                                       | Basis                  |
  | --------------- | ------------------------------------------------------------ | ---------------------- |
  | `/`             | Focus the search field                                       | GitHub, YouTube        |
  | `Ctrl K` / `⌘K` | Focus the search field (also with single keys off)           | Slack, Discord, Linear |
  | `1`–`4`         | Go to an entry, in the order of the dock and side navigation | Visible order          |
  | `?`             | Show the keyboard shortcuts                                  | GitHub, Gmail, YouTube |
  | `Esc`           | Close the top layer                                          | WAI-ARIA dialog        |

  These are all the global shortcuts. A key that only makes sense in one place works only
  there and is listed in that place (for example `←` `→` for the previous and next item in a
  detail layer). The side navigation shows each entry's number on hover and focus; the shortcut
  list is a layer reachable from settings and Me.

## Touch

- Targets are at least 44 × 44 px (40 px tall inside dense groups).
- Hover styles exist only where the device can hover; nothing depends on hover.
- Tablets are touch devices first, whatever their width: from lg they get the wide layout,
  never mouse-only behavior. Width decides layout; the input decides interaction. Keyboard
  hints (the search field's `/`, the side navigation's number keys, the reader's key line)
  hide on screens with no fine pointer (`touch:hidden!`, the `touch:` variant, `not (any-pointer: fine)`), and
  appear when a trackpad or mouse is attached.
- Every tap shows while it is held, at every animation level: a held link or control fades a
  little (`:active`, app.css), on top of the press shrink and tap hits when those are on. No
  tap highlight flash.
- Anything a tap starts that waits on the network shows it from the moment of the tap: the
  wipe, the running bar, a layer's loading panel, or the control's own busy state ("Show
  more", Save as image, a song preview or a story line's voice while it buffers).
- What a control shows changes at once; what depends on the network keeps describing the data
  it shows until the new data arrives (dimmed meanwhile): the song pick's rows keep their
  difficulty badge, and after a server change Me shows its loading state, never the previous
  server's cards.

## Text and languages

- Every visible string comes from `packages/i18n-source/sekai-viewer-neo/common.json` (English
  source) or the shared catalogue (`packages/i18n-source/shared/shared.json`); `pnpm i18n:check`
  verifies the keys.
- Neo's strings are not synced to the translation repository yet; until they are, other
  languages show Neo's own strings in English. Add `sekai-viewer-neo` to
  `scripts/i18n/sync.mjs` before Neo goes to production.
- The interface language, theme mode and server use the cookies shared with the other sites;
  the accent and motion settings are Neo's own (localStorage). The inline script in
  `src/app.html` applies them before first paint.

## Game content

- Card thumbnails always show the frame, the stars and the attribute (`CardThumb`), except in
  a card's Gallery. Card art
  comes from the JP asset bucket first, then the card's own region (cards released only
  outside Japan). MySekai images always come from the JP bucket, whatever the region.
- With `PUBLIC_COMPOSED_CARD_THUMBNAILS=true`, a thumbnail is one picture composed on the server
  (`/img`, `@platform/image-composer`: the art, frame, stars and attribute in one request, so the
  frame arrives with the art); if it fails, the layers draw it as above. The card layer's Share
  and its link preview (`og:image`) use the composed landscape card. `/img` reads the art from
  `SEKAI_REMOTE_ASSET_BASE_URL` (an absolute storage URL), answers 404 while the flag is off and
  sends no-store on every error.
- Where the visitor has described an owned card (Me › Owned, a card's Owned section), its thumbnail adds the
  level bar and the master rank diamond, as the game draws them.
- A 3★ or 4★ card that comes already trained (`initialSpecialTrainingStatus: "done"`,
  `trainedOnly` in `@platform/sekai-domain`) has only its trained art: thumbnails and the card
  layer always show it, with the trained stars, and the card layer offers no art choice.
- Unit filters use unit icons, not logos (logos are for the character profile's unit rows): one row of icon-only chips (the unit's name is the
  chip's label and tooltip), on every screen size. On phones the type chips (events, virtual
  lives) are one row too, in small text; a row that still does not fit scrolls sideways.
- Every character filter or choice (cards, costumes, stamps, character missions, and any list
  added later) is the avatar picker grouped by unit (`CharacterPicker`), never a dropdown: one
  scrolling strip on phones (centring the one chosen character: at once on arrival, gliding on
  each choice), the unit groups wrapping wider. Cards take several characters;
  costumes and stamps one (the API matches a single character there); character missions
  always one (tapping the current character keeps it).
- On the Characters page the picker marks the visitor's oshi with a small `hi` ★ square on the
  avatar's corner (the same star as the oshi button), and names them "… (My oshi)".
- A character's track (Characters › profile, from `lg`; `CharacterTrack.svelte`): the last year and the
  next month as two lanes, new cards as short notes (cards out the same day share one) and the
  events with the character on their banner as long notes, NOW as the judgment line. Each note
  is a link that opens its card (the first of the day) or event as a layer; hover or focus shows
  a tooltip (rarity and name of each card and the day; the event's name and period), opening
  inward near either end.
- The attribute filter narrows events by their deck bonus attribute (an event whose bonus
  covers every attribute matches each), in the Library's events list and in All.
- These list filters (events `attr`, virtual lives `character`) need master-api with #223;
  older servers ignore them and return the whole list.
- Characters: wherever a character is named, their round avatar (`CharAvatar`) comes with the
  full name where it fits, with the given name (`character.short.N`: Ichika, Saki, Miku) where
  only that fits, and alone where neither does, with the full name in its alt text and tooltip
  and for screen readers; a name is never cut short. Family names are not a short form:
  siblings share them. One character is a `CharacterTag` (a name that does not fit drops to a
  clipped second line, so it tries the full name, then the given name; `whole` in table cells,
  whose column grows to the full name; `nameFrom` to show the name only from a breakpoint;
  `stack` puts the name under a large avatar, as on unit and oshi tiles). Several on one line are
  a `CharacterList`: full names when the whole line fits, given names when that line fits
  (both measured as the room changes), otherwise the avatars alone. `Segmented` options take a
  `character` and a `shortLabel` and follow the same rule (Now's oshi tabs). Plain text stays
  where an avatar cannot go or adds nothing: headings and titles, sentences (reminders,
  confirmations), story speaker names, the search history's labels. The 26-character pickers,
  the story cast filter and a song's overlapping singer avatars are already the narrow case.
- Anything the game has an icon for (units, attributes, skills) is never written as text
  alone: where room is tight the icon stands alone, with the name as alt text and tooltip;
  where there is room the icon comes before the name, in sentences and summary lines too
  (`AttrIcon`, `UnitIcon`). A color dot is no substitute. On phones list rows, filters and
  table cells show the icon alone; from sm the name follows it.
- Birthday is written "BD" in labels (rarity, gacha kind, upcoming tags, oshi lines);
  sentences such as reminders keep the word.
- Region-exclusive content is labeled "Exclusive", never "Limited".
- Settings › Spoilers has one switch, "Show what isn't out on your server yet" (off by default,
  the `neo_unreleased` cookie, read only in the browser: see Edge caching), covering both cases below; there is no
  separate switch for JP content.
- Content early in the chosen server's data (cards, songs, costumes, events): off, the server
  leaves it out of every list (no `spoiler` on the request; gachas and virtual lives are
  announced ahead in the game and always come). On, lists include it and each such item carries
  a dashed "Not out yet" badge (`NotOut`), on rows, tiles and its own page, so it is never
  mistaken for released content (`src/lib/spoilers.ts`). An event counts as out from its start.
  A direct link still opens the item. Responses shared by everyone (`/api/schedule`,
  `/api/me/*/cards`) always include it and filter in the browser.
- JP content not out on the chosen server yet (servers other than JP): a JP card, event or song page, or its story, that the chosen server does not have yet
  (or has with a later date) folds into "Out on JP first" with "Show anyway" (`JpFirstFold`,
  `/api/available/…`). The check runs in the browser; server-rendered pages never fold.
- Game data shaping and formulas (power, skills, gacha rates, event points, schedules) live in
  `@platform/sekai-domain`, with tests; the app's loaders call it.
- Shared content parts live in `src/lib/components/content/`: `CardThumb`, `CharAvatar`,
  `CharacterTag`, `CharacterList`, `UnitIcon`, `AttrIcon`, `Button`, `Chip`, `Empty`, `ListCount`, `RowList`, `Tabs`, `Section`, `SheetBody`, `StatTile`, `Hero`,
  `OnAir`, `KeyArt`, `EventArt`.
- Figures and skills carry the game's own marks where it has them: the total power microphone
  (`thumbnail/total_power`) and the skill-type icons taken from the game's UI
  (`src/lib/assets/game-icons/`), in `StatTile` before the value.
- Key art (`KeyArt`; `EventArt` for events) is laid out as the game's banner: the screen
  picture, which carries the characters, fills the right three quarters (from its top for
  events, its middle for gachas), the left fades into the surface (or `hero`) with the logo (a
  gacha's banner) on it. It tops the event and gacha layers and the Now hero, as a band of its
  own: the badges, title and dates follow below it, never on the picture. With neither picture
  it collapses.
- A gacha's Cost is one row per kind of pull at every width: its name on the left, each way to
  pay on a line of its own on the right (the item's icon, then the amount), with no "or" in view.
- Now › Upcoming lists what has not started yet, soonest first and at most 8 rows (what runs now
  and when it ends is in the hero and "Also running"): event starts, gacha starts, Virtual Live shows, card releases, song releases and birthdays (45 days, opening the character); items of
  one kind at the same time share a row (the names, then "+N"). Events, cards and songs not out
  yet are listed only when the spoiler switch is on.
- Now ends with News (the server's five newest notices already out; "All news" opens
  Library › News) and Game versions (every server's app,
  data and asset versions from `versions`, the server in view first). Both stream in after the
  page; News shows a failure line, Game versions disappears when unread.
- The character page opens on Profile (tabs Profile, Cards, Songs, Story, Events; no `tab` is
  Profile): the character's trimmed art (`character_trim`, JP bucket; contained, never cropped;
  beside the rest from lg, above it on phones), the name in the server's language with its
  reading as ruby and the English name when it differs, the introduction, then a two-column
  list: the unit's logo and a Virtual Singer's support units' logos (each a row of its own,
  linking to the unit), character color (a dot and its hex), and the profile's facts (empty ones left out; the game's text-box line breaks joined). It ends
  with the self-introduction story. Body measurements are not shown.
- The character page's Cards tab is a grid of framed thumbnails, each with the card's marks
  (`CardMarks`, `fill`) under it: Owned, Compare and Favorite, as in the card list. Phones keep
  four across and leave the card's name out (the thumbnail names it for screen readers); from
  sm the tiles widen to 7.5–8rem for the marks and from lg the name shows under the art.
- Event › Ranking: "Top 100" (place, the player's leader card, name, score and, while live, the
  gap to the place above; 10 rows at a time) or "Borders" (every border the server's data has,
  with points per hour while live), then "Over time": a chart of up to 5 chosen ranks (T10,
  T100, T1000 and T5000 by default; `?chart=`; Clear leaves none, `?chart=none`), each graph
  fetched when chosen, with a dashed
  forecast to the end while live, from earlier events of the same type and length
  (`ranking-forecast.ts`; a bracket at the end for the range that held about 80 % of finals in a backtest; World Link events
  and the first 10 % keep a straight line at the recent speed).
  The chart's time range: All, 3 days, 1 day or 6 h (`?span=`; by default 1 day on phones and
  All from `lg`). A range keeps NOW at three quarters of its width while live (the forecast's
  next stretch in view) or ends at the event's end; dragging sideways moves it within the event;
  the scores scale to what is in view, ticks are days from the start or hours of the chosen time
  zone, and the final's bracket shows when the end is in view.
- Under it, "Compare events" lays one rank (`?crank=`, T1000 by default) of up to 4 other events
  (`?compare=`, marked A–D) over this one's, on a shared axis: time since each event's start
  (D1, D2…) or, with Time left (`?cmode=left`), back from each end ("2d", End). This event is the
  solid `hi` line; the others are thinner ink lines, each with its own dash and its letter at its
  end. A row per event gives its score at this event's latest point while it runs ("At this
  point", NOW marked on the chart), else its final, and how far it is from this event's (±%);
  × removes it, the name opens its ranking. "+ Event" suggests events of the same type and unit
  (filled up with the same type), newest first, and searches by name
  (`/api/ranking/<region>/events`, only events that have begun).
- While an event runs, its ranking is live (`live-ranking.svelte.ts`): a Live mark by the title,
  a countdown to the next check on the right ("Next 0:42", the snapshot's time as its tooltip),
  in step with the bar under the title, and every minute while the tab is visible a check
  for a newer snapshot (`/api/ranking/<region>/<id>/latest?after=`, 204 when none). A newer one
  updates the list and the chart in place: places follow the player (by name) to their new
  rows with ▲n / ▼n until the next update, changed scores roll to their new values and flash
  once, borders roll and flash, and each chosen line gains the new point. Motion: see Live
  effects.

## Local data

What the visitor collects stays on the device (`src/lib/local`), and follows a signed-in account
(see Account): oshi, favorites (cards, songs,
stories), the compare list (3 cards at most), reading progress, recently viewed, the last search
(`lastFind`, the Library's query), the event planner and live reminders, and for each server
what its game account holds (`accounts`): owned cards and the visitor's copy of each (level,
training, master rank, skill level, side stories read), wanted cards, crystals and song clear
marks. The player's queue (`neo_player`) is kept too, outside the backup.
Settings › Local data exports it as a backup file and restores one by merging, never by
overwriting: dated records (a card's copy, a clear mark) keep the newer one, lists join, and
crystals keep what is on the device.

- An account is the server's in use where Me and Now show it (Me's server chips switch it), and
  the server of what is in view in a layer: a card's Owned mark and section and Want, a song's clear
  marks, an event's bonus and team, a gacha's pool. A change made before the data is read
  waits for it and is worked out on top of it. Bulk add goes to the account of the page under
  it (Me's `?region=`).
- Marking a card owned or wanted, or giving a song its first clear mark, on a server that is not
  among My servers asks once in a sheet (`AddServerLayer.svelte`): "Do you play on TW?", what
  the visitor just did there (owned, wishlist or clear), and that adding it puts that account on
  Me and in reminders while the mark is kept either way; "Add TW" or Not now. Not now is kept (`neo_declined_regions`) and that server is never
  asked about again; closing the sheet without answering asks again next time.
- Storage is IndexedDB `neo_local` (store `data`, one row `{key, value, updatedAt}` a key, and
  one, `syncBase`, for the account sync), opened at `LOCAL_DB_VERSION` (`local-db.ts`); a change of the stored shape raises the version
  and migrates in `onupgradeneeded`. On the first visit with it, what localStorage held under
  `neo_local_*` moves in and those keys go. Where IndexedDB cannot open (private modes), the
  data stays in localStorage. Other tabs hear changes over the `neo_local` BroadcastChannel
  (the `storage` event in the fallback). Changes made before the data is read (a page recording
  a view as it opens) are made again on top of it.
- A card the visitor owns but has not described counts as fully raised (top level, trained,
  both side stories, top skill level) at master rank 0. Power counts the level, training and
  the side stories read; master rank counts only in event bonuses (its own power needs master
  data the API does not serve). `maxLevel` is the cap before training; the power table runs to
  the cap after it.
- Clear marks go none → Clear → FC → AP → none with each tap (`ClearMark`; unmarked is a faint
  dashed C), in the song layer under the difficulties (labeled "My clears", with the one-time
  `clears` tip until the first tap) and in Me › Clears. `ap` is their only color of their own.

While the compare list holds cards, the compare tray (`CompareTray.svelte`) stays on every page
and over layers: above the dock on phones, at the bottom right from lg. It shows three slots
(framed thumbnails, the newest pops in; a fourth card pushes out the oldest), "Compare n/3", which
opens Me › Compare, and × to clear; tapping a thumbnail takes that card out. Pages and layers leave
room for it (`--compare-space`). It hides where Me already shows the comparison (its Compare tab
on phones, Me on desktops).

With more than one of My servers, Me
shows a chip for each above its tabs; a tap switches the server. Me has six tabs on phones: Favorites, Owned, Want, Clears, Compare and History; desktops leave
Compare out (it has its own column). Want holds the visitor's crystals (± a ten-pull), each
running gacha that holds wanted cards with the chance of at least one with those crystals
(likeliest first), and the wanted cards no gacha holds now. Clears shows each difficulty's AP,
FC and Clear share, then the chosen difficulty's songs, hardest first, filtered to all, not FC
or not AP.

On Now, a band above the event (`ap`, chamfered) says when a running gacha picks up a wanted
card, with the time left and the chance with the visitor's crystals; it leads to Me › Want. Your
oshi shows one oshi at a time (tabs when there are several): the newest card, cards and 4★
owned against released, the 4★ still missing (each with Want), card stories not read, the event
bonus and the birthday. Favorite songs plays them as one queue, in order or shuffled.

Me › My oshi is edited where it is: "+" opens a sheet with the 26 characters by unit (a tap adds
or takes out, saved at once), and each oshi has a remove button that asks once before taking it
out. Tapping an oshi's avatar still opens the character. The empty oshi box on Now opens the same sheet.

## Account

Where the deployment sets `PUBLIC_OIDC_ISSUER_URL` and `PUBLIC_OIDC_CLIENT_ID`, a visitor can
sign in with Keycloak (realm `sekai-viewer`, public client `sekai-viewer-neo`) and their data
follows the account (`src/lib/account`). Without them nothing of this shows.

- Entry points: Settings' Account group, after Support, and the first row of Me › Settings, both the
  same row (`AccountRow.svelte`, 56 px). Signed out: "Sign in" (Keycloak's own page also offers
  to register). Signed in: the name, one line for the sync (Syncing…, Synced at 12:34, or
  "Couldn't sync · Retry", which makes the block a retry button) and "Sign out". A sign-in that
  comes back without one says so on the row once. No header entry.
- Keycloak's pages wear Sekai Viewer's look (the `sekai-viewer` theme in `sekai-k3s-infra`, which
  copies the default palette above: change both). Sign-in passes Neo's language on (`ui_locales`).
- Passkeys: Keycloak's sign-in page takes a passkey or the password. While signed in, Settings'
  Account group has a row "My passkeys" (`PasskeysRow.svelte`), to Keycloak's own page
  for adding and removing them, which links back to the page the visitor left. Not in Me.
- Sign-in is the Authorization Code flow with PKCE (S256), entirely in the browser: a top-level
  visit to Keycloak that comes back to the same page with the answer in the fragment
  (`response_mode=fragment`), so no request carrying it reaches the server or the edge.
  `src/app.html` takes the fragment out of the address bar before SvelteKit starts. The access token stays in memory; the
  refresh token, the ID token, the name and a random ID of the sign-in are kept in localStorage (`neo_auth`), so the
  visitor stays signed in across tabs and visits until the Keycloak session ends; a sign-in in
  progress keeps its verifier, state and nonce in sessionStorage. Sign out ends the Keycloak
  session and comes back; the data on the device stays.
- What follows the account: every local data key (Local data) and the account-level settings
  (time zone, date format, clock, story text size, reminders, My servers and the declined
  servers). Look, animations, speed and shortcuts stay per device. The account keeps one
  document, each key with the time it last changed (IndexedDB rows' `updatedAt`;
  `neo_settings_at` for the settings), and an `id` that names this copy of the data. Raise its
  `version` (`SYNC_VERSION`) with every new key, setting or accepted value: a page of an older
  version leaves a newer document alone instead of writing it back without what it does not know.
- When: on sign-in, on every load while signed in, 2 s after the last change in a row, at once
  when the tab hides with a change waiting, and when the tab comes back after a minute or more.
- Conflicts: a device's first sync with an account joins both like a restored backup (lists
  join, the newer dated record wins, reading keeps the furthest line, a setting keeps the
  device's value), so nothing is lost. After that each side is compared with the base, what both
  held after the last sync (row `syncBase`), and the changes join item by item
  (`sync-merge.ts`): cards marked on two devices both stay and removals follow. Only an item both
  sides changed goes by time (the newer one; a change beats a removal; reading only goes on).
  Without a base of this account and this `id` both sides join as on a first sync, so nothing is
  taken for removed by mistake.
- The base is never ahead of the data: one transaction saves it with the values it matches and
  every change here not saved yet, and only if no other tab has written the base since it was
  read (`mark`). It also holds a document on its way to the account (`pending`), so a write
  whose answer was lost is recognized on the next read.
- One tab syncs at a time (Web Lock `neo_sync`), after taking what the other tabs saved. Every
  write names the revision it read; a write in between from another device answers 409 and the
  sync reads again. Clear local data signs this device out first and drops the base in the same
  write as the data, so the account keeps its copy.
- Settings' Account group ends with "Delete my synced data" while signed in
  (`DeleteSyncedRow.svelte`): it asks once in place, deletes the account's document and signs
  out; the device keeps its data. A failure keeps the sign-in and says so, with Retry. Another
  device that has synced under its sign-in (the base names it, `signInId`) finds its copy gone, or
  another `id`, signs out on its own and keeps its data instead of sending it back. Signing in
  again starts a new document or joins the one there, as on a first sync. The Keycloak account
  itself stays. One case is left: a device that stopped before it saw its very first write
  answered cannot tell a deletion after that, and sends its data again.
- The browser sends the document through Neo's `/api/account/data` (never cached) to
  sekai-api's `/me/data`, which checks the token and keeps it (workspace
  `docs/cross-repository/account-sync.md`).

### My support

What supporting the site brings a signed-in visitor (`src/lib/account/supporter.svelte.ts`; the
levels, sources and rules are in the workspace `docs/cross-repository/supporter-ad-free.md`).

- The badge (`SupporterBadge.svelte`): a crystal with a heart, one shape in four fixed colors by
  level. It stands beside the visitor's name in `AccountRow` and at the tier headings of
  `/support`; read aloud it is "Supporter Lv. N".
- Settings' Account group has a "My support" row after the name (`MySupportRow.svelte`), with the
  end date while support runs. It opens the `supporter` sheet (`MySupportLayer.svelte`): the badge,
  level and end date (without support, the way to `/support`), then "My tickets", then "My supporter
  accounts", a row for each site the deployment can link, and, once one is linked, a switch that
  keeps the visitor off the public supporters (`HideRow.svelte`).
- One-off support gives a ticket (`TicketRow.svelte`): its days and the date to use it by. "Use"
  asks once in place; "Get code" shows a code to copy and give away until the sheet closes, and
  "New code" asks before it replaces one.
  The code field (`RedeemRow.svelte`) ends the list and is always there. After a use the focus is
  on the level's row, which says what the visitor now has, unless it is on another control.
  `/redeem`, named in the messages that carry a code, opens the sheet over Me; signing in from the
  sheet comes back there.
- A row (`LinkRow.svelte`) links in place. Patreon asks on its own page and comes back to
  `/link/patreon`, which finishes the link and returns to the page the visitor left, with the
  sheet open. Ko-fi asks for the visitor's email there and 爱发电 for an order number; each then
  gets a code to type in. The line after "Send code" never tells whether that supporter exists.
  Unlink asks once in place. A failure is said under its row, Patreon's above the list.
- sekai-api's answer is kept as `neo_entitlements` (`{ sub, level, until, adFree, sources }`): read
  on sign-in and on every load, with a finished sync once it is five minutes old, and after a
  link, an unlink or a used ticket. It goes on sign-out and with Clear local data, and is only shown to the account
  it was saved for. It decides what this browser shows; sekai-api checks every perk itself.
- The browser asks through `/api/account/entitlements`, `/api/account/links…`,
  `/api/account/tickets…` and `/api/account/supporter-list`, which forward its token to sekai-api and are never cached.

### Vote

- `/vote` shows the latest 20 polls that opened (`src/lib/views/vote`): open ones with the time left,
  then, for a visitor without support, the ways to sign in and to `/support`, then closed ones. Each
  option has its count and share, drawn as a `brand` bar behind it (transform only).
- Everyone sees the counts. The page and `/api/polls` are the same for everyone (`ranking` tier); an
  open page asks again every minute while visible. Votes just cast are added here, and that
  poll's counts are kept in the tab (`kept-counts.ts`) until the edge's can hold them.
- A supporter has 1, 2, 3 or 5 votes in each poll by level and gives them out with − and + (with one
  vote, by pressing an option), then sends them together. They can be changed until the poll closes
  and stay when the support ends. Own votes go through `/api/account/votes…`, never cached;
  sekai-api checks them.
- `/support` (What you get) and My support link here.

### Admin

- `/admin` is for users with the Keycloak realm role `neo-admin`. The page is the same for everyone;
  sekai-api checks the role on every request, and anyone else reads that the page is for admins.
  Settings' Account group links to it when the access token names the role (`AdminRow.svelte`).
- Four tabs (`src/lib/views/admin`). Tickets: codes that were not delivered (only when there are
  any), a search by anything a payer can name, a ticket made by hand. Polls: a form that opens in
  place (`PollEditor.svelte`), one language's texts at a time over the English as placeholders; an
  option with votes stays, and times are in the zone of Settings › Time. A form stays open while
  another tab is. Supporters: everyone on the public list, with "Hide" and "Show"; someone who hid
  themselves has no button. Record: every change.
- A row (`SupportTicketRow.svelte`, `MemberRow.svelte`) works in place like those of My support:
  "New code" on an unused ticket shows the code once, "Take back" and "End" ask first.
- The browser asks through `/api/account/admin/…`, which forwards only the listed requests to
  sekai-api's `/admin` and is never cached.

## Edge caching

Neo runs on one origin in Europe behind Cloudflare, so the edge answers almost every request
(`src/lib/server/page-cache.ts`; the tiers, zone rules and purge are in
`docs/viewer-implementation/helm-deployments.md`, Neo edge caching).

- Every URL renders the same for every visitor: the server reads no cookie and no request
  header that changes the answer. The one exception, `/api/account/…`, forwards the
  visitor's token and is never cached (see Account). `/link/patreon` renders the same for all too,
  but is not kept: its query is one visitor's. The interface language, theme and motion apply in the browser.
- The server and Settings › Spoilers stay in their cookies, which only the browser reads. A page
  or endpoint whose answer depends on one reads it from its URL instead (`src/lib/view-query.ts`):
  `?region=` where the path names no server (Now, Library, Characters, Me, the model viewer, the
  Library's "Show more"), `?spoiler=1` where unreleased content changes the answer. The defaults
  (JP, spoilers off) are never written, so most visitors share one URL.
- The browser adds them: the inline script in `src/app.html` replaces a page's URL before first
  paint; links get them as the pointer, a finger or the focus reaches them (before a preload),
  `navigate`, layers and the browser's own `fetch`es use `viewHref`; a change of either setting
  replaces the page's URL, which loads its data again with the layers left open. A server a
  shared link names wins on the URL the visit opened on, until the visitor picks a server (the
  saved one included) or goes elsewhere; every other URL, an older history entry included, takes
  the visitor's. The header and Settings › Server show the server in view, so a pick always
  switches.
- A route that starts reading either parameter joins `regionQueryRoutes` or `spoilerQueryRoutes`
  (and the copy in `src/app.html`; a test compares them); in development a route outside the
  lists fails when it reads one.
- A deploy purges the host's pages by cache tag. A page of the previous build that is still handed
  out reloads itself past the edge (`#neo-build-skew` in `src/app.html`).
- Only complete answers are kept: a load or endpoint that renders a fallback for a failed request
  (`optional`, `skipEdgeCache`) or meets an error sends `private, no-store`.

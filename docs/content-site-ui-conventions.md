# `content-site` UI Conventions

This document records the current UI architecture and styling rules for `apps/content-site`.
Follow these rules before introducing new page-level patterns, daisyUI overrides, or shared Svelte UI.

## Styling Stack

- `content-site` uses Tailwind CSS 4 with `daisyui`.
- Shared app-level CSS lives in `apps/content-site/src/app.css`.
- Shared Svelte UI is consumed from `packages/ui-shell/src`.
- Image preview components use the public `@platform/ui-shell/image-retry` subpath for their shared retry controller. `AssetImage` defaults to `STATIC_ASSET_RETRY_POLICY`, which appends one `__image_retry` query parameter before any fragment and uses cancellable same-origin `HEAD` classification with `cache: "no-store"`. Callers handling signed GET URLs may pass `SIGNED_GET_RETRY_POLICY`; it preserves the canonical URL byte-for-byte, skips `HEAD` probes, and is forwarded to interactive preview loading. Both policies use base retry delays of 300ms and 900ms with positive-only bounded jitter up to 20% (300–360ms and 900–1080ms); deterministic controller tests may inject the random source through constructor options, while normal callers use `Math.random`. Stale request snapshots and disposal prevent old callbacks from changing current image state. There is no global concurrency limiter; each controller owns its own retry timers and probes.

### Theme initialization

`apps/content-site/src/app.html` synchronously reads and validates the saved theme name/mode and, for `auto`, the system dark preference before SvelteKit head/styles/hydration run. It sets `data-theme` and the `dark` class early to prevent a light-to-dark first-paint flash. `+layout.svelte` must use the same storage keys and validated values (`default`/`sakura`/`mint`; `light`/`dark`/`auto`), and theme storage reads/writes must tolerate unavailable `localStorage`.

### Filter guides

- Opening filters never asks about a guide: the filter action opens the dialog directly, first use included. Cards, Songs, and Virtual Lives put a **Guide** button (`mdi:help-circle-outline` with the `filterGuide.openLabel` text, 48px tall) before the close button in the filter dialog header; it calls `start()` on that page's `FilterOnboarding.svelte`. The page checks `available()` as it opens the dialog and hides the button when no `[data-filter-guide]` target is rendered, so it never does nothing. Events and Gachas have simpler filters and no guide. Nothing about the guide is stored; the old per-catalogue `content_site_filter_guide_seen_<scope>` flags are no longer read or written.
- The guide uses `OnboardingDialog.svelte` above the open filter dialog. Target real controls with scoped `data-filter-guide` markers, scroll them into view without changing selections, and leave the filter dialog usable after the guide finishes or closes.
- Cover each available filter control. A grouped step must highlight the complete group it describes, not one field with instructions referring to unhighlighted fields. Include conditional controls when visible and explain their prerequisite in the enabling control's step without changing the user's selections.
- Keep guide copy in the external `common` namespace. The site-wide tour does not include filter steps: they need the filter dialog open, so the guide stays inside it.

### Getting-started tour

- A first visit never opens the tour by itself. About 1.5 seconds after hydration, `OnboardingInvitation.svelte` shows a small daisyUI `card card-border` without moving focus or adding a scrim; a separate visually hidden polite live region announces only its title and message, so the buttons stay outside it. From `64rem` the card sits bottom inline-end beside the back-to-top button, with its text and close button above **Maybe later** and **Start**. Below `64rem` it is one compact row just above the quick navigation bar, with the bar's inline insets (`--content-site-quick-nav-gap` or the safe area), so it spans the bar's width at every size up to the breakpoint and never narrows: the title (clamped to two lines) takes the free space at the start, with **Start** and close at the end. The message stays in the DOM as `sr-only` (still the card's description and announced by the live region), and the close button is the "later" choice there. The card never moves. While it is rendered it sets `data-onboarding-invitation` on the root; below `64rem` `app.css` then lifts the back-to-top button above it with `translate` by `--content-site-onboarding-invitation-height` plus 0.75rem (a 150ms transition, none under `data-low-motion` or `prefers-reduced-motion: reduce`) and adds the same height plus 0.75rem to the main area's bottom padding, so the last content can scroll clear of it. Both return when the card is gone. **Start** opens the tour; **Maybe later** and the close button store the same seen flag as the tour. The settings menu's tour action opens the tour directly for returning visitors.
- A first-time visitor sees only this invitation. The curated update notice shows only when the tour was already seen at page load, so the two never appear together and the invitation wins; a brand-new visitor (no tour-seen flag and no `content_site_seen_version`) also has the running version stored as seen, so the notice appears only once a later version ships. The new-deployment prompt also waits until the invitation is dismissed or the tour it started ends. See `docs/viewer-implementation/content-site-update-notices.md`.
- The tour has the same five steps on every route: navigation (the whole sidebar at `xl`; below it the menu button together with the quick navigation bar when shown, without opening the drawer), content region, spoiler content, theme and language (the two header buttons from `sm`, the settings button below it, with no dropdown opened), and a centred closing card. The closing card links to Home only when the current page is not Home; nothing navigates by itself. Keep Content Display rows limited to their labels and switches.
- The tour opens only the settings panel its region and spoiler steps point into and never changes saved preferences. A route change during the tour closes it and marks it seen.
- Clicking the spotlight advances one step without activating the underlying control; clicks on the scrim do nothing. Skip, the close button, Escape, and Done all end the tour and mark it seen. Arrow keys move between steps and follow the reading direction. `OnboardingDialog.svelte` restores focus once, after its close fade: to the opener when it still exists and is not inside an `inert` region, otherwise to the settings button. If the parent closes the tour during that fade, the user's close is still reported once.
- The step card shows the tour name and progress dots; the current dot is a wider pill, so the step does not depend on colour alone, and a visually hidden "Step n of N" (`onboarding.stepProgress`) names it. The spotlight's accessible name comes from `onboarding.spotlightLabel`. The footer is one row at every width: Skip (or Previous on the last step) at the start and the primary action at the end, with long labels wrapping inside their buttons. The closing card's Home link is a text link under its description with a 44px target. A caller with a fixed bottom bar passes `bottomReserve` so the step card stays above it on narrow screens.
- Motion uses only the shared tokens (150ms, 180ms, 280ms, and `cubic-bezier(0.22, 1, 0.36, 1)`): the tour fades in, the step card glides between targets, and closing fades out for 150ms before focus is restored. The step card stays hidden until its first measured position. All of it is off under `data-low-motion` or `prefers-reduced-motion: reduce`.
- Filter guides share `OnboardingDialog.svelte` and so inherit the arrow keys, Escape to close, the 150ms close fade, the hidden-until-measured step card, and the progress dots. They pass no Skip label and no `bottomReserve`.

## Confirmed Prismatic Archive design language

Prismatic Archive treats `content-site` as a calm, readable archive/catalogue rather than a generic dashboard or decorative landing page. The following rules are confirmed by the Phase 3 cards catalogue and event detail work:

- Use a semantic surface hierarchy: canvas/background, panel, inset/sunken, and elevated/overlay. Prefer the archive text, border, accent, and focus roles plus the `content-card-*` primitives defined in `apps/content-site/src/app.css`.
- In dark palettes, keep the page canvas visibly darker than the standard panel, with inset below the panel and raised/overlay surfaces above it. `content-card-shell` relies on this separation plus `--archive-border-subtle`; tune those semantic tokens together across default, sakura, and mint rather than adding card-specific shadows or colors.
- Keep the visual system restrained: thin borders, modest and interaction-limited shadows, no heavy blur or filters, compact but touch-safe controls, visible focus, and low-motion-safe transitions.
- Inline controls (buttons, links styled as buttons, inputs, selects, tabs, and chips) render at 44px, so they share one height site-wide: `min-h-11` for text controls and inputs, `size-11` for square and circular icon buttons (`ListToolbarButton` already is one). `btn-sm` and `btn-xs` may keep their text size and padding, but not their height: a standalone control never renders at 32px or 40px, and `touch-target` (a 44px hit area around a smaller box) is not a substitute. Exceptions: the 48px `btn-lg` play buttons on event and music detail, the 48px external link rows on Support, row-shaped buttons taller than 44px (news rows, title cards, material rows), the list filter drawers, whose chips, inputs, and buttons share 48px (`min-h-12`), the scaled-down voice button inside virtual live timeline rows, and the top bar and sidebar shell controls.
- Make information architecture explicit: clear page identity, composed control decks, grouped result fields, and scannable evidence/data sections. Build mobile-first and let detail rails flow naturally on narrow screens.
- Detail-page layout uses `gap-4` as the single shared spacing unit: the main left/right rails, cards stacked within each rail, and any 2XL-only nested detail columns must use the same gap. Do not add breakpoint-specific gap overrides that make an inner column feel looser or tighter than its parent rails.
- `ViewerShell` keeps `desktopRailOpen` as an overlay drawer below `xl` and changes to its fixed left navigation rail only at `xl` (1280px) and above. Keep ordinary navigation typography and spacing breakpoints independent of that rail threshold.
- Preserve image and data behavior. Artwork remains visibility-gated/lazy where established; spoiler/reveal semantics stay intact; route, query, and server state remain authoritative.
- The event, gacha, and card detail heroes are detail stages (`src/lib/components/shared/DetailHeroStage.svelte`), after the home current-event card: a `rounded-3xl` bordered card whose large art fills it behind a start-side text column (at most `max-w-140`) over the token scrim (`--archive-surface-default`, start to end from `md`, flipped in RTL; top to bottom over the 224px art block on phones), so the text never sits on bare art. The art uses the shared retry controller, shows the skeleton until it has loaded, and fades in (no fade under low motion); there is no blur and no hover scaling. The stage owns the art and passes whether it is shown to its `children` snippet; once the backdrop has finally failed the caller lays out its fallback (`contentClass`). A logo that finally fails is left out and the backdrop stays. The backdrop is the page's largest image, so it is requested with `fetchpriority="high"`; the asset host has no smaller variants, so the full-size file (for example the 2048×1261 event background or the 2520×1440 gacha and card art) is the accepted download. Its layout classes live in `src/lib/styles/stage-card.ts`, shared with the home card (`current-event-stage.ts` re-exports them unchanged) and `DetailPageSkeleton`. A `gallery` prop adds a "Gallery" button in the stage's top inline-end corner (below the text when the art is gone) that opens the shared ui-shell `GalleryDialog`; a `backdropAction` turns the art into a labelled button (the text column lets clicks through its empty space). The song hero uses the same card without a backdrop, and so do the compact heroes of items without art large enough for a stage (virtual live, character, unit, costume, and MySekai furniture and material detail): the same card, padding (`STAGE_PADDING_CLASS`), and `h1` scale (`STAGE_TITLE_CLASS`), with their images at their natural size (the virtual live banner at most 792px, the MySekai and costume images at 128–152px, the character avatar and unit logo at their own sizes) and their placeholders in the same card.
- Image sets on detail pages open from a "Gallery" button into ui-shell `GalleryDialog` (`packages/ui-shell/src/gallery-dialog.svelte`) instead of an Images tab. The dialog is a daisyUI modal named by its title (the page item's name, with the set's name above it): a large view of the selected image (skeleton until loaded, then a fade; a failure state after the retries), previous/next buttons and Left/Right arrow keys in reading direction (wrapping), a caption with "n / total", a thumbnail strip (`aria-current` on the selected image, lazy thumbnails), and per-image download (webp/png from `formatOptions`) and open-in-new-window links. Close, Escape, and the backdrop close it; its body only renders while open, so a closed gallery loads nothing. `src/lib/domain/detail-gallery.ts` builds the event and gacha image lists and the dialog copy (`gallery.*` keys in the common namespace).
- The gacha detail page opens with `GachaDetailHero.svelte`: the gacha background (`gacha/<bundle>/screen/texture/bg_gacha<id>_1`, then `bg_gacha<id>`) behind the text column, with the gacha logo, the status chip, the page `h1`, the period (the region switch in the page header already names the region), and a client-ticking countdown without a live region (to the end while running, to the start while upcoming; none after the end or for a running permanent gacha, and no timer runs then). Chip and countdown both come from `getGachaTiming` in `src/lib/domain/gacha-schedule.ts`: upcoming before the start, current until the end (exclusive; a missing start counts as started), ended from the end on; the gacha list uses the same rule through `getGachaStatus`. Without an asset bundle, or once both background files have finally failed, the hero falls back to the banner layout: the home banner (`home/banner/banner_gacha<id>`, logo as fallback) kept at its own size (at most 488px wide, `aspect-488/208`) beside the text from `lg`; the banner is a small bitmap, so it is never stretched into a backdrop. The Gallery button opens the logo, banner, and background. The loading state is `DetailPageSkeleton` with `kind="gacha"`: the stage, a two-tab row (the common case without Description), the pick-up grid (three columns on phones, six from `md`) and the summary in the wider column, and the rarity rates, costs, and info card in the narrower one. Below it, a `tabs-border` tablist (Overview, Gacha Simulator, and Description when the gacha has description text) follows the WAI-ARIA tabs pattern with roving tabindex; every panel stays mounted and is hidden with `hidden`, so simulator results survive a tab switch. Overview holds the pick-up cards (square `CardThumbnail`s with frame and icons, the card name below, three columns on phones and six from `md`), the summary, the rarity rates as one bar per rarity, the costs (`GachaDetailBehaviorCard`), and the info card.
- The event detail page follows the same structure with `EventDetailHero.svelte`: the event background (`event/<bundle>/screen/bg`, 2048×1261) behind the text column with the event logo, the status chip, the page `h1`, the full start–end period, and a client-ticking countdown without a live region (to the end while running, to the start while upcoming; none once ended, and the timer stops then). Chip and countdown both come from `getCurrentEventTiming` in `src/lib/domain/current-event-stage.ts` (the home stage card's rule: upcoming before the start, ongoing until the end, exclusive); an event without an end date gets no chip. When the background finally fails, the hero falls back to the banner layout (the home banner `home/banner/<bundle>` at its own size, the logo as fallback); without an asset bundle it shows the text alone. The Gallery button opens the banner, title logo, background, and character art (none for World Link events). The event list uses the same rule for its chip, spoiler hiding, and ongoing-first ordering. The loading state is `DetailPageSkeleton` with `kind="event"`, which shares the gacha stage and two-column geometry with a four-tab row, the bonuses (bonus character rows, then the rarity table) in the wider column, and the info card, BGM card, and virtual live in the narrower one; the page's own unit-profile placeholders for the info and BGM cards use the same blocks. Below the hero, a `tabs-border` tablist (Overview, Featured Cards, Event Songs, Ranking Rewards) follows the WAI-ARIA tabs pattern with roving tabindex through `getTablistTargetIndex`; panels take `tabindex="0"`, stay mounted with `hidden` (loaded rewards and the BGM player survive a tab switch), and the page returns to Overview when the event id changes. `EventDetailDataCard` takes a `sections` prop (`bonuses`, `cards`, `musics`, `rewards`, `virtualLive`) so each tab renders only its part, and `hideTitle`, which keeps the Featured Cards, Event Songs, and Ranking Rewards `h2`s (and their ids) for assistive technology but hides them visually under the tab of the same name. Overview puts the bonuses (title, character, rarity) in the wider column and the info card (with the Event Tracker and story links), the BGM card, and the event's virtual live in the narrower one. Featured cards keep ui-shell `CardThumbnail` with frame, stars, and attribute.
- Phase 3 applies these rules to `apps/content-site/src/routes/cards/[region]/+page.svelte` and `apps/content-site/src/routes/event/[region]/[id]/+page.svelte`, composing the existing card and event components (including `CardListCard.svelte`, `EventDetailDataCard.svelte`, and `EventDetailInfoCard.svelte`). A multi-card event identity rail must flow naturally with the page rather than becoming a full-column sticky rail.
- This is a design evolution from older generic daisyUI card/base surfaces and ad-hoc spacing or shadows toward semantic, calmer archive surfaces and explicit hierarchy; it does not claim that all older UI has been removed.
- The home page has no wordmark hero: `ViewerShell` gets `showTitle={false}`, and the page opens with a compact top row (the page `h1` and the content-region switch as `RegionBadgeSwitch variant="segmented"`, whose options are at least 44px tall and mark the active region with `aria-current`; below `md` the switch is hidden and the row holds only the `h1`). The current event is a stage card (`CurrentEventCard.svelte`): the selected region's streamed current-event payload over its `event/<bundle>/screen/bg.webp` backdrop (2048×1261, large enough to fill the card) behind a token-based start-to-end scrim that flips in RTL, with the event logo, name, a meta row (unit, the single bonus attribute shared by every deck bonus, and the cover character; the last two come from the event and bonus endpoints and are omitted on failure), a client-ticking countdown without a live region (hidden once the event has ended), an elapsed-share bar, and links to the event page and the Event Tracker. The countdown digits are the one deliberate off-scale size: `text-3xl`, then `md:text-[2.5rem]` (40px), because `text-4xl` (36px) is too close to the title and `text-5xl` (48px) crowds the stage; every other size, radius, and spacing on the page uses the Tailwind scale. On mobile the art is a 224px (`h-56`) block above the content. If the backdrop or logo fails after the shared retry controller gives up, the card shows the `home/banner/...` banner instead. The section has no visible header row: a visually hidden `h2` names it, and "View all" is a 44px-target link in the stage's top inline-end corner. The curated update notice renders under the top row on the home page (the layout passes it through the `#lib/home-site-update-notice.js` context and skips its own copy there); other routes keep it above the page content. Below it come one row of quick links, the latest data (a row of four card art tiles, about 16:9, framed like the in-game large card through ui-shell `CardFrameOverlay`, song rows, gacha banners) and the news list without outer boxes, and the version table. Short dates (news, songs, gacha periods) show month and day, plus the year when it differs from the current one; a gacha end in 2090 or later is the game's no-end placeholder and shows as "Permanent". Loading, empty, and error states keep the stage and section geometry to limit shift: the current-event placeholder is the same full-bleed backdrop and scrim (the 224px art block above the content on phones), and the news placeholder rows use the loaded four-column row.
- Dark theme palettes use a hue-aware archive surface ladder: a gently tinted canvas, then progressively lighter default, raised, and overlay surfaces. Keep the primary ambient glow quieter than light mode and use restrained token-based borders for separation rather than heavier shadows.

### Catalogue list surfaces

- Cards, Music, Events, Gachas, and Virtual Lives catalogue pages use a raised control deck followed by a sunken, bordered results field. Their loading, error, empty, and dialog surfaces should use the same matching surface treatment so the catalogue experience remains coherent across routes.
- Keep the PageHeader/navigation, control deck, and results-field border on the same page content track. The results field retains a responsive internal gutter around its grid, but its border must not extend beyond the header or toolbar edges at any breakpoint.
- Catalogue grids use stretch-aligned rows; each list card's clickable frame must fill its grid cell so cards share a row height without changing their media aspect ratios.
- Keep catalogue surface structure shared, but keep each domain's card internals specific: cards, music, events, gachas, and virtual lives may expose different metadata, artwork, and interactions within the common page-level surfaces.
- Banner-led catalogues use the banner list card (see Shared Card Architecture) in one column on phones, two from `sm`, and three from `lg`. Gachas, events, and virtual lives use it, all on the same grid.

### Stamp preview history

- The `/stamps/:region` image preview is a history-only shallow-routing pilot. Opening a stamp adds a same-URL history entry without changing the list filters; Back closes it and Forward restores it. The close button, Escape, and backdrop consume the preview entry as well.
- The preview is not shareable: direct entry and SSR show the list, and refreshing an open preview closes it. The list URL, including its query and fragment, remains unchanged. Normal navigation and the existing filter behavior are not replaced by shallow routing.
- Keep the triggering tile and scroll position stable when opening or closing; the native dialog contains focus and restores it to the tile when it remains available. The preview remains keyboard accessible and scrollable on narrow screens.
- Retry on this page (catalogue or character picker) calls `refreshAll()`: it re-runs the page's server loads on the same document, URL and history entry, and keeps `page.state`, so a preview held in history shows the refreshed data. A character retry on a scrolled page keeps the scroll position. Do not switch it to `invalidateAll()`, which resets `page.state` and closes an open preview while leaving its history entry behind. `apps/content-site/tests/e2e/stamp-refresh.spec.ts` covers this (`pnpm --filter @apps/content-site test:e2e`).

### Comic preview history

- `/comics/:region` uses the same history-only preview as stamps, including its focus handling (`src/lib/components/shared/preview-dialog-focus.ts`). Stepping with the previous and next buttons or the left and right arrow keys replaces the preview's history entry, so Back always closes the preview, however many comics were viewed. Stepping wraps around at both ends and stays within the current search results.
- On close, focus returns to the tile of the comic last shown, scrolling it into view if needed. The stepping row stays left to right in RTL locales, so the buttons match the arrow keys.

## daisyUI Override Rules

### 1. Override daisyUI component defaults with `@utility`

If you need to change a daisyUI component default globally, prefer `@utility` in `app.css`.

Current example:

```css
@utility card {
  @apply rounded-2xl;
}
```

Use this for defaults owned by daisyUI, such as:

- `card` border radius
- `btn` shape
- `badge` radius
- `tab` radius

Do not rely on business classes such as `.content-card-shell` to fight daisyUI defaults for these properties.

### 2. Use utility classes in markup for per-instance differences

If only one component or one page needs a different look, prefer utility classes in the Svelte template instead of more global CSS.

Examples:

- `rounded-[1.75rem]`
- `p-5`
- `gap-4`
- `transition-[transform,box-shadow]`

### 3. Keep custom app classes narrow

Custom classes such as `.content-card-shell`, `.content-card-inset`, and `.content-card-elevated` should only describe app-specific visual language that is not a daisyUI default:

- surface background mixing
- border color tuning
- dark theme adjustments

Avoid putting daisyUI-owned defaults in them when a utility or `@utility` is the better layer.

## Motion Rules

### 1. Avoid page-wide transition fallbacks

Do not apply broad transition defaults to all descendants such as `:root *`.
They can override or dilute local motion and make hover states feel delayed or muddy.

If theme transitions are needed, keep them narrow and page-level only.

### 2. Keep hover motion close to the component

Card hover motion should be expressed in:

- component-local utility classes, or
- small shared style constants under `apps/content-site/src/lib/styles`

Do not scatter hover timing between unrelated global selectors and page templates.

### 3. Avoid scaling raster images when sharpness matters

For event list cards, prefer slight translation and brightness changes over scaling the banner bitmap itself.
Direct image scaling can make banners feel soft or blurry due to browser resampling.

### Prismatic Archive feedback refinement

Prismatic Archive does not remove feedback; it uses restrained, semantic motion. Keep interactions in the 150–300ms range, respect both `data-low-motion` and `prefers-reduced-motion`, avoid broad/global animations, and avoid heavy filters. At independently streamed boundaries, skeletons should preserve the layout rather than leave blanks. On event detail, this applies separately to the event payload, unit profiles/info, and unit-profile BGM boundaries; their skeletons are visual-only placeholders with `aria-hidden="true"`, as implemented in `apps/content-site/src/routes/event/[region]/[id]/+page.svelte`.

Skeleton groups should avoid costly per-item shimmer loops. Prefer a simple pulse or a static reduced-motion state, and reserve the loaded content's dimensions to prevent jank and cumulative layout shift (CLS). The shared motion and surface constraints remain grounded in `apps/content-site/src/app.css`. A placeholder takes its layout classes from the same constant as the loaded markup (for example `src/lib/styles/card-list.ts`, `music-list.ts`, and `stage-card.ts`), so the two cannot drift apart. Tab-row placeholders use `TabRowSkeleton` from `@platform/ui-shell` (`count` tabs on the 44px `tabs-border` row), which content-site detail pages and Media Lab share. Placeholder markup is `aria-hidden="true"`; when a placeholder announces loading, the visually hidden `role="status"` text sits outside the `aria-busy` element.

## Shared Card Architecture

Current shared card system:

- `apps/content-site/src/lib/components/shared/AssetImage.svelte`
- `packages/ui-shell/src/banner-list-card.svelte` (`BannerListCard`, shared with Media Lab)
- `apps/content-site/src/lib/components/card/CardListCard.svelte`
- `apps/content-site/src/lib/components/event/CurrentEventCard.svelte`
- `apps/content-site/src/lib/components/event/EventListCard.svelte`
- `apps/content-site/src/lib/components/music/MusicListCard.svelte`

Rules:

- `BannerListCard` (`@platform/ui-shell`) is the shared card for banner-led lists; content-site's gacha, event, and virtual lives lists and Media Lab's event story picker use it, so both sites show the same card. Media Lab passes the same banner, logo fallback, and `#<id> · <short period> · <type>` meta; the short period comes from `@platform/ui-shell/short-date`, which content-site's `formatShortDateRange` also wraps. Props: `href` (without it the card is a `button` for `onclick`, as in the Media Lab drill-in), `bannerSrc` (nullable) and `bannerFallbackSrc`, `bannerClass` (aspect ratio, default `aspect-488/208`), `title`, `meta` (parts joined with `·`, empty parts dropped), `status` (`{ label, tone }` with tone `current` or `upcoming`), a `trailing` snippet, and the spoiler hooks `concealed`, `overlay`, and `onclick`. The card is a daisyUI `card` on the panel surface (`rounded-2xl`, subtle border, `shadow-sm`). The banner sits on top, whole and uncovered, at its own aspect ratio through the shared `AssetImage` with `loadMode="visible"` and an empty `alt`, because the title in the same link names the item; nothing is drawn over it (no scrim, chip, or text). A missing banner leaves the sunken surface; a failed one tries the fallback, and if that fails too the plain sunken surface stays, without the failure icon (`AssetImage` `showFailure={false}`). Below it, on the card surface, the title (an `h2` in the link form, a `span` inside a button) is one truncated strong line with the `trailing` snippet at its end, and a muted `text-xs` meta line starts with a soft daisyUI status badge (`badge-success` or `badge-info`, always with its text), then the truncated meta text. The rows keep fixed minimum heights (`min-h-7`, `min-h-5`) so cards with and without a unit icon or chip line up. Fine-pointer hover and keyboard focus turn the border primary; the lift (`-translate-y-1` and `shadow-md`) applies only to fine pointers and is off under `prefers-reduced-motion` and `data-low-motion`. `concealed` drops the banner and all item text but keeps the text rows' height, so a spoiler overlay covers a same-size card without leaking the name. The gacha list passes a status only for running and upcoming gachas and the meta `#<id>`, `<short period>` from `formatShortDateRange`. The event list does the same with `getCurrentEventTiming` (its ongoing-first ordering uses `orderEventsOngoingFirst` in `src/lib/domain/event-list-order.ts` on the same rule), appends the event type, falls back to the event logo when the home banner fails, and passes the `UnitIconBadge` as `trailing` when the unit has an icon, with the unit name as visually hidden text so the link names it (mixed-unit `none` events have no icon). The virtual lives list takes its status from the server-derived `status`, appends the live type, shows "Permanent" for the 2099 placeholder end of beginner lives, and passes `bannerClass="aspect-33/10"` because `virtual_live/select/banner` images are 792×240. The type goes last so a narrow card truncates it before the period. List skeletons reserve the same geometry: a banner block at the card's aspect ratio above a 28px and a 20px text row.
- Shared non-interactive event/music media should use `AssetImage.svelte`.
- Image loading looks the same everywhere: while an image is pending, its reserved frame shows the daisyUI `skeleton` (no spinner), and the image fades in once it arrives. The `skeleton` class is restyled once for every app in `@platform/ui-tokens/utilities.css`: no gradient sweep and no `will-change`, a translucent mid tone (`color-mix(in oklab, color-mix(in oklab, var(--color-base-content) 50%, var(--color-base-100)) 35%, transparent)`) that reads on the sunken, default, and raised surfaces and on the white asset backdrop in every palette and theme, and a simple 1.6s opacity pulse (down to 0.6). The rule uses `:where(.skeleton)`, so `bg-*` or `animate-none` utilities on the same element still win. Under `data-low-motion` or `prefers-reduced-motion: reduce` the placeholder is static and fades are off. Placeholders of images that have not started loading hold still (`animate-none`): a tile or `AssetImage`/`CardThumbnail` stage before it scrolls into view, and a lazy `PlaceholderImage` until it nears the viewport. `AssetImage`, `ImagePreviewTrigger`, `CardThumbnail`, and `CardListTile` draw the skeleton as an overlay over their stage and fade the image in with a 280ms opacity transition (`AssetImage`, `ImagePreviewTrigger`, and `CardThumbnail` also settle a slight 1.02 scale; card grid art fades opacity only). A bare `<img>` uses ui-shell `PlaceholderImage`, a drop-in `<img>` that draws the skeleton on itself (`placeholder="self"`, the default) or as an `aria-hidden` overlay child (`absolute inset-0 rounded-[inherit]`) inside its parent frame (`placeholder="parent"`, for an icon or avatar inside its own sunken or backdrop frame; the frame must be `relative`, and its own background and radius are left alone), fades in with a single 180ms opacity animation that is dropped once it has run (so a reordered list does not replay it), passes `onload`/`onerror` through unchanged, and skips the placeholder for an image that had already loaded or failed when it mounted (server-rendered images that finish before hydration). `AssetImage`, `ImagePreviewTrigger`, and `card-grid-image.svelte` expose a bindable `settled` (loaded or finally failed) for callers that draw over the image. Tiny decorative icons inside text chips (16–22px attribute, rarity, ticket, and cost icons) stay plain `<img>`.
- The card list grid tile is ui-shell `CardListTile` (`packages/ui-shell/src/card-list-tile.svelte`), shared with Media Lab's card story picker so both lists look the same; `CardListCard.svelte` passes it the card data, link, spoiler handlers, and, for the agenda and comfy views and the spoiler placeholder, a `body` snippet that replaces the grid art and copy inside the same card surface. Its art uses ui-shell `card-grid-image.svelte`, the wrapper-free grid-only image primitive: it renders a raw root `<img>`, leaves visibility gating to `CardListTile`, and uses the shared `ImageRetryController` with `STATIC_ASSET_RETRY_POLICY` for source-safe retries and fallback transitions; it fades in once loaded and reports `settled`. Until every artwork of the tile has loaded or failed (or before the tile scrolls into view, when the skeleton holds still), the stage shows the skeleton and no frame; the title is drawn in the stage only when the card has no art. Callers can provide an explicit `ImageRetryPolicy` when their request contract requires it.
- Card art and card thumbnails always show the in-game frame, rarity stars, and attribute icon when the data is known. The one exception is the card detail stage, whose backdrop is the unframed full illustration because the framed `CardThumbnail` sits in its text column. Landscape card art (the card list grid and the home latest cards) sits in a 16:9 stage, about the ratio of the 940×530 `cardFrame_L_<level>.png` frames (bundled in `packages/ui-shell/src/assets/card-frames`), under ui-shell `CardFrameOverlay`, which draws the frame, the attribute icon (known attributes only), and the star column (birthday icon for birthday cards; trained stars with `trained`; a second trained column with `split`, never for trained-only cards). The overlay uses fixed physical positions like the in-game art and does not mirror in RTL. Square thumbnails use ui-shell `CardThumbnail`. Do not hand-roll star chips or loose attribute icons over card art. The frame, stars, and attribute wait until the art has loaded or failed, so they never float on an empty stage: `CardListTile` and `CardThumbnail` do this themselves, and callers that place `CardFrameOverlay` beside `AssetImage` render it only once `AssetImage` reports `settled`, that is once the art has loaded or failed (or at once when there is no art): `HomeLatestCardArt` for each home latest card, with its own local state.
- The overlay is decorative (`aria-hidden`), so the enclosing link also names the rarity and attribute in text: build the labels once with `createCardFrameLabels(translate)` and get the text with `getCardFrameLabel` (both in `card/card-presentation.ts`), then add it to the link's `aria-label` (`CardListCard`) or as visually hidden text inside the link (home tiles).
- `CardThumbnail.svelte` keeps its nullable-source fallback UI, `IntersectionObserver` visibility gate, and frame/attribute/rarity overlays (drawn once the art has loaded or failed, or at once without a source) while using the shared `ImageRetryController`; callers may pass an explicit `ImageRetryPolicy`, but static assets use `STATIC_ASSET_RETRY_POLICY` by default.
- For long lists, card artwork should not attach image `src` before the card is visible. Use `AssetImage` with `loadMode="visible"` for event/music list artwork, or the existing visibility-gated pattern in `CardListCard.svelte`.
- Shared animation class constants belong under `src/lib/styles`, not next to `.svelte` component files.
- Page files should pass data into shared card components instead of inlining card structure repeatedly.
- A list card that gates mosaicked spoiler content must own its only detail link. Its unmodified primary pointer click, Enter, and Space activation reveal first; after reveal, native link activation continues normally and bare Space navigates without scrolling. Do not wrap it in another link or add a separate spoiler control.
- Detail info cards for cards, events, music, and gachas should expose `assetBundleName` as a final "internal resource code" row when that field is available.

## Component Test Conventions

- Component characterization tests live beside the implementation as `*.test.ts` files and run in Vitest's `jsdom` environment through the workspace-local `vitest.config.ts`.
- Use Svelte Testing Library queries and DOM events for Svelte 5 components. Use fake timers for retry delays and mock `fetch` for same-origin probes; do not wait on wall-clock time or reach a remote asset host.
- Keep the test include globs under `src/**/*.test.ts` so generated output and `node_modules` are never collected by workspace test commands.

## Layout / Navigation Component Architecture

Current shared navigation/header system:

- `apps/content-site/src/lib/components/shared/Breadcrumbs.svelte`
- `apps/content-site/src/lib/components/shared/PageHeader.svelte`
- `apps/content-site/src/lib/components/shared/RegionBadgeSwitch.svelte`
- `apps/content-site/src/lib/components/shared/ListToolbarButton.svelte`

Rules:

- Breadcrumb + top-right action layouts should reuse `PageHeader`.
- Breadcrumb labels for first-class sidebar destinations must reuse the matching
  `common.navigation.*` key (for example `navigation.cards`), rather than a
  page-specific `*ListTitle` key. This keeps breadcrumbs, page titles, and the
  sidebar on the same localized dictionary entry. Apply this to Cards,
  Characters, Songs, Events, Gachas, and Virtual Lives on both list and detail
  routes.
- Region badge groups should reuse `RegionBadgeSwitch`.
- Below `md`, `RegionBadgeSwitch` (both variants) is hidden with `max-md:hidden` and stays in the DOM for the swipe gesture; `PageHeader` hides its actions row on phones when it holds only the region switch (or nothing yet) through the unlayered `.page-header-actions` rule in `app.css`, and the home page hides its whole labelled region group, so no empty row or gap remains. Phones switch regions from the settings menu instead. On every screen size its region buttons save the preference and, on a route with a `[region]` param, also move the page to the chosen region: through the page's own rendered region option (`[data-region-switcher] [data-region-option][data-region="<region>"]`, the same one the swipe uses, so its link stays the single source of truth), or, when there is none, to the same route with that param replaced and the current query without `page` (no hash). Navigation uses `goto(..., { reset: false })` (SvelteKit 3 has no `keepFocus`), so focus stays on the pressed button in the open menu, and then scrolls to the top as a normal navigation would. On such routes the buttons mark the page's region (the destination's while it loads) rather than the saved preference and show a one-line hint (`settings.gameContentRegionHint`); elsewhere they only save the preference. A detail page whose item is missing in the chosen region shows the usual 404 page.
- If a route needs only a single active region badge, still use the shared switch component with one active option.
- Region-based list and detail routes use `apps/content-site/src/lib/actions/swipe-region.ts` on the page root. The action delegates navigation to the currently visible `RegionBadgeSwitch` (below `md`, to the hidden switch while the nearest rendered element around it, the page header, is on screen), does not wrap at the first or last rendered region, and must stay touch-only. Keep its edge-start guard, `touchmove` vertical-intent and multitouch cancellation, horizontal-dominance threshold, and horizontal-scroll/dialog/form exclusions when extending it to another route. Mark known horizontal scrollers with `data-swipe-region-skip`.
- Page-root containers use the `content-page-shell` utility from `apps/content-site/src/app.css` (owns `mx-auto flex w-full flex-col px-2`; the shell supplies the width track). Pages add only their own vertical rhythm on top, e.g. `content-page-shell gap-4` or `content-page-shell gap-5 pb-6 sm:px-4`. Do not hand-roll `mx-auto flex w-full flex-col px-2` per page or add page-local `max-w-*` constraints — that is how the unit detail page drifted from the shared track.
- List page icon-only sort, view, and filter controls should reuse `ListToolbarButton` so touch target sizing and sort indicators stay aligned across routes.

## Character Avatar Component

Current shared character avatar component:

- `apps/content-site/src/lib/components/shared/CharacterAvatar.svelte`, the content-site entry point for ui-shell `CharacterAvatar` (`packages/ui-shell/src/character-avatar.svelte`, with the static colours in `character-colors.ts`)

Rules:

- Character thumbnails, avatars, and compact character chips in cards, music UI, event UI, and list filter controls should reuse `CharacterAvatar` instead of hand-rolled rounded `<img>` wrappers.
- Use `variant="xs"` for compact badges and filter controls, `variant="sm"` for event bonus rows, `variant="default"` for large/default avatar placements, and `variant="lg"` for detail-card rows.
- Pass `characterId` when a caller knows the game character ID so `CharacterAvatar` can derive the static `gameCharacterUnits.colorCode` border color for IDs 1-26. Pass `accentColor` when enriched character color data is available; that explicit color overrides the static character color, and the app primary accent token remains the final fallback.
- Use `decorative` when the avatar is inside an already labeled control, row, or metadata badge so the surrounding label remains the accessible name.

## Unit Icon Component

Current shared unit icon component:

- `packages/ui-shell/src/unit-icon-badge.svelte`
- `apps/content-site/src/lib/components/shared/UnitIconBadge.svelte` remains the
  content-site adapter so existing consumers keep a stable local import path.

Rules:

- `@platform/ui-shell` owns the six canonical unit icon PNGs, supported-slug normalization, `none` to `piapro` mapping, and border colors. Apps should use `UnitIconBadge` defaults rather than duplicating icon files, mappings, or resolver props.
- Unit/group icons in cards, event UI, music UI, and list filter controls should reuse `UnitIconBadge` instead of hand-rolled image tags.
- Use `variant="sm"` for compact list/filter controls, `variant="default"` for normal cards, and `variant="lg"` for detail cards.
- When `mapNoneToPiapro` is true, support-unit `none` uses the package-owned piapro color and icon.
- Keep unit display names and other domain data from `/unitProfiles/{region}/list`; the package-owned color resolver is for visual border accents only and must not replace unit profile loading.
- Exception: the character pages (`routes/characters/[region]/+page.svelte` and `routes/character/[region]/[id]/+page.svelte`) use `resolveUnitLogoUrl` for the unit logo plates (each unit group heading and the detail header); they are page-level visual identifiers, not `UnitIconBadge` placements.

## Character Pages

- **Unit groups** (`/characters/:region`): the page opens with an `h1` (`navigation.characters`) and a summary line of unit and character counts. Characters are grouped by unit with `groupCharactersByUnit` (`src/lib/domain/character-groups.ts`); characters without a unit profile share one "Other characters" group. Each group is a `section` headed by a unit colour bar (ui-shell `getUnitIconBorderColor`, with a thin `base-content/15` border so the white piapro bar stays visible on light panels), the unit logo on a `--archive-surface-asset-backdrop` plate (a fixed light ground, so the logo stays legible in dark palettes), a visually hidden `h2` with the unit profile name (visible when there is no logo), the member count, and a `ViewAllLink` to the unit page. Character tiles (`CharacterCatalogueCard`: `CharacterAvatar variant="sm"`, name, `#id`) fill a 2/3/4/6-column grid at base/`sm`/`lg`/`xl`.
- **Detail header** (`/character/:region/:id`): the stage card without a backdrop (`STAGE_CARD_CLASS`, `STAGE_PADDING_CLASS`, and `STAGE_TITLE_CLASS` from `src/lib/styles/stage-card.ts`; the facts row uses the same inline padding) with a 4px top accent and an avatar ring in the character's `gameCharacterUnits.colorCode` (the existing `--character-accent`, primary as fallback); colour is decorative only and never carries text. The avatar, the unit logo plate with `#id`, the `h1` name with the romanised name (`firstNameEnglish givenNameEnglish` with `lang="ja-Latn"`, null unless every native name part has one, hidden when it repeats the name), and the actions ("Read character story" when Media Lab has the story, "All cards" to the filtered card list) sit in one row from `md`; below `md` the actions drop under the name. The logo plate is decorative (`alt=""`, `aria-hidden`) because the Unit fact names the unit. A facts `dl` (birthday, height, voice, and the unit as a `text-primary` link with a trailing chevron; missing values read "Not available") follows as four cells from `md` and a 2×2 grid below it, with logical `border-s` dividers.
- Below the header a tablist (`tabs tabs-border`, roving tabindex through `getTablistTargetIndex`) switches Profile (introduction, latest cards, remaining profile facts), Character Rank, and Character Missions. Panels take `tabindex="0"`; inactive ones stay mounted with `hidden`, so their streamed data and state survive a tab switch. Rank and Missions cards get `hideTitle`, which keeps their `h2` for assistive technology but hides it visually under the tab label. Latest-card links are named by their visible prefix and date (`CardThumbnail alt=""`).

## Song Pages

- **Song list** (`/musics/:region`): `MusicListCard` keeps the `content-card-shell` frame, the spoiler reveal, and the 2/3/4/5/6-column grid. Grid tiles show the square jacket (`AssetImage` with `loadMode="visible"` on the sunken surface), the title (one truncated line), the composer, a meta line `#<id> · <short date>` (`formatShortDate`, omitted when the date is unknown), and one pill per difficulty level. The list (agenda) view adds the unit tags (`badge-soft badge-primary`) and MV types below the pills. A song with `regionLimited === true` (not on JP, on another server) carries a `badge-info` tag "Exclusive · EN / TW" (`formatRegionList` in `src/lib/domain/regions.ts`, region order): over the jacket's top-left corner in the grid, so the tile keeps its height and skeleton, and first in the agenda badge row; `false` and `null` (JP data not ready) show nothing. The tag's hint ("Not on the Japanese server") is also `sr-only` text in the badge and part of the card link's `aria-label`, so it does not depend on hover. The filter dialog's "Region-exclusive songs only" toggle (hidden on JP, which never holds such a song; `parseMusicListQueryState` and the saved filters ignore it there) sends `regionLimited=true` (URL, data, and metadata requests, on the catalog path); the data endpoint answers 503 with `code: "REGION_DATA_NOT_READY"` while the API reports it, and the list shows `musicListRegionDataNotReady` as an inline `alert-warning`; any other failure stays `alert-error`. The loading skeleton follows the chosen view: jacket tiles in the grid columns, or agenda rows (jacket beside four copy lines) in one column, two from `md`, and three from `xl`. Difficulty pills use the `music-difficulty-badge` utility with the `music-difficulty-*` class from `getMusicDifficultyClass` and are ordered by `sortByMusicDifficulty` (`src/lib/domain/music-difficulty.ts`); do not map difficulties to daisyUI status colours.
- **Song detail** (`/music/:region/:id`): `MusicDetailHero.svelte` opens the page with the detail stage card without a backdrop: the jacket (`MusicJacketHero`, square, at most 20rem, so never above its 740px source, still opening the preview dialog; above the text on phones, a 16rem column from `md` and 20rem from `lg`) beside the unit tag chips (linked to the unit page when the tag maps to a unit), MV type chips, the same region-exclusive tag as the song list (from the availability response that also feeds the region switch), the `#id` chip, the page `h1`, and a credits `dl` (composer, arranger, lyricist, release date; missing ones are omitted). Without a jacket the text column stands alone. The song has no gallery. The `MusicPlaybackCard` (audio previews, vocal versions, music videos, download) follows at full width, then `MusicDifficultyCard` (wider) beside `MusicDetailInfoCard` from `lg` (`minmax(0,1.4fr)_minmax(0,1fr)`). The difficulty card is a table: the difficulty as a row header, the level pill, a decorative note-count bar relative to the largest count (`getNoteCountShare`), the formatted note count, and a 44px chart preview link that opens in a new tab. Its columns follow the card's own width through container queries, because the card is full width below `lg` and in the narrower column from `lg`: the bar shows from `@sm` and takes whatever width the other columns leave, and the link's visible "Chart preview" label and `mdi:open-in-new` icon show from `@xl` and never wrap; narrower cards show the eye icon alone. The link's accessible name names the difficulty and the new window (`musicDetailChartPreviewLinkLabel` plus `notification.opensInNewWindow`). This deliberately departs from the canonical info card in `docs/viewer-implementation/detail-page-design.md`: `MusicDetailInfoCard` has an `h2` title and no ID badge, and holds only what the hero does not show — the audio lead-in (`fillerSec`, formatted with `Intl.NumberFormat` seconds) when known, the video links, and the internal resource code. The title, ID, credits, release date, unit tags, and MV types live only in the hero, which always shows the title and ID and omits missing credits, an unknown release date, and empty tag or type lists, as the info card did before. List difficulty pills carry the difficulty and level in their `title`. The page has no tabs. The loading state is `DetailPageSkeleton` with `kind="music"`, which mirrors the jacket stage, the player, and the two columns.

## Card Pages

- **Card list** (`/cards/:region`): the grid view (ui-shell `CardListTile`) puts each card's 16:9 framed art (`CardFrameOverlay`, with the normal/trained split on hover for trainable cards) above compact copy: one truncated title line (`h2`), then one row with the decorative `CharacterAvatar variant="xs"`, the character name (truncated), the unit's `UnitIconBadge variant="sm"` (plus the support unit's badge for virtual singer cards), and `#id`. The badges are icons only, so the link's `aria-label` appends the unit and support unit names (from the page's unit filter options, the formatted unit code as fallback). The grid has two columns below `lg`, three from `lg`, and four from `xl`; its loading skeleton keeps the 16:9 art and the two copy lines. The agenda and comfy views keep their square `CardThumbnail`s and meta badges, and their skeletons follow the chosen view: the agenda row puts two square thumbnails in an 8rem column (12rem from `sm`) beside the badges and copy, and the comfy tile centres them above the copy. Sorting, filters, view modes, infinite loading and retry, and spoiler hide/reveal are unchanged. The page has no visible `h1` or count, like the event and gacha lists.
- **Card detail hero** (`/card/:region/:id`): `CardDetailHero.svelte` is a detail stage: the unframed full illustration (`card_normal` or `card_after_training`, following the normal/trained switch) behind the identity column, and the art itself is a button that opens it in `ImagePreviewDialog` (webp/png download). The column starts with the framed ui-shell `CardThumbnail` (frame, stars, attribute; the tab panel of the switch, so it follows it too) beside an `#id` chip and the supply type chip (visually hidden "Type:" prefix), the page `h1`, the character link (`CharacterAvatar` plus name, to the character page; omitted without a name) and the unit link (shown even without a character name) (`UnitIconBadge` plus the unit profile name, to the unit page; the formatted unit code stands in until the streamed unit profiles arrive), and chips for the attribute (the 64px icon asset drawn at 20px, plus the localized name), the rarity (star icons with the localized rarity name, or the formatted rarity type, as visually hidden text), and the release date (visually hidden "Release:" prefix), then the normal/trained tablist (hidden when the card has only one version). If the full art finally fails, the stage drops it and keeps the framed thumbnail. The Card Gallery button opens `CardDetailGalleryDialog`, which wraps `GalleryDialog` and lists only the art kinds a HEAD request finds on the server (thumbnail, small, full, cutout, trimmed cutout, gacha; normal and trained).
- **Card detail tabs**: below the hero a `tabs-border` tablist (Overview, Stats, Side Stories, Related) follows the event detail pattern: roving tabindex through `getTablistTargetIndex`, panels with `tabindex="0"` that stay mounted with `hidden` (skill and stat controls keep their values), and a return to Overview when the card id changes. Overview puts the skill in the wider column and `CardDetailInfoCard` in the narrower one; the info card keeps only what the hero lacks (support unit, gacha phrase with `VoicePlayButton`, internal resource code). Stats and Side Stories pass `hideTitle` to `CardDetailStatsCard` and `CardDetailEpisodesCard`, which keeps their `h2`s (`card-stats-title`, `card-episodes-title`) for assistive technology only; Related shows the related events and gachas side by side from `lg`. A streamed section that fails keeps its title (visually hidden under a tab of the same name) and shows a Retry button (`refreshAll`). The loading state is `DetailPageSkeleton` with `kind="card"` (the stage with the thumbnail, text rows, and switch, a four-tab row, two Overview columns).

## News and Stamp Pages

- **Game news** (`/news/:region`): an `h1`, then a `tabs-border` tablist (All, the default, then the seven in-game tags from `gameNewsFilters` in `src/lib/domain/game-news-list.ts`) beside the future-news switch, then one `content-card-shell` list. Each row is a button (the tag as a `badge-soft` chip, `badge-warning` for bugs; the title; the period from `formatGameNewsPeriod`, start and end each in their own `<time>`, which moves under the title below `sm`; a visually hidden suffix names the action) that opens in-game articles in the reader dialog and other targets in a new tab, plus a 44px link to the original page named with the item title. A region change returns to All and page 1, and the page is clamped to the list length. Filtering, spoiler hiding, and local paging (`GAME_NEWS_PAGE_SIZE`, "Page n of N") use the same module. The loader streams the news promise (a rejection resolves to `{ status: "error" }`); the page title, header, tabs, and switch render at once, and only the results panel awaits it: a skeleton of `GAME_NEWS_PAGE_SIZE` rows plus the pager, built from the row classes in `src/lib/styles/game-news-list.ts` (shared with the loaded list), with the `sr-only` `role="status"` text outside the `aria-busy`, `aria-hidden` skeleton wrapper. Nothing here needs an awaited status code or per-article metadata, since the title only needs the region. The error alert has a Try again button (`refreshAll`).
- **Stamps** (`/stamps/:region`): `CatalogueFrame` with the `h1`, the match count (the first page's `pagination.total`, hidden when absent), and the categories as a `tabs-border` tablist in `pageIdentity`; search, the source `select`, and the ID-order `ListToolbarButton` in one `inlineSearch` row; and the character filter as a horizontally scrolling chip row (`CharacterAvatar variant="xs"` plus name, `aria-pressed`, "All characters" first) in `filters`. Stamp tiles show the image on the sunken surface above the stamp's text.
- A tablist whose tabs change the URL (stamp categories) activates on arrow, Home, and End like the local tablists: it navigates with `goto(..., { reset: false })`, which keeps focus, then focuses the new tab. The results field is the `tabpanel`: `CatalogueFrame` takes `resultsId` and `resultsLabelledBy` to give its results `section` that role, so the loading, empty, and error states sit inside the panel; without them it keeps its `aria-label`.

## Support and Update Log Pages

- **Support** (`/support`): an `h1` and a `max-w-prose` introduction, then two `content-card-shell` panels, Donations and Other ways to help, side by side from `lg` (`minmax(0,1.3fr)_minmax(0,1fr)`) and stacked below it. Every way to help is one external link row (44px target, inset icon tile, label with an optional one-line note, `mdi:open-in-new`, and visually hidden `notification.opensInNewWindow` text). Donation rows appear only for providers that pass `support-provider-url.ts`; with none, the panel shows a dashed inset `role="status"` box. The link targets are fixed in the page; do not add a destination without a real URL.
- **Update log** (`/updates`): an `h1` with the running version under it (`resolveSiteVersion(data.siteVersion)`, the same value the layout notice uses), then `siteUpdates` as an ordered timeline in array order (an `ol` labelled by the `h1`, one `li` per entry). From `md` each entry puts the version (a visually hidden `updates.versionLabel` prefix) in a 9rem end-aligned column beside a logical `border-s` line with a decorative `primary` dot; below `md` the version stacks above its notes with no line. The entry for the running version carries a "Current" (`updates.current`) `badge-soft badge-primary` inside its `h2`; it marks the running build, not the newest entry. The version line fills `{version}` through `formatSiteVersionLabel` (`src/lib/site-version-label.ts`), which appends the version when a translation drops the placeholder. Entries have no dates, because `siteUpdates` does not record them.

## Comic, Costume, and MySekai List Pages

- **Shared shape**: each page puts the `h1` and a muted count line in `pageIdentity`. Paged lists (costumes, furniture, soundtracks) count the first page's `pagination.total` and hide the line while loading or when the API leaves it out; client-filtered lists (comics, secret shop, materials, photo frames) count the visible results once loaded.
- **Character chips**: `src/lib/components/shared/CharacterChipRow.svelte` is the stamps page's chip row as a component (a labelled `section`, "All characters" first, `aria-pressed` chips with `CharacterAvatar variant="xs"`, loading and error states). Costumes pass character IDs; furniture passes its `game_character` tags (`id` is the tag ID it filters by, `characterId` the tag's `externalId`).
- **Comics** (`/comics/:region`): search and an episode-order `ListToolbarButton` share one `inlineSearch` row. The order is `sort_order=desc` in the URL (`parseComicSortOrder`, `sortComicsById` in `src/lib/domain/comic.ts`), carried by region links and search, and the preview steps through the sorted results. Tiles add a muted `#<episode>` under the title: the number in the `comic_NNNN` bundle name from `getComicEpisodeNumber` (IDs are 1001–1068, and TW/KR/CN lists start at `comic_0041`), or the ID when the name has no number. The API lists comics in ID order, which is episode order; the grid is 2/3/4 columns at base/`md`/`lg`. Comics have no unit field, so there is no unit filter or unit label.
- **3D costumes** (`/costumes/:region`): the rarity `select` (aria-label "Rarity", "All rarities" first) and the ID order share the `inlineSearch` row; the character filter is `CharacterChipRow` in `filters`. `CostumeTile` shows the name on one line, up to four overlapping decorative wearer avatars from `getCostumeWearers` (`src/lib/domain/costume.ts`) with the text "Worn by n" or "<name> only", and a `badge-warning` "Rare" tag at the image's start corner. The API has no part or source filter, so the list has none.
- **MySekai furniture** (`/mysekai/fixtures/:region`): the genre, sub-genre, series, and unit `select`s are named by `aria-label` with an "All …" first option, two per row on phones and a wrapping row from `sm`, beside the ID order; character tags use `CharacterChipRow` in `filters` (left out when the region has none). The grid is 3/4/6 columns at base/`sm`/`lg`. `MysekaiFixtureTile` is shared with material detail, which passes its optional `badge`. List items carry no colour, so there is no colour filter.
- **MySekai secret shop** (`/mysekai/shop/:region`): the sections (All, Materials, Tools) are a URL-driven `tabs-border` tablist like the stamp categories (`resultsId="shop-results"`). Rows are a 52px icon on the sunken surface, the name with the limit from `getMysekaiShopLimit` (`src/lib/domain/mysekai.ts`: "n per World Pass" or "No purchase limit" for `none`, nothing for a missing or unknown type), and one price pill per cost. Filtering uses `filterMysekaiShopItems`.
- **MySekai soundtracks** (`/mysekai/soundtracks/:region`): the category `select` (aria-label "Category", "All categories" first) sits beside the search; rows keep the jacket, the title on one truncated line with a `title`, the category, the 44px play button, the download button, and the seek row of the playing track.
- **MySekai materials** (`/mysekai/materials/:region`): the material types (All, then `mysekaiMaterialTabs`: wood, mineral, plant, other, where other is every other `mysekaiMaterialType`) are a URL-driven `tabs-border` tablist like the shop sections (`type` in the URL, `resultsId="material-results"`); search has its own row. The count is the visible results once loaded. Rows are a 56px icon on the sunken surface, the name with a muted "Rarity n" pill (from `getMysekaiMaterialRarity`, omitted when unknown), and the harvest sites joined with " · " on one truncated muted line that carries them in its `title`. The grid is 1/2/3 columns at base/`sm`/`lg`.
- **MySekai photo frames** (`/mysekai/photo-frames/:region`): `h1`, the count of visible results, and the search row. Tiles are not links: the preview keeps its 988:950 frame on the sunken surface with `object-contain`, and the name is one truncated line with a `title` (the description shows only when it differs from the name, which no region's data does today). The grid is 2/3/4 columns at base/`md`/`lg`.

## Costume, Furniture, and Material Detail Pages

- **Shared shape** (`/costume/:region/:id`, `/mysekai/fixture/:region/:id`, `/mysekai/material/:region/:id`): breadcrumbs and the region switch stay in `PageHeader`. The hero is `MysekaiDetailHero.svelte` (`media`, `tags`, and `children` snippets plus the `h1` `title`): the stage card without a backdrop (`STAGE_CARD_CLASS`, `STAGE_PADDING_CLASS`, `STAGE_TITLE_CLASS`) with the image in a sunken square frame of 10rem (11rem from `lg`) on every page and at every width, beside the text from `sm` and above it on phones, then the tag row, the `h1`, and the page's content. Tag chips use `DETAIL_TAG_CHIP_CLASS` and `DETAIL_PRIMARY_TAG_CHIP_CLASS` from `src/lib/styles/mysekai-detail.ts`. The game ships these images small (material icons and furniture thumbnails 152×152, costume thumbnails 128×128, checked 2026-12-06), so the hero draws them at their natural size, centred (`DETAIL_HERO_IMAGE_CLASS`), and the small frame hugs them with even padding instead of stretching them. Costume and furniture heroes end with a fact row: `MysekaiInfoRow` cells inside a `dl`, a muted label over a bold value on the sunken surface; the material hero has none. Panels below use `MysekaiDetailSection` (an `h2` named section with an optional muted count), two columns from `lg` (`minmax(0,1.4fr)_minmax(0,1fr)`), stacked below. Loading is `MysekaiDetailStatus` with `kind` (`costume`, `fixture`, `material`): the same hero as a placeholder with that page's fact columns (3 from `sm` for costumes, 4 from `md` for furniture, none for materials), then its panels (two columns for furniture, the craftable case with material costs beside how to obtain), all `aria-hidden`; it also shows the not-found and error states. The internal resource code is a muted footnote with the code in `font-mono`.
- **Costume**: tags are the rarity (`badge-warning` "Rare", as on `CostumeTile`, or an outline "Normal") and `#id`; facts are how to obtain (every distinct `howToObtain`), the number of colours, the designer (not "-"), and the release date; the number of wearers is only in the "Worn by" title. The fact grid has one column per fact, at most three (two on phones); with more than one way to obtain, that cell takes a full row of its own. The Colours panel groups the variants by part with `getCostumePartGroups` (`src/lib/domain/costume.ts`: body, head, hair, then other parts; each thumbnail once per part, named by part and colour, or `#<colorId>` for a colour without a name, in its `alt` and `title`; each group is a `role="group"` labelled by its `h3`), 4/6/8 square thumbnails per row at base/`sm`/`md`. The detail lists one costume row per character, part, and colour, so most rows share a thumbnail; only distinct thumbnails show. "Worn by" lists `CharacterAvatar variant="lg"` (not links). The hero shows the outfit's main thumbnail; the page has no colour picker.
- **Furniture**: tags are the genre (main / sub) as `badge-primary` and `#id`, then the description and the fixture's tags as outline chips (not links); facts are size, placement, where it can be placed, and craft limit, each only when known. The left panel lists the materials per craft as 56px rows (44px icon, name, material type, end-aligned `×qty`) linking to the material page. The right column holds How to obtain (can be sketched, obtainable by exchange, and the resource code), the disassembly returns (same rows), the character bonus, and the colour swatches when there is more than one colour. Without a blueprint the resource code sits in the hero.
- **Material**: tags are the material type (`badge-primary`), "Rarity n", and `#id`; then the description (`max-w-prose`), the harvest sites as outline chips, and the resource code. One "Used to craft" panel follows with the number of furniture items beside its title and `MysekaiFixtureTile`s (3/4/6 columns at base/`sm`/`lg`) whose `badge` puts the `×qty` pill at the image's top end corner; the furniture list passes no badge, so it is unchanged.

## Virtual Live Detail Page

- **Shape** (`/virtual-live/:region/:id`): breadcrumbs and the region switch stay in `PageHeader`. `VirtualLiveDetailHero.svelte` is the stage card without a backdrop (`STAGE_CARD_CLASS` with the `STAGE_CONTENT_MEDIA_CLASS` banner layout, the same as the event and gacha fallback, and `STAGE_TITLE_CLASS`); it holds the banner (`virtual_live/select/banner`, 792×240, so a sunken `aspect-33/10` frame at most 792px wide, beside the text from `lg`; it opens `ImagePreviewDialog`), the type (`DETAIL_PRIMARY_TAG_CHIP_CLASS`), a status chip from `getCurrentEventTiming` (no chip for "ended" without an end date), `#id` (`DETAIL_TAG_CHIP_CLASS`), the `h1`, and `MysekaiInfoRow` facts for the start, the end, and the waiting room period when it has a time (full row on phones). Below, two columns from `lg` (`minmax(0,1.5fr)_minmax(0,1fr)`): Sessions, Program, and Information, then Characters, Cheer Coin Rewards, Rewards, and Additional Data, each a `MysekaiDetailSection`. The internal resource code and, in development, the debug JSON button are a muted footer of the Additional Data panel; the footer is left out when there is neither, and the panel when it has nothing (the header keeps the debug button only when no live loaded). The program panel previews the first four steps with their jackets (an icon box for MC steps) above the full-program dialog. The loading state is `DetailPageSkeleton` with `kind="virtual-live"`.
- **Sessions** (`VirtualLiveSessionsPanel.svelte`): lives have up to 276 sessions over about 11 days, so `summarizeVirtualLiveSessions` in `src/lib/domain/virtual-live-sessions.ts` groups them by local calendar day (the zone the page formats dates in) and derives each session's state (`now` from the start up to the end, exclusive; a started session without an end counts as running), the running and next session, the anchor day (the running session's, else the next one's), and the shared session length. The title's count reads "n sessions · 30 minutes each" when there are at least two sessions and all are as long; then chips show the start only, otherwise start–end, with the end's date when the session crosses midnight. "Now playing" and "Next" (with `Intl.RelativeTimeFormat`) tiles show only when they apply. Each day row has the date, weekday, and count at the start (above the chips below `sm`). Chips are ended (sunken, muted), now (`bg-success`, bold, with a leading dot), or upcoming (outlined), and each carries sr-only text with the full range, "After Event" when set, and the state; the legend is `aria-hidden`. Two 44px toggles with `aria-expanded` and `aria-controls` sit in the footer. The ended-sessions toggle hides ended sessions; whether they start hidden is decided once when the panel opens (`shouldCollapseEndedSessions`: the live has sessions to come and more than five have ended), clock ticks only move chips between states, and once every session has ended they all show and the toggle goes. The day toggle appears when more than three days would show: `limitSessionDays` draws three days from the anchor day on (shifted back to keep three near the end), or the first three for a fully ended live, and "Show all n days" removes the limit; sessions without a start form a last "Not available" day that counts toward it. Ended sessions are filtered first, then the day limit applies. The page owns one 30-second clock (`nowMs`) for the chip and the sessions; the live renders from a streamed promise, so clock-dependent markup renders in the browser only. Date formatters are cached per locale so ticks do not rebuild them.

## Unit, Mission, and Title Pages

- **Unit detail** (`/unit/:region/:unit`): from `lg` a `22rem` hero column beside the content column, stacked below it. The hero is the stage card without a backdrop (`STAGE_CARD_CLASS`, `STAGE_PADDING_CLASS`, `STAGE_TITLE_CLASS`) with a 4px top bar in the unit profile `colorCode` (primary as fallback), the unit logo on a `--archive-surface-asset-backdrop` plate (decorative, `alt=""`, because the `h1` below names the unit; `UnitIconBadge` when there is no logo), the `h1`, and the profile sentence. The content column holds the Members panel (main members as `content-card-inset` tiles with `CharacterAvatar variant="default"` ringed in the unit colour, two columns on phones and four from `sm`; Virtual Singers as 44px chips under "Support members") and the Unit songs panel. `splitUnitMembers` in `src/lib/domain/unit-detail.ts` separates the two lists (game characters 21–26 support every unit except `piapro`, whose Virtual Singers are its members). The songs stream separately from the profile: the loader asks the song list endpoint for the six newest released songs with the unit's `music_tag` (`musicTagByUnitCode`), and "View all" opens `/musics/:region?music_tag=<tag>`. Jackets use `AssetImage` with `loadMode="visible"` and an empty `alt` (the title in the same link names the song). The panel and its heading stay mounted while the songs load. While the unit itself loads, the placeholder has the same columns: the profile card (accent bar, logo plate, name, profile lines), the member tiles, and, when the unit has songs, the songs panel. A song failure shows an alert and a Retry button inside the panel; Retry fetches only the songs from `/unit/:region/:unit/songs` (the same single bounded request, through `src/lib/server/unit-songs.ts`) instead of re-running the page load, keeps the hero and members mounted, and moves focus to the panel heading (`tabindex="-1"`), because the button leaves with the error.
- **Missions** (`/missions/:region`) and **Titles** (`/honors/:region`): `CatalogueFrame` with the `h1`, a count line, and a `tabs-border` tablist in `pageIdentity`, following the stamp categories: the tabs change the URL, arrow keys, Home, and End navigate at once and move focus to the new tab, and the results field is the `tabpanel` through `resultsId` and `resultsLabelledBy`. The Missions count is the sum of the family totals on the All tab (`getMissionOverviewTotal` in `src/lib/domain/mission-overview.ts`, shown only once every family has a total). On the All tab each family panel heads its name with its count beside it and a "View all" `ViewAllLink`, then previews four missions: the goal, the reward names under it (hidden from assistive technology), and the `RewardItem` chips at the inline end, which carry each reward's name and quantity. Story missions have no text, so their preview goal is "Read N episodes". The Titles count is the first page's `pagination.total`: title groups, or titles on the Kizuna tab, whose list is paged by title. Search and the ID-order `ListToolbarButton` share one `inlineSearch` row. Each title card shows the artwork and name, then one meta line: the category (on the All tab only), the number of titles in the group, and the highest level (`getHonorGroupMaxLevel` in `src/lib/domain/honor-summary.ts`); the card button's `aria-label` lists the same parts. While the list loads, the selected category keeps its tab so the tabpanel has a label; once loaded, a category the list lacks (a stale `honor_type`) loses its tab, the results field falls back to its own `aria-label`, and the All tab takes the tab stop. A family's "View all" on the Missions All tab moves focus to that family's tab, like the arrow keys. Preview rows list under the goal only the names of rewards shown as icons, because a reward without an icon names itself in its chip.

## Page Titles

All four sites share one browser-tab title convention, assembled by
`createPageTitle` from `@platform/ui-shell` (`packages/ui-shell/src/page-title.ts`):

- Home page: `Sekai Viewer`
- List page: `Cards JP | Sekai Viewer` (the region stays glued to the catalog segment)
- Detail page: `<content title> | Cards | Sekai Viewer`; while content is
  loading or missing, degrade to the existing `<prefix> <id>` fallback
  without the catalog segment

Site names: content-site = Sekai Viewer, tools-site = Sekai Tools,
media-lab-site = Sekai Media Lab, account-site = Sekai Account. content-site
binds the site name in `apps/content-site/src/lib/page-title.ts`
(`createPageTitle(pageTitle, ...context)`), media-lab-site in
`apps/media-lab-site/src/lib/page-title.ts` (variadic segments); other pages
should use these wrappers rather than concatenating separators by hand.
List-page catalog segments reuse the same `common.navigation.*` key as the
breadcrumb / sidebar (see Layout / Navigation Component Architecture).

## Sidebar Rules

Sidebar rendering is owned by `packages/ui-shell/src/viewer-shell.svelte`.

Current sidebar item type is:

- section items
- link items
- disabled link-shaped items
- optional icon support

Rules:

- Use a section item for non-clickable group labels.
- Disabled items should still use the same structural layout as enabled items for alignment consistency.
- Sidebar links should close the drawer when clicked.
- `content-site` sidebar labels must come from the CDN dictionaries loaded through `@platform/i18n-runtime`.

Current `content-site` sidebar groups:

- Home
- Game News
- Library (`navigation.library`): permanent reference data
  - Characters & Units
  - Cards
  - Songs
- Activities (`navigation.activities`): scheduled, time-bound content
  - Events
  - Gachas
  - Virtual Lives
- Progression (`navigation.progression`): mission goals and the honors they award
  - Missions
  - Honors
- MySekai (`navigation.mysekai`): MySekai reference data
  - Furniture (`/mysekai/fixtures/:region`, detail `/mysekai/fixture/:region/:id`)
  - Materials (`/mysekai/materials/:region`, detail `/mysekai/material/:region/:id`)
  - Soundtracks (`/mysekai/soundtracks/:region`)
- Project (`navigation.project`)
  - Support
  - Update log (`/updates`, `updates.title`); this entry lives in the sidebar, not the settings menus.

Place a new destination in the group that matches its content rather than adding
a catch-all section.

Every link above has a real destination.
Character list/detail routes use `/characters/:region` and `/character/:region/:id`.
Virtual Live list/detail routes use `/virtual-lives/:region` and
`/virtual-live/:region/:id`.

## I18n Rules

Event-type display text is localized through `svelte-i18n`. Unit display names come from the master API unit profile list.

Current helper:

- `apps/content-site/src/lib/event.ts`
- `apps/content-site/src/lib/unit-profile.ts`
- `apps/content-site/src/lib/server/unit-profiles.ts`

Rules:

- Do not hardcode translated event type strings in page components.
- Do not hardcode unit names in page components or filter metadata. Use `/unitProfiles/{region}/list` through `fetchUnitProfiles`, and fall back with `formatUnitFallbackLabel`.
- Keep server-side unit profile caching in `apps/content-site/src/lib/server/unit-profiles.ts`; cache validation should use the version key from `/versions/{region}`.
- Keep music tag to unit-code mapping in `apps/content-site/src/lib/unit-profile.ts` because some API tag values differ from unit codes.
- Add user-facing navigation labels to the external `sekai-i18n-reborn` dictionaries.
- Add new source keys first to the matching `packages/i18n-source/content-site/*.json` namespace; use `common.json` only for labels shared across multiple scopes and `server.json` for server-only messages.

## Practical Modification Strategy

When changing `content-site` UI, prefer this order:

1. Check whether daisyUI already owns the property.
2. If yes and the change is global, use `@utility`.
3. If the change is local, use markup utility classes.
4. If behavior or structure repeats, extract a shared Svelte component.
5. Put non-component shared constants under `src/lib/styles` or another non-component folder.

## Shared Interactive Audio Controls

- `AudioPlayer` from `@platform/ui-shell` is the full music player component for music previews and event BGM. It is used by `EventDetailBgmCard`, `MusicPreviewCard`, and `VirtualLiveSetlistMusicPlayer`.
- `VoicePlayButton` from `@platform/ui-shell` (`packages/ui-shell/src/voice-play-button.svelte`) is the compact circular voice play button with a playback progress ring for short voice clips such as card gacha phrases. In `content-site` it is used by `CardDetailInfoCard` and `VirtualLiveTimelinePanel`.
- Both controls manage their own `HTMLAudioElement` state and take localized labels. `AudioPlayer` takes a single `src`; `VoicePlayButton` takes an ordered `sources` array and tries each candidate in turn when one fails to load or decode.
- `VoicePlayButton` should surface missing voice assets with a disabled error icon and localized tooltip (`errorLabel`) once every source has failed, instead of silently reverting to the idle play state.

## Virtual Live Timeline Conventions

- Keep Timeline parsing server-side behind
  `/virtual-live/:region/:id/timeline/:setlistId`; clients consume normalized
  JSON rather than raw `.playable` or `.asset` resources.
- Support only the exact MC formats: `mc_timeline` reads
  `virtual_live/mc/timeline/{bundle}/{bundle}.playable`; legacy `mc` reads
  `virtual_live/mc/scenario/{bundle}/{bundle}.asset`. Other setlist types stay
  unsupported until their asset format is confirmed.
- Use the route's content region for assets, character names, and Character3D
  resolution. Do not fall back to another region when an asset is unavailable.
- Timeline loading is on demand from the Setlist dialog. Preserve category
  filters, progressive rendering, and per-row errors so an unavailable timeline
  does not make the full Virtual Live detail page unavailable.

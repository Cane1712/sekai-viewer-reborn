# @platform/ui-shell

## 0.8.0

### Minor Changes

- 92013d1: On screens 1280px and wider, the sidebar rail can collapse to a narrow column of icons, so the page content gets the freed width. A button at the top of the rail collapses and expands it. In the collapsed rail, each destination keeps its name for screen readers and shows it beside the icon on hover or keyboard focus, section titles become thin dividers, and the current page stays highlighted. Each site remembers the choice in its own cookie (`content_site_sidebar_collapsed`, `tools_site_sidebar_collapsed`, `media_lab_site_sidebar_collapsed`), which the server reads so the page loads at the saved width. Below 1280px the navigation drawer is unchanged and always shows full labels. The content-site guided tour shows the full rail while it is open.

  `@platform/ui-shell` adds the `sidebarCollapsed`, `sidebarCollapsedCookieName`, `forceSidebarExpanded`, `collapseSidebarLabel`, and `expandSidebarLabel` props to `ViewerShell`, and `readSidebarCollapsedCookie` and `buildSidebarCollapsedCookie` (also exported from `@platform/ui-shell/sidebar-rail`). `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.

## 0.7.0

### Minor Changes

- da5d991: The interface language menu is now a searchable list. It finds languages by native name, English name, code, or their name in the current interface language, suggests the languages the browser prefers, and lists every language in up to three columns, depending on the available width (one column on phones). Escape first clears a search, then closes the menu. On phones, the settings panel shows one language row that opens a full-height language dialog; choosing a language keeps the settings panel open and returns focus to the row. On a first visit without a saved language, the server picks the interface language from the browser's `Accept-Language` header instead of the site default; it does not save that choice, and detected pages, page data, and the `content-site` home data endpoint answer with `Vary: Accept-Language`.

  `@platform/i18n-runtime` adds `matchUiLocale`, `resolveUiLocaleFromAcceptLanguage`, `resolveRequestUiLocale`, `varyOnDetectedUiLocale`, `suggestUiLocales`, `filterUiLocales`, `getUiLocaleDisplayNames`, and `uiLocaleEnglishNameByCode`. `@platform/ui-shell` adds the `LanguagePicker` and `LanguagePickerDialog` components. `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.

## 0.6.0

### Minor Changes

- 90824f5: The content site sidebar gains a "More sites" group that links to the Story Reader, Live2D, and Chibi on the media lab site and to the Event Tracker and Music Recommender on the tools site. Event, card, and character pages link to their stories in the Story Reader. Each link appears only when its site's address is configured. Shared sidebar links can now be marked as links to another site, which opens them in a new window with an indicator icon.
- 3f06485: Clicking a link now gives immediate feedback while the next page loads: a progress bar appears along the top edge after 120ms, the outgoing page dims when the wait is longer, and screen readers are told when loading takes more than a second. Navigations that finish quickly show nothing. The same bar covers cross-site links and full-page reloads until the browser replaces the page.

### Patch Changes

- 6c843c9: Audio that fails to load on content-site now says so instead of claiming there is no audio. The card page's gacha phrase voice button showed "No event BGM available" on a failed load because the `card` and `event` i18n namespaces load together and both defined `audioUnavailableLabel`; it now uses the new shared `audioLoadFailedLabel` ("Failed to load audio."), and the unused card-namespace key is removed. `AudioPlayer` gains an optional `errorLabel` for the load-failure state, so the event BGM, music preview, and virtual live setlist players show the same failure message while keeping their "no audio" text for a missing source. Other `AudioPlayer` consumers are unchanged until they pass `errorLabel`.

## 0.5.1

### Patch Changes

- 55ce4ce: Validate URL environment variables when each app starts. A set API, asset, i18n, tools-site, or support-page URL must now be an absolute http(s) URL (the public asset base may also be a path such as `/storage`); otherwise the server exits with an error that names the variable without printing its value, instead of serving pages whose data or links are silently broken. Content-site also refuses to start without `PUBLIC_REMOTE_ASSET_BASE_URL`, which every client-side asset URL needs. Unset optional values and image builds without runtime configuration keep working as before.

## 0.5.0

### Minor Changes

- 87d1274: Add Bonds honors to the Honors catalogue as a category of character pairs, searchable by honor or word name. `HonorDegree` now lays out `kind: "bonds"` as the game does: tinted 9-slice halves, the pattern, both 160×136 character canvases under the degree mask (per-side windows in sub slots), the frame, the word, and level icons. Callers pass only the unit colours, character and word assets, rarity, and level; the reverse view swaps the units instead of mirroring. The caller-supplied Bonds geometry and the per-layer `mask` it needed are removed.

  Call honors "titles" and Bonds honors "Kizuna titles" in user-facing English copy, as the game does outside its internal names.

- 99279a0: Add a MySekai group to the content-site sidebar with Furniture, Materials, and Soundtracks catalogues. Furniture can be searched and filtered by genre, sub-genre, series, unit, and character, and each piece has a detail page with its size, placement, tags, crafting materials, disassembly returns, and character bonus. Materials list where they are gathered and which furniture they craft. Soundtracks lists the MySekai music record soundtracks by category, and plays them in place. MySekai images and soundtrack audio are read from the JP asset server in every region, since the other servers do not host them.

  Regenerate the master API SDK for the new `mysekaiFixtures`, `mysekaiMaterials`, and `mysekaiMusicRecords` operations.

  Add a MySekai Secret Shop page (JP 7.0.0) listing the materials and tools the shop sells, with their crystal price and per-World-Pass purchase limit; materials link to their pages. Support JP 7.0.0 solo virtual lives: list and filter them as Solo Live, show their Cheer Coin rewards by coins spent, including the leftover-coin reward, and show the group banner for solo and virtual message lives, which have no banner of their own. Rewards of MySekai materials and tools, stamps, and virtual live archive items show their icons instead of a placeholder, and a stamp reward opens in the image preview with WebP and PNG downloads.

  Regenerate the master API SDK for the `mysekaiShops` operation, the solo virtual live reward fields, and the virtual live list's `virtualLiveGroup`.

  Add a Stamps page to the content-site sidebar, after Titles. Stamps can be searched by name, filtered by category (single character, bond, text, other) and by one character, with a switch that adds a second character so only stamps showing both appear. The list shows only the stamp images; selecting one opens the image preview with the stamp's name, its characters, and how it is obtained, and WebP and PNG downloads. The shared image preview accepts optional content below the image.

  Regenerate the master API SDK for the new `stamps` list operation.

  Add source tabs to the Stamps page (stamp shop, virtual live, character rank, exchange, crystal shop, other), which keep the stamps that come from that source, with the master API's new `source` filter. Regenerate the master API SDK for it.

- 806897b: Add shared theme preference normalization, resolution, and document application helpers.
- 9448eb7: The tools-site event tracker shows each ranked player as the game does. Ranking rows and mobile cards show the leader card's thumbnail beside the player name, with the trained art only when the player chose it (`defaultImage` is `special_training`). Player details show the wide profile art (`character/member_small`) dressed like the game's profile card, with the L rarity frame, attribute, rarity stars, and Master Rank diamond (hidden at rank 0) at the game's positions, plus a level bar; the player's name and their titles in the game's main and sub slots sit beside it, stacking under the art on narrow screens. Titles cover Kizuna titles with their chosen word, side swap, and Virtual Singer outfit. Rank reward titles now follow content-site's rules, drawing an event title on the event background under its rank overlay, and replace the placeholder rank-range badge, which remains only when no title art is available.

  The title rules that map honor master data onto `HonorDegree` move from content-site into `@platform/ui-shell/honor-degree-adapter` so both sites share them; a player's held level can now select that level's rarity and Live Master art. Content-site behavior is unchanged.

  `HonorDegree` now draws an event title's sub-slot rank badge (`rank_sub`, 120×38) at the bottom centre of the 180×80 sub slot, where the game places it, instead of the top right, and a rank match title's sub-slot tier badge (158×40) at the bottom centre instead of the top. This also corrects the sub titles in content-site's Titles catalogue and title previews.

  `HonorDegree` now draws Live MASTER titles as the game does: the scroll, ten level stars in the main slot (the lit count is the level's last digit, ten on whole tens), and the clear count on the scroll's ribbon with the game's digit sprites. Content-site's Titles catalogue and previews show the scroll and stars; the tracker also shows each player's clear count from their title missions. Card art loads from the JP bucket first with the page's region as the fallback.

- ad71924: Align the shared `@platform/ui-shell` primitives with DESIGN.md §8: the global notification banner now composes daisyUI `alert`, `status`, and `btn` instead of a parallel custom component; the audio download toast uses daisyUI `toast` + `alert`; image preview, region switcher, theme controls, audio player, and drawer links keep a 44px interactive box; shared components drop hand-picked radii, large shadows, backdrop blur, and the raw `bg-white` / Tailwind palette swatches in favour of daisyUI defaults and semantic tokens; media placeholders and fades honour `prefers-reduced-motion` and `data-low-motion`; `BrandLockup` accepts `title`/`badge` so `ViewerShell` no longer duplicates its markup; and account-site scans `packages/ui-shell/src` for Tailwind utilities.

### Patch Changes

- 7382b8f: Keep the shared audio-player progress display synchronized after seeking during playback.
- 59fa127: Put the card thumbnail's attribute icon back in the top-left corner, using the top-left artwork that the large card image uses.
- 17d582e: Add an onboarding guide and versioned update log to content-site.

  Guide visitors with a responsive spotlight tour of home, sidebar categories, settings, region, theme, and language controls instead of a standalone introduction dialog. Highlight home content or its real navigation link without changing the current route, and restore tour-owned drawer and scroll state on exit.

  Smoothly transition the spotlight and its cutout between guide steps while respecting reduced-motion preferences.

  Highlight the theme and language menu-opening buttons before showing their options, including the shared settings entry on mobile.

  Advance active tours when visitors click the highlighted region without activating the underlying content. Ignore outside clicks and Escape, remove the skip action, and reserve early dismissal for the visible close button; the final step requires the explicit Finish action.

  Remove the redundant back-to-home button from the update log, retaining its home breadcrumb.

  Move the update log entry from settings menus to the sidebar's Project group.

  Explain each content display preference through dedicated site-tour steps in desktop and mobile settings, keeping the setting rows limited to their labels and switches.

  Offer an optional first-use guide when opening card, song, and virtual live catalogue filters, remembering the user's choice separately for each catalogue. Cover each available card and song filter with its own step or a complete grouped highlight, including the composer, arranger, and lyricist filters together in the song credits step.

  Expose optional generic semantic group metadata on shared sidebar rows for consumers that need to identify complete navigation groups.

- 928ec44: Give the top navigation bar, and the content-site mobile bottom bar with it, a stronger frosted-glass look: more of the page shows through a lighter, more strongly blurred tint, and a light rim with a top highlight defines its edge in both light and dark mode. Without backdrop blur, and under low motion or reduced motion, both keep an opaque bar.
- 980cf5e: `HonorDegree` shows a pill-shaped, pulsing placeholder on the sunken surface while a title's images load, and then shows all its layers together with a short fade, instead of an empty box whose layers appear one by one. It waits for every layer image (including Bonds masks, pattern, and characters) to load or fail; titles whose images already loaded in the page draw at once. The pulse and fade stop under reduced motion and the site low-motion setting. This covers the title preview dialog, the Titles catalogue, and the tools-site tracker's ranking reward titles.
- a70fcbe: Regenerate the master API SDK with Honors, Bonds Honors (including character-pair filtering), Missions, Event Honor Bonuses, MySekai photo decorations, Costume3D list/detail, and newly documented paginated list contracts. Add content-site Missions and Honors catalogues, and distinguish event honor bonus rules from ranking-reward honors on event detail pages.

  Render Live Master honors with the standard rarity-based local frame while keeping their custom level parts separate.

  Give the Honors catalogue a clear page identity and a labelled results region.

  Keep Character Missions in the Missions catalogue while expanding level goals in place with explicit target labels; remove repeated Character Rank reward references from mission rows.

  Move Character Rank rewards to Character detail pages with localized loading, empty, and failure states.

  Group the content-site sidebar into Library, Activities, and Progression sections instead of a single Explore section.

  Show each mission family in the Missions overview as soon as it loads instead of waiting for every family; a family that fails shows its own retry.

  Render Missions overview families as cards with a visible per-family loading skeleton.

  Load 24 Honors per page so the first page fills a desktop viewport before the next page loads.

  Add Character Missions to Character detail pages, load every Character Rank instead of the first 100, and summarize ranks with reward totals and milestone ranks.

  Show Story missions as a target ladder with reward totals and milestone targets, preview them by target and reward, and drop the duplicate target line from Normal missions.

  Lay out milestone and full reward ladders in the same width-driven columns, keeping milestones emphasized when every step is shown.

  Load every Normal mission at once, and pick a character before listing Character Missions; the Character detail page links to that character's missions.

  Describe Story missions as fully read episode goals, with the reading rule shown above the ladder.

  Drop the end-of-list note from Missions and Honors.

  Regenerate the sekai-master-api SDK for reward item names and gacha ticket asset bundles.

  Show reward items with their in-game icons and names in Story, Normal, and Character Rank rewards, and fix gacha ticket icons on event and virtual live pages. Open each Character mission as a card whose level goals and EXP or EX rewards appear in a dialog, on both the Missions page and Character pages. Keep the catalogue loading text for screen readers only.

  Show reward items as their game icon and quantity, naming each item in a tooltip and accessible label, with text when an icon is missing.

  Load every mission of the chosen character at once, and show ladder reward totals as icon and quantity.

  Center reward ladder rows vertically, and show Character Rank honor rewards as their small honor degree at the granted level.

  Place regular honor level stars at their measured position (x 51 + 16i) in both main and sub degrees.

  Enlarge reward item icons (48px in rows, 56px in totals) so detailed items stay legible beside small honor degrees.

  Centre trimmed honor frame textures instead of stretching them, and preview six Character missions on Character pages with an arrow on the See all link.

  List only honor ranks as Character Rank milestones and show the cumulative EXP each rank needs.

  Show "View all (N)" section-header links for Character missions and the Missions overview, matching the Character page Latest cards.

- 7382b8f: Add a mobile quick-navigation bar for direct access to primary content pages, and refine
  mobile homepage card/event layouts and catalogue toolbar behavior.
- 316ff04: Share the number-input spinner reset across all sites and improve content-site skill-level input readability.
- deb6956: Normalize browser-tab page titles across all four sites to `<content title> | <catalog title> | <site name>`, assembled by a shared `createPageTitle` helper in ui-shell; Sekai Tools, Sekai Media Lab, and Sekai Account replace their previous naming, and account-site gains a page title.
- 9c49d14: Keep unit icons on a white backdrop in dark mode again. A new `color.surface.assetBackdrop` token, emitted as `--archive-surface-asset-backdrop` by `@platform/ui-tokens/utilities.css`, gives game artwork drawn for a light ground a fixed white backdrop in every palette and theme, and `UnitIconBadge` uses it instead of the theme's `base-100`.

## 0.4.0

### Minor Changes

- 7e65cc0: Add an opt-in, dismissible global notification banner with accessible severity states and persistent local dismissal across all sites. Each site's root layout now loads active notifications server-side from the sekai-api `GET /notifications` endpoint (via `SEKAI_API_BASE_URL`) and falls back to rendering nothing when the feed is unavailable or misconfigured. The duplicated per-app notification parsers and request helpers have been extracted into shared, exported plain TypeScript utilities in `@platform/ui-shell` (`normalizeGlobalNotice`, `parseGlobalNoticesPayload`, `fetchGlobalNotices`, `stripTrailingSlashes`), with thin per-app adapters owning only private env/config access.

## 0.3.0

### Minor Changes

- 3ef365c: Share the Prismatic Archive palette mappings and controlled theme controls, and add tools-site palette and color-mode preferences.
  Replace the shared palette source for content-site with no intended visual change.

  Expose the private shared `AssetImage` component through its supported
  `@platform/ui-shell/asset-image` subpath for the tools-site banner.

### Patch Changes

- 3ef365c: Move canonical unit icon resolution and border colors into the shared UI shell.
- f02e5fa: Migrate shared and content-site UI patterns for daisyUI 5 compatibility.
- 742389d: Improve card detail page layout at large viewport widths by giving right-column content more consistent reading widths and grouping related cards more clearly. Delay the shared desktop navigation rail until extra-large viewports.

## 0.2.0

### Minor Changes

- 615125d: Add the opt-in Prismatic Archive foundation with additive semantic tokens, a
  persistent desktop rail option, and localized skip-to-content navigation. Update
  the content-site home to foreground the current event, group recent releases,
  and clarify its database directory and version provenance. Add deterministic
  browser visual-regression coverage for the streamed current-event banner. Simplify
  the card-list sorting controls to icon-only buttons. Add artifact-backed visual
  failure review and a manual, artifact-only baseline candidate workflow; CI never
  updates or commits snapshots automatically.
  Ensure content-site waits for its target locale dictionary during SSR and client
  navigations, retaining the previous complete locale while a user-requested
  locale change loads instead of visibly resetting to English fallback text.
  Bound remote dictionary cache lookups so timed-out requests are aborted and
  evicted for safe retry rather than permanently poisoning a locale/namespace key.
- 85c9c43: Add bounded positive jitter to shared image retry scheduling so concurrent image failures recover over staggered 300–360ms and 900–1080ms windows without changing retry policies or adding global concurrency limiting.

### Patch Changes

- 5c3cf63: Automatically retry image and preview loading twice before showing a fallback or failure state, improving recovery from temporary asset delivery errors.
- 85c9c43: Expose the shared image retry controller and explicit static/signed URL policies through `@platform/ui-shell/image-retry`.
- 07d232f: Release the ViewerShell landmark semantics correction.

## 0.1.4

### Patch Changes

- b673737: Move image preview format choices into the download menu instead of switching the preview image format.

  Align the image preview modal frame radius with rounded preview images.

- b673737: Add the regional gacha list page with SSR loading, infinite-scroll JSON data, localized controls, and gacha logo cards.

  Add gacha background previews and a localized, accessible card-probability detail dialog that batches metadata lookups for the displayed gacha cards.

  Keep card probability notes available from an accessible info tooltip beside the dialog trigger.

## 0.1.3

### Patch Changes

- d44571f: Improve viewer shell drawer accessibility with semantic controls.
- d44571f: Add shared low-motion and accessibility polish for viewer UI controls.

## 0.1.2

### Patch Changes

- 6721ff0: Update shared viewer UI shell and media controls used by app pages.

## 0.1.1

### Patch Changes

- ab99d20: Split shared image preview trigger and modal components.

# @apps/tools-site

## 0.5.0

### Minor Changes

- 92013d1: On screens 1280px and wider, the sidebar rail can collapse to a narrow column of icons, so the page content gets the freed width. A button at the top of the rail collapses and expands it. In the collapsed rail, each destination keeps its name for screen readers and shows it beside the icon on hover or keyboard focus, section titles become thin dividers, and the current page stays highlighted. Each site remembers the choice in its own cookie (`content_site_sidebar_collapsed`, `tools_site_sidebar_collapsed`, `media_lab_site_sidebar_collapsed`), which the server reads so the page loads at the saved width. Below 1280px the navigation drawer is unchanged and always shows full labels. The content-site guided tour shows the full rail while it is open.

  `@platform/ui-shell` adds the `sidebarCollapsed`, `sidebarCollapsedCookieName`, `forceSidebarExpanded`, `collapseSidebarLabel`, and `expandSidebarLabel` props to `ViewerShell`, and `readSidebarCollapsedCookie` and `buildSidebarCollapsedCookie` (also exported from `@platform/ui-shell/sidebar-rail`). `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.

### Patch Changes

- Updated dependencies [92013d1]
  - @platform/ui-shell@0.8.0

## 0.4.0

### Minor Changes

- da5d991: The interface language menu is now a searchable list. It finds languages by native name, English name, code, or their name in the current interface language, suggests the languages the browser prefers, and lists every language in up to three columns, depending on the available width (one column on phones). Escape first clears a search, then closes the menu. On phones, the settings panel shows one language row that opens a full-height language dialog; choosing a language keeps the settings panel open and returns focus to the row. On a first visit without a saved language, the server picks the interface language from the browser's `Accept-Language` header instead of the site default; it does not save that choice, and detected pages, page data, and the `content-site` home data endpoint answer with `Vary: Accept-Language`.

  `@platform/i18n-runtime` adds `matchUiLocale`, `resolveUiLocaleFromAcceptLanguage`, `resolveRequestUiLocale`, `varyOnDetectedUiLocale`, `suggestUiLocales`, `filterUiLocales`, `getUiLocaleDisplayNames`, and `uiLocaleEnglishNameByCode`. `@platform/ui-shell` adds the `LanguagePicker` and `LanguagePickerDialog` components. `@apps/account-site` is rebuilt against the new `@platform/ui-shell`; its pages do not change.

### Patch Changes

- Updated dependencies [da5d991]
  - @platform/i18n-runtime@0.4.0
  - @platform/ui-shell@0.7.0

## 0.3.0

### Minor Changes

- 51c7753: The tools site and the media lab site link back to the content site. Both sidebars gain a "More sites" group with a "Sekai Viewer" link, the Story Reader links to the event, card, or character a story belongs to, and the Event Tracker links to the tracked event. Each link appears only when the content site's address is configured. The 0.2.0 update log mentions the new links.
- 98a935b: tools-site and media-lab-site now offer all 29 interface languages, listed by native name in the language selector, and load translations from their own dictionaries in `sekai-i18n-reborn`, falling back to English when a translation is missing. tools-site gains a language selector in the header and mobile settings menu. Both sites render the selected language and text direction on the page, so Arabic and Hebrew display right to left. `@platform/i18n-runtime` now exports the native locale names and the root `<html lang dir>` page transform that content-site already used. tools-site layout mirrors in right-to-left languages: alignment, borders, the ranking switch and directional arrows follow the reading direction.
- 3f06485: Clicking a link now gives immediate feedback while the next page loads: a progress bar appears along the top edge after 120ms, the outgoing page dims when the wait is longer, and screen readers are told when loading takes more than a second. Navigations that finish quickly show nothing. The same bar covers cross-site links and full-page reloads until the browser replaces the page.
- e09af57: Show the live bonus a target plan consumes and let a plan be limited to a maximum live bonus, using the boost table from the master API. Regenerate the master API SDK with the `boosts` list endpoint.
- ad148ab: Let a target plan take the seconds a live needs besides its song, show the plan's total play time, and add a "shortest play time" objective for the JP server.

### Patch Changes

- 6c843c9: Audio that fails to load on content-site now says so instead of claiming there is no audio. The card page's gacha phrase voice button showed "No event BGM available" on a failed load because the `card` and `event` i18n namespaces load together and both defined `audioUnavailableLabel`; it now uses the new shared `audioLoadFailedLabel` ("Failed to load audio."), and the unused card-namespace key is removed. `AudioPlayer` gains an optional `errorLabel` for the load-failure state, so the event BGM, music preview, and virtual live setlist players show the same failure message while keeping their "no audio" text for a missing source. Other `AudioPlayer` consumers are unchanged until they pass `errorLabel`.
- 90824f5: The content site sidebar gains a "More sites" group that links to the Story Reader, Live2D, and Chibi on the media lab site and to the Event Tracker and Music Recommender on the tools site. Event, card, and character pages link to their stories in the Story Reader. Each link appears only when its site's address is configured. Shared sidebar links can now be marked as links to another site, which opens them in a new window with an indicator icon.
- 3268915: Music recommender: World Bloom is no longer listed as an unavailable mode. Its lives are Solo or Auto lives, and the deck bonus field now says to include the support deck bonus during a World Bloom event.
- 65321e6: Regenerate the master API SDK with the `costume2ds` list endpoint, which the Chibi viewer will read its model list from.
- Updated dependencies [6c843c9]
- Updated dependencies [51c7753]
- Updated dependencies [90824f5]
- Updated dependencies [98a935b]
- Updated dependencies [a9be7c9]
- Updated dependencies [3f06485]
- Updated dependencies [e09af57]
- Updated dependencies [65321e6]
  - @platform/ui-shell@0.6.0
  - @platform/i18n-source@0.5.0
  - @platform/i18n-runtime@0.3.0
  - @platform/sekai-master-api-sdk@1.1.2

## 0.2.0

### Minor Changes

- a09522a: Make the target plan's "Closest to the target" objective work for score targets, and for event-point targets above the old limit. An exact search now answers when the sum table would be too large, and still refuses a request it cannot prove within its limits. Update the English hint shown for such a request. Content-site and media-lab-site only pick up the shared i18n source package.
- a17f8fa: Add Auto mode to the tools-site music recommender and target plan. Auto ranks songs and plans targets with the Auto base score and Auto skill array under the same deck inputs as Solo, and results show which formula produced them. The mode strip now switches between Solo and Auto, and the other modes stay unavailable. Content-site and media-lab-site only pick up the shared i18n source package.

### Patch Changes

- a5a396f: Add a comics page to content-site at `/comics/[region]`, with a sidebar entry under Library. It lists the comics in the region's master data in ID order, with images from that region, and can be searched by title. A preview opens from each comic, with previous and next buttons, the left and right arrow keys, download, and open in a new window. Back closes the preview.

  Regenerate the master API SDK for the new `comics` routes and add the page's English source strings in a new content-site `comic` namespace. The other apps are included only because they consume these shared packages. Their behavior does not change.

- 22dcbf1: Add a 3D costume directory to content-site at `/costumes/[region]`, with a sidebar entry under Library. It lists whole outfits, one per name across every character who has it, with filters by character and rarity, a name search, and ID order. Each outfit has its own page at `/costume/[region]/[id]` with its designer, rarity, publish time, how to obtain it, characters, and colors.

  Regenerate the master API SDK for the new `costume3dOutfits` routes and add the pages' English source strings in a new content-site `costume` namespace. The other apps are included only because they consume these shared packages. Their behavior does not change.

- 889bfba: Add a MySekai photo frames page to content-site at `/mysekai/photo-frames/[region]`, with a sidebar entry under MySekai. It lists every photo frame of the region in the game's order, with its preview and name, and can be searched by name. Previews always come from the JP asset server, the only one that has them.

  Add the English source strings for the page to the content-site `common` and `mysekai` namespaces. Media-lab-site and tools-site are included only because they consume `@platform/i18n-source`. Their behavior does not change.

- Updated dependencies [a5a396f]
- Updated dependencies [22dcbf1]
- Updated dependencies [a09522a]
- Updated dependencies [889bfba]
- Updated dependencies [a17f8fa]
  - @platform/i18n-source@0.4.0
  - @platform/sekai-master-api-sdk@1.1.1

## 0.1.1

### Patch Changes

- 82217f4: Tell content-site visitors when a newer version of the site has been deployed. A notice above the page content offers a Reload button and a dismiss button. The site never reloads on its own, and dismissing hides the notice for that deployment in every tab. Content-site checks for a new deployment every 10 minutes and when the tab regains focus. Failed checks stay silent. While a newer deployment is known, it replaces the release-notes notice for the version the tab is running.

  Add the English source strings for the new notice to the content-site `common` namespace. Media-lab-site and tools-site are included only because they consume `@platform/i18n-source`. Their behavior does not change.

- 55ce4ce: Validate URL environment variables when each app starts. A set API, asset, i18n, tools-site, or support-page URL must now be an absolute http(s) URL (the public asset base may also be a path such as `/storage`); otherwise the server exits with an error that names the variable without printing its value, instead of serving pages whose data or links are silently broken. Content-site also refuses to start without `PUBLIC_REMOTE_ASSET_BASE_URL`, which every client-side asset URL needs. Unset optional values and image builds without runtime configuration keep working as before.
- 9980793: Add route error pages to tools-site (localized) and account-site (English) so expected 404s and other request errors show a heading and a way home, with a retry only for unexpected server errors, instead of the bare framework status text. Tools-site now logs each unexpected server error once with a correlation id, status, method, route pattern, and its cause chain, without the request URL, query, headers, or cookies, and returns only a generic message to the browser. Content-site and media-lab-site only pick up the shared i18n source package.
- Updated dependencies [82217f4]
- Updated dependencies [55ce4ce]
- Updated dependencies [9980793]
  - @platform/i18n-source@0.3.1
  - @platform/ui-shell@0.5.1

## 0.1.0

### Minor Changes

- e7ee078: Add a source-aware JP Solo music recommender to tools-site that ranks songs by score or event points with explicit source selection, revision provenance, and unavailable states, plus a target plan that finds the fewest lives or the closest total to reach a score or event-point target, for the JP, TW, EN, and KR regions (TW, EN, and KR use the Japanese song data for the songs the region shares with JP); content-site and media-lab-site only pick up the shared i18n source package.
- 0514d72: Add sponsorship links and homepage support calls to action.
- cc5d79c: Hide the tracker data export controls while the export format is being reconsidered.
- 9448eb7: The tools-site event tracker shows each ranked player as the game does. Ranking rows and mobile cards show the leader card's thumbnail beside the player name, with the trained art only when the player chose it (`defaultImage` is `special_training`). Player details show the wide profile art (`character/member_small`) dressed like the game's profile card, with the L rarity frame, attribute, rarity stars, and Master Rank diamond (hidden at rank 0) at the game's positions, plus a level bar; the player's name and their titles in the game's main and sub slots sit beside it, stacking under the art on narrow screens. Titles cover Kizuna titles with their chosen word, side swap, and Virtual Singer outfit. Rank reward titles now follow content-site's rules, drawing an event title on the event background under its rank overlay, and replace the placeholder rank-range badge, which remains only when no title art is available.

  The title rules that map honor master data onto `HonorDegree` move from content-site into `@platform/ui-shell/honor-degree-adapter` so both sites share them; a player's held level can now select that level's rarity and Live Master art. Content-site behavior is unchanged.

  `HonorDegree` now draws an event title's sub-slot rank badge (`rank_sub`, 120×38) at the bottom centre of the 180×80 sub slot, where the game places it, instead of the top right, and a rank match title's sub-slot tier badge (158×40) at the bottom centre instead of the top. This also corrects the sub titles in content-site's Titles catalogue and title previews.

  `HonorDegree` now draws Live MASTER titles as the game does: the scroll, ten level stars in the main slot (the lit count is the level's last digit, ten on whole tens), and the clear count on the scroll's ribbon with the game's digit sprites. Content-site's Titles catalogue and previews show the scroll and stars; the tracker also shows each player's clear count from their title missions. Card art loads from the JP bucket first with the page's region as the fallback.

### Patch Changes

- 7382b8f: Keep the shared audio-player progress display synchronized after seeking during playback.
- 72f61b6: Show Kizuna titles the way players can set them in the game. The Titles catalogue's Kizuna dialog gets display options that apply to every rarity: the word (the pair's default words and unlockable words, with each word's unlock condition), a Swap sides switch (the game's reverse view types), and, for a unit member with a Virtual Singer, the Virtual Singer's outfit: their own, or the partner's unit outfit (the `*_unit_virtual_singer` view types, drawn with that unit's character art, for example Leo/need Miku). Each pair opens with the defaults, and the catalogue cards keep them.
- fc085da: Keep World Bloom chapter metadata when a chapter has no character ID, but do not load or show a chapter ranking for it.
- 59fa127: Put the card thumbnail's attribute icon back in the top-left corner, using the top-left artwork that the large card image uses.
- 5dec4e6: Align content-site structure and accessibility with DESIGN.md: asset-card and news tag strips are real WAI-ARIA tablists with roving focus, Arrow/Home/End keys, and labelled tab panels; the current-event card no longer nests the tracker button inside the card link (stretched-link frame); music vocal rows no longer nest character links inside the selection button; detail, list, home, and event skeletons expose a loading status to assistive technology; card detail sections report load failures with a retry instead of an empty-state label; the gacha simulator shows a text error; the cards filter dialog uses daisyUI 5 fieldset/input classes and every list filter dialog is labelled; header popovers drop the false `aria-modal` and sit on the overlay surface; the remaining hardcoded strings (breadcrumb label, "N more", card alt fallback) move to the i18n dictionaries.

  Allow browser Back and Forward to close and restore stamp previews without leaving the list or changing its filters. Restore keyboard focus after WebKit history traversal, keep it on a preview action when loading stamp images changes Chromium's scroll-container focusability, and keep stamp preview actions at least 44px for touch. Preview state is history-only and is cleared on refresh. Media Lab and Tools are included as consumers of the shared localization source package.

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

- 4f04ffe: Migrate all four apps to SvelteKit 3 and adapter-node 6, including the new environment-variable modules and navigation/response APIs. Remove the adapter-node 5 chunk workaround now that adapter-node 6 uses Rolldown and no longer needs the patch; retain client-side EventDebugDialog and Howler bundles and verify the generated Node server output.
- 928ec44: Give the top navigation bar, and the content-site mobile bottom bar with it, a stronger frosted-glass look: more of the page shows through a lighter, more strongly blurred tint, and a light rim with a top highlight defines its edge in both light and dark mode. Without backdrop blur, and under low motion or reduced motion, both keep an opaque bar.
- c3974ec: Add an upstream-free `GET /healthz` endpoint for container probes.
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

- 5010c80: Route Live2D model and motion assets through a same-origin relay with canonical path validation, streaming responses, and loader-side URL rewriting. Refine the model studio controls with searchable motion and expression inputs, render the Live2D canvas at the device pixel ratio for a sharper model preview, and group the model catalog by character metadata.

  Add viewport interactions to the Live2D preview: wheel zoom, primary-button mouse pan, and two-finger pan and pinch zoom while preserving the current view across stage resizes.

- 806897b: Keep the streamed `/live2d` catalog and character-resolution payloads aligned: resolved model identities are preserved for grouping, while raw catalog models remain available during loading and character-resolution fallback.

  Adopt the shared `ViewerShell` shell architecture in media-lab-site: the shell now lives in the root layout (GlobalNotificationBanner with external-link label, localized skip/open/close and sidebar labels, desktop rail, Home + Lab tools sidebar) instead of the home page. The navbar gains tools-site-style settings dropdowns: a desktop cog menu with grouped primary/secondary region selection next to the theme palette/color-mode dropdown, and a single mobile tune menu combining region selection with theme controls, all with Escape/outside-click close and focus return. The region selection state is provided by the root layout over Svelte context so the navbar controls and the home page's primary/secondary card badges stay in sync; the selected primary region is also carried in the URL so streamed Live2D character translations use the selected Master API region; the in-content RegionSwitcher is removed. Also adds app-scoped theme storage keys with a first-paint theme bootstrap, local i18n message bundles driving all user-facing strings, synchronous mdi icon registration, and the shared `@platform/ui-tokens` palettes, while keeping the existing page-switch view-transition/fallback behavior.

  Bootstraps real media-lab content routes: user-facing strings move to route-aware `@platform/i18n-source/media-lab-site` namespaces (`common`, `home`, `live2d`, `story-reader`) with the local bundle runtime preserved, the placeholder home grid is replaced by localized Live2D Studio and 3D Asset Lab track entry points, the sidebar gains a Live2D Studio link and a disabled 3D Asset Lab entry, and new route shells land for `/live2d` and `/live2d/story-reader/[region]/[storyType]/[storyId]` with route-param validation, a catalog-backed Live2D landing load, a metadata-only Story Reader load, a reserved reader stage, and a localized app-level error page. Region context stays in path params; the Story Reader still has no scenario fetching or playback runtime, while standalone model loading is described below. Content-site and tools-site are included for the additive i18n-source export changes only.

  Adds a functional interface-language switcher to the media-lab-site navbar: a desktop translate-icon dropdown alongside the settings and theme controls, and a language section in the mobile settings menu, both listing the shared supported UI locales with the current one marked via `aria-current` and a check icon. Selecting a locale normalizes it through the shared helper, persists it in the `media_lab_site_ui_locale` cookie (path-scoped, `SameSite=Lax`, one-year max-age) via a pure `buildUiLocaleCookie` helper, and re-runs the layout loads with `invalidateAll` so the SSR layout receives the selected locale; Escape/outside-click close and focus return match the existing menus. Language menu labels and language names are externalized as `@platform/i18n-source/media-lab-site` `common` keys (`aria.switchUiLanguage`, `settings.interfaceLanguage`, `language.*`).

  Adds the standalone Live2D model viewer route `/live2d/[modelId]` with path-safe model-ID validation, a server load that resolves catalog metadata after a successful associated-catalog lookup, and a localized detail layout: back navigation, kicker/title header, model-ID, catalog-model, and viewer-status metadata, and an active 16:9 model stage. The reusable `Live2dModelStudio` presentation component exposes a stage snippet insertion point and playback-controls deck; body and facial `.motion3.json` files are handled separately, and facial motions are not treated as Cubism expressions. The `/live2d` landing page links to catalog-backed model routes; all user-facing strings are externalized as `@platform/i18n-source/media-lab-site` `live2d` keys, with synchronous mdi registration for the added controls. The standalone `model-viewer.ts` module adds a strict resolved descriptor parser plus an injected, browser-runtime-neutral controller for one-model loading, bounded preloading, cancellation, stale-result protection, command forwarding, and idempotent teardown, with focused unit coverage. The route now mounts an SSR-safe browser Pixi/Cubism adapter with a dedicated non-shared ticker, separate body/facial motion handling, lifecycle cleanup, and model fit/resize. The Cubism Core artifact is now pinned and vendor-controlled at `apps/media-lab-site/static/live2d/cubism-core/live2dcubismcore.min.js`, from SDK 5-r.5 with SHA-256 `8741f739779b5d5210872bd3d7d99f0f1e56e6c87409e7d26d6bb4b80aa1ef47`; redistribution approval and license terms must be maintained. Deployed-origin CORS proof and real-browser/WebGL smoke validation remain open; Story Reader playback is still unavailable because its scenario data, scenario-to-model mapping, and player flow are not implemented.

  Adds associated-catalog-backed Live2D model metadata to the `/live2d` landing page: the server loader fetches and validates the JP-only catalog, exposes ready/unavailable/error states, and the page lists model metadata with path-safe links to `/live2d/[modelId]`. The detail loader resolves a serializable model descriptor only after a successful catalog lookup and returns 404 only for an unknown model ID in that ready state; catalog unavailability and errors remain explicit route data. Body `motionFiles` and facial `facialFiles` remain separate metadata groups, and facial `.motion3.json` files are handled by the standalone adapter as facial motions rather than Cubism expressions. The standalone route uses the SSR-safe Pixi/Cubism adapter with explicit loading/error/unavailable states; display strings stay externalized as `@platform/i18n-source/media-lab-site` `live2d` keys, with synchronous mdi registration for the catalog states. The Cubism Core artifact is pinned and vendor-controlled at `apps/media-lab-site/static/live2d/cubism-core/live2dcubismcore.min.js`, from SDK 5-r.5 with SHA-256 `8741f739779b5d5210872bd3d7d99f0f1e56e6c87409e7d26d6bb4b80aa1ef47`; redistribution approval and license terms must be maintained. Deployed-origin CORS and real-browser/WebGL smoke proof remain open. Story Reader playback remains unavailable pending its scenario-to-model mapping and player runtime.

  Splits StoryReader out of the Live2D track into its own information architecture: `/live2d` becomes a single Live2D Model Viewer catalog page (the StoryReader card and the fixed `/live2d/sample-model` Model Viewer card are both removed, leaving the localized catalog-backed model list as the only model selection flow), a new `/story-reader` mode-selection landing presents exactly two localized, accessible mode cards — Text-Only and Live2D Player — deep-linking to `/story-reader/jp/unit/1` and `/live2d/story-reader/jp/unit/1` respectively, and a new text-only route `/story-reader/[region]/[storyType]/[storyId]` lands with a server loader reusing `parseStoryRouteParams` for a metadata-only reading-frame stub (`readerStatus: "awaiting-text-reader"`). The Live2D Player route keeps its contract and loader but now renders through a shared `StoryReaderRouteShell` presentation component with mode-distinct kicker/title/status copy, a back link to the mode-selection landing, and a cross-mode switch link for the same validated story address. The sidebar gains a Story Reader destination (active on both `/story-reader` and the Live2D Player route) while Live2D Studio remains the Model Viewer destination. All new visible strings live in the `@platform/i18n-source/media-lab-site` `story-reader` namespace (the media-lab i18n checker maps the new routes to it), with `mdi:script-text-outline` and `mdi:swap-horizontal` registered synchronously; the Story Reader route and model controller semantics remain unchanged, while the `/live2d` and `/live2d/[modelId]` routes now consume validated associated-catalog data. The app-local adapter validates the verified JP-only catalog contract, derives safe bucket URLs, and provides bounded cache/unavailable/error resolution. Standalone model playback now uses the SSR-safe Pixi/Cubism adapter; Story Reader playback remains intentionally unavailable because its scenario fetching, scenario-to-model mapping, and player runtime are still open. Facial `.motion3.json` remains metadata rather than Cubism expressions. The Cubism Core artifact is pinned and vendor-controlled at `apps/media-lab-site/static/live2d/cubism-core/live2dcubismcore.min.js`, from SDK 5-r.5 with SHA-256 `8741f739779b5d5210872bd3d7d99f0f1e56e6c87409e7d26d6bb4b80aa1ef47`; redistribution approval and license terms must be maintained. Deployed-origin CORS proof and real-browser/WebGL smoke proof remain open. The current associated catalog exposes no voice or sound URLs, so model voiceline playback is not part of this slice.

  Implements the functional Story Reader in media-lab-site with two user-selectable modes. The text 台本 route `/story-reader/[region]/[storyType]/[storyId]` resolves the story server-side against whole `sekai-master-db*-diff` collections (30-minute TTL cache), fetches the scenario `.asset` document, and flattens raw snippets into a script-style page: cast badges, talk rows with ordered voice candidates and playable voices, background changes, BGM cues, loop/stop sound effects, full-screen text, telops, and movie links, with every media URL resolved server-side. The Live2D Player route `/live2d/story-reader/...` ports the legacy sekai-viewer playback engine under `src/lib/story/player/` (checkpoint-batching snippet walker with First\* synthesis, LRU model queue, motion/expression application, Howler playback with lip sync) behind the existing `story-route` validation, adapted to the reborn architecture: `rootStore`/`TranslationCache` coupling is replaced by an injected `ILive2DTextResolver`, asset URLs are injected via an `ILive2DPlayerUrlContext` instead of the legacy axios/asset-domain module, and downloads run through a local rate-limited fetch pipeline (4 in-flight, 12 starts-per-second, bounded 429 retries honoring `Retry-After`) against the configured asset origin (`PUBLIC_REMOTE_ASSET_BASE_URL`, default `storage.sekai.best`) rather than the model-viewer relay. Story playback sources model data from the legacy `live2d/model_list.json` catalog (the associated catalog lacks story `CostumeType` coverage) with `BuildMotionData.json` motion metadata; a client-only `createStoryPlayerSession` mounts Pixi/Howler/Cubism after hydration into a 16:9 stage with click-to-advance, autoplay, text-animation, three volume channels, warning log, and progress reporting. A new catalog API `/story-reader/api/stories/[region]/[storyType]` and a searchable grouped picker power the mode-selection landing; `howler` is added as a dependency; all strings are externalized as `@platform/i18n-source/media-lab-site` `story-reader` keys (rewritten for the functional reader; `mdi:play-circle-outline`, `mdi:stop-circle-outline`, `mdi:volume-off`, `mdi:image-outline`, `mdi:music-note-outline`, `mdi:movie-open-outline`, `mdi:magnify`, `mdi:alert`, and `mdi:skip-next` are registered synchronously). Data-layer units (URL rules, story-id codecs, master-data client, scenario processing, row flattening, motion gathering) and both route loaders have focused unit coverage; `profile` stories remain unsupported by design and scenario/master-data outages degrade to explicit reader states instead of 500s.

  The text-only reader's media interactions now reuse shared shell surfaces: scenario background rows render through `ImagePreviewTrigger` + `ImagePreviewDialog` (click-to-zoom with download/open actions), BGM rows embed the shared `AudioPlayer` (seek, volume, MP3 download of the bucket asset), and story voice/SE playback uses a new shared `CirclePlayButton` (extracted from `AudioPlayer`'s play control, exported from `@platform/ui-shell`, and adopted by `AudioPlayer` itself). Reader banners render at their natural aspect ratio instead of a forced 16:9 crop, and the story-reader namespace gains the audio-player and image-preview labels backing these controls.

  The story voice/SE control is upgraded to the ring-style circular button: content-site's card-detail `VoicePlayButton` (SVG progress ring driven by playback position) moves into `@platform/ui-shell` as a shared component generalized with an ordered source-fallback chain, `loop` support, and a recovering unavailable state; content-site's card detail and virtual-live timeline now consume the shared component, and the text-only reader's voice and sound-effect rows use it in place of the plain circular button. The internal media-lab `StoryVoiceButton` is removed.

  Extracts the Live2D Story Player lifecycle into `@platform/live2d-story-player` with a synchronous `createStoryPlayer` handle, retryable loads, replayable state/error snapshots, and abort/destroy cleanup for late initialization results. The package exposes its browser Pixi runtime through `/pixi`; media-lab-site lazily composes Cubism and Pixi from its browser host while keeping Sekai asset/session orchestration app-owned. Optional audio/lip-sync, loader-logger, and text-resolver seams remain subject to final end-to-end parity confirmation, and the legacy truthiness-based volume behavior is preserved.

  Adds Node-based coverage for the Story Player's special-effect dispatch and Pixi scene-layer behavior. The current full-source package report covers 212 tests with 89.89% line and 77.30% branch coverage.

  Handle asynchronous Story Player animation and rendering failures without changing the timing of concurrent effects.

- 390fa2b: Simplify the missions page. The family tabs read "All / Story / Character / Normal" (the page is already titled Missions; section headings keep the full names) and fit one row on phones, and the character filter moves out of the tab card into its own card, so the two are easy to tell apart. The character filter shows each unit's logo instead of its name (named for assistive technology, with the name as a fallback), and the character missions list drops the card that wrapped its tiles, which now use the white card surface. In the character picker, avatars are grey and take their colour on hover, keyboard focus, or when chosen (the chosen one keeps its ring), fading in 180ms except under reduced motion and the low-motion setting. The "Showing {name}" line and the character profile link are gone. On small screens the collapsed picker keeps the chosen character's unit and avatar, and the avatar reopens the grid. The unused `mission.characterSelected`, `mission.characterProfile`, and `mission.characterCollapse` source strings are removed.
- 99279a0: Add a MySekai group to the content-site sidebar with Furniture, Materials, and Soundtracks catalogues. Furniture can be searched and filtered by genre, sub-genre, series, unit, and character, and each piece has a detail page with its size, placement, tags, crafting materials, disassembly returns, and character bonus. Materials list where they are gathered and which furniture they craft. Soundtracks lists the MySekai music record soundtracks by category, and plays them in place. MySekai images and soundtrack audio are read from the JP asset server in every region, since the other servers do not host them.

  Regenerate the master API SDK for the new `mysekaiFixtures`, `mysekaiMaterials`, and `mysekaiMusicRecords` operations.

  Add a MySekai Secret Shop page (JP 7.0.0) listing the materials and tools the shop sells, with their crystal price and per-World-Pass purchase limit; materials link to their pages. Support JP 7.0.0 solo virtual lives: list and filter them as Solo Live, show their Cheer Coin rewards by coins spent, including the leftover-coin reward, and show the group banner for solo and virtual message lives, which have no banner of their own. Rewards of MySekai materials and tools, stamps, and virtual live archive items show their icons instead of a placeholder, and a stamp reward opens in the image preview with WebP and PNG downloads.

  Regenerate the master API SDK for the `mysekaiShops` operation, the solo virtual live reward fields, and the virtual live list's `virtualLiveGroup`.

  Add a Stamps page to the content-site sidebar, after Titles. Stamps can be searched by name, filtered by category (single character, bond, text, other) and by one character, with a switch that adds a second character so only stamps showing both appear. The list shows only the stamp images; selecting one opens the image preview with the stamp's name, its characters, and how it is obtained, and WebP and PNG downloads. The shared image preview accepts optional content below the image.

  Regenerate the master API SDK for the new `stamps` list operation.

  Add source tabs to the Stamps page (stamp shop, virtual live, character rank, exchange, crystal shop, other), which keep the stamps that come from that source, with the master API's new `source` filter. Regenerate the master API SDK for it.

- 316ff04: Show localized load-failure messages on card, event, and virtual-live detail pages.

  Improve content-site banner loading geometry, homepage gacha selection, behavior-matched gacha simulator modes, complete gacha simulator pools, event bonus links preserving character and applicable attribute filters, consistent event-detail hover feedback, card gallery image previews, gacha simulator thumbnails, character detail layout, bounded homepage pagination, fail-closed invalid gacha weight handling, special-training card artwork presentation, locale-aware filter sorting, and cryptographically secure gacha randomness.

  The homepage now prefetches only the initial region and loads other regions on demand when selected.

  The Gacha list now supports a shareable ongoing-only filter while preserving sorting and pagination.

- b39daaf: Expand the content-site UI locale registry while keeping other apps restricted to their current dictionary-backed choices.

  Derive dictionary mappings from the shared locale registry and include SSR locale handling in coverage collection, with regressions for streamed document attributes.

- 3fb486f: Pick up the regenerated `@platform/sekai-master-api-sdk`, whose reward item types now carry the title reward rarity and names.
- 1665fb3: Regenerate the sekai-api SDK from the sekai-api 2.4.0 spec: ranking responses no longer include `id`, and the notification endpoints are now exported.
- 22be097: Regenerate SDK from sekai-master-api OpenAPI spec: GitHub webhook master-data sync now returns 409 conflict with `Retry-After` while another pod holds the sync lease (#101), and adds the admin sync lease diagnostics endpoint `GET /api/v1/admin/master-data/lease` (#105).

  Expose music video descriptors in music detail responses and restore 2D and original MV playback on content-site with synchronized vocal audio and version selection. Rebuild all consuming apps with the updated SDK.

  Add validated YouTube references to song details with external links and optional click-to-load privacy-enhanced embeds, localized controls, and coordination with native music players.

  Unify audio previews and native music videos in a shared-vocal playback card, and present YouTube references as Song Info data entries.

  Keep short/full playback controls beside the vocal versions, provide complete mobile dropdown options, and show verified character-name tooltips. Remove character-avatar navigation and preserve character namespaces so external singers never borrow game-character portraits or names.

  Consume vocal-character names from the master API, including external singers, without additional character-list requests.

  Tighten music video XML validation and use a specific error type when browser XML parsing is unavailable.

  Correct song download resource selection by reading the regions returned by the master API, preferring JP assets when available and retaining current-region fallback.

- 316ff04: Share the number-input spinner reset across all sites and improve content-site skill-level input readability.
- deb6956: Normalize browser-tab page titles across all four sites to `<content title> | <catalog title> | <site name>`, assembled by a shared `createPageTitle` helper in ui-shell; Sekai Tools, Sekai Media Lab, and Sekai Account replace their previous naming, and account-site gains a page title.
- 2df9f67: Fix StoryReader audio: a volume of 0 now mutes playing sounds, volume sliders keep each sound's scenario gain, stacked sound effects follow the sound-effect volume, BGM cross-fades instead of cutting the previous track, and music and looping effects fade out when a story ends.
- 17df1f4: Add a Restart control to the StoryReader player that rewinds to the first line, make previous line and restart work again after a story has finished, and keep the stage controls icon-only with clearer disabled states. Rewinding (previous line and restart) now replays from a blank stage, so models, backgrounds and overlays from later lines no longer linger, and a model cleared in the same step it appears is hidden again instead of staying on screen.
- 3a9a49e: Add a text log to the StoryReader player that lists the spoken lines reached so far and follows rewinds, and a hide-interface control that clears the dialog box, captions, and stage controls so the characters can be viewed unobstructed; tapping the stage brings the interface back without skipping a line.
- 679c7f8: Show a distinct state when a region has not synced a story's data, open card stories in regions whose card episodes carry no bundle name, report media a region does not have instead of offering a pointless retry, and surface more unsupported snippets as player warnings.
- cd58de5: Align tools-site with DESIGN.md: the hero call to action and reward chips are daisyUI `btn` / `badge`; the ranking tablist is a plain `btn` tablist without stacked `tab` classes; all controls keep a 44px box; the control deck, workspace, hero, and dialogs drop structural shadows and backdrop blur; the goal dialog and dropdowns sit on the `--archive-surface-overlay` role; secondary text uses `--archive-text-muted`; ranking and graph failures identify the error and offer a retry; the details dialog uses the native daisyUI modal entrance instead of a max-height animation and margin centering; the share message wraps instead of truncating; palette swatches derive from each palette's primary colour; spacing follows the 4px rhythm and breakpoints use the Tailwind scale.
- 397e77e: Rename the tools-site sidebar heading key from `navigation.tools` ("Tools") to `navigation.sidebar` ("Navigation"), matching the sidebar title used by content-site and media-lab-site. The rename (rather than a value edit) keeps the remote dictionary from overriding the new label with the stale "Tools" string until Weblate catches up.
- 806897b: Align the theme dropdown sections in the tools-site navbar: the palette and color-mode lists inside `themeSelector` previously inherited daisyUI `.menu`'s `fit-content` width, so the two stacked sections rendered at unequal widths inside the `w-max` dropdown panel. Both lists now stretch to the shared container width (`menu w-full p-0`), letting the wider section drive the panel width while the narrower section's rows match it, with no fixed widths that could overflow the mobile combined settings menu. The change applies to both render locations of the selector (desktop theme dropdown and mobile settings menu) via the shared snippet, leaving dropdown anatomy and accessibility wiring untouched.
- b70a3c7: Restore the event tracker's ranking-card hover and focus tint and the current-chapter tab highlight by resolving their backgrounds from the shared panel surface token.
- 1e12256: Add event filtering, CSV/XLSX export, shareable tracker links, and a constant-pace goal calculator to the event tracker. Tune the goal dialog for dark mode with a restrained surface and a reduced-transparency-safe blurred backdrop.
- ad71924: Align the shared `@platform/ui-shell` primitives with DESIGN.md §8: the global notification banner now composes daisyUI `alert`, `status`, and `btn` instead of a parallel custom component; the audio download toast uses daisyUI `toast` + `alert`; image preview, region switcher, theme controls, audio player, and drawer links keep a 44px interactive box; shared components drop hand-picked radii, large shadows, backdrop blur, and the raw `bg-white` / Tailwind palette swatches in favour of daisyUI defaults and semantic tokens; media placeholders and fades honour `prefers-reduced-motion` and `data-low-motion`; `BrandLockup` accepts `title`/`badge` so `ViewerShell` no longer duplicates its markup; and account-site scans `packages/ui-shell/src` for Tailwind utilities.
- 9c49d14: Keep unit icons on a white backdrop in dark mode again. A new `color.surface.assetBackdrop` token, emitted as `--archive-surface-asset-backdrop` by `@platform/ui-tokens/utilities.css`, gives game artwork drawn for a light ground a fixed white backdrop in every palette and theme, and `UnitIconBadge` uses it instead of the theme's `base-100`.
- Updated dependencies [7382b8f]
- Updated dependencies [72f61b6]
- Updated dependencies [87d1274]
- Updated dependencies [e7ee078]
- Updated dependencies [0514d72]
- Updated dependencies [59fa127]
- Updated dependencies [5dec4e6]
- Updated dependencies [17d582e]
- Updated dependencies [aa09786]
- Updated dependencies [928ec44]
- Updated dependencies [d9e2f8e]
- Updated dependencies [980cf5e]
- Updated dependencies [a70fcbe]
- Updated dependencies [5010c80]
- Updated dependencies [221b607]
- Updated dependencies [806897b]
- Updated dependencies [390fa2b]
- Updated dependencies [7382b8f]
- Updated dependencies [99279a0]
- Updated dependencies [316ff04]
- Updated dependencies [b39daaf]
- Updated dependencies [1665fb3]
- Updated dependencies [1d2380f]
- Updated dependencies [22be097]
- Updated dependencies [806897b]
- Updated dependencies [316ff04]
- Updated dependencies [806897b]
- Updated dependencies [deb6956]
- Updated dependencies [e47c00e]
- Updated dependencies [679c7f8]
- Updated dependencies [3fb486f]
- Updated dependencies [cd58de5]
- Updated dependencies [397e77e]
- Updated dependencies [9448eb7]
- Updated dependencies [ad71924]
- Updated dependencies [9c49d14]
  - @platform/ui-shell@0.5.0
  - @platform/i18n-source@0.3.0
  - @platform/sekai-master-api-sdk@1.1.0
  - @platform/i18n-runtime@0.2.0
  - @platform/sekai-api-sdk@0.2.2
  - @platform/ui-tokens@0.4.0

## 0.0.2

### Patch Changes

- 7e65cc0: Add an opt-in, dismissible global notification banner with accessible severity states and persistent local dismissal across all sites. Each site's root layout now loads active notifications server-side from the sekai-api `GET /notifications` endpoint (via `SEKAI_API_BASE_URL`) and falls back to rendering nothing when the feed is unavailable or misconfigured. The duplicated per-app notification parsers and request helpers have been extracted into shared, exported plain TypeScript utilities in `@platform/ui-shell` (`normalizeGlobalNotice`, `parseGlobalNoticesPayload`, `fetchGlobalNotices`, `stripTrailingSlashes`), with thin per-app adapters owning only private env/config access.
- fc032b5: Restrict Vite dev server listening to localhost instead of all interfaces.
- 05ab7b4: Expose and consume the canonical master-api music `categories` field (a `string[]`) sourced from independent music category records. Malformed or missing categories are normalized to an empty array, and the shared `parseMusicCategories` helper keeps list and detail parsing consistent.
- Updated dependencies [7e65cc0]
- Updated dependencies [05ab7b4]
  - @platform/ui-shell@0.4.0
  - @platform/sekai-master-api-sdk@1.0.2

## 0.0.1

### Patch Changes

- 3ef365c: Move canonical unit icon resolution and border colors into the shared UI shell.
- 3ef365c: Mark player-name changes on ranking history graphs with accessible, localized markers.
- 97be962: Reset app versions to restart the 0.0.x line from 0.0.1.
- 3ef365c: Share the Prismatic Archive palette mappings and controlled theme controls, and add tools-site palette and color-mode preferences.
  Replace the shared palette source for content-site with no intended visual change.

  Expose the private shared `AssetImage` component through its supported
  `@platform/ui-shell/asset-image` subpath for the tools-site banner.

- Updated dependencies [3ef365c]
- Updated dependencies [4dc89ad]
- Updated dependencies [f02e5fa]
- Updated dependencies [742389d]
- Updated dependencies [3ef365c]
- Updated dependencies [3ef365c]
  - @platform/ui-shell@0.3.0
  - @platform/sekai-master-api-sdk@1.0.1
  - @platform/sekai-api-sdk@0.2.1
  - @platform/ui-tokens@0.3.0

## 0.2.0

### Minor Changes

- 6d814ec: Add the first tools-site Prismatic Archive workflow for comparing current events
  across two regions, with localized SSR data loading and URL-restored controls.

### Patch Changes

- Updated dependencies [5c3cf63]
- Updated dependencies [85c9c43]
- Updated dependencies [615125d]
- Updated dependencies [07d232f]
- Updated dependencies [1e66948]
- Updated dependencies [85c9c43]
- Updated dependencies [d9ac1e8]
- Updated dependencies [6d814ec]
  - @platform/ui-shell@0.2.0
  - @platform/ui-tokens@0.2.0
  - @platform/i18n-runtime@0.1.3
  - @platform/sekai-master-api-sdk@1.0.0
  - @platform/i18n-source@0.2.0

## 0.1.6

### Patch Changes

- Updated dependencies [0657278]
- Updated dependencies [5739f07]
  - @platform/sekai-master-api-sdk@0.3.0

## 0.1.5

### Patch Changes

- Updated dependencies [b673737]
- Updated dependencies [b673737]
- Updated dependencies [b673737]
- Updated dependencies [b673737]
- Updated dependencies [6817b6c]
  - @platform/sekai-master-api-sdk@0.2.0
  - @platform/ui-shell@0.1.4

## 0.1.4

### Patch Changes

- d44571f: Clarify scaffold copy in the secondary app shell.
- Updated dependencies [d44571f]
- Updated dependencies [70b917b]
- Updated dependencies [d44571f]
  - @platform/ui-shell@0.1.3
  - @platform/sekai-master-api-sdk@0.1.4

## 0.1.3

### Patch Changes

- 409b987: Add smooth page transition effects with View Transition API support and reduced-motion-safe fallback animations across tools-site, media-lab-site, and account-site.
- Updated dependencies [3522a93]
  - @platform/sekai-master-api-sdk@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [6721ff0]
  - @platform/sekai-master-api-sdk@0.1.2
  - @platform/ui-shell@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [ab99d20]
- Updated dependencies [2be6c80]
  - @platform/ui-shell@0.1.1
  - @platform/sekai-master-api-sdk@0.1.1

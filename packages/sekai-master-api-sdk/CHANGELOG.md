# @platform/sekai-master-api-sdk

## 1.1.5

### Patch Changes

- 9f76c51: Regenerate the master API SDK for the new admin edge-cache purge endpoint and the Sekai Viewer Neo list filters (virtual live `character`, event `attr`, gacha `card_id`, and `endAt` on card gacha banners). No site uses them yet; nothing changes for visitors.
- aafeff4: Regenerate the master API SDK for the master rank stat bonus list (`getMasterLessonsByRegionList`). No site here uses it yet; nothing changes for visitors.
- aafeff4: Regenerate the master API SDK for the music list's `masterLevel` and `appendLevel` sorts (`sort_by` is now a list of the fields it takes) and the cross-language search (`getSearchByRegion`). No site here uses them yet; nothing changes for visitors.

## 1.1.4

### Patch Changes

- 235b34c: More pages follow the **Show spoiler content** setting. Song and virtual live pages now show a song's upcoming vocals, such as a new Another Vocal announced before its release, only with the setting on. The same goes for unreleased cards in a character's latest cards, unreleased songs in a unit's songs, unpublished outfits in the 3D costume list and on costume pages, unpublished stamps in the stamp list, and unreleased cards, songs and gachas in the home page's latest data. A character page no longer lists unreleased cards when spoilers are off.

  With the setting on, links into these pages add `?spoiler=true`, so each page loads its content in one go. Opening such a page directly, going back to it, or changing the setting while on it brings the address in line. The 3D costume and stamp lists keep the parameter through their filters, region switch and further pages. With the setting off, the address stays as it was, so these pages still share one cached version. A song download asks for the same vocals as the page that offers it. The master API SDK adds the `spoiler` option to the song detail and vocals requests and each list song's `vocalCharacterIds`.

## 1.1.3

### Patch Changes

- a770c5f: Refresh the design across the site, Media Lab, the tools site, and the account site: the home page, the mobile navigation bar, the getting-started tour, every catalogue list and detail page (characters, units, cards, songs, events, virtual lives, gachas, comics, 3D costumes and costume detail, stamps, missions, titles, and the MySekai furniture, materials, photo frames, secret shop, and soundtracks lists with the furniture and material detail pages), game news, the Support page, the update log, the Media Lab home and Live2D studio pages, and the tools site (its home page, the Event Tracker, and the Music Recommender), with one shared 44px control height.

  **Home page.** Redesign the home page. The large "Sekai Viewer" wordmark is gone: a compact top row holds the page title and the content-region switch, shown as a segmented control. The current event becomes a stage card with the event background art behind a scrim, its logo, name, unit, bonus attribute, cover character, a live countdown, a thin progress bar with the elapsed share and end time, and buttons to the event page and the Event Tracker; when the art or logo cannot load, the card shows the event banner instead; a small link in its corner opens the full event list; when no event is running, the card says so instead of showing an error. A row of six quick links to the database follows. Latest data shows four new cards as landscape art tiles that carry the in-game card frame, rarity stars, and attribute, with the character below, then song rows with release dates and the two gacha banners with their periods (permanent gachas show their start date and "Permanent"). The news list shows five items beside the game version table, which highlights the selected region and is followed by the support link. The update and new-deployment notices are now a slim one-line strip; on the home page the update notice sits under the top row.

  **Mobile navigation bar.** Restyle the mobile quick-navigation bar as a slimmer liquid-glass capsule that sits closer to the screen edge, fits every destination without horizontal scrolling, and marks the current page with a brighter glass capsule. On phones, pages no longer show the JP / EN / TW / KR / CN region switch; swiping sideways still changes the region. On every screen size, the content region buttons in the settings menu now also move the current page to the chosen region, as the page's own region switch does, and mark the region you are viewing.

  **Getting-started tour.** The getting-started tour no longer opens over the page on a first visit. After a moment, a small "New here?" card appears in a corner instead; it does not take focus or block the page, and offers **Start**, **Maybe later**, and a close button. The tour itself is now five short steps, the same on every page: where to find every section, the content region, spoiler content, theme and language, and a closing card with a link to Home when you are elsewhere. Skip, the close button, Escape, and Done all end it; arrow keys move between steps (in reading direction), progress dots show where you are, and leaving the page mid-tour ends it. The tour opens and moves with short fades and slides, which are off under the low-motion setting or the system's reduced-motion preference. The release notice no longer appears straight after the tour or the invitation is dismissed; it waits for the next page load. The current progress dot is a wider pill, so it does not rely on colour alone. Filter guides share the tour's card, so they now also close with Escape, move with the arrow keys, fade out briefly when closed, show progress dots, and appear only once their card is positioned.

  **Fewer first-visit prompts.** A first visit now shows only the "New here?" invitation: the update notice no longer appears for new visitors and shows only to returning visitors once a newer version ships, never at the same time as the invitation, and the new-version reload prompt waits until the invitation is dismissed or the tour ends. Opening the card, song, or virtual live filters no longer asks whether to see a guide first; the filters open straight away, and a **Guide** button in the filter dialog starts the same filter guide whenever you want it. On phones and tablets the invitation is a compact one-row card as wide as the navigation bar, with just its title, **Start**, and a close button; it stays in place while the back-to-top button moves up above it, and the page can scroll its last content clear of it.

  **Character pages.** Redesign the Characters list and Character detail pages. The list groups characters by unit, each group headed by the unit colour, logo, member count, and a link to the unit profile, with character tiles below. The detail page opens with a compact header (avatar ringed in the character's colour, unit logo, name, romanised name, and a link to all of the character's cards), a facts row with birthday, height, voice, and unit, and tabs for the profile, character rank, and character missions. The latest cards are framed thumbnails with their release dates.

  **Unit pages.** Each unit page opens with a panel that shows the unit logo on a light plate, the name, and the profile, beside the members (large avatars ringed in the unit colour) and the Virtual Singers who support the unit. Below the members, the unit's six newest released songs show their jackets, titles, and composers, with a link to all of the unit's songs in the song list. If the songs cannot load, the rest of the page stays usable, and a retry reloads only the songs.

  **Card list.** Grid tiles are more compact: the framed art (in-game frame, rarity stars, and attribute) sits above the card ID, one title line, and a row with the character and the unit icon; a virtual singer card's support unit is a smaller icon on the corner of the unit icon, in every view, and screen readers announce it as the support unit. The grid shows four columns on wide screens, three on laptops, two on tablets, and one on phones, so the art is larger and the character's full name fits; Media Lab's card story picker follows. Sorting, filters, the agenda and comfy views, infinite loading and retry, spoiler hiding and reveal, and the normal/trained split on hover work as before. The song grid and the event, gacha, and virtual live lists (and Media Lab's event story picker) now show the ID the same way, on a small line above the title instead of in the line below it; the song list view keeps it beside the release date.

  **Card detail.** The page opens with a header that shows the full card art behind the framed card thumbnail (in-game frame, rarity stars, and attribute), the ID, type, name, character, unit, attribute, rarity, and release date, switching between normal and trained art; tap the art to enlarge it, and open the card gallery from the header. The content is split into Overview, Stats, Side Stories, and Related tabs. Overview holds the skill beside the card info, which keeps only what the header does not show (support unit, gacha phrase with its voice, and resource code); Related holds the related events and gachas. The stats and skill controls keep their values when you switch tabs.

  **Song list.** Song tiles are more compact: the square jacket, the title, the composer, the ID with the release date, and one coloured pill per difficulty level, which names its difficulty when you hover it. The list view keeps the unit tags and MV types. Sorting, filters, the grid and list views, infinite loading and retry, and spoiler hiding work as before.

  **Region-exclusive songs.** Songs that are not on the Japanese server but are on another one carry an "Exclusive" tag that names the servers that have them (for example "Exclusive · EN / TW / KR"): on the song page header, over the jacket in the song grid, and with the tags in the list view. The song filters add "Region-exclusive songs only"; while region data is not ready yet, the list says so instead of failing. The master API SDK adds each song's available regions and region-exclusive flag, and the region-exclusive list filter. Song jackets in the song list, the home page, unit pages, virtual live screen MVs, song link previews, and the Music Recommender now load from the Japanese server's images when it has the song, so jackets that were missing on other servers now show. The event page's song list follows the same rule, as the master API SDK now also gives each event song its available regions.

  **Song detail.** The page opens with a header that shows a large jacket (tap it to enlarge), the unit, MV type, and ID, the title, and the composer, arranger, lyricist, and release date. The player with its vocal versions, previews, music videos, and downloads follows at full width. Below it, the difficulties list each level in its colour with the note count, a bar comparing note counts, and a chart preview link, beside the song info, which now holds only what the header does not show: the audio lead-in time, the video links, and the internal resource code. Chart preview links name their difficulty and say that they open in a new window.

  **Event list.** Each event card now shows its banner whole, with nothing drawn over it. Below the banner sit the name, with the unit icon at the end of the line, and a line with a chip for events that are running or upcoming, then the ID, short period, and event type. The grid shows three columns on wide screens, two on tablets, and one on phones. Sorting, filters, infinite loading and retry, ongoing-first ordering, and spoiler hiding work as before; if a banner cannot load, the event logo or a plain surface stands in.

  **Event detail.** The page opens with a header that shows the event background art and logo (or the banner when the art cannot load), a status chip, the name, the period, and a live countdown to the end (or to the start of an upcoming event; ended events have none). The content is split into Overview, Featured Cards, Event Songs, and Ranking Rewards tabs; the event images open from a Gallery button in the header. Overview holds the bonus characters, rarity bonuses, and title bonuses beside the event info (with the Event Tracker and story links), the event BGM, and the event's virtual live. Featured cards keep their framed thumbnails, and loaded rewards and the BGM player are kept when you switch tabs.

  **Virtual lives list.** Virtual lives use the same card as events, with the banner shown whole at its own wide ratio and, below it, the name and a line with a chip for running and upcoming lives, then the ID, short period (permanent lives show their start date and "Permanent"), and live type. The grid now matches the event list: three columns on wide screens, two on tablets, and one on phones. Sorting, filters, infinite loading and retry, ongoing-first ordering, and spoiler hiding work as before.

  **Virtual live detail.** The page opens with a header that shows the banner (tap it to enlarge), the live type, a status chip, the name, and the start, end, and waiting room times, with the sessions, program, and information beside the characters, rewards, and additional data. Sessions are grouped by day as time chips that mark which have ended, which is running, and which are to come, with the running and next session above them; ended sessions of a running live fold away behind a button, and lives with many days show three days at a time with a button to show them all. The program previews its first four steps with their song jackets above the full program.

  **Gacha list.** Gachas use the same card as events, with the banner shown whole and, below it, the name and a line with a chip for gachas that are running or upcoming, then the ID and short period (permanent gachas show their start date and "Permanent"). The grid shows three columns on wide screens, two on tablets, and one on phones. Sorting, the ongoing filter, infinite loading, ongoing-first ordering, and spoiler hiding work as before; if a banner cannot load, the logo or a plain surface stands in.

  **Applied filters.** The card, song, event, gacha, and virtual live lists now show the filters you have applied above the results, together with the number of results (for example "27 songs"). Each filter is a chip with the same icon as in the filter panel; tap it to remove just that filter, or use "Clear all" when two or more are applied (both wait while the list is loading). Removing a filter updates the list, the address, and your saved filters, as applying the filter panel does; removing Virtual Singer from the card units also removes its support units. The count is left out when it is not known, or while hidden spoilers would make it wrong.

  **Returning to lists.** Going back to a list with the browser's Back button now shows it as you left it: every page you had loaded, the same sort and filters, and the same place on the page, at once, without loading those pages again. This works on the card, song, event, gacha, virtual live, 3D costume, and MySekai furniture lists, and the MySekai materials and Characters pages also keep their scroll position. Opening a list from a link or the menu still starts at the top with fresh data, and a list you left more than ten minutes ago loads afresh.

  **Gacha detail.** The page opens with a header that shows the gacha background art and logo (or the banner when the art cannot load), a status chip, the name, the period, and a live countdown to the end (or to the start of an upcoming gacha; permanent gachas have none). The content is split into Overview, Gacha Simulator, and Description tabs; the gacha images open from a Gallery button in the header. Overview lists the pick-up cards as framed thumbnails with rarity stars, attribute, and name, the rarity rates as one bar per rarity, the costs, and the gacha info. Simulator results are kept when you switch tabs.

  **Detail headers and galleries.** Event, gacha, and card detail headers now match the home current-event card: the large art fills the header behind the text, with a scrim that keeps the text readable (on phones the art sits above the text), and song detail uses the same header with a large jacket. Virtual live, character, unit, 3D costume, and MySekai furniture and material detail headers use the same rounded card, spacing, and title size, without background art and with their images at their own size. Event, gacha, and card images open in one shared gallery: a large view with previous and next buttons (arrow keys work too), a strip of all images, and per-image download (WEBP or PNG) and open-in-new-window links. The gallery closes with Escape or a click outside, and its fades are off under the low-motion setting.

  **Comics.** The page opens with its title and the number of comics that match the search. Search and a new episode-order button share one row; the order (oldest or newest first) is kept in the address, across region switches, and in the preview's previous and next steps. Each tile shows the episode number under its title (numbered as in Japan, so regions whose comics start later begin at episode 41), and the grid shows four columns on wide screens, three on tablets, and two on phones. Search, region switching, and the preview dialog work as before.

  **3D costumes.** The page opens with its title and the number of matching costumes. Search, the rarity (now a drop-down), and the ID order share one row, and characters are a scrolling row of chips with their avatar and name, starting with "All characters", as on the stamps page. Each tile shows the costume's name on one line, the avatars of up to four characters who can wear it with "Worn by" and their number (or "<name> only" for a single character), and a "Rare" tag on rare costumes. Infinite loading, retry, and region switching are unchanged.

  **Stamps.** The page opens with its title and the number of matching stamps, then the categories as tabs. Search, the source (now a drop-down), and the ID order share one row, and characters are a scrolling row of chips with their avatar and name, starting with "All characters"; the second-character switch and its own chip row work as before. Each stamp tile shows the stamp's text under the image. Infinite loading, retry, region switching, and the preview dialog are unchanged.

  **Missions.** The page opens with its title, the total number of missions, and the families as tabs (All, Story, Character, Normal); arrow keys move between them. On the All tab, each family is a panel with its name, mission count, and a "View all" link, previewing four missions with their reward names and icons. The character picker, the story goal ladder, the character mission cards, infinite loading, and region switching work as before.

  **Titles.** The page opens with its title, the number of matching title groups (or titles, for Kizuna), and the categories as tabs; arrow keys move between them. Search and the ID order share one row. Each card shows the title art, the name, and a line with the category (on the All tab), how many titles the group holds, and the highest level. The level details dialog, the Kizuna display options, infinite loading, and region switching work as before.

  **MySekai.** The furniture, secret shop, and soundtrack pages open with their title and the number of matching items. On the furniture page, the genre, sub-genre, series, and unit filters are compact drop-downs in one row beside the ID order, the character filter is a scrolling row of chips starting with "All characters", and the grid shows six columns on wide screens and three on phones. The secret shop's sections (All, Materials, Tools) are tabs; each item shows its icon, name, its purchase limit per World Pass or "No purchase limit", and its price as a pill. The soundtrack category is a drop-down beside the search, and each track shows its title on one line with its category. Infinite loading, playback, downloads, and region switching are unchanged.

  **MySekai materials and photo frames.** The materials page opens with its title and the number of matching materials, then the material types (All, Wood, Minerals, Plants, Other) as tabs instead of buttons; arrow keys move between them. Each material row shows its icon, its name with its rarity as a small pill, and its harvest sites on one line. The photo frames page shows how many frames match the search, and the frames sit in two columns on phones, three on tablets, and four on wide screens. Search, region switching, and the links to each material work as before.

  **Costume, furniture, and material detail.** Each page opens with a header that shows the image at its own size beside tags, the name, and its details. A costume shows its rarity ("Rare" for rare ones) and ID, how to obtain it, how many colours it has, its designer, and its release date; below, its colour variants are grouped into outfit, head, and hair with the number in each, beside the characters who can wear it and how many they are. A furniture item shows its genre, ID, description, and tags, with its size, placement, where it can be placed, and craft limit; below, the materials per craft are rows with their type and quantity that link to each material, beside how to obtain it, the materials returned by disassembly, the character bonus, the colour variants, and the resource code. A material shows its type, rarity, ID, description, where it can be harvested, and its resource code, then every furniture item it is used in with the quantity on each.

  **Game news.** The page opens with its title and a row of tabs: All, which is new and now the default, then one tab per category. The list is one panel with a row per item: the category as a coloured tag (bugs in the warning colour), the title, and the short period (or the start date alone), with a link that opens the original page in a new tab. Selecting a row still opens in-game articles in the built-in reader and other links in a new tab. On phones the period moves under the title. The pages read "Page 1 of 3" between the previous and next buttons. The future-news switch, the region switch, and paging work as before. The page now opens at once and shows a loading skeleton shaped like the list while the news loads, and a failed load offers a Try again button.

  **Support.** The page opens with its title and a short introduction. The donation options and the other ways to help sit side by side on wide screens and stack on phones. Each way to help is a row with its icon, its name, a short note on what it is for (following on X for updates and announcements, GitHub for reporting issues or suggesting changes), and a mark that it opens in a new window. When no donation options are available, the donations panel says so and that they will appear there.

  **Update log.** The log is now a timeline: on wide screens each version sits beside a line, with its title, summary, and changes next to it; on phones the version sits above its notes. The version you are using is shown under the page title, and its notes are marked "Current". The 0.5.0 notes also cover switching regions from the settings menu on phones and the slimmer language menu.

  **Control sizes.** Buttons, links that look like buttons, inputs, drop-downs, and tabs now share one 44px height across the site. The list toolbar buttons (sort, view, and filters), "View all" links, "Load more" and retry buttons, the news pager, the debug, rate, and setlist buttons on detail pages, the MySekai material filters and soundtrack play and download buttons, the card stats and skill level controls, and the close buttons in dialogs were smaller and now match the rest. While a page loads, its placeholder now has the shape of the loaded page (the right number of tabs, columns, rows, and table headers, in the grid or agenda view you chose) across the site, Media Lab, and the tools site, and every placeholder uses the same pulse.

  **Media Lab.** The large wordmark is gone from the Media Lab home page, which now opens with its title and a one-line description. The Story Reader panel lists every story type (unit, event, character, card, area talk, and special) as a link, the Live2D and Chibi studios sit beside it with an "Open" link each, and the upcoming 3D Asset Lab is a slim "In preparation" strip. The Live2D studio shows how many models there are and adds a search by model name, which announces the number of matches while it is in use. Character categories are tabs that the arrow keys move between, characters are a scrolling row of chips with their name and model count (the 26 main characters also show their avatar; others show an icon), and the selected character's models are a list with each model's name and internal ID: three columns on wide screens, two on tablets, and one on phones. Both Story Reader modes share a new header with a breadcrumb back to the story list, the episode title under its chapter, and a Text-Only / Live2D Player switch beside the source link; the text reader shows the lines with larger avatars and no card per line, background, music, and full-screen text as compact insets, and a cast list and previous / next episode links beside the text (above and below it on phones). The Live2D player groups its stage buttons into one bar (44px buttons on wide screens), shows volume percentages, and moves the sliders, text animation, and reload into Volume and Playback panels. The Chibi studio list takes the same layout, with a model count, a search by model or character name, character chips with avatars, and model rows that show the costume, an "Updated model" tag, and the internal name. The Chibi and Live2D model pages open with a breadcrumb, the title, a status pill, and the internal model name, then show the stage beside the controls on wide screens: the Chibi stage names the playing animation, and the Live2D stage adds zoom out, zoom in, and reset view buttons with a hint that scrolling or pinching zooms and dragging moves the model. The Story Reader pickers open with the story type as their heading and the region with the number of stories, events, or cards, and drop the outer card: events and cards have a toolbar with a search and labelled sort options (events also filter by event type there, with the unit filter in a row below, and cards show how many filters are active), event episodes are rows with their image and episode number under a header with the banner, and the open-mode dialog describes both modes. Unit stories and area talks now pick the unit or area from a scrolling row at the top (the first is chosen by default) and list its episodes or talks below, characters are avatar tiles, and special stories are rows that expand in place without an inner scroll box. Character stories group the avatar tiles by unit in the game's order, each under its unit icon, name, and character count. The event story picker uses the same card as the site's event list: the banner shown whole (or the event logo when the banner cannot load), with the name, unit icon, ID, short period, and event type below it. The card story picker now shows cards the same way as the site's card list. Chibi models now load from the asset address the site is configured with, as stories already do.

  **Tools site.** The tools home page opens with its title and a one-line description, then one card per region for the event running there (banner, region, unit, event name, period, and time left), each opening that region's Event Tracker, and two larger cards for the Event Tracker and the Music Recommender with a short description, their main features, and an **Open** button. The Music Recommender shows its modes as tabs (modes that are not ready yet are shown greyed out as "Not available yet"), then the team and data inputs in a panel beside the results on wide screens and above them on phones. Results are a ranked table with each song's jacket, title, difficulty, level, and length, its estimated score and event points, a thin bar under the sorted value comparing each song with the top result, and a count of the songs shown; the sort order is chosen above the table. The Event Tracker opens with a header card for the selected event (banner, status, name, event number, type, and region, with a live countdown), then one row of controls: key ranks or all ranks, the region, the event, when the rankings were last loaded with the time to the next refresh and a refresh button, and the past rankings, goal calculator, and share buttons. The ranking table now also shows each rank's gap to the rank above it; on phones the speed and gap move under the score, and the separate phone card list is gone. Past rankings, World Link chapter tabs, the goal calculator, player details, and links to an event work as before.

  **Plural forms.** Counts now use the right singular or plural, so lists read "1 comic", "1 mission", or "1 model" instead of "1 comics", and languages with several plural forms can translate them correctly.

  **Shared translations.** Add a shared catalogue for strings that mean the same on every site, such as the sidebar and language controls, theme names, common buttons, game terms, and time units, so they are translated once. The site, Media Lab, and the tools site now load it on every page and use it in place of their own copies of these strings. A few labels now read the same everywhere: the site's "Open navigation", "Close navigation", "Collapse navigation", and "Expand navigation" buttons become "Open sidebar", "Close sidebar", "Collapse sidebar", and "Expand sidebar", the language setting is "Interface language" on every site (it was "Interface Language" on the site and "Language" on Media Lab and the tools site), and the site's error page button reads "Back to home" instead of "Go Home". The language menu now lists only the current and suggested languages, with a hint to search for any other by its name or by a country or region code such as JP, BR, or TW.

  **Error pages.** The site, Media Lab, the tools site, and the account site now share one error page: a centred panel with a round icon, a small label (the status code, or "Page unavailable" when the page failed to load), the title, a short explanation, a **Back to home** button, and the address you asked for, without its query. A **Retry** button reloads the page; on the tools and account sites it appears only when the page failed to load. When a page fails to load, a hint suggests trying again later, with a link to the support page where the site has one.

  **Account site.** The account home page opens with its title, a one-line description, and the region switch, then a slim "In preparation" notice and one tile per region with its code, name, a "Primary region" or "Secondary region" label, and a placeholder for the tools to come: three columns on wide screens, two on tablets, and one on phones.

  **Image loading.** While an image loads, the site, Media Lab, and the tools site now show the same quiet placeholder in its frame (card art, thumbnails, avatars, unit icons, item and material icons, logos, and banners), a soft tone that stands out from the frame in light and dark themes and gently pulses (loading skeletons elsewhere share it instead of a sweeping shimmer, and placeholders of images still off screen hold still), and fade the image in once it arrives, and card art shows its frame, rarity stars, and attribute straight away, with the art fading in under them; the placeholder stays still and the fade is off under the low-motion setting or the system's reduced-motion preference.

  **Title images.** Titles with their own frame (World Link chapter and birthday titles) and Rank Match titles now show on the Taiwan, Global, Korean, and Chinese servers too: their frames, level marks, and Rank Match art are read from the Japanese assets, the only place that holds them, instead of ending in "Image unavailable". The Event Tracker's reward titles follow the same rule.

  **Game News.** One announcement with missing data no longer hides the whole Game News list (this affected the Taiwan server).

  **Virtual Lives.** Message segments in the Performance Program can now be opened to show their timeline, timelines no longer time out so quickly when they take a while to load, and the Screen MV song in Additional Data now loads its jacket from the server that holds it instead of showing an empty frame.

  **Song and gacha detail refinements.** The song detail header now shows the jacket enlarged as its background art, unblurred, behind a scrim that keeps the text readable, with the sharp jacket still beside the text (above it on phones). Singers from outside the game show the first letter of their name in the vocal version avatars instead of a question mark. Chart preview links open the Japanese chart, or the current region's chart for a region-exclusive song (and while it is not yet known whether a song is exclusive). On wide screens the gacha Overview puts the costs under the pick-up cards, with their tiers in two columns and the summary last, and keeps the rarity rates beside them with the gacha info as a compact list; tablets and phones keep the previous order.

## 1.1.2

### Patch Changes

- e09af57: Show the live bonus a target plan consumes and let a plan be limited to a maximum live bonus, using the boost table from the master API. Regenerate the master API SDK with the `boosts` list endpoint.
- 65321e6: Regenerate the master API SDK with the `costume2ds` list endpoint, which the Chibi viewer will read its model list from.

## 1.1.1

### Patch Changes

- a5a396f: Add a comics page to content-site at `/comics/[region]`, with a sidebar entry under Library. It lists the comics in the region's master data in ID order, with images from that region, and can be searched by title. A preview opens from each comic, with previous and next buttons, the left and right arrow keys, download, and open in a new window. Back closes the preview.

  Regenerate the master API SDK for the new `comics` routes and add the page's English source strings in a new content-site `comic` namespace. The other apps are included only because they consume these shared packages. Their behavior does not change.

- 22dcbf1: Add a 3D costume directory to content-site at `/costumes/[region]`, with a sidebar entry under Library. It lists whole outfits, one per name across every character who has it, with filters by character and rarity, a name search, and ID order. Each outfit has its own page at `/costume/[region]/[id]` with its designer, rarity, publish time, how to obtain it, characters, and colors.

  Regenerate the master API SDK for the new `costume3dOutfits` routes and add the pages' English source strings in a new content-site `costume` namespace. The other apps are included only because they consume these shared packages. Their behavior does not change.

## 1.1.0

### Minor Changes

- 5010c80: Route Live2D model and motion assets through a same-origin relay with canonical path validation, streaming responses, and loader-side URL rewriting. Refine the model studio controls with searchable motion and expression inputs, render the Live2D canvas at the device pixel ratio for a sharper model preview, and group the model catalog by character metadata.

  Add viewport interactions to the Live2D preview: wheel zoom, primary-button mouse pan, and two-finger pan and pinch zoom while preserving the current view across stage resizes.

- 99279a0: Add a MySekai group to the content-site sidebar with Furniture, Materials, and Soundtracks catalogues. Furniture can be searched and filtered by genre, sub-genre, series, unit, and character, and each piece has a detail page with its size, placement, tags, crafting materials, disassembly returns, and character bonus. Materials list where they are gathered and which furniture they craft. Soundtracks lists the MySekai music record soundtracks by category, and plays them in place. MySekai images and soundtrack audio are read from the JP asset server in every region, since the other servers do not host them.

  Regenerate the master API SDK for the new `mysekaiFixtures`, `mysekaiMaterials`, and `mysekaiMusicRecords` operations.

  Add a MySekai Secret Shop page (JP 7.0.0) listing the materials and tools the shop sells, with their crystal price and per-World-Pass purchase limit; materials link to their pages. Support JP 7.0.0 solo virtual lives: list and filter them as Solo Live, show their Cheer Coin rewards by coins spent, including the leftover-coin reward, and show the group banner for solo and virtual message lives, which have no banner of their own. Rewards of MySekai materials and tools, stamps, and virtual live archive items show their icons instead of a placeholder, and a stamp reward opens in the image preview with WebP and PNG downloads.

  Regenerate the master API SDK for the `mysekaiShops` operation, the solo virtual live reward fields, and the virtual live list's `virtualLiveGroup`.

  Add a Stamps page to the content-site sidebar, after Titles. Stamps can be searched by name, filtered by category (single character, bond, text, other) and by one character, with a switch that adds a second character so only stamps showing both appear. The list shows only the stamp images; selecting one opens the image preview with the stamp's name, its characters, and how it is obtained, and WebP and PNG downloads. The shared image preview accepts optional content below the image.

  Regenerate the master API SDK for the new `stamps` list operation.

  Add source tabs to the Stamps page (stamp shop, virtual live, character rank, exchange, crystal shop, other), which keep the stamps that come from that source, with the master API's new `source` filter. Regenerate the master API SDK for it.

### Patch Changes

- 87d1274: Add Bonds honors to the Honors catalogue as a category of character pairs, searchable by honor or word name. `HonorDegree` now lays out `kind: "bonds"` as the game does: tinted 9-slice halves, the pattern, both 160×136 character canvases under the degree mask (per-side windows in sub slots), the frame, the word, and level icons. Callers pass only the unit colours, character and word assets, rarity, and level; the reverse view swaps the units instead of mirroring. The caller-supplied Bonds geometry and the per-layer `mask` it needed are removed.

  Call honors "titles" and Bonds honors "Kizuna titles" in user-facing English copy, as the game does outside its internal names.

- aa09786: Expose region-scoped Game News through `sekai-master-api`, request the complete
  dataset with `includeAll=true` for client-side spoiler filtering, and migrate
  content-site to the generated SDK client. Add the content-site Game News
  translation source entries used by the new route and navigation. Add component
  regression coverage for tags, filtering, ordering, pagination, and load states,
  and reset local pagination when spoiler visibility changes.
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

- 316ff04: Show localized load-failure messages on card, event, and virtual-live detail pages.

  Improve content-site banner loading geometry, homepage gacha selection, behavior-matched gacha simulator modes, complete gacha simulator pools, event bonus links preserving character and applicable attribute filters, consistent event-detail hover feedback, card gallery image previews, gacha simulator thumbnails, character detail layout, bounded homepage pagination, fail-closed invalid gacha weight handling, special-training card artwork presentation, locale-aware filter sorting, and cryptographically secure gacha randomness.

  The homepage now prefetches only the initial region and loads other regions on demand when selected.

  The Gacha list now supports a shareable ongoing-only filter while preserving sorting and pagination.

- 1d2380f: Regenerate SDK from sekai-master-api OpenAPI spec: adds the public game news list endpoint `GET /api/v1/game-news/{region}/list` with `includeAll` query support (Sekai-World/sekai-master-api#112), and the admin master-data lease diagnostics `lease` field is now null when sync lease coordination is disabled (Sekai-World/sekai-master-api#111).
- 22be097: Regenerate SDK from sekai-master-api OpenAPI spec: GitHub webhook master-data sync now returns 409 conflict with `Retry-After` while another pod holds the sync lease (#101), and adds the admin sync lease diagnostics endpoint `GET /api/v1/admin/master-data/lease` (#105).

  Expose music video descriptors in music detail responses and restore 2D and original MV playback on content-site with synchronized vocal audio and version selection. Rebuild all consuming apps with the updated SDK.

  Add validated YouTube references to song details with external links and optional click-to-load privacy-enhanced embeds, localized controls, and coordination with native music players.

  Unify audio previews and native music videos in a shared-vocal playback card, and present YouTube references as Song Info data entries.

  Keep short/full playback controls beside the vocal versions, provide complete mobile dropdown options, and show verified character-name tooltips. Remove character-avatar navigation and preserve character namespaces so external singers never borrow game-character portraits or names.

  Consume vocal-character names from the master API, including external singers, without additional character-list requests.

  Tighten music video XML validation and use a specific error type when browser XML parsing is unavailable.

  Correct song download resource selection by reading the regions returned by the master API, preferring JP assets when available and retaining current-region fallback.

- 3fb486f: Show title and Kizuna title rewards as the game's title icon for their rarity (`thumbnail/common_material/honor_1..4`) in every reward list: missions, character ranks, event ranking rewards, and virtual live rewards. Clicking one opens a preview dialog that renders the title at the rewarded level with its rarity, group or word, and a table of level conditions that highlights the rewarded level. Reward totals keep the icon without a preview, since they sum several titles.

## 1.0.2

### Patch Changes

- 05ab7b4: Expose and consume the canonical master-api music `categories` field (a `string[]`) sourced from independent music category records. Malformed or missing categories are normalized to an empty array, and the shared `parseMusicCategories` helper keeps list and detail parsing consistent.

## 1.0.1

### Patch Changes

- 4dc89ad: Regenerate SDK from the current sekai-master-api OpenAPI spec, adding the build info endpoint (`getBuildInfo`, `SystemBuildInfoResponse`).

## 1.0.0

### Major Changes

- 1e66948: Make virtual live list items a compact list-card response instead of the full virtual live detail object. `virtualLiveRewards`, `virtualLiveGroup`, `screenMvMusicVocal`, `pamphlet`, `ticket`, and other detail-only fields are no longer available from the list endpoint; use the by-id endpoint when that data is needed.

## 0.3.0

### Minor Changes

- 0657278: Add the region-aware Virtual Live catalogue with artwork, status, search, sorting, pagination, and detail navigation.

  Align the Virtual Live detail layout with the Event detail structure so artwork and identity metadata live in the narrow left column while detailed data stays in the wide right column.

  Unify the primary media preview radius across Event, Card, Music, Gacha, and Virtual Live details, including their loading states and interactive image layers.

  Upgrade every detail-page loading state with a shared, responsive skeleton that mirrors each page's media, metadata, and content-card layout more closely.

  Regenerate `@platform/sekai-master-api-sdk`: the Virtual Live contract gained new dedicated fields, nested arrays, and region-availability responses, so the generated SDK types changed as part of the same feature.

  Add an accessible Virtual Live schedule switcher. Schedules are grouped by local calendar date behind horizontal date tabs (full keyboard navigation, swipe excluded). The selected day shows compact chronological `start time – end time` ranges. No internal Order/seq labels are shown. A schedule whose end crosses midnight appends the date to the end time for clarity. `After Event` schedules remain a secondary badge.

  Reorder the Virtual Live right column so Characters precedes Setlists. Virtual Live characters now rely on reliable `gameCharacterUnitId` → `gameCharacterId`/unit/colorCode enrichment for avatars and profile links, with graceful placeholders when the mapping is unavailable. The main detail page shows only a setlist summary; the full ordered setlist lives in an accessible scrollable dialog. The `character3dId1..6` 3D ID space has no confirmed mapping to `gameCharacterId`, so no guessed avatar or profile link is derived from it.

  Replace generic Virtual Live additional-data field counts with human-readable live-group dates, linked Screen MV song and character details, pamphlet copy, and ticket descriptions.

  Upgrade the full Virtual Live setlist into an expandable performance sequence with enriched music artwork, performers, and on-demand audio playback. MC timeline steps now load only when expanded and provide cached, filterable, progressively rendered event details.

  Polish MC timeline events with character avatars and profile links, concise dialogue and cast presentation, comment-only annotations, and click-to-play voice controls when voice assets are available.

- 5739f07: Add character profile endpoint support to the SDK and enhance the character catalogue and detail UI with grouped browsing and profile metadata.

## 0.2.0

### Minor Changes

- 6817b6c: Add music detail page with audio preview/download, Media Session API, fillerSec offset handling, and mobile UX improvements

  Fix spoilered music list cards so saved spoiler-display settings are honored on initial page load, the first click reveals the card content, and a second click navigates to the detail page.

  Render the music detail jacket without an extra outer frame.

  Use a view icon for difficulty chart preview links instead of a playback icon.

### Patch Changes

- b673737: Add a gacha detail page with SSR loading, region switching, and pickup card links.

  Show pickup cards and rarity rates side by side on large gacha-detail layouts while keeping them stacked on smaller screens.

  Add a preferred content region selector in content-site settings for default database navigation.

  Improve the content-site homepage hierarchy with a large-screen three-column latest data layout and a lighter footer note.

  Disable 3D event-card hover effects on coarse pointer devices while preserving desktop hover behavior.

  Stabilize event-list region switching by ignoring stale streamed/fetched list results and remounting event cards per region.

  Move list filter dialog close actions to top-right icon buttons and remove the visible bottom Close buttons.

  Polish card list and detail metadata by widening agenda-view artwork, showing character avatars beside unit badges, and reusing filter-style attribute icons on card details.

  Extract card-detail gacha voice playback into a reusable `VoicePlayButton` component in `shared/`.

  Improve `VoicePlayButton` with stop-button playback semantics and a circular progress ring.

  Show a disabled, tooltip-backed error state when card gacha voice audio fails to load.

  Add richer event detail content with bonus summaries, detailed event bonus rules, thumbnail-backed featured card entries, jacket-backed event song entries, ranking reward bands, resolved reward-box contents, honor reward previews, and virtual live metadata.

  Fix event-detail ranking honor reward previews so rarity-specific local degree frames render around the honor body without being clipped.

  Show localized event type badges on the homepage current-event cards.

  Show event-detail virtual live banners from the virtual live asset bundle when available.

  Compact the event-detail virtual live summary layout.

  Restore large-screen event-detail density by showing featured cards in responsive columns and keeping ranking honor reward previews compact within reward rows.

  Render event-detail ranking honor reward previews with compact sub-degree assets on mobile and main-degree assets on larger screens.

- b673737: Add the generated card related-events endpoint client.

  Expose computed related-event bonus range fields.

  Expose enriched event card and music relation response fields.

  Use enriched event relation payloads on the event detail page to avoid per-card and per-music detail requests.

  Add the bounded event detail aggregate endpoint client and use it on the event detail page to reduce first-screen request fan-out.

  Constrain event ranking reward honor badge previews by height while preserving their asset aspect ratio.

  Simplify event detail virtual live metadata by omitting type and showing start/end as one unlabeled formatted time range.

  Show enriched Bonus Character rows on event details, with attributes presented as secondary bonus metadata.

  Load and cache complete ranking rewards only when the event detail Show all rewards control is used.

  Hide ranking reward entries and ranges whose resource box details cannot be resolved.

- b673737: Add the regional gacha list page with SSR loading, infinite-scroll JSON data, localized controls, and gacha logo cards.

  Add gacha background previews and a localized, accessible card-probability detail dialog that batches metadata lookups for the displayed gacha cards.

  Keep card probability notes available from an accessible info tooltip beside the dialog trigger.

## 0.1.4

### Patch Changes

- 70b917b: Regenerate the SDK for updated card, music, spoiler, music difficulty, tag, unit profile, and version API contracts.

## 0.1.3

### Patch Changes

- 3522a93: Regenerate the SDK for updated event list query capabilities.

## 0.1.2

### Patch Changes

- 6721ff0: Regenerate the SDK for aggregated versions, game character, game character unit, and unit profile endpoints.

## 0.1.1

### Patch Changes

- 2be6c80: Fix the SDK package entry path to point at the generated index entry.

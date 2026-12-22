# @apps/sekai-viewer-neo

## 0.12.0

### Minor Changes

- 217ac88: My support: link Patreon, Ko-fi or 爱发电 to the account in Settings. Supporters get a badge by their name, and no ads from $5 / ¥30 a month.
- db45643: Supporters vote on what comes next at /vote, with more votes at higher tiers; everyone sees the counts.
- 506ea18: Admins find, make and take back supporter tickets on their own page.
- 9347b4e: One-off support gives a ticket for supporter perks: use it in My support, or take out a code for a friend.

### Patch Changes

- 758c577: List the supporters of Patreon, Ko-fi and 爱发电 as one, with their pictures, and thank the top tier on the home page. Supporters can take themselves off the list, and admins can hide anyone.

## 0.11.0

### Minor Changes

- 7bfb598: Addresses of the old tools site and Media Lab (tracker, music recommender, stories, Live2D and chibi models) lead to the matching page.

### Patch Changes

- cf417f9: After an update, a page the edge kept from the previous version now recovers by itself: it reloads past the cache instead of getting the same page again.
- d49969c: On Now's event card, the falling notes land on the progress bar as on the judgment line.

## 0.10.0

### Minor Changes

- d2f4b97: Settings › Account can delete my synced data: it removes what the account keeps and signs out, on my other devices too when they next sync; every device keeps its own data.
- 0b63bd3: Now feels live: while an event is on air its card sends a signal from ON AIR, lets faint notes fall behind it and runs a light along its progress to a playhead. Also running shows each item's banner or jacket, how far each gacha has run, and marks the ones in their last day. All of it follows Settings › Animations.
- 1885cb0: Account: changes made on two devices now join item by item (a card, a song's clear mark, a favorite, a setting) instead of the newer list replacing the other one; removals still follow to the other devices.

### Patch Changes

- 1794c71: Songs: levels the game marks with a plus show it (29+), in the song layer, the library, Me › Clears and the event song picks.
- e4dfc28: Account: signing in opens Keycloak's page in Neo's language.
- Updated dependencies [1794c71]
  - @platform/sekai-domain@0.1.2

## 0.9.0

### Minor Changes

- e53b29a: Account: sign in with Keycloak (Settings › Account, Me › Settings) and my oshi, favorites, owned cards, reminders and the account-level settings follow the account across devices. The first sign-in on a device joins its data with the account's; after that the newer change wins. Shown only where the deployment sets `PUBLIC_OIDC_ISSUER_URL` and `PUBLIC_OIDC_CLIENT_ID`.
- 2a39cc1: Ads: AdSense slots on Now, in Library lists (after the 8th row on phones, under the table on desktops) and at the end of card, event, song and gacha pages, each labelled "Ad" with "Remove ads ›" to Support; shown only when the deployment sets the AdSense publisher and units, hidden with no ad script for visitors with the ad-free perk. Adds ads.txt.
- 6e95ab9: Support: /support also lists 爱发电 supporters, by tier and then recent one-off support, once the deployment sets its API user id and token; the list is read at most once an hour.
- 53bdd24: Settings › Account has My passkeys while signed in: add and remove passkeys on Keycloak's page, then sign in with one instead of the password.
- 9cbc745: Support: a brand-coloured band tops Now ("Sekai Viewer is free and fan-run." with Patreon and Ko-fi buttons; × hides it on this device for 30 days), and a Support card tops Settings, first in its section list.
- d6fee3c: Support: the band on Now shows a random slogan each visit (the ad-free ones only while ads run), 爱发电 joins Patreon and Ko-fi and comes first for visitors from mainland China, the top tier's names show as Special thanks at the end of Now and in Settings' Support card, and /support lists what supporting brings.

### Patch Changes

- 2b2c180: Unit stories: VIRTUAL SINGER's unit story opens from the unit page and the character Stories tab (it led to "Page not found"), and its chapter list counts from 1 like the header.

## 0.8.0

### Minor Changes

- e36152d: Characters: the picker marks my oshi with a ★, and the character's track is interactive: hovering a note shows the card or event it stands for, and clicking it opens it.
- f20b75d: Game notices (Now › News, Library › News) open in a layer with the game's own page framed, instead of leaving for a new tab; notices that link to another site still open a new tab.
- 28e148f: Reminders: until the browser allows notifications, every reminder control (Settings › Reminders, a virtual live's Remind me and show slots) is disabled and shown off, with a notice above them that asks for notifications, says how to unblock them, or says to add the site to the Home Screen.
- a8bc752: Welcome sheet: the oshi step has a "Use my oshi's color" switch that puts the first oshi's color on the theme at once, and a last step asks which reminders to get, with the notification notice (left out where notifications are blocked or unsupported).

### Patch Changes

- 88b29f3: Gacha › Cost: one row per kind of pull, each way to pay on a line of its own, so the list lines up on phones.
- 505ac41: A shared link's server is switchable: the header and Settings › Server show the server in view, and picking any server, the saved one included, moves the page to it.
- ade2dd9: Settings › Server and language: a Welcome guide row opens the welcome sheet again.
- 00e98ff: The first-visit welcome sheet says what the site is and asks three questions in order: which language, which servers you play and who your oshi is, each with what it changes; a progress bar, ticks on chosen oshi and a Start button.

## 0.7.0

### Minor Changes

- 398be3f: Event › Ranking › Compare events: lay one rank's cutoff of up to four other events over this one's, by time since the start or time left, with each event's score at the same point (or its final) and how far it is from this event's. Similar events are suggested; any can be found by name.

### Patch Changes

- 353686a: The event overview's Bonus row and the Bonus tab drop the word "attribute": the attribute's icon and name already say it.
- c1f9e2a: Action buttons are one `Button` component: primary or secondary, in 40 px (tight or regular) and 44 px sizes, as a button or a link, with the loading bar built in. Sheet buttons that were a heavier weight now match the rest.
- d2f1f2a: Empty states are one `Empty` component: a plain box when a list has nothing to show or failed, a dashed one over the lanes when there is nothing here yet; all share the same padding.
- a2753ea: The gacha page's top is laid out like an event's: the screen art and banner as a band of their own, with the badges, title and dates below it instead of printed over the picture.
- 67af674: A live ranking's header counts down to the next check ("Next 0:42"), in step with the bar under the title, instead of counting up the snapshot's age; the snapshot's time is its tooltip.
- 2c71541: The owned sheet and the card layer's section for an owned card are titled "Owned", the word on the button that opens them; "Adjust My copy" reads "Edit".
- e6d44fb: Tapping a reminder opens its page when the app is already open in the background: the page no longer depends on the browser granting focus, and a tab that does not answer is sent to the page.
- ad9f8a1: Row lists are one `RowList` component, and one-line rows share `rowClass()` in three heights.
- af0f905: The last hand-made block headings use `Section`, and text actions, list counts and small sheet bodies share one definition each (`textLinkClass`, `ListCount`, `SheetBody`).
- 5965f4a: Every row of tab chips (Event, Me, the character page, a virtual live's days and Library's categories on phones) is one `Tabs` component and keeps the current chip in view: centred at once when the page opens on a later tab, gliding with each switch.

## 0.6.1

### Patch Changes

- ef93d93: A page the edge still holds from the previous build no longer opens as an error after a deploy: when one of its build files is gone, the page reloads once to fetch the current build. Character name lines and segmented controls no longer widen the page on phones.
- 4400a81: Remove the unused placeholder page and its "still being built" string.

## 0.6.0

### Minor Changes

- 45cbb0a: A character's Cards tab marks cards straight from the grid: Owned, Compare and Favorite under each thumbnail, as in the card list. Phones keep four across and leave the card names out.

### Patch Changes

- f364481: Now: the section beside the current event is titled "Also running", and its card row on phones keeps its left inset instead of snapping the first card to the screen edge.
- cb110ac: On/off switches are redrawn: a larger chamfered track with a note-shaped knob, a solid quiet track when off (it no longer looks disabled) and the brand track with a dark note when on.
- c7f6853: Choosing the interface language works in the welcome sheet and in Settings: the welcome sheet opens once the visitor's language has loaded, a language change keeps the open sheets instead of dropping them (which let Back bring the welcome sheet or Settings up again, and kept Skip from closing it), and a navigation that interrupts a language load loads it again.

## 0.5.1

### Patch Changes

- 5b0404e: New app icon: the SEKAI VIEWER wordmark on Miku teal for the Home Screen, notifications and the web app manifest, and the SV monogram as the favicon.
- e672f69: Reminders can now be set up: the service worker registers as a module, the way SvelteKit builds it, instead of failing to load in production.

## 0.5.0

### Minor Changes

- acbf48a: The card list marks cards straight from each row: Owned, Compare and Favorite icons (a My marks column on desktops). Owned opens a sheet for the copy's level, training, master rank, skill level and side stories; on an owned card it asks whether to remove it or adjust the copy, on the card page too.
- acbf48a: The music player opens as a layer over the current page instead of navigating away; `/player` still works as a page.
- b1024cf: Reminders arrive as Web Push notifications with the site closed: Settings › Reminders subscribes this browser once notifications are allowed, sekai-api plans and sends each reminder, and a tap opens its page. Browsers without push get a Home Screen hint, and the site has a web app manifest and icons.

### Patch Changes

- f81643a: Labels for the visitor's own things now read in the first person: My servers, My clears, My oshi, My copy, My time and the like.

## 0.4.0

### Minor Changes

- 28a096a: Card stats can be explored at any level, trained or not, with any side stories and master rank (a summary button on phones, open controls from lg), and the skill description at any skill level. Tablets keep touch behavior at desktop widths: side sheets swipe right to close and keyboard hints hide without a mouse or trackpad.
- 28a096a: Song clear marks are labeled "Your clears", show a faint C when unmarked and explain themselves once in a tip; the add-server sheet now says what you just did and what adding the server changes.

## 0.3.1

### Patch Changes

- 832232d: Attributes and units now always show their game icon: icon and name where there is room (card header, event header and bonus, Now, song and character headers, gacha table, Compare), icon alone in tight rows on phones.

## 0.3.0

### Minor Changes

- 06e346f: Your servers is the visitor's own list: the first visit opens a welcome sheet (servers, language, oshi), reminders cover Your servers, and marking a card or song on another server asks once to add it. Picking a server updates the address bar at once and moves open card or event layers with it; event and other tabs get their border.

### Patch Changes

- 455b1bf: Ends an event's "tallying" state once the final ranking is out (`rankingAnnounceAt`, 10 minutes after the ranking closes) instead of at `closedAt`, so the Now hero no longer shows a finished event as tallying for two days.
- Updated dependencies [455b1bf]
  - @platform/sekai-domain@0.1.1

## 0.2.0

### Minor Changes

- 7e13b43: Keep owned cards, card copies, clear marks, wanted cards and crystals per game server. Me asks once which servers you play and shows a chip for each server you chose; Settings can change the choice.

## 0.1.0

### Minor Changes

- aafeff4: Add `@platform/sekai-domain`, game-data logic shared by the viewer apps with no UI: regions, asset URLs for a configured storage base, a small master API client with an injected `fetch`, card shaping with power and skill descriptions, and characters, units and birthdays. Sekai Viewer Neo is its first consumer and now shows real data: cards open as layers with their own URLs (`/card/<region>/<id>`), which also render as full pages, and the visitor's oshi, favorites, owned cards and compare list are kept on the device.
- aafeff4: Let visitors choose how dates read (the interface language's way, or Y/M/D, M/D/Y, D/M/Y, D.M.Y, Y.M.D, Y年M月D日, Y-M-D) and the clock (Auto, 24-hour, 12-hour) in Settings › Time; every date and time on the site follows them. Time and Reminders are now separate settings sections, and the animation level hints are shorter.
- aafeff4: Narrow events by their bonus attribute in the Library and in All (All no longer drops events when an attribute is chosen), and list a unit's newest virtual lives on its page.
- aafeff4: Add event start reminders, remind of every event rather than only viewed ones, and let visitors choose which servers reminders cover. The schedule behind reminders now holds the running and next events and cards on servers whose data runs months ahead.
- aafeff4: My card power now counts what each master rank adds, and its bar runs to the power at master rank 5.
- aafeff4: Build out Sekai Viewer Neo's pages with real data:

  - **Now**: the current or latest event with countdown, what is on at the same time (gachas, the next virtual live, the newest song), your oshi, upcoming events and birthdays, and on desktops a week timeline.
  - **Find**: cards, events and songs by character, attribute, rarity and text, with the query in the URL.
  - **Characters**: each character's cards, songs, stories and events, birthday and oshi switch.
  - **Library**: cards, songs, events, gachas, virtual lives, costumes, titles, stamps and comics, as lists on phones and sortable tables on desktops, with a compare list.
  - **Me**: oshi, favorites, owned cards (with bulk add), compare, history, and backup export and restore. Settings gain spoilers, time zone, story text size, local data, account and about.
  - Layers with their own URLs for events (overview, ranking borders, bonus, song pick and goal planner, story), songs (preview, difficulties, vocals), gachas (rates, pulls needed, a trial pull) and their card pools, virtual lives (schedule, setlist, reminders), the story reader and the Live2D and chibi model viewer.

  `@platform/sekai-domain` gains the event point and planner formulas, gacha rates and pull odds, virtual live schedules, songs, stories and collections.

- aafeff4: Add Sekai Viewer Neo (`@apps/sekai-viewer-neo`), the single-site redesign, as a new app with its own design contract (`apps/sekai-viewer-neo/DESIGN.md`). This first version is the shell: the five entries (Now, Find, Characters, Library, Me) with a bottom dock on phones and a header and side navigation on desktops, layers that stack over the page and close with Back, Esc or a downward drag, direction-aware page transitions, keyboard shortcuts, game-style motion (a launch animation, a page-change wipe, tap hits, falling notes), and settings for server, language, color mode, a theme color from any of the 26 characters or a custom color, the accent, and animation levels with per-effect switches and a speed. The pages themselves are not built yet. `@platform/i18n-source` gains Neo's English source strings, and `@platform/ui-shell` exports its character colors on their own (`@platform/ui-shell/character-colors`) for Neo's theme colors.
- aafeff4: Finish the reader, the model viewer and settings:

  - **Story reader**: a Stage mode plays the chapter with Live2D, and desktops can show the text and the stage side by side; choosing a line plays the stage from it. As in the game, the stage can skip to the end of the chapter, fast-forward, hide its text box, replay a line's voice from the log and go on to the next chapter, and a tap while Auto or Fast is on stops it.
  - **Model viewer**: desktops can show the Live2D model and the chibi side by side and save both as one picture.
  - **Settings**: on desktops, a section list with "Restore defaults" and a live preview. Unreleased cards, songs, costumes and events show only their release date; on other servers, Japan-first pages fold until you choose to see them. Four browser reminders: an event ending, your oshi's birthday, your oshi's new card and virtual live shows.

- aafeff4: Show units as their game icons: the unit filter is one row of icon chips, and song and event rows show the unit icon (its name too on wider screens). Attribute filters show the attribute icon, event type filters fit one row on phones, characters are picked by avatar instead of a dropdown, and birthday labels read "BD".
- aafeff4: Show a unit's newest events and cards and its unit story on the unit page, beside its members and songs, each list linking to the Library's list of the unit.
- aafeff4: Leave unreleased cards, songs, costumes and events out of lists by default. Settings › Spoilers now has an opt-in switch, "Show what isn't out on your server yet"; when it is on, those items show in full with a "Not out yet" badge. Drop "pick several" from Library › All's character label.

### Patch Changes

- aafeff4: Jumping to a line replays the story silently without playing out character motions, fades and delays, so the stage reaches the chosen line in about a second instead of minutes; a silent replay no longer waits a frame for each motion either, so skipping a whole chapter takes a fraction of a second. Sekai Viewer Neo's stage also keeps playing when a background picture is missing from the asset host. Characters now move at the speed the scenario asks for: the move speed values had Normal and Slow swapped against the game's. On a line without voice whose lip sync is set to follow the text (as the game's humming lines are), the speaker's mouth now moves as the text types.
- aafeff4: The story stage now follows the game client's own timings and rules:

  - **Characters**: the game's side positions (including the off-screen and below-screen sides), move speeds, 0.1 s appear and hide fades, hide delays, depth locks (talkers, movers and appearing characters come to the front), character shakes, and the smaller scale when three characters share the stage.
  - **Talk**: 0.06 s per character, the window fades open over 0.2 s before its text and only closes where the scenario asks, talk motions start with the text or the voice time, and the mouth follows the voice (or, on lines set to follow the text, the game's mouth pattern).
  - **Flow**: Auto waits as the game does (2.0 s after the text, or the voice and the stage's motions and 0.5 s more); a choice with fewer than two answers no longer stops playback; a motion no longer holds up its snippet; skip mode (fast-forward) and skip-to-end are available to hosts.
  - **Effects and sound**: the game's fades, colour filters, blur, camera moves, dolly zoom, side fades, full-screen text, ambient colours, background cross-fades, BGM fades and delayed sound effects. Effects no longer hide the talk window, and leaving a story fades music out over 1.0 s.

- aafeff4: The stage no longer downloads the models a second time after loading reaches 100%: the preload now keeps the moc, physics, texture and motion files it downloads, and building the models reads them from memory. On a phone this could add half a minute before the story started.
- aafeff4: Library › All shows four cards, one row on phones.
- aafeff4: A character avatar that changes to another character, such as the Characters banner's, clears the old picture at once and shows the new character's color until their picture loads.
- aafeff4: Characters open on a Profile tab with the full profile, and their banner is painted in the character's color; the model viewer picks motions and expressions from a sheet on phones, shows when a choice is still downloading, and gives chibi playback controls and face and body sliders; Now shows the current event's logo, opens the event from anywhere on its bar, and lists what has not started yet, birthdays linking to the character; event art keeps the characters' faces in view; the event Ranking lists the Top 100 ten at a time, every border, a chart of up to five ranks with Clear and a forecast from earlier events; cards list their gacha phrase, event, pick-up gachas and Virtual Live, and show the game's total power and skill-type icons; cards, events and gachas end with a Gallery of their images in a full-window viewer; a Virtual Singer's other units are called Support units and a character's unit opens its unit page; the header's server code follows the region of what is in view; gachas show their background, cost icons and NEW on cards you don't have in a trial pull; card thumbnails keep one size in every grid; light theme colors keep their color with dark text; and closing a layer no longer lets the tap reach the header.
- aafeff4: Fit the character page's birthday line on one row on phones, with a cake icon in place of the word, and drop "Out" before the date on not-yet-public rows.
- aafeff4: The card layer drops its Live2D · Chibi button (cards have no model of their own) and the strip of the character's other cards of that rarity, and its actions are one row of matching chips with short labels: Owned, Compare, Favorite and the character's cards.
- aafeff4: Neo: the card layer lists every other gacha the card can be pulled from ("Also in N gachas"), newest first, 10 at a time with "Show more", under the gachas that pick it up.
- aafeff4: Show card rows on phones with the character's avatar and the attribute and skill icons in place of their names, add the icons beside the names in the desktop card table, and show lists 20 items at a time.
- aafeff4: Card lists show 24 cards at a time on every page (the library, search, a character's cards, a gacha pool and your owned cards), with "Show more" for the next 24.
- aafeff4: Outlined chamfered buttons, chips and switches now show their outline along the cut corners too.
- aafeff4: The character page's Oshi, Model and Library buttons fit one row on phones.
- aafeff4: The character page takes the character's own color for its tabs, chips and links, so it no longer mixes the site theme with the banner; the profile shows the unit and support units as the game's unit logos.
- aafeff4: Where a character's full name does not fit beside their avatar, their given name shows before the avatar is left alone (event bonus characters, gacha pick-ups, oshi tabs and every other character tag or list).
- aafeff4: Choosing another character on Characters shows that their page is loading: a ring runs around the avatar tapped and the banner, tabs and content dim until it is in.
- aafeff4: Characters show with their avatar everywhere they are named: with the name where it fits and the avatar alone where it does not (an event's bonus characters, birthdays, a gacha's oshi, cast and costume lists, card rows and tables, and Now's oshi tabs).
- aafeff4: Neo: a comic opens in the image viewer instead of the raw image file, stepping through the comics shown.
- aafeff4: Neo: putting a card into Compare shows a compare tray on every page (above the dock on phones, bottom right on desktops) with the cards in it, "Compare n/3" and a clear button; tapping a card in the tray takes it out.
- aafeff4: Neo: with `PUBLIC_COMPOSED_CARD_THUMBNAILS=true`, card thumbnails load one server-composed picture (`/img`, art with frame, stars and attribute), falling back to the layered drawing; the card layer gains Share, and its share picture and link preview use the composed landscape card.
- aafeff4: Event countdowns no longer pulse in size each second or burst a ring in the last 10 minutes; their digits still slide, and the last hour's draining bar and stripes stay.
- aafeff4: Neo: song, card and event names match in every server's language with any other condition and sort (All, the Songs, Cards and Events tabs, and Play all); Play all follows the Songs tab's search and sort.
- aafeff4: The phone dock drops its search row (Find is its own entry), and the page-change wipe now covers the whole content area: content scrolled under the dock or the desktop header no longer shows over them while the page changes.
- aafeff4: Let Cloudflare answer almost every request: pages, layer data, endpoints and the old site's
  redirects carry edge cache headers when `PAGE_CACHE` is on, the server and spoiler setting
  travel in the URL instead of cookies, and the server image now bundles the QR code library.
- aafeff4: The event page shows the time left once, in its header: Overview drops the Type and Remaining tiles and shows the day above the progress bar.
- aafeff4: Fixtures: the filters are chips, unit icons and the avatar picker instead of dropdowns, folding behind the Filter button on phones; fixture and material grids fill the phone's width.
- aafeff4: Photo frames open in the image viewer at full size, with zoom and swiping through every frame.
- aafeff4: Keep the Now hero readable on phones: neither the event logo nor the playfield is drawn behind the text.
- aafeff4: The Standard motion level plays the launch animation on every load, as the loading screen; the Max level, now the same as Standard, is gone and a saved Max reads as Standard.
- aafeff4: Play the layer transitions again: layers rise from the bottom on phones and slide in from the right on desktops, and the gallery viewer fades in and out.
- aafeff4: Drop most explanatory lines from Neo's pages, settings and layers; the empty oshi box on Now opens the oshi picker.
- aafeff4: On phones the Library's tab strip scrolls the current tab into view on arrival and on every switch.
- aafeff4: Find and the Library are one entry: the Library opens with the search field and an All tab (Find's cross-category results and conditions) before the categories; typing searches the tab in view, costumes and stamps can be searched by name, All shows a few of every kind with Show more into each category and a My oshi choice, the attribute narrows cards only, and old `/find` links lead to the Library. The navigation has four entries (keys 1–4).
- aafeff4: Library tabs keep the chosen characters, attribute, unit and search text when switching, and each tab remembers its own filters and sort.
- aafeff4: Neo: a running event's ranking is live: it checks for a newer snapshot every minute, shows a Live mark and the snapshot's age, slides moved players to their places with ▲/▼ marks, rolls and flashes changed scores, and extends the chart; the chart lines draw in, the newest points pulse and the forecast glows. The chart gains a time range (All, 3 days, 1 day, 6 h; 1 day on phones by default) that can be dragged sideways, with the scores scaled to what is in view.
- aafeff4: Hide the account placeholders until accounts exist; the song pick keeps each row's difficulty badge until the new difficulty's rows arrive; Me no longer shows the previous server's cards after a server change; a story line's voice shows a loading bar while it buffers.
- aafeff4: Me keeps more of the visitor's game, now in IndexedDB (with a schema version; what localStorage held moves over once): Your copy on an owned card (level, training, master rank, skill level, side stories, with its power and event bonus; thumbnails show the level and master rank), Want on cards with a Want tab that gives the chance of pulling them in running gachas with your crystals, clear marks (Clear, FC, AP) in the song layer and a Clears tab, a band on Now when a running gacha picks up a card you want, and on Now's oshi block the cards and 4★ owned, the 4★ missing, card stories not read and a player for favorite songs. Card power now also reads the TW, KR and CN power tables, so the card layer shows stats on those servers.
- aafeff4: The page wipe and a layer's loading panel stay up long enough to read, even when the content is ready at once.
- aafeff4: Character missions pick their character with the avatar picker instead of a dropdown, and every character strip starts on the chosen character.
- aafeff4: The model viewer fills the window in three columns on wide screens and as a full-screen stage over a control panel on phones, with motions, expressions and chibi animations grouped and named readably, costumes named from their asset words, pinch zoom and full screen; a model whose motions repeat a name no longer breaks the page. The story stage grows to the window, adds a log of the lines so far and a full screen that turns sideways on an upright phone, and shows whole loading percentages. The model viewer also has a Live2D parameter panel (sliders by body part that hold a value over the motions) and a character picker in its header.
- aafeff4: The Library gains MySekai (fixtures, materials, photo frames, the secret shop, sound tracks), Missions and News tabs, with fixture, material, costume and unit pages; the old content site's list pages redirect to the matching Library tab, keeping the region and filters, and `pnpm neo:check-routes` checks every old page has a Neo page or redirect.
- aafeff4: News categories each have their own color: the label on every notice in Library › News and Now, and a dot on the category filters.
- aafeff4: Now ends with the server's newest game news and every server's game versions, both streamed in after the page.
- aafeff4: On phones, a list row's On air badge sits above its countdown or date, so the title keeps its width.
- aafeff4: Spoiler settings are one switch, "Hide what isn't out on your server yet": it now also folds JP content your server doesn't have yet, which had its own switch before.
- aafeff4: Me › My oshi: "+" opens a character picker over Me instead of leaving for the characters page, and each oshi has a remove button that asks once.
- aafeff4: Neo: the Songs tab offers Play all only for a list of 100 songs or fewer.
- aafeff4: Songs play in full from the song layer through a site-wide player with a queue, a mini-player and a `/player` page (lock-screen controls included), the Songs tab can play everything it lists, and a Virtual Live's MC parts read as stories with their voices.
- aafeff4: On touch screens, pulling down on a layer that is scrolled to the top now drags the layer down and closes it, like pulling its header.
- aafeff4: The ranking chart's rank labels sit in the margin to its right, level with where each line leaves the plot, instead of on the forecast lines and the NOW line.
- aafeff4: The ranking chart draws at its own width, so its labels stay 11 px on phones instead of shrinking with the chart; date labels thin out to stay apart and the rank labels at the lines' ends no longer overlap.
- aafeff4: On a story page, the reader's bottom bar (Auto, Fast, Voice, the next chapter) now stays in view: on phones it sits just above the navigation bar instead of at the end of the page.
- aafeff4: `ROBOTS_NOINDEX="true"` keeps a non-production Neo host, such as staging, out of search indexes: every response the app renders carries `X-Robots-Tag: noindex, nofollow`.
- aafeff4: Neo: the search field's placeholder no longer names stories, which it cannot search.
- aafeff4: Neo: the search field reads character and unit names in any language (also cut short), kinds of content, attributes and rarities ("miku cards", "初音ミクのカード", "ena 4★"), applies them as the tab's filters, and offers names while typing. All no longer repeats chosen characters as chips.
- aafeff4: Neo: Share on the song layer and the model viewer opens a share sheet: the link with Copy, X, LINE, Facebook, Reddit, Bluesky, Weibo (ordered by server), Email, the system share sheet where there is one, and a QR code of the link.
- aafeff4: Neo: songs sort by MASTER level (MASTER ↓, MASTER ↑) from the sort menu or the table's Levels header.
- aafeff4: Neo: song lists show every difficulty's level as coloured tiles; the song layer has one player card that switches between the full song and its preview; the seek bar's handle sits on the bar.
- aafeff4: Neo: song titles keep their room: on phones a song row shows only its MASTER and APPEND levels, and the songs table shows the composer under the title below 1280 px and the unit as its icon below 1536 px.
- aafeff4: Neo: a song's vocal versions are one row of chips above the player card, whose Full song / Preview switch spans it.
- aafeff4: Figures in stat tiles are no longer cut off on phones: the card's power and debut take the width they need, and a long value wraps to a second line.
- aafeff4: Settings › About links to a new update log and a Support page, which Me also opens from its end; Support lists the donation links, the Patreon and Ko-fi supporters by site and tier (when the deployment sets them up), and the X and GitHub links. A Virtual Live MC opens under the name Virtual Live instead of Story.
- aafeff4: Every tap in Neo shows at once: content layers open immediately with the page-change loading effect inside them, filters show as chosen while their results load, a loading bar runs from the start of any data reload, held controls fade at every animation level, and "Show more", Save as image and song previews show when they are busy.
- aafeff4: Cards that come already trained show only their trained art: thumbnails and the card layer use it, and the card layer offers no untrained choice.
- aafeff4: Neo: under a day left, the event header's and the Now hero's countdown ticks in seconds and presses harder as the end nears: a beat each second under 6 h, a draining bar and sliding warning stripes under 1 h, a ring each second under 10 min and large seconds in the last minute. Settings › Animations gains a Live effects switch for this motion and the live ranking's.
- aafeff4: The page-change wipe starts the moment a page is chosen and holds, showing that it waits, until the next page has loaded; the launch animation stays until the page is ready. Page changes without the wipe show a thin loading bar when they take a while.
- Updated dependencies [62b6f78]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [5314325]
  - @platform/ui-shell@0.16.3
  - @platform/i18n-runtime@0.7.3
  - @platform/live2d-story-player@0.1.0
  - @platform/sekai-domain@0.1.0
  - @platform/i18n-source@0.5.11

# @platform/sekai-domain

## 0.1.2

### Patch Changes

- 1794c71: Songs: levels the game marks with a plus show it (29+), in the song layer, the library, Me › Clears and the event song picks.

## 0.1.1

### Patch Changes

- 455b1bf: Ends an event's "tallying" state once the final ranking is out (`rankingAnnounceAt`, 10 minutes after the ranking closes) instead of at `closedAt`, so the Now hero no longer shows a finished event as tallying for two days.

## 0.1.0

### Minor Changes

- aafeff4: Add `@platform/sekai-domain`, game-data logic shared by the viewer apps with no UI: regions, asset URLs for a configured storage base, a small master API client with an injected `fetch`, card shaping with power and skill descriptions, and characters, units and birthdays. Sekai Viewer Neo is its first consumer and now shows real data: cards open as layers with their own URLs (`/card/<region>/<id>`), which also render as full pages, and the visitor's oshi, favorites, owned cards and compare list are kept on the device.
- aafeff4: Build out Sekai Viewer Neo's pages with real data:

  - **Now**: the current or latest event with countdown, what is on at the same time (gachas, the next virtual live, the newest song), your oshi, upcoming events and birthdays, and on desktops a week timeline.
  - **Find**: cards, events and songs by character, attribute, rarity and text, with the query in the URL.
  - **Characters**: each character's cards, songs, stories and events, birthday and oshi switch.
  - **Library**: cards, songs, events, gachas, virtual lives, costumes, titles, stamps and comics, as lists on phones and sortable tables on desktops, with a compare list.
  - **Me**: oshi, favorites, owned cards (with bulk add), compare, history, and backup export and restore. Settings gain spoilers, time zone, story text size, local data, account and about.
  - Layers with their own URLs for events (overview, ranking borders, bonus, song pick and goal planner, story), songs (preview, difficulties, vocals), gachas (rates, pulls needed, a trial pull) and their card pools, virtual lives (schedule, setlist, reminders), the story reader and the Live2D and chibi model viewer.

  `@platform/sekai-domain` gains the event point and planner formulas, gacha rates and pull odds, virtual live schedules, songs, stories and collections.

### Patch Changes

- aafeff4: Characters open on a Profile tab with the full profile, and their banner is painted in the character's color; the model viewer picks motions and expressions from a sheet on phones, shows when a choice is still downloading, and gives chibi playback controls and face and body sliders; Now shows the current event's logo, opens the event from anywhere on its bar, and lists what has not started yet, birthdays linking to the character; event art keeps the characters' faces in view; the event Ranking lists the Top 100 ten at a time, every border, a chart of up to five ranks with Clear and a forecast from earlier events; cards list their gacha phrase, event, pick-up gachas and Virtual Live, and show the game's total power and skill-type icons; cards, events and gachas end with a Gallery of their images in a full-window viewer; a Virtual Singer's other units are called Support units and a character's unit opens its unit page; the header's server code follows the region of what is in view; gachas show their background, cost icons and NEW on cards you don't have in a trial pull; card thumbnails keep one size in every grid; light theme colors keep their color with dark text; and closing a layer no longer lets the tap reach the header.
- aafeff4: Me keeps more of the visitor's game, now in IndexedDB (with a schema version; what localStorage held moves over once): Your copy on an owned card (level, training, master rank, skill level, side stories, with its power and event bonus; thumbnails show the level and master rank), Want on cards with a Want tab that gives the chance of pulling them in running gachas with your crystals, clear marks (Clear, FC, AP) in the song layer and a Clears tab, a band on Now when a running gacha picks up a card you want, and on Now's oshi block the cards and 4★ owned, the 4★ missing, card stories not read and a player for favorite songs. Card power now also reads the TW, KR and CN power tables, so the card layer shows stats on those servers.
- aafeff4: The Library gains MySekai (fixtures, materials, photo frames, the secret shop, sound tracks), Missions and News tabs, with fixture, material, costume and unit pages; the old content site's list pages redirect to the matching Library tab, keeping the region and filters, and `pnpm neo:check-routes` checks every old page has a Neo page or redirect.
- aafeff4: Songs play in full from the song layer through a site-wide player with a queue, a mini-player and a `/player` page (lock-screen controls included), the Songs tab can play everything it lists, and a Virtual Live's MC parts read as stories with their voices.
- aafeff4: Cards that come already trained show only their trained art: thumbnails and the card layer use it, and the card layer offers no untrained choice.

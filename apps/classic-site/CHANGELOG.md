# @apps/classic-site

## 0.3.0

### Minor Changes

- 3b90129: The classic site can take over the original viewer's address. Browsers that still run the original viewer's service worker switch to this site by themselves, the settings saved there (theme, region, language, translation mode and spoilers) carry over, its account, announcement and translation pages lead to the home page, and the site serves `ads.txt`.

## 0.2.0

### Minor Changes

- 3dcac8e: The classic site can serve its own composed pictures under `/img/`, as the Reborn content site does. With `PUBLIC_COMPOSED_CARD_THUMBNAILS` set to `true` (off by default), square card thumbnails, including their level bar and master rank, titles, and the event tracker's leader thumbnails and titles load as one finished picture each; a picture that cannot be drawn or fails to load falls back to the layered drawing. `COMPOSED_IMAGE_ALLOWED_REFERERS` limits which hosts may embed the pictures.

### Patch Changes

- 62b6f78: A composed card thumbnail that fails to load is now asked for again at the same address, so a busy renderer no longer drops the card to the layered thumbnail. Local development: the content site's dev server no longer fails every request.
- aafeff4: Jumping to a line replays the story silently without playing out character motions, fades and delays, so the stage reaches the chosen line in about a second instead of minutes; a silent replay no longer waits a frame for each motion either, so skipping a whole chapter takes a fraction of a second. Sekai Viewer Neo's stage also keeps playing when a background picture is missing from the asset host. Characters now move at the speed the scenario asks for: the move speed values had Normal and Slow swapped against the game's. On a line without voice whose lip sync is set to follow the text (as the game's humming lines are), the speaker's mouth now moves as the text types.
- aafeff4: The story stage now follows the game client's own timings and rules:

  - **Characters**: the game's side positions (including the off-screen and below-screen sides), move speeds, 0.1 s appear and hide fades, hide delays, depth locks (talkers, movers and appearing characters come to the front), character shakes, and the smaller scale when three characters share the stage.
  - **Talk**: 0.06 s per character, the window fades open over 0.2 s before its text and only closes where the scenario asks, talk motions start with the text or the voice time, and the mouth follows the voice (or, on lines set to follow the text, the game's mouth pattern).
  - **Flow**: Auto waits as the game does (2.0 s after the text, or the voice and the stage's motions and 0.5 s more); a choice with fewer than two answers no longer stops playback; a motion no longer holds up its snippet; skip mode (fast-forward) and skip-to-end are available to hosts.
  - **Effects and sound**: the game's fades, colour filters, blur, camera moves, dolly zoom, side fades, full-screen text, ambient colours, background cross-fades, BGM fades and delayed sound effects. Effects no longer hide the talk window, and leaving a story fades music out over 1.0 s.

- aafeff4: The stage no longer downloads the models a second time after loading reaches 100%: the preload now keeps the moc, physics, texture and motion files it downloads, and building the models reads them from memory. On a phone this could add half a minute before the story started.
- 9f76c51: Regenerate the master API SDK for the new admin edge-cache purge endpoint and the Sekai Viewer Neo list filters (virtual live `character`, event `attr`, gacha `card_id`, and `endAt` on card gacha banners). No site uses them yet; nothing changes for visitors.
- aafeff4: Regenerate the master API SDK for the master rank stat bonus list (`getMasterLessonsByRegionList`). No site here uses it yet; nothing changes for visitors.
- aafeff4: Regenerate the master API SDK for the music list's `masterLevel` and `appendLevel` sorts (`sort_by` is now a list of the fields it takes) and the cross-language search (`getSearchByRegion`). No site here uses them yet; nothing changes for visitors.
- Updated dependencies [62b6f78]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [aafeff4]
- Updated dependencies [9f76c51]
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
  - @platform/sekai-master-api-sdk@1.1.5
  - @platform/i18n-source@0.5.11

## 0.1.4

### Patch Changes

- 0b0194b: On a slow first load, the classic site switches to the visitor's language once its own translations finish downloading instead of staying in English until a reload. `@platform/i18n-runtime` exports `announceLateI18nMessages` for dictionary parts a site loads itself.
- 26b1b7e: Composed pictures under `/img/` draw each bundled layer (frame, icons, stars, level glyphs, master rank) once and keep it for later pictures instead of drawing it for every picture, with the same bytes as before, and report where each render's time went in a `Server-Timing` header. The renderer's draw and read limits can be set with `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS` and `COMPOSED_IMAGE_MAX_CONCURRENT_READS`.
- Updated dependencies [0b0194b]
- Updated dependencies [6808167]
  - @platform/i18n-runtime@0.7.2
  - @platform/i18n-source@0.5.10
  - @platform/ui-shell@0.16.2

## 0.1.3

### Patch Changes

- bee89bb: The level text and its bar on card thumbnails and deck cards now follow the game's font, size, spacing, position and colour: an opaque `#444466` bar, 24 pt text on the square thumbnail and 28 pt on the deck card, with two spaces before a one-digit level on deck cards. Composed card thumbnails move to `v=3` and composed deck cards to `v=2`, so pages ask for the new pictures instead of ones cached under the earlier version.
- Updated dependencies [bee89bb]
- Updated dependencies [d582c41]
  - @platform/ui-shell@0.16.1
  - @platform/i18n-source@0.5.9

## 0.1.2

### Patch Changes

- c5f8157: Titles (honors) now follow the game's layout more closely: the level medal sits at the very top left and is drawn under the level stars, bonds titles can show a medal, and a bonds title's level stars in a sub slot are full size. Content-site's `/img/` endpoint can also serve a title as one composed picture (regular, event, birthday, Live MASTER, Rank Match and bonds titles, main or sub slot), behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch; pages still draw titles in layers. A composed title drawn without its medal or Live MASTER scroll (missing from the asset bucket) is cached for five minutes only, so it updates once the file appears, and a composed picture that is not ready within 10 seconds is given up instead of holding the request.
- 586ea62: Landscape card art (the card list grid and the home latest cards) now places its attribute icon, rarity stars and frame where the game does: the larger attribute icon at the top right and game-sized stars in the bottom-left column, with an optional master rank diamond. Content-site's `/img/` endpoint can also serve the in-game landscape card as one composed picture, behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch. Square card thumbnails now follow the game's layout too: a smaller attribute icon and game-sized stars near the bottom, without drop shadows, with an optional level bar and master rank diamond (no page passes either yet; composed thumbnail URLs move to `v=2`, and `v=1` URLs answer 404). It can also serve the in-game deck card (with an optional level bar and master rank), the slim deck card and the gacha result card. A master rank of 0 now draws no diamond, as in the game. The level text of composed pictures is drawn from bundled glyph sprites, so the server no longer needs a font or a writable temporary directory.
- a374610: On a slow connection the interface language now arrives late instead of not at all. A dictionary file that misses the 2.5 s first-paint budget still shows English first, but it keeps downloading for up to 15 s; once it arrives, every site reloads its interface text in the visitor's language without a page reload. A file that fails is not announced and is fetched again on the next load, as before.
- Updated dependencies [c5f8157]
- Updated dependencies [586ea62]
- Updated dependencies [a374610]
- Updated dependencies [7707d53]
  - @platform/ui-shell@0.16.0
  - @platform/i18n-runtime@0.7.1
  - @platform/i18n-source@0.5.8

## 0.1.1

### Patch Changes

- 35942d6: Content-site can serve each framed card thumbnail as one composed WebP picture from `/img/`, with long cache headers and an optional Referer allow list; `PUBLIC_COMPOSED_CARD_THUMBNAILS` turns it on and is off by default, so thumbnails look and load as before. The card frames and icons now come from the new `@platform/image-composer` package.
- Updated dependencies [35942d6]
  - @platform/ui-shell@0.15.0

## 0.1.0

### Minor Changes

- 6ae709c: Add the classic site: the original viewer's interface as one app of its own (`@apps/classic-site`, meant for old.sekai.best), built over the content, tools and media-lab sites' code. It leaves out the original's Strapi features (announcements, comments and the supporter list). A Classic | Reborn switch in the top bar opens the same page on the other site; it only appears where the other site's address is configured.

### Patch Changes

- Updated dependencies [8eef84d]
- Updated dependencies [6d8949b]
- Updated dependencies [6ae709c]
- Updated dependencies [ebbb6ce]
- Updated dependencies [a5bb0fd]
- Updated dependencies [913d7a7]
  - @platform/ui-shell@0.14.0
  - @platform/ui-tokens@0.6.0
  - @platform/i18n-source@0.5.7
  - @platform/ui-classic@0.1.0

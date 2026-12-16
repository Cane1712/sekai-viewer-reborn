# @platform/image-composer

## 0.3.1

### Patch Changes

- 26b1b7e: Composed pictures under `/img/` draw each bundled layer (frame, icons, stars, level glyphs, master rank) once and keep it for later pictures instead of drawing it for every picture, with the same bytes as before, and report where each render's time went in a `Server-Timing` header. The renderer's draw and read limits can be set with `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS` and `COMPOSED_IMAGE_MAX_CONCURRENT_READS`.

## 0.3.0

### Minor Changes

- bee89bb: The level text and its bar on card thumbnails and deck cards now follow the game's font, size, spacing, position and colour: an opaque `#444466` bar, 24 pt text on the square thumbnail and 28 pt on the deck card, with two spaces before a one-digit level on deck cards. Composed card thumbnails move to `v=3` and composed deck cards to `v=2`, so pages ask for the new pictures instead of ones cached under the earlier version.

## 0.2.0

### Minor Changes

- c5f8157: Titles (honors) now follow the game's layout more closely: the level medal sits at the very top left and is drawn under the level stars, bonds titles can show a medal, and a bonds title's level stars in a sub slot are full size. Content-site's `/img/` endpoint can also serve a title as one composed picture (regular, event, birthday, Live MASTER, Rank Match and bonds titles, main or sub slot), behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch; pages still draw titles in layers. A composed title drawn without its medal or Live MASTER scroll (missing from the asset bucket) is cached for five minutes only, so it updates once the file appears, and a composed picture that is not ready within 10 seconds is given up instead of holding the request.
- 586ea62: Landscape card art (the card list grid and the home latest cards) now places its attribute icon, rarity stars and frame where the game does: the larger attribute icon at the top right and game-sized stars in the bottom-left column, with an optional master rank diamond. Content-site's `/img/` endpoint can also serve the in-game landscape card as one composed picture, behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch. Square card thumbnails now follow the game's layout too: a smaller attribute icon and game-sized stars near the bottom, without drop shadows, with an optional level bar and master rank diamond (no page passes either yet; composed thumbnail URLs move to `v=2`, and `v=1` URLs answer 404). It can also serve the in-game deck card (with an optional level bar and master rank), the slim deck card and the gacha result card. A master rank of 0 now draws no diamond, as in the game. The level text of composed pictures is drawn from bundled glyph sprites, so the server no longer needs a font or a writable temporary directory.

### Patch Changes

- f9b5b2b: Composed card thumbnails wait their turn when a page asks for many at once, instead of most of them being refused and drawn the old way.

## 0.1.0

### Minor Changes

- 35942d6: Content-site can serve each framed card thumbnail as one composed WebP picture from `/img/`, with long cache headers and an optional Referer allow list; `PUBLIC_COMPOSED_CARD_THUMBNAILS` turns it on and is off by default, so thumbnails look and load as before. The card frames and icons now come from the new `@platform/image-composer` package.

---
"@platform/image-composer": minor
"@platform/ui-shell": minor
"@apps/content-site": minor
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@apps/classic-site": patch
---

Landscape card art (the card list grid and the home latest cards) now places its attribute icon, rarity stars and frame where the game does: the larger attribute icon at the top right and game-sized stars in the bottom-left column, with an optional master rank diamond. Content-site's `/img/` endpoint can also serve the in-game landscape card as one composed picture, behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch. Square card thumbnails now follow the game's layout too: a smaller attribute icon and game-sized stars near the bottom, without drop shadows, with an optional level bar and master rank diamond (no page passes either yet; composed thumbnail URLs move to `v=2`, and `v=1` URLs answer 404). It can also serve the in-game deck card (with an optional level bar and master rank), the slim deck card and the gacha result card. A master rank of 0 now draws no diamond, as in the game. The level text of composed pictures is drawn from bundled glyph sprites, so the server no longer needs a font or a writable temporary directory.

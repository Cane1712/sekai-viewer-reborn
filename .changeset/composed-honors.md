---
"@platform/image-composer": minor
"@platform/ui-shell": minor
"@apps/content-site": minor
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@apps/classic-site": patch
---

Titles (honors) now follow the game's layout more closely: the level medal sits at the very top left and is drawn under the level stars, bonds titles can show a medal, and a bonds title's level stars in a sub slot are full size. Content-site's `/img/` endpoint can also serve a title as one composed picture (regular, event, birthday, Live MASTER, Rank Match and bonds titles, main or sub slot), behind the same `PUBLIC_COMPOSED_CARD_THUMBNAILS` switch; pages still draw titles in layers. A composed title drawn without its medal or Live MASTER scroll (missing from the asset bucket) is cached for five minutes only, so it updates once the file appears, and a composed picture that is not ready within 10 seconds is given up instead of holding the request.

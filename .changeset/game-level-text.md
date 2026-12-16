---
"@platform/image-composer": minor
"@platform/ui-shell": patch
"@apps/content-site": patch
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
"@apps/classic-site": patch
---

The level text and its bar on card thumbnails and deck cards now follow the game's font, size, spacing, position and colour: an opaque `#444466` bar, 24 pt text on the square thumbnail and 28 pt on the deck card, with two spaces before a one-digit level on deck cards. Composed card thumbnails move to `v=3` and composed deck cards to `v=2`, so pages ask for the new pictures instead of ones cached under the earlier version.

---
"@apps/classic-site": minor
---

The classic site can serve its own composed pictures under `/img/`, as the Reborn content site does. With `PUBLIC_COMPOSED_CARD_THUMBNAILS` set to `true` (off by default), square card thumbnails, including their level bar and master rank, titles, and the event tracker's leader thumbnails and titles load as one finished picture each; a picture that cannot be drawn or fails to load falls back to the layered drawing. `COMPOSED_IMAGE_ALLOWED_REFERERS` limits which hosts may embed the pictures.

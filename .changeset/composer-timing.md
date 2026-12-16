---
"@platform/image-composer": patch
"@apps/content-site": patch
"@apps/classic-site": patch
---

Composed pictures under `/img/` draw each bundled layer (frame, icons, stars, level glyphs, master rank) once and keep it for later pictures instead of drawing it for every picture, with the same bytes as before, and report where each render's time went in a `Server-Timing` header. The renderer's draw and read limits can be set with `COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS` and `COMPOSED_IMAGE_MAX_CONCURRENT_READS`.

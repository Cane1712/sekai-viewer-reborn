---
"@apps/content-site": patch
---

Music downloads no longer answer 500 for songs whose vocal version name has characters outside Latin-1 (Japanese, Chinese and Korean captions): the `content-disposition` header now carries an ASCII `filename` fallback plus an RFC 5987 `filename*` with the readable name.

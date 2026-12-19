---
"@apps/sekai-viewer-neo": patch
---

`ROBOTS_NOINDEX="true"` keeps a non-production Neo host, such as staging, out of search indexes: every response the app renders carries `X-Robots-Tag: noindex, nofollow`.

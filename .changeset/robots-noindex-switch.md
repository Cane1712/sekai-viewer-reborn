---
"@apps/content-site": patch
---

Keep a non-production content site out of search results when `ROBOTS_NOINDEX` is `true`: every page and data response then carries `X-Robots-Tag: noindex, nofollow`. Unset, nothing changes.

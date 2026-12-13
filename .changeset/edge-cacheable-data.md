---
"@apps/content-site": patch
---

Moving between pages of the content site, and loading more of a list, can now be served from the cache close to you too, when operators turn on the `PAGE_CACHE` setting. Only complete answers are cached: page data or list results that failed to load in part, show an item as not found, or redirect elsewhere always come fresh from the server, and with the setting off nothing changes.

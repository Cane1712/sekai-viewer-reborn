---
"@apps/sekai-viewer-neo": patch
---

Let Cloudflare answer almost every request: pages, layer data, endpoints and the old site's
redirects carry edge cache headers when `PAGE_CACHE` is on, the server and spoiler setting
travel in the URL instead of cookies, and the server image now bundles the QR code library.

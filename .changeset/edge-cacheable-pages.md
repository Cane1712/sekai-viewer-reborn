---
"@apps/content-site": minor
"@platform/ui-shell": minor
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/account-site": patch
---

The content site now sends every visitor the same page for the same address, so pages can be cached close to you and open faster. This is always on. Your saved settings are applied in the browser instead: a collapsed sidebar stays collapsed from the first frame, your date and time formats appear as soon as the page loads, and site notices load once per page load. The home page shows the region in its address, such as `/?region=en`. If you saved a region other than JP, opening the home page takes you to that region's address before the page is drawn, and a region named in a shared link is shown without changing your saved region. Choosing a region on the home page opens that region's address. Operators can let Cloudflare cache full page loads with the new `PAGE_CACHE` setting, which is off by default and only changes response headers; pages that failed to load part of their data, or show an item as not found, are never cached, and navigation within the site still loads its data from the server.

`@platform/ui-shell` adds `SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE`, `readDocumentSidebarCollapsed` and `clearSidebarCollapsedRootAttribute` (from `@platform/ui-shell/sidebar-rail`), and `ViewerShell` keeps a rail marked collapsed by a head script at its collapsed width. `@apps/tools-site`, `@apps/media-lab-site` and `@apps/account-site` are rebuilt against the new `@platform/ui-shell`; their pages do not change.

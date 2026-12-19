---
"@platform/sekai-master-api-sdk": patch
"@apps/account-site": patch
"@apps/classic-site": patch
"@apps/content-site": patch
"@apps/media-lab-site": patch
"@apps/tools-site": patch
---

Regenerate the master API SDK for the music list's `masterLevel` and `appendLevel` sorts (`sort_by` is now a list of the fields it takes) and the cross-language search (`getSearchByRegion`). No site here uses them yet; nothing changes for visitors.

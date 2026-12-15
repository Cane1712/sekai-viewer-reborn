---
"@apps/content-site": minor
"@apps/tools-site": minor
"@apps/media-lab-site": minor
"@apps/account-site": patch
"@apps/classic-site": minor
"@platform/ui-shell": minor
"@platform/ui-classic": minor
"@platform/i18n-source": patch
---

Add the classic site: the original viewer's interface as one app of its own (`@apps/classic-site`, meant for old.sekai.best), built over the content, tools and media-lab sites' code. It leaves out the original's Strapi features (announcements, comments and the supporter list). A Classic | Reborn switch in the top bar opens the same page on the other site; it only appears where the other site's address is configured.

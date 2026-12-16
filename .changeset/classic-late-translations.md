---
"@apps/classic-site": patch
"@platform/i18n-runtime": patch
---

On a slow first load, the classic site switches to the visitor's language once its own translations finish downloading instead of staying in English until a reload. `@platform/i18n-runtime` exports `announceLateI18nMessages` for dictionary parts a site loads itself.

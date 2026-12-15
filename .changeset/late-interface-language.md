---
"@platform/i18n-runtime": patch
"@apps/content-site": patch
"@apps/tools-site": patch
"@apps/media-lab-site": patch
"@apps/classic-site": patch
---

On a slow connection the interface language now arrives late instead of not at all. A dictionary file that misses the 2.5 s first-paint budget still shows English first, but it keeps downloading for up to 15 s; once it arrives, every site reloads its interface text in the visitor's language without a page reload. A file that fails is not announced and is fetched again on the next load, as before.

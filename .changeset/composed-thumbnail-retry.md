---
"@platform/ui-shell": patch
"@apps/account-site": patch
"@apps/classic-site": patch
"@apps/content-site": patch
"@apps/media-lab-site": patch
"@apps/tools-site": patch
---

A composed card thumbnail that fails to load is now asked for again at the same address, so a busy renderer no longer drops the card to the layered thumbnail. Local development: the content site's dev server no longer fails every request.

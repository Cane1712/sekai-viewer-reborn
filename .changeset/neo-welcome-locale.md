---
"@apps/sekai-viewer-neo": patch
---

Choosing the interface language works in the welcome sheet and in Settings: the welcome sheet opens once the visitor's language has loaded, a language change keeps the open sheets instead of dropping them (which let Back bring the welcome sheet or Settings up again, and kept Skip from closing it), and a navigation that interrupts a language load loads it again.

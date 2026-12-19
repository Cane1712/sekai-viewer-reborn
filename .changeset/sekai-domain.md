---
"@platform/sekai-domain": minor
"@apps/sekai-viewer-neo": minor
---

Add `@platform/sekai-domain`, game-data logic shared by the viewer apps with no UI: regions, asset URLs for a configured storage base, a small master API client with an injected `fetch`, card shaping with power and skill descriptions, and characters, units and birthdays. Sekai Viewer Neo is its first consumer and now shows real data: cards open as layers with their own URLs (`/card/<region>/<id>`), which also render as full pages, and the visitor's oshi, favorites, owned cards and compare list are kept on the device.

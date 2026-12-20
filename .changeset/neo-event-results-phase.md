---
"@apps/sekai-viewer-neo": patch
"@platform/sekai-domain": patch
---

Ends an event's "tallying" state once the final ranking is out (`rankingAnnounceAt`, 10 minutes after the ranking closes) instead of at `closedAt`, so the Now hero no longer shows a finished event as tallying for two days.

---
"@apps/media-lab-site": patch
---

Allow server-side story and Live2D asset fetches to use an optional internal asset origin set by `SEKAI_REMOTE_ASSET_BASE_URL`. Story Live2D models now load faster: the server gathers each costume's model metadata, so the player makes one request per costume. Model files whose mixed-case names contain spaces now resolve to their lowercase copy when only that exists.

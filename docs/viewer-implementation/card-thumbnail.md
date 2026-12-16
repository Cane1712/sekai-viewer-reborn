# Card thumbnail reuse

- `packages/ui-shell/src/card-thumbnail.svelte` (`CardThumbnail` from `@platform/ui-shell`) owns the shared thumbnail shell used by card list agenda/comfy views, card detail, gacha, event and character pages; `apps/content-site/src/lib/components/card/card-presentation.ts` picks its sources.
- The component centralizes visible-loading, fallback-on-error, and the optional card frame / rarity / attribute overlays, plus, only when passed, the master rank diamond (`masterRank`) and the level bar (`level`); no caller passes either yet.
- Keep new card-style thumbnails on this component instead of duplicating the loading shell in page components.
- Gacha pickup cards must forward `attr` and `rarityType` from `parseCardDetail` through `routes/gacha/[region]/[id]/+page.server.ts`; without those fields, `CardThumbnail` cannot render the same frame/icon overlays used by the card list agenda/comfy views.
- Card detail attribute displays should use the same right-facing attribute icon asset family as thumbnails: `/card_attr/icon_attribute_{attr}_88.png`.

## Composed thumbnails

- `@platform/image-composer` (`packages/image-composer`) owns the square, landscape, deck (`M`) and slim deck (`MSlim`) frames, the attribute, rarity and master rank icons and the level text's glyphs, pre-drawn from the game's FOT-RodinNTLG Pro EB by `scripts/generate-level-glyphs.mjs` (the font file is not part of the repository; the script takes its path) with the game's advances and no kerning (`src/assets`), which ui-shell imports, and five layouts: the 152×152 in-game square thumbnail (`src/card-thumbnail.ts`, `UIPartsCardThumbnail` with its optional level bar and master rank, which marks each number as a game fact or a site choice; `CardThumbnail` draws the same geometry in canvas pixels), the 940×530 in-game landscape card (`src/card-landscape.ts`, game coordinates that ui-shell `CardFrameOverlay` also draws from), the 320×180 gacha result card (`src/card-gacha-result.ts`, the landscape card scaled by 0.34), and the 310×512 deck card with its optional level bar and the 200×512 slim deck card (`src/card-deck.ts`, which marks each number as a game fact or a site choice). Its `./server` entry draws a layout with sharp into a lossy WebP (the thumbnail with alpha, the opaque cards without).
- `buildPictureUrl` / `parsePictureUrl` (`src/picture-url.ts`) are the one URL contract: `/img/card/thumbnail/{region}/{assetBundleName}_{normal|after_training}.webp?r=&a=[&m=][&lv=]&v=` and `/img/card/landscape/…?r=&a=[&m=]&v=`, `/img/card/deck/…?r=&a=[&m=][&lv=]&v=`, `/img/card/deck-slim/…?r=&a=&v=` and `/img/card/gacha-result/…?r=&a=[&m=]&v=`. Bump that kind's entry in `COMPOSITION_VERSIONS` whenever its drawn picture changes, so cached copies are not reused; the other kinds' URLs stay as they are.
- With `PUBLIC_COMPOSED_CARD_THUMBNAILS` on, content-site passes `composedSrc` (`src/lib/composed-image.ts`) and `CardThumbnail` shows that one image while it shows both frame and icons; on failure it falls back to the layered thumbnail. Landscape cards (`CardListTile`, home latest cards) still draw `CardFrameOverlay` over separately loaded art. Endpoint, caching and Referer rules: [helm-deployments.md](helm-deployments.md#composed-card-pictures).

## Sequence numbers are internal-only

- Do not render user-visible Sequence / `seq` fields in content-site UI by default.
- Keep `seq` for internal ordering, sorting, and stable keys only, unless a product request explicitly requires showing it.

## Gacha detail asset helpers and behavior keys

- Gacha detail components import asset helpers from `apps/content-site/src/lib/assets/index.ts`; keep gacha-specific helpers exported there so Vite dev imports do not fail at route load time.
- `GachaDetailBehaviorCard.svelte` can receive multiple behavior rows with the same `gachaBehaviorType`; keyed each blocks must use a composite key that includes spinnable/resource/limit fields, not only the behavior type.

## Detail page two-column left track

- For content-site detail pages that switch into a true two-column content layout, the left track must not exceed one-third of the content container width.
- Prefer `md:grid-cols-[minmax(0,min(33%,400px))_minmax(0,1fr)]` / `lg:grid-cols-[minmax(0,min(33%,400px))_minmax(0,1fr)]` (or equivalent): the left track must remain at or below one-third and is capped at 400px.
- Keep stacked single-column mobile layouts. Do not apply this rule to list grids, metadata rows, or compact media+text rows inside a card.

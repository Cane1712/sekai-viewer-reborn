# Card thumbnail reuse

- `packages/ui-shell/src/card-thumbnail.svelte` (`CardThumbnail` from `@platform/ui-shell`) owns the shared thumbnail shell used by card list agenda/comfy views, card detail, gacha, event and character pages; `apps/content-site/src/lib/components/card/card-presentation.ts` picks its sources.
- The component centralizes visible-loading, fallback-on-error, and the optional card frame / rarity / attribute overlays.
- Keep new card-style thumbnails on this component instead of duplicating the loading shell in page components.
- Gacha pickup cards must forward `attr` and `rarityType` from `parseCardDetail` through `routes/gacha/[region]/[id]/+page.server.ts`; without those fields, `CardThumbnail` cannot render the same frame/icon overlays used by the card list agenda/comfy views.
- Card detail attribute displays should use the same right-facing attribute icon asset family as thumbnails: `/card_attr/icon_attribute_{attr}_88.png`.

## Composed thumbnails

- `@platform/image-composer` (`packages/image-composer`) owns the square frames and the attribute and rarity icons (`src/assets`), which ui-shell imports, and the 152×152 layout of a framed thumbnail (`src/card-thumbnail.ts`, the `CardThumbnail` geometry scaled from its 100-unit view box). Its `./server` entry draws that layout with sharp into a lossy WebP with alpha.
- `buildPictureUrl` / `parsePictureUrl` (`src/picture-url.ts`) are the one URL contract: `/img/card/thumbnail/{region}/{assetBundleName}_{normal|after_training}.webp?r=&a=&v=`. Bump `COMPOSITION_VERSION` whenever the drawn picture changes, so cached copies are not reused.
- With `PUBLIC_COMPOSED_CARD_THUMBNAILS` on, content-site passes `composedSrc` (`src/lib/composed-image.ts`) and `CardThumbnail` shows that one image while it shows both frame and icons; on failure it falls back to the layered thumbnail. Endpoint, caching and Referer rules: [helm-deployments.md](helm-deployments.md#composed-card-thumbnails).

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

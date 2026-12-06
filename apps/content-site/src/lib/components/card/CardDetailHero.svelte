<script lang="ts">
  import { asset, resolve } from "$app/paths";
  import type { Snippet } from "svelte";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getDynamicStaticAssetURL } from "#lib/assets/static.js";
  import {
    getCardAttrIconPath,
    type CardFrameLabels
  } from "#lib/components/card/card-presentation.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import type { CardDetail } from "#lib/domain/card-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import { UnitIconBadge } from "@platform/ui-shell";
  import { resolveCardRarityCount } from "@platform/ui-shell/card-thumbnail";

  let {
    card,
    region,
    uiLocale,
    unitProfiles,
    labels,
    media
  }: {
    card: CardDetail;
    region: SupportedRegion;
    uiLocale: string;
    /** Streamed unit names; the formatted unit code stands in until they arrive or if they fail. */
    unitProfiles: Promise<Record<string, string>> | Record<string, string>;
    labels: {
      type: string;
      release: string;
      frame: CardFrameLabels;
    };
    /** The framed card art with its normal/trained switch. */
    media: Snippet;
  } = $props();

  const titleId = $derived(`card-hero-${region}-${card.id}`);
  const formatLabel = (value: string | null): string | null =>
    value
      ?.replaceAll("_", " ")
      .split(" ")
      .filter(Boolean)
      .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
      .join(" ") || null;
  const supplyType = $derived(formatLabel(card.cardSupplyType));

  const characterName = $derived.by(() => {
    const character = card.character;
    if (!character) return null;
    const parts = [character.firstName, character.givenName].filter(Boolean);
    return parts.length > 0 ? parts.join(" ") : character.id !== null ? String(character.id) : null;
  });
  const characterId = $derived(card.character?.id ?? null);
  const characterHref = $derived(
    typeof characterId === "number" && Number.isInteger(characterId) && characterId > 0
      ? resolve("/character/[region]/[id]", { region, id: String(characterId) })
      : null
  );

  const unit = $derived(card.character?.unit?.trim().toLowerCase() || null);
  const canonicalUnit = $derived(unit ? resolveCanonicalUnitSlug(unit) : null);
  const unitHref = $derived(
    canonicalUnit ? resolve("/unit/[region]/[unit]", { region, unit: canonicalUnit }) : null
  );

  const attrIconPath = $derived(getCardAttrIconPath(card.attr));
  const attrName = $derived(
    card.attr && Object.hasOwn(labels.frame.attr, card.attr) ? labels.frame.attr[card.attr] : null
  );
  const rarityName = $derived(
    card.rarityType && Object.hasOwn(labels.frame.rarity, card.rarityType)
      ? labels.frame.rarity[card.rarityType]
      : formatLabel(card.rarityType)
  );
  const rarityIconUrls = $derived.by(() => {
    const count = resolveCardRarityCount(card.rarityType);
    const iconUrl = asset(
      card.rarityType === "rarity_birthday"
        ? "card_rarity/rarity_birthday.png"
        : "card_rarity/rarity_star_normal.png"
    );
    return Array.from({ length: count }, () => iconUrl);
  });
  const releaseAt = $derived(card.releaseAt ?? card.archivePublishedAt);

  const chipClass =
    "badge h-8 gap-1.5 border-(--archive-border-subtle) bg-(--archive-surface-sunken) px-2.5 font-semibold text-(--archive-text-default)";
  const linkClass =
    "inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--archive-focus-ring)";
</script>

<section
  class="card content-card-shell overflow-hidden shadow-sm"
  aria-labelledby={titleId}
  data-testid="card-detail-hero"
>
  <div
    class="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center lg:gap-6"
  >
    <div class="min-w-0">
      {@render media()}
    </div>

    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="badge badge-sm border-(--archive-border-subtle) bg-(--archive-surface-overlay) font-bold text-(--archive-text-default) tabular-nums"
          >#{card.id}</span
        >
        {#if supplyType}
          <span
            class="badge badge-sm border-(--archive-border-subtle) bg-(--archive-surface-overlay) font-bold text-(--archive-text-default)"
            data-testid="card-detail-supply-type"
            ><span class="sr-only">{`${labels.type}: `}</span>{supplyType}</span
          >
        {/if}
      </div>

      <h1
        id={titleId}
        class="text-2xl/tight font-extrabold tracking-tight wrap-break-word text-(--archive-text-strong) md:text-3xl/tight"
      >
        {card.title}
      </h1>

      {#if characterName || unit}
        <p
          class="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-(--archive-text-strong)"
        >
          {#if characterName}
            <svelte:element
              this={characterHref ? "a" : "span"}
              href={characterHref ?? undefined}
              class={characterHref ? linkClass : "inline-flex min-h-11 items-center gap-2"}
            >
              <CharacterAvatar
                src={characterId !== null ? getLocalCharacterThumbnailAssetURL(characterId) : null}
                label={characterName ?? ""}
                {characterId}
                variant="xs"
                decorative
              />
              <span class="truncate">{characterName}</span>
            </svelte:element>
          {/if}
          {#if unit}
            {#if characterName}
              <span class="text-(--archive-text-muted)" aria-hidden="true">·</span>
            {/if}
            <svelte:element
              this={unitHref ? "a" : "span"}
              href={unitHref ?? undefined}
              class={`${unitHref ? linkClass : "inline-flex min-h-11 items-center gap-2"} font-medium text-(--archive-text-muted)`}
              data-testid="card-detail-unit"
            >
              <UnitIconBadge {unit} variant="sm" />
              <span class="truncate">
                {#await unitProfiles}
                  {formatUnitFallbackLabel(unit)}
                {:then profiles}
                  {profiles[unit] ?? formatUnitFallbackLabel(unit)}
                {:catch}
                  {formatUnitFallbackLabel(unit)}
                {/await}
              </span>
            </svelte:element>
          {/if}
        </p>
      {/if}

      <ul class="flex flex-wrap items-center gap-2 text-sm">
        {#if attrName}
          <li class={chipClass}>
            {#if attrIconPath}
              <img
                src={getDynamicStaticAssetURL(attrIconPath)}
                alt=""
                aria-hidden="true"
                class="size-5 object-contain"
                decoding="async"
              />
            {/if}
            {attrName}
          </li>
        {/if}
        {#if rarityIconUrls.length > 0}
          <li class={chipClass} data-testid="card-detail-rarity">
            {#each rarityIconUrls as iconUrl, index (index)}
              <img
                src={iconUrl}
                alt=""
                aria-hidden="true"
                class="-mx-0.5 size-4 object-contain"
                decoding="async"
              />
            {/each}
            {#if rarityName}<span class="sr-only">{rarityName}</span>{/if}
          </li>
        {/if}
        {#if releaseAt !== null}
          <li class={`${chipClass} tabular-nums`} data-testid="card-detail-release">
            <span class="sr-only">{`${labels.release}: `}</span>{formatDisplayDateTime(
              releaseAt,
              uiLocale
            )}
          </li>
        {/if}
      </ul>
    </div>
  </div>
</section>

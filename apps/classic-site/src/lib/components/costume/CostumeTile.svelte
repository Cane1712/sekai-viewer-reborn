<script lang="ts">
  import { getLocalCharacterThumbnailAssetURL } from "#content/lib/assets/characters.js";
  import type { CostumeWearers } from "#content/lib/domain/costume.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";

  let {
    href,
    name,
    imageSrc,
    wearers,
    wearerLabel = null,
    characterName = () => "",
    badge = null
  }: {
    href: string;
    name: string;
    imageSrc: string | null;
    wearers: CostumeWearers;
    /** Who can wear the outfit, in words; the icons beside it are decorative. */
    wearerLabel?: string | null;
    /** A character's name, for the icon's title. */
    characterName?: (characterId: number) => string;
    /** A short label over the image's start corner, such as the rare rarity. */
    badge?: string | null;
  } = $props();
</script>

<MediaCard src={imageSrc} alt={name} {href} ratio="100%" mediaOffset>
  {#snippet overlay()}
    {#if badge}
      <span class="cv-chip cv-chip--small cv-chip--warning absolute inset-s-2 top-2">
        <span class="cv-chip__label">{badge}</span>
      </span>
    {/if}
  {/snippet}
  <ContentTrans original={name} variant="subtitle1" />
  {#if wearers.total > 0}
    <span class="mt-1 flex min-w-0 items-center gap-1">
      <span class="flex shrink-0" aria-hidden="true">
        {#each wearers.shown as characterId (characterId)}
          <img
            src={getLocalCharacterThumbnailAssetURL(characterId) ?? ""}
            alt=""
            title={characterName(characterId)}
            class="size-6"
            loading="lazy"
          />
        {/each}
      </span>
      {#if wearerLabel}
        <span class="cv-caption cv-text-secondary min-w-0 truncate">{wearerLabel}</span>
      {/if}
    </span>
  {/if}
</MediaCard>

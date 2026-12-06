<script lang="ts">
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import type { CostumeWearers } from "#lib/domain/costume.js";

  let {
    href,
    name,
    imageSrc,
    imageUnavailableLabel,
    wearers,
    wearerLabel = null,
    characterName = () => "",
    badge = null
  }: {
    href: string;
    name: string;
    imageSrc: string | null;
    imageUnavailableLabel: string;
    wearers: CostumeWearers;
    /** Who can wear the outfit, in words; the avatars beside it are decorative. */
    wearerLabel?: string | null;
    /** A character's name, for the avatar's fallback letter. */
    characterName?: (characterId: number) => string;
    /** A short label over the image's start corner, such as the rare rarity. */
    badge?: string | null;
  } = $props();
</script>

<a
  {href}
  class="content-card-shell group flex size-full min-w-0 flex-col gap-2 rounded-2xl p-2 outline-none transition-[transform,border-color,background-color] duration-180 hover-lift hover:border-primary/35 hover:bg-(--archive-surface-raised) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none sm:p-2.5"
>
  <div
    class="relative aspect-square w-full overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
  >
    {#if imageSrc}
      <AssetImage
        buttonClass="block size-full overflow-hidden"
        src={imageSrc}
        alt=""
        fallbackLabel={imageUnavailableLabel}
        loadMode="visible"
        imageClass="size-full object-contain"
      />
    {:else}
      <span
        class="flex size-full items-center justify-center p-2 text-center text-xs text-(--archive-text-muted)"
        >{imageUnavailableLabel}</span
      >
    {/if}
    {#if badge}
      <span class="badge badge-sm badge-warning absolute inset-s-1.5 top-1.5 font-bold"
        >{badge}</span
      >
    {/if}
  </div>
  <span class="truncate text-sm font-semibold text-(--archive-text-strong)" title={name}>
    {name}
  </span>
  {#if wearers.total > 0}
    <span class="flex min-w-0 items-center gap-1.5">
      <span class="flex shrink-0 -space-x-1.5" aria-hidden="true">
        {#each wearers.shown as characterId (characterId)}
          <CharacterAvatar
            src={getLocalCharacterThumbnailAssetURL(characterId)}
            {characterId}
            label={characterName(characterId)}
            variant="xs"
            class="ring-2 ring-(--archive-surface-default)"
            decorative
          />
        {/each}
      </span>
      {#if wearerLabel}
        <span class="min-w-0 truncate text-xs text-(--archive-text-muted)">{wearerLabel}</span>
      {/if}
    </span>
  {/if}
</a>

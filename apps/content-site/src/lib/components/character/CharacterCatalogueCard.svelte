<script lang="ts">
  import { resolve } from "$app/paths";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import type { CharacterCatalogueItem } from "#lib/domain/character.js";

  let { character, region }: { character: CharacterCatalogueItem; region: string } = $props();
  const href = $derived(resolve("/character/[region]/[id]", { region, id: character.id }));
</script>

<a
  {href}
  title={character.name}
  class="character-card content-card-shell group flex h-full min-h-16 min-w-0 items-center gap-3 rounded-2xl px-3 py-2.5 outline-none transition-[transform,border-color] duration-180 ease-out hover-lift hover:border-primary/35 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
>
  <CharacterAvatar
    src={getLocalCharacterThumbnailAssetURL(character.id)}
    label={character.name}
    characterId={character.id}
    accentColor={character.unitRecord?.colorCode}
    variant="sm"
    decorative
    class="bg-base-100"
    imageClass="size-full object-contain"
  />
  <span class="flex min-w-0 flex-col">
    <span
      class="truncate text-sm/5 font-bold text-(--archive-text-strong) group-hover:text-primary group-focus-visible:text-primary"
      data-i18n-keep>{character.name}</span
    >
    <span class="text-xs text-(--archive-text-muted)">#{character.id}</span>
  </span>
</a>

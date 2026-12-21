<script lang="ts">
  // A card as a list row (phones and tablets). The meta line is icons to save room: the
  // character's avatar, the rarity, the attribute and the skill type, each named for screen
  // readers and on hover, then the card's marks (Owned, Compare, Favorite); the release date
  // follows the title. The title is the row's link, stretched over it; the marks sit above it.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import type { Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { attrIcon, attrName, rarityName, skillIcon, skillName } from "#lib/content-labels.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import { isUnreleased } from "#lib/spoilers.js";
  import LayerLink from "../LayerLink.svelte";
  import CardMarks from "./CardMarks.svelte";

  let { card, region }: { card: CardListItem; region: Region } = $props();
  const text = useText();
  const attr = $derived(attrIcon(card.attr));
  const skill = $derived(skillIcon(card.skillKind));
</script>

<div class="relative flex min-h-16 items-center gap-3 bg-surf py-2 pr-3 pl-4">
  <CardThumb {card} {region} class="w-12 shrink-0" ring={local.isOshi(card.characterId ?? 0)} />
  <div class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="flex min-w-0 items-center gap-2">
      <LayerLink
        href={`/card/${region}/${card.id}`}
        class="block min-w-0 truncate font-bold before:absolute before:inset-0 hover:text-hi"
        >{card.prefix}</LayerLink
      >
      {#if isUnreleased(card)}<NotOut />{/if}
      <span class="ml-auto shrink-0 font-mono text-xs text-muted"
        >{formatDate(card.releaseAt, text().locale)}</span
      >
    </span>
    <span class="flex min-w-0 items-center gap-1.5 text-xs text-muted">
      <span class="flex min-w-0 items-center gap-1.5 overflow-hidden">
        {#if card.characterId}
          <CharacterTag id={card.characterId} size={18} nameFrom="sm" />
        {/if}
        <span class="font-mono whitespace-nowrap">{rarityName(text(), card.rarity)}</span>
        {#if attr}
          <img
            src={attr}
            alt={attrName(text(), card.attr)}
            title={attrName(text(), card.attr)}
            class="size-4"
          />
        {/if}
        {#if skill}
          <img
            src={skill}
            alt={skillName(text(), card.skillKind)}
            title={skillName(text(), card.skillKind)}
            class="size-4"
          />
        {:else if card.skillKind}
          <span class="truncate">{skillName(text(), card.skillKind)}</span>
        {/if}
      </span>
      <span class="relative z-10 ml-auto">
        <CardMarks id={card.id} name={card.prefix} {region} />
      </span>
    </span>
  </div>
</div>

<script lang="ts">
  // A card as a list row (phones). The meta line is icons to save room: the character's avatar,
  // the rarity, the attribute and the skill type, each named for screen readers and on hover.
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
  import ContentRow from "./ContentRow.svelte";

  let { card, region }: { card: CardListItem; region: Region } = $props();
  const text = useText();
  const attr = $derived(attrIcon(card.attr));
  const skill = $derived(skillIcon(card.skillKind));
</script>

<ContentRow
  href={`/card/${region}/${card.id}`}
  title={card.prefix}
  value={formatDate(card.releaseAt, text().locale)}
>
  {#snippet thumb()}
    <CardThumb {card} {region} class="w-12" ring={local.isOshi(card.characterId ?? 0)} />
  {/snippet}
  {#snippet details()}
    {#if card.characterId}
      <CharacterTag id={card.characterId} size={18} nameFrom="sm" />
    {/if}
    <span class="font-mono">{rarityName(text(), card.rarity)}</span>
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
  {/snippet}
  {#snippet badge()}
    {#if isUnreleased(card)}<NotOut />{/if}
  {/snippet}
</ContentRow>

<!-- A card that starts trained shows its trained art. -->
<script lang="ts" module>
  export type GachaThumbCard = {
    cardId: number | string;
    assetBundleName: string | null;
    attr: string | null;
    rarityType: string | null;
    initialSpecialTrainingStatus?: string | null;
    title?: string | null;
  };
</script>

<script lang="ts">
  import CardThumb from "#classic/components/card/CardThumb.svelte";

  type Props = {
    card: GachaThumbCard;
    href?: string;
    /** Opens the card in a new tab (from dialogs). */
    newTab?: boolean;
  };

  let { card, href, newTab = false }: Props = $props();

  const alt = $derived(card.title ?? `#${card.cardId}`);
  const trained = $derived(card.initialSpecialTrainingStatus === "done");
</script>

{#if href}
  <a
    {href}
    class="cv-link-plain block"
    target={newTab ? "_blank" : undefined}
    rel={newTab ? "noopener" : undefined}><CardThumb {card} {trained} {alt} /></a
  >
{:else}
  <CardThumb {card} {trained} {alt} />
{/if}

<script lang="ts">
  // A card's marks in the card list (DESIGN.md › Library): Owned, Compare and Favorite as icon
  // toggles, filled when on. Owned opens the owned sheet (the copy to add, or remove / adjust);
  // the other two switch at once.
  import type { Region } from "@platform/sekai-domain";
  import checkIcon from "@iconify-icons/mdi/check-decagram";
  import checkOutlineIcon from "@iconify-icons/mdi/check-decagram-outline";
  import heartIcon from "@iconify-icons/mdi/heart";
  import heartOutlineIcon from "@iconify-icons/mdi/heart-outline";
  import compareIcon from "@iconify-icons/mdi/scale-balance";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openOwnCard } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";

  let {
    id,
    name,
    region,
    fill = false
  }: {
    id: number;
    name: string;
    region: Region;
    /** Three equal buttons across the parent's width (under a thumbnail), not 40 px squares. */
    fill?: boolean;
  } = $props();
  const text = useText();
  const owned = $derived(local.account(region).isOwned(id));
  const compared = $derived(local.inCompare(id));
  const favorite = $derived(local.isFavoriteCard(id));
  const label = (key: string): string => text().f("library.mark", { mark: text().t(key), name });
  const size = $derived(fill ? "h-10 w-full justify-center px-0!" : "size-10 justify-center");
</script>

<span class={fill ? "grid grid-cols-3 gap-0.5" : "flex shrink-0 items-center gap-1"}>
  <Chip
    iconOnly
    class={size}
    pressed={owned}
    label={label("card.owned")}
    title={text().t("card.owned")}
    onclick={() => openOwnCard(region, id)}
    ><Icon icon={owned ? checkIcon : checkOutlineIcon} /></Chip
  >
  <Chip
    iconOnly
    class={size}
    pressed={compared}
    label={label("card.compare")}
    title={text().t("card.compare")}
    onclick={() => local.toggleCompare(id)}><Icon icon={compareIcon} /></Chip
  >
  <Chip
    iconOnly
    class={size}
    pressed={favorite}
    label={label("card.favorite")}
    title={text().t("card.favorite")}
    onclick={() => local.toggleFavoriteCard(id)}
    ><Icon icon={favorite ? heartIcon : heartOutlineIcon} /></Chip
  >
</span>

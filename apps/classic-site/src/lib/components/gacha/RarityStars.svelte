<!-- One star per rarity (the trained star from 3 up), or the birthday icon. -->
<script lang="ts">
  import { rarityStarURL } from "#classic/components/classic/filter-icons.js";

  type Props = {
    rarityType: string;
    label: string;
    height?: number;
    align?: "start" | "end";
  };

  let { rarityType, label, height = 24, align = "start" }: Props = $props();

  const count = $derived(
    rarityType === "rarity_birthday" ? 1 : Number(rarityType.split("_")[1]) || 0
  );
  const src = $derived(
    rarityType === "rarity_birthday"
      ? rarityStarURL("birthday")
      : rarityStarURL(count >= 3 ? "afterTraining" : "normal")
  );
</script>

<span
  class={["inline-flex flex-nowrap", align === "end" && "justify-end"]}
  role="img"
  aria-label={label}
>
  {#each Array.from({ length: count }, (_, index) => index) as index (index)}
    <img {src} alt="" {height} style:height="{height}px" style:width="auto" />
  {/each}
</span>

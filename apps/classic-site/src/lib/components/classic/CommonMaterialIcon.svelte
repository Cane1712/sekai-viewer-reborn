<script lang="ts">
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { getRewardItemIcon } from "#content/lib/domain/reward-item.js";

  type Props = {
    /** The resource type, e.g. `coin`, `jewel`, `material`, `gacha_ticket`. */
    materialName: string;
    materialId?: number | null;
    /** Needed for items named by asset bundle (gacha tickets, stamps). */
    assetbundleName?: string | null;
    rarity?: string | null;
    quantity?: number | string | null;
    region: SupportedRegion;
    /** The item's name: the icon's alt text and tooltip. */
    label: string;
    mini?: boolean;
    justify?: "center" | "flex-start" | "flex-end";
    /** Shown after a `paid_jewel` quantity. */
    paidLabel?: string;
  };

  let {
    materialName,
    materialId = null,
    assetbundleName = null,
    rarity = null,
    quantity = null,
    region,
    label,
    mini = false,
    justify = "center",
    paidLabel = "(paid)"
  }: Props = $props();

  const icon = $derived.by(() => {
    try {
      return getRewardItemIcon(
        {
          resourceType: materialName,
          resourceId: materialId,
          resourceAssetbundleName: assetbundleName,
          resourceRarity: rarity
        },
        region
      );
    } catch {
      return null;
    }
  });
  let failures = $state(0);
  $effect(() => {
    void icon?.src;
    failures = 0;
  });
  const src = $derived(
    !icon ? null : failures === 0 ? icon.src : failures === 1 ? icon.fallbackSrc : null
  );
  const size = $derived(mini ? 32 : 64);
  const showQuantity = $derived(
    typeof quantity === "string" || (typeof quantity === "number" && !Number.isNaN(quantity))
  );
</script>

<span
  class={["inline-flex items-center gap-2", mini ? "flex-row" : "flex-col"]}
  style:justify-content={justify}
  style:align-items={mini ? "center" : justify}
  title={label}
>
  {#if src}
    <img
      {src}
      alt={label}
      width={size}
      height={size}
      class="object-contain"
      style:width={`${size}px`}
      style:height={`${size}px`}
      loading="lazy"
      decoding="async"
      onerror={() => (failures += 1)}
    />
  {:else}
    <span class="cv-body2">{label}</span>
  {/if}
  {#if showQuantity}
    <span class="cv-body2 flex flex-col" style:align-items={justify}>
      <span>{quantity}</span>
      {#if materialName === "paid_jewel"}<span>{paidLabel}</span>{/if}
    </span>
  {/if}
</span>

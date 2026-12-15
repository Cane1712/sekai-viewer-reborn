<!-- The JP icon stands in where a region's server lacks a material's icon. -->
<script lang="ts">
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import CommonMaterialIcon from "./CommonMaterialIcon.svelte";

  type Props = {
    materialId: number;
    quantity?: number | null;
    region: SupportedRegion;
    label: string;
    mini?: boolean;
    justify?: "center" | "flex-start" | "flex-end";
  };

  let {
    materialId,
    quantity = null,
    region,
    label,
    mini = false,
    justify = "flex-end"
  }: Props = $props();
</script>

<CommonMaterialIcon
  materialName="material"
  {materialId}
  {quantity}
  {region}
  {label}
  {mini}
  {justify}
/>

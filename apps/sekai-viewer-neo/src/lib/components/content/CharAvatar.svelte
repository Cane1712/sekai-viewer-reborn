<script lang="ts">
  // A character's round avatar on their color (DESIGN.md › Shape: round only for avatars). A new
  // character gets a new image element, so the old picture never lingers while the new one
  // loads: their color shows until it is in.
  import { characterColor } from "@platform/sekai-domain";
  import { asset } from "$app/paths";
  import type { AssetPath } from "$app/types";

  let {
    id,
    size = 40,
    alt = "",
    selected = false,
    class: className = ""
  }: { id: number; size?: number; alt?: string; selected?: boolean; class?: string } = $props();

  const src = $derived(asset(`chr/${id}.png` as AssetPath));
</script>

<span
  class={[
    "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
    selected ? "ring-2 ring-fg ring-offset-2 ring-offset-bg" : "",
    className
  ]}
  style:width="{size}px"
  style:height="{size}px"
  style:background={characterColor(id)}
>
  {#key src}
    <img {src} {alt} width={size} height={size} loading="lazy" decoding="async" class="size-full" />
  {/key}
</span>

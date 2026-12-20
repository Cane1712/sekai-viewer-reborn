<script lang="ts">
  // A card attribute's game icon. Its name is the image's alt text and tooltip, so it can stand
  // in for the name where space is tight; with room, the name is written next to it
  // (DESIGN.md › Game content).
  import { attrIcon, attrName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";

  let {
    attr,
    size = 16,
    decorative = false,
    class: className = ""
  }: {
    attr: string | null | undefined;
    size?: number;
    /** When the attribute's name is written next to it. */
    decorative?: boolean;
    class?: string;
  } = $props();
  const text = useText();
  const src = $derived(attrIcon(attr));
  const name = $derived(attrName(text(), attr));
</script>

{#if src}
  <img
    {src}
    alt={decorative ? "" : name}
    title={decorative ? undefined : name}
    width={size}
    height={size}
    decoding="async"
    class={["inline-block shrink-0", className]}
  />
{/if}

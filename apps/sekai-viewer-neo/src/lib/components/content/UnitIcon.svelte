<script lang="ts">
  // A unit's game icon on a white disc (DESIGN.md › Shape: round for avatars and unit icons).
  // Its name is the image's alt text and tooltip, so it can stand in for the name.
  import { unitIcon, unitName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";

  let {
    unit,
    size = 20,
    decorative = false,
    class: className = ""
  }: {
    unit: string;
    size?: number;
    /** When the unit's name is written next to it. */
    decorative?: boolean;
    class?: string;
  } = $props();
  const text = useText();
  const src = $derived(unitIcon(unit));
  const name = $derived(unitName(text(), unit));
</script>

{#if src}
  <span
    class={[
      "inline-flex shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-line2",
      className
    ]}
    style:width="{size}px"
    style:height="{size}px"
    title={decorative ? undefined : name}
  >
    <img
      {src}
      alt={decorative ? "" : name}
      width={size}
      height={size}
      decoding="async"
      class="size-full object-contain"
    />
  </span>
{/if}

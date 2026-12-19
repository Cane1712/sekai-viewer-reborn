<!-- `HonorDegree`, drawn as one composed picture from `/img` while composed pictures are on and
     the picture can name the honor; the layers are drawn otherwise and when the picture fails to
     load. -->
<script lang="ts">
  import { HonorDegree, honorDegreeScales, type HonorDegreeProps } from "@platform/ui-shell";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { getClassicComposedHonorURL } from "#classic/composed-image.js";
  import { ComposedPictureLoad, requestedSrc } from "#classic/composed-picture.svelte.js";

  let { region, ...props }: HonorDegreeProps & { region: SupportedRegion } = $props();

  const slot = $derived(props.slot ?? "main");
  const composedSrc = $derived(getClassicComposedHonorURL(props.honor, region, slot));
  const composed = new ComposedPictureLoad(() => composedSrc);
  const label = $derived(props.label?.trim() || "Title");
  // The picture's canvas (380×80 in the main slot, 180×80 in a sub slot), sized as the layered
  // SVG is.
  const width = $derived(slot === "main" ? 380 : 180);
  const scale = $derived(honorDegreeScales[props.size ?? "L"]);
</script>

{#if composed.src}
  {#key composed.attempt}
    <img
      src={composed.src}
      alt={props.decorative ? "" : label}
      title={props.decorative ? undefined : props.title?.trim() || label}
      class={props.class}
      {width}
      height="80"
      style={`width:${Math.round(width * scale)}px;height:${Math.round(80 * scale)}px;flex-shrink:0;vertical-align:middle`}
      loading="lazy"
      decoding="async"
      style:visibility={composed.waiting ? "hidden" : undefined}
      onerror={(event) => composed.fail(requestedSrc(event))}
    />
  {/key}
{:else}
  <HonorDegree {...props} />
{/if}

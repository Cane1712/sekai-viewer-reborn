<script lang="ts">
  type Props = {
    /** The media's height as a share of its width, e.g. "75%" or "56.25%". */
    ratio?: string;
    /** Stamp cards push the media 0.5em down. */
    mediaOffset?: boolean;
    /** Widths of the text lines, e.g. ["90%"]. */
    lines?: readonly string[];
    centered?: boolean;
    /** The media sits inside a padded CardContent (title tiles), not flush with the card. */
    padded?: boolean;
  };

  let {
    ratio = "75%",
    mediaOffset = false,
    lines = ["90%"],
    centered = false,
    padded = false
  }: Props = $props();
</script>

<div class="cv-card">
  {#snippet media()}
    <div
      class="cv-skeleton cv-skeleton--rectangular"
      style:padding-top={ratio}
      style:margin-top={mediaOffset ? "0.5em" : undefined}
    ></div>
  {/snippet}
  {#if padded}
    <div class="cv-card-content">{@render media()}</div>
  {:else}
    {@render media()}
  {/if}
  <div class="cv-card-content" style:padding-top={padded ? "0" : undefined}>
    {#each lines as width, index (index)}
      <span class="cv-skeleton cv-skeleton--text cv-subtitle1" class:mx-auto={centered} style:width
      ></span>
    {/each}
  </div>
</div>

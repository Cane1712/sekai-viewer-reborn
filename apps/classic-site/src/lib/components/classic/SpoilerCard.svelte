<!-- With the "mosaicked spoiler content" setting an unreleased card is blurred until hovered; on
     touch screens the first tap reveals it and the second follows the link. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { getContentDisplaySettings } from "#content/lib/settings/content-display.js";
  import SpoilerTag from "./SpoilerTag.svelte";
  import { isUnreleased, type TimeValue } from "./time.js";

  type Props = {
    releaseAt: TimeValue | null | undefined;
    href?: string;
    spoilerLabel: string;
    class?: string;
    children: Snippet;
  };

  let { releaseAt, href, spoilerLabel, class: className = "", children }: Props = $props();

  const settings = (() => {
    try {
      return getContentDisplaySettings();
    } catch {
      return undefined;
    }
  })();
  const mosaic = $derived(settings?.mosaickedSpoilerContent ?? true);
  const spoiler = $derived(isUnreleased(releaseAt ?? null));
  let revealed = $state(false);

  const onclick = (event: MouseEvent): void => {
    // A touch on a blurred card reveals it first.
    if (spoiler && mosaic && !revealed && matchMedia("(hover: none)").matches) {
      event.preventDefault();
      revealed = true;
    }
  };
</script>

{#snippet card()}
  <div class={["cv-card relative cursor-pointer", className]}>
    {@render children()}
    {#if spoiler}
      <div
        class={[
          "cv-spoiler-cover",
          mosaic && "cv-spoiler-cover--mosaic",
          revealed && "cv-spoiler-cover--revealed"
        ]}
      >
        <div><SpoilerTag label={spoilerLabel} /></div>
      </div>
    {/if}
  </div>
{/snippet}

{#if href}
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
  <a {href} class="cv-link-plain block" {onclick}>{@render card()}</a>
{:else}
  {@render card()}
{/if}

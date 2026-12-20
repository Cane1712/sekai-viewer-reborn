<script lang="ts">
  // Me › Your servers: the servers the visitor plays. Owned cards, clears, wanted cards and
  // crystals are kept per server; with more than one chosen, Me shows a chip for each. Opens by
  // itself the first time Me is visited; a tap saves at once.
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import { playedRegionsFor, regions } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { togglePlayed } from "#lib/prefs/region.js";

  const text = useText();
  const played = $derived(playedRegionsFor(prefs.current));
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  <div class="flex flex-wrap gap-2" role="group" aria-label={text().t("layer.servers")}>
    {#each regions as region (region)}
      <Chip pressed={played.includes(region)} onclick={() => togglePlayed(region)} class="font-mono"
        >{region.toUpperCase()}</Chip
      >
    {/each}
  </div>
  <p class="text-sm text-muted">{text().t("me.servers.note")}</p>
  <button
    type="button"
    class="chamfer press min-h-11 self-start bg-brand px-5 text-sm font-black text-brand-fg"
    use:hit
    onclick={closeTopLayer}>{text().t("me.oshi.done")}</button
  >
</div>

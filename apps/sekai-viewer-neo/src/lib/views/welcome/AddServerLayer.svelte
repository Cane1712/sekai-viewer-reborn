<script lang="ts">
  // Asks once whether to add a server to Your servers, after the visitor marked a card or song
  // on it (DESIGN.md › Local data): what they just did, and what adding it changes. Not now is
  // remembered: that server is never asked again.
  import type { Region } from "@platform/sekai-domain";
  import type { AccountAddKind } from "#lib/local/local-data.js";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import { playedRegionsFor, regions } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  let { region, kind }: { region: Region; kind: AccountAddKind } = $props();
  const text = useText();
  const server = $derived(region.toUpperCase());

  const add = (): void => {
    const played = playedRegionsFor(prefs.current);
    prefs.set(
      "playedRegions",
      regions.filter((each) => each === region || played.includes(each))
    );
    closeTopLayer();
  };
  const decline = (): void => {
    if (!prefs.current.declinedRegions.includes(region)) {
      prefs.set("declinedRegions", [...prefs.current.declinedRegions, region]);
    }
    closeTopLayer();
  };
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  <div class="flex flex-col gap-2">
    <p class="text-base font-bold">{text().f("servers.add.question", { server })}</p>
    <p class="text-sm text-soft">{text().f(`servers.add.why.${kind}`, { server })}</p>
    <p class="text-sm text-soft">{text().f("servers.add.effect", { server })}</p>
  </div>
  <div class="flex flex-wrap gap-2">
    <button
      type="button"
      class="chamfer press min-h-11 bg-brand px-5 text-sm font-black text-brand-fg"
      use:hit
      onclick={add}>{text().f("servers.add.confirm", { server })}</button
    >
    <button
      type="button"
      class="chamfer press min-h-11 bg-surf px-5 text-sm font-bold text-fg ring-1 ring-line2 ring-inset hover:text-hi"
      use:hit
      onclick={decline}>{text().t("servers.add.decline")}</button
    >
  </div>
</div>

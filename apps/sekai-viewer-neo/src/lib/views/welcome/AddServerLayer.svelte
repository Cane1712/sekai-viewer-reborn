<script lang="ts">
  import SheetBody from "#lib/components/content/SheetBody.svelte";
  // Asks once whether to add a server to My servers, after the visitor marked a card or song
  // on it (DESIGN.md › Local data): what they just did, and what adding it changes. Not now is
  // remembered: that server is never asked again.
  import Button from "#lib/components/content/Button.svelte";
  import type { Region } from "@platform/sekai-domain";
  import type { AccountAddKind } from "#lib/local/local-data.js";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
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

<SheetBody>
  <div class="flex flex-col gap-2">
    <p class="text-base font-bold">{text().f("servers.add.question", { server })}</p>
    <p class="text-sm text-soft">{text().f(`servers.add.why.${kind}`, { server })}</p>
    <p class="text-sm text-soft">{text().f("servers.add.effect", { server })}</p>
  </div>
  <div class="flex flex-wrap gap-2">
    <Button variant="primary" size="lg" onclick={add}
      >{text().f("servers.add.confirm", { server })}</Button
    >
    <Button variant="secondary" size="lg" onclick={decline}
      >{text().t("servers.add.decline")}</Button
    >
  </div>
</SheetBody>

<script lang="ts">
  // An event's key art: its screen picture and logo, laid out by `KeyArt`.
  import type { Region } from "@platform/sekai-domain";
  import { assets } from "#lib/data/assets.js";
  import KeyArt from "./KeyArt.svelte";

  let {
    assetBundleName,
    region,
    name,
    logo: showLogo = true,
    fade = "surf",
    class: className = ""
  }: {
    assetBundleName: string | null;
    region: Region;
    /** The event's name, the logo's alt text. */
    name: string;
    logo?: boolean;
    /** The colour the picture fades into on the left: the page surface, or the hero block. */
    fade?: "surf" | "hero";
    class?: string;
  } = $props();

  const background = $derived(assets.eventBackground(assetBundleName, region));
  const art = $derived(background ? [background] : []);
  const logo = $derived(assets.eventLogo(assetBundleName, region));
</script>

<KeyArt {art} {logo} {name} {showLogo} {fade} class={className} />

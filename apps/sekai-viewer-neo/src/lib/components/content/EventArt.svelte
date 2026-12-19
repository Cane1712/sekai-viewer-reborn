<script lang="ts">
  // An event's key art laid out as the game's own banner: the screen picture (which carries the
  // characters) fills the right three quarters from the top, so faces stay whole; the left side
  // is the surface colour fading into it, with the logo on it. Without the picture, the logo sits
  // in the middle of whatever is behind (the playfield hero).
  import type { Region } from "@platform/sekai-domain";
  import { assets } from "#lib/data/assets.js";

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
  const logo = $derived(assets.eventLogo(assetBundleName, region));

  let artFailed = $state(false);
  let logoFailed = $state(false);
  $effect(() => {
    void assetBundleName;
    void region;
    artFailed = false;
    logoFailed = false;
  });
  const art = $derived(Boolean(background) && !artFailed);
</script>

<!-- Nothing to show (both pictures failed): the block collapses. -->
<div
  class={["relative overflow-hidden", className]}
  hidden={!art && (!showLogo || !logo || logoFailed)}
>
  {#if background && !artFailed}
    <img
      src={background}
      alt=""
      class="absolute inset-y-0 right-0 h-full w-3/4 object-cover object-top"
      onerror={() => (artFailed = true)}
    />
    <span
      class={[
        "absolute inset-y-0 left-0 w-[55%] bg-linear-to-r from-45% to-transparent",
        fade === "hero" ? "from-hero" : "from-surf"
      ]}
      aria-hidden="true"
    ></span>
  {/if}
  {#if showLogo && logo && !logoFailed}
    <img
      src={logo}
      alt={name}
      class={[
        "absolute inset-y-0 m-auto max-h-[80%] object-contain",
        art ? "left-[3%] w-[46%]" : "inset-x-[15%]"
      ]}
      onerror={() => (logoFailed = true)}
    />
  {/if}
</div>

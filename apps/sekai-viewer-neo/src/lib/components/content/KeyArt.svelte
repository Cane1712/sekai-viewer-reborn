<script lang="ts">
  // Key art laid out as the game's own banner (DESIGN.md › Shape): the screen picture (which
  // carries the characters) fills the right three quarters, so faces stay whole; the left side
  // is the surface colour fading into it, with the logo on it. Without the picture, the logo sits
  // in the middle of whatever is behind (the playfield hero). Used by events and gachas.

  let {
    art,
    logo,
    name,
    showLogo = true,
    position = "top",
    fade = "surf",
    class: className = ""
  }: {
    /** The screen picture's URLs, tried in turn when one fails to load. */
    art: string[];
    logo: string | null;
    /** The item's name, the logo's alt text. */
    name: string;
    showLogo?: boolean;
    /** Where the picture is anchored when it is cropped: events keep the top, gachas the middle. */
    position?: "top" | "center";
    /** The colour the picture fades into on the left: the page surface, or the hero block. */
    fade?: "surf" | "hero";
    class?: string;
  } = $props();

  let artTry = $state(0);
  let logoFailed = $state(false);
  $effect(() => {
    void art;
    void logo;
    artTry = 0;
    logoFailed = false;
  });
  const picture = $derived(art[artTry] ?? null);
  const logoShown = $derived(showLogo && Boolean(logo) && !logoFailed);
</script>

<!-- Nothing to show (both pictures failed): the block collapses. -->
<div class={["relative overflow-hidden", className]} hidden={!picture && !logoShown}>
  {#if picture}
    <img
      src={picture}
      alt=""
      class={[
        "absolute inset-y-0 right-0 h-full w-3/4 object-cover",
        position === "top" ? "object-top" : "object-center"
      ]}
      onerror={() => (artTry += 1)}
    />
    <span
      class={[
        "absolute inset-y-0 left-0 w-[55%] bg-linear-to-r from-45% to-transparent",
        fade === "hero" ? "from-hero" : "from-surf"
      ]}
      aria-hidden="true"
    ></span>
  {/if}
  {#if logoShown}
    <img
      src={logo}
      alt={name}
      class={[
        "absolute inset-y-0 m-auto max-h-[80%] object-contain",
        picture ? "left-[3%] w-[46%]" : "inset-x-[15%]"
      ]}
      onerror={() => (logoFailed = true)}
    />
  {/if}
</div>

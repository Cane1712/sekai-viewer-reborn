<script lang="ts">
  // A content view rendered as a full page, at its own URL.
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { navigate } from "#lib/navigate.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { setViewContext } from "./view-context.js";
  import JpFirstFold from "./JpFirstFold.svelte";

  let {
    children,
    wide = false
  }: { children: Snippet; /** Full width (the model viewer, the story reader). */ wide?: boolean } =
    $props();

  setViewContext({
    mode: "page",
    // A shallow change (a tab, a difficulty) leaves `page.url` as it was, so the page's own URL
    // is kept in the history entry's state as `base`, which `pageUrl()` reads.
    url: pageUrl,
    setUrl: (href) => {
      const base = new URL(href, page.url.href).href;
      navigate(href, { replace: true, shallow: true, state: { ...page.state, base } });
    }
  });
</script>

<div class={["mx-auto w-full", !wide && "max-w-3xl"]}>
  <JpFirstFold pathname={page.url.pathname}>{@render children()}</JpFirstFold>
</div>

<script lang="ts">
  // A link to a card, an event or other content: a plain click opens it as a layer over the
  // current page; a modified click, a middle click or no script opens its page.
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";
  import { preloadData } from "$app/navigation";
  import { openHref } from "#lib/layers/controller.js";
  import { viewHref } from "#lib/prefs/view-url.js";

  let {
    href,
    children,
    class: className = "",
    ...rest
  }: { href: string; children: Snippet; class?: HTMLAnchorAttributes["class"] } & Omit<
    HTMLAnchorAttributes,
    "href" | "class"
  > = $props();

  const onclick = (event: MouseEvent): void => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (openHref(href)) event.preventDefault();
  };

  // Loads the layer's data while the pointer rests on the link, so it opens at once.
  const warm = (): void => {
    void preloadData(viewHref(href)).catch(() => {});
  };
</script>

<a
  {href}
  class={className}
  {onclick}
  onpointerenter={warm}
  onfocus={warm}
  data-sveltekit-preload-data="false"
  {...rest}>{@render children()}</a
>

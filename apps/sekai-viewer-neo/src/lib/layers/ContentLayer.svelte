<script lang="ts">
  // A content layer: the data of its URL's page, loaded like a navigation would, shown with the
  // same view as the full page.
  import { untrack } from "svelte";
  import { preloadData } from "$app/navigation";
  import { page } from "$app/state";
  import { useText } from "#lib/i18n/context.js";
  import { setViewContext } from "#lib/views/view-context.js";
  import { viewComponents } from "#lib/views/registry.js";
  import JpFirstFold from "#lib/views/JpFirstFold.svelte";
  import { viewHref } from "#lib/prefs/view-url.js";
  import { replaceTopHref } from "./controller.js";
  import type { LayerEntry } from "./layers.js";

  let { entry, onloading }: { entry: LayerEntry; onloading?: (loading: boolean) => void } =
    $props();
  const text = useText();

  setViewContext({
    mode: "layer",
    url: () => new URL(entry.href ?? "/", page.url.href),
    setUrl: (href) => replaceTopHref(href)
  });

  // The path without the query: a tab change keeps the loaded data.
  const path = $derived(new URL(entry.href ?? "/", page.url.href).pathname);
  let loaded = $state<{ path: string; data: Record<string, unknown> } | null>(null);
  let failed = $state(false);

  $effect(() => {
    const target = path;
    // Only a new path loads again: the query (a tab) is the view's, and the stack's entries are
    // rebuilt on every history step.
    const href = untrack(() => entry.href ?? "/");
    let active = true;
    failed = false;
    void preloadData(viewHref(href))
      .then((result) => {
        if (!active) return;
        if (result.type === "loaded" && result.status === 200) {
          loaded = { path: target, data: result.data };
        } else failed = true;
      })
      .catch(() => {
        if (active) failed = true;
      });
    return () => {
      active = false;
    };
  });

  const View = $derived(viewComponents[entry.id]);
  const waiting = $derived(!failed && (loaded === null || loaded.path !== path));
  $effect(() => {
    onloading?.(waiting);
  });
</script>

{#if failed}
  <p class="p-6 text-sm text-muted">{text().t("layer.failed")}</p>
{:else if loaded === null || loaded.path !== path || View === undefined}
  <div class="flex flex-col gap-3 p-4" aria-busy="true">
    <div class="lanes h-36 animate-pulse border border-line bg-bg"></div>
    <div class="h-4 w-2/3 animate-pulse bg-line"></div>
    <div class="h-4 w-1/2 animate-pulse bg-line"></div>
  </div>
{:else}
  <JpFirstFold pathname={path}><View data={loaded.data} /></JpFirstFold>
{/if}

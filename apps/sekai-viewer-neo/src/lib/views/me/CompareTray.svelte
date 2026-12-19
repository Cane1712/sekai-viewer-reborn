<script lang="ts">
  // The compare tray (DESIGN.md › Me › Compare): while the compare list holds cards, a small tray
  // stays on every page, above the dock on phones and at the bottom right from lg, over layers
  // too, so a card put into Compare shows where it went. Tapping a thumbnail takes it out.
  import closeIcon from "@iconify-icons/mdi/close";
  import { MediaQuery } from "svelte/reactivity";
  import { scale } from "svelte/transition";
  import Icon from "#lib/components/Icon.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { currentLayers, pageUrl } from "#lib/layers/controller.js";
  import { MAX_COMPARE } from "#lib/local/local-data.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { CompareCard } from "#lib/server/loaders/me.js";
  import { loadCompare } from "./me-api.svelte.js";

  const text = useText();
  const desktop = new MediaQuery("min-width: 64rem", true);

  const ids = $derived(local.data.compare);
  const region = $derived(prefs.current.region);
  const layered = $derived(currentLayers().length > 0);
  // Me shows the comparison itself: its Compare tab on phones, its own column on desktops.
  const onMe = $derived.by(() => {
    const url = pageUrl();
    return url.pathname === "/me" && (desktop.current || url.searchParams.get("tab") === "compare");
  });
  const shown = $derived(local.loaded && ids.length > 0 && (layered || !onMe));

  // Cards already in keep their thumbnail while a new one loads.
  // Each card is asked for once; one that failed is asked for again when the list changes. The
  // record of requests is not state: changing it must not run the effect again.
  let cards = $state<Record<string, CompareCard>>({});
  const requested: Record<string, boolean> = {};
  $effect(() => {
    if (!shown) return;
    const current = region;
    const key = (id: number): string => `${current}:${id}`;
    const missing = ids.filter((id) => !requested[key(id)]);
    if (missing.length === 0) return;
    for (const id of missing) requested[key(id)] = true;
    loadCompare(current, missing).then(
      (loaded) => {
        const next = { ...cards };
        for (const card of loaded) next[key(card.id)] = card;
        cards = next;
      },
      () => {
        for (const id of missing) requested[key(id)] = false;
      }
    );
  });

  // The page and the layers leave room for the tray (`--compare-space`, app.css).
  $effect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-compare", shown);
    return () => root.removeAttribute("data-compare");
  });

  const pop = (node: Element) =>
    scale(node, {
      start: 0.6,
      duration: prefs.reducedMotion ? 0 : 220 * prefs.scale
    });
</script>

{#if shown}
  <div
    role="region"
    aria-label={text().t("me.compare.tray")}
    class={[
      "fixed inset-x-3 z-60 flex items-center gap-2 bg-surf py-2 pr-1.5 pl-2 ring-1 ring-line2 chamfer lg:right-6 lg:bottom-6 lg:left-auto",
      layered
        ? "bottom-[calc(max(env(safe-area-inset-bottom),12px)+0.5rem)]"
        : "bottom-[calc(var(--dock-space)+0.5rem)]"
    ]}
  >
    <span class="absolute inset-x-0 top-0 h-0.75 bg-hi" aria-hidden="true"></span>
    <ul class="flex shrink-0 gap-1.5">
      {#each { length: MAX_COMPARE }, slot (slot)}
        {@const id = ids[slot]}
        {@const card = id === undefined ? undefined : cards[`${region}:${id}`]}
        <li class="size-11">
          {#if id === undefined}
            <div class="size-full border border-dashed border-line2" aria-hidden="true"></div>
          {:else}
            {#key id}
              <button
                type="button"
                class="press relative block size-full"
                aria-label={text().f("me.compare.removeCard", { name: card?.prefix ?? "" })}
                use:hit
                in:pop
                onclick={() => local.toggleCompare(id)}
              >
                {#if card}
                  <CardThumb {card} {region} />
                {:else}
                  <span class="block size-full animate-pulse bg-line"></span>
                {/if}
              </button>
            {/key}
          {/if}
        </li>
      {/each}
    </ul>
    <a
      href="/me?tab=compare"
      class="chamfer press ml-auto inline-flex min-h-11 items-center gap-1 bg-brand px-4 text-sm font-bold whitespace-nowrap text-brand-fg"
      use:hit
    >
      {text().t("me.compare.open")}
      <span class="font-mono text-xs opacity-80">{ids.length}/{MAX_COMPARE}</span>
    </a>
    <button
      type="button"
      class="press flex size-11 shrink-0 items-center justify-center text-muted hover:text-hi"
      aria-label={text().t("me.compare.clear")}
      use:hit
      onclick={() => local.clearCompare()}
    >
      <Icon icon={closeIcon} size={20} />
    </button>
  </div>
{/if}

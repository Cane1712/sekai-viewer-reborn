<script lang="ts">
  import { fade } from "svelte/transition";
  import { MediaQuery } from "svelte/reactivity";
  import { useText } from "#lib/i18n/context.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import SettingsLayer from "#lib/components/SettingsLayer.svelte";
  import ShortcutsLayer from "#lib/components/ShortcutsLayer.svelte";
  import ImportLayer from "#lib/views/me/ImportLayer.svelte";
  import OshiPickerLayer from "#lib/views/me/OshiPickerLayer.svelte";
  import AddServerLayer from "#lib/views/welcome/AddServerLayer.svelte";
  import OwnCardLayer from "#lib/views/card/OwnCardLayer.svelte";
  import WelcomeLayer from "#lib/views/welcome/WelcomeLayer.svelte";
  import GalleryViewer from "#lib/views/gallery/GalleryViewer.svelte";
  import MySupportLayer from "#lib/views/account/MySupportLayer.svelte";
  import ShareLayer from "#lib/share/ShareLayer.svelte";
  import NewsLayer from "#lib/news/NewsLayer.svelte";
  import ContentLayer from "./ContentLayer.svelte";
  import LayerFrame from "./LayerFrame.svelte";
  import { closeLayersTo, closeTopLayer } from "./controller.js";
  import { layerRegistry, layerTitleKey, type LayerEntry } from "./layers.js";

  let { stack, pageLabel }: { stack: readonly LayerEntry[]; pageLabel: string } = $props();

  const text = useText();
  const desktopQuery = new MediaQuery("min-width: 64rem", true);
  const desktop = $derived(desktopQuery.current);
  const reduced = $derived(prefs.reducedMotion || !prefs.fx.layers);

  // Which content layers are still loading their data, by entry key.
  const loadingByKey = $state<Record<string, boolean>>({});

  const titleOf = (entry: LayerEntry): string =>
    entry.news?.title ?? text().t(layerTitleKey(entry.id, entry.href?.split(/[?#]/)[0]));
  const crumbsFor = (index: number) => [
    { label: pageLabel, depth: 0 },
    ...stack.slice(0, index).map((entry, depth) => ({ label: titleOf(entry), depth: depth + 1 }))
  ];

  // A scrim dims everything under the top layer when it is a sheet, the gallery viewer or on a
  // phone; a desktop full layer sits in the content area and leaves the header and the
  // navigation in view. The scrim sits between the top layer and the ones below (layers take
  // odd z-indexes).
  const scrim = $derived(
    stack.length > 0 &&
      (!desktop || stack.some((entry) => layerRegistry[entry.id].presentation !== "full"))
  );

  const onkeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || stack.length === 0 || event.isComposing) return;
    event.preventDefault();
    closeTopLayer();
  };

  // A tap that closes a layer must not land on what lies under it. Touch browsers send the
  // tap's click after the touch ends; when a layer closes before that (a swipe, the scrim on
  // some browsers), the click reaches the page under it (the header's settings button sits
  // right under a sheet's scrim and a full layer's close button). So the first click within
  // 400 ms of a layer closing is dropped, unless it lands in a layer still open.
  const GHOST_CLICK_MS = 400;
  let closedAt = -Infinity;
  let depth = 0;
  $effect(() => {
    if (stack.length < depth) closedAt = performance.now();
    depth = stack.length;
  });
  const onclickCapture = (event: MouseEvent): void => {
    if (performance.now() - closedAt > GHOST_CLICK_MS) return;
    closedAt = -Infinity;
    if ((event.target as Element | null)?.closest("[data-layer-depth]")) return;
    event.preventDefault();
    event.stopPropagation();
  };
  $effect(() => {
    window.addEventListener("click", onclickCapture, { capture: true });
    return () => window.removeEventListener("click", onclickCapture, { capture: true });
  });

  // The page under the layers keeps its scroll position and does not scroll.
  $effect(() => {
    if (stack.length === 0) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  });
</script>

<svelte:window {onkeydown} />

{#if scrim}
  <div
    class="fixed inset-0 bg-scrim"
    style:z-index={40 + 2 * (stack.length - 1)}
    aria-hidden="true"
    onclick={closeTopLayer}
    transition:fade={{ duration: reduced ? 0 : 200 * prefs.scale }}
  ></div>
{/if}

{#each stack as entry, index (entry.key)}
  {@const meta = layerRegistry[entry.id]}
  {#if entry.gallery}
    <GalleryViewer
      gallery={entry.gallery}
      depth={index}
      top={index === stack.length - 1}
      {reduced}
      scale={prefs.scale}
      onclose={() => closeLayersTo(index)}
    />
  {:else}
    <LayerFrame
      presentation={meta.presentation}
      title={titleOf(entry)}
      crumbs={crumbsFor(index)}
      depth={index}
      top={index === stack.length - 1}
      {desktop}
      {reduced}
      scale={prefs.scale}
      onclose={() => closeLayersTo(index)}
      oncrumb={closeLayersTo}
      loading={entry.href !== undefined && (loadingByKey[entry.key] ?? true)}
    >
      {#if entry.href !== undefined}
        <ContentLayer {entry} onloading={(loading) => (loadingByKey[entry.key] = loading)} />
      {:else if entry.id === "settings"}
        <SettingsLayer />
      {:else if entry.id === "shortcuts"}
        <ShortcutsLayer />
      {:else if entry.id === "import"}
        <ImportLayer />
      {:else if entry.id === "oshi"}
        <OshiPickerLayer />
      {:else if entry.id === "supporter"}
        <MySupportLayer />
      {:else if entry.id === "welcome"}
        <WelcomeLayer />
      {:else if entry.id === "addServer" && entry.region}
        <AddServerLayer region={entry.region} kind={entry.addKind ?? "owned"} />
      {:else if entry.id === "ownCard" && entry.region && entry.cardId}
        <OwnCardLayer region={entry.region} cardId={entry.cardId} />
      {:else if entry.share}
        <ShareLayer share={entry.share} />
      {:else if entry.news}
        <NewsLayer news={entry.news} />
      {/if}
    </LayerFrame>
  {/if}
{/each}

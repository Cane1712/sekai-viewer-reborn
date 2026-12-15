<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import Icon from "@iconify/svelte";
  import { Tooltip } from "@platform/ui-classic";
  import type { SelectorCharacterOption, SelectorTile } from "#classic/story/classic-story.js";
  import ContentTrans from "./ContentTrans.svelte";

  interface Props {
    tiles: SelectorTile[];
    layout: "default" | "talk";
    outline?: string;
    characterOptions?: SelectorCharacterOption[];
    tileCharacters?: Record<string, number[]>;
    stretch?: boolean;
    imageAspect?: string;
    labels: { character: string; selectAll: string; clear: string; empty: string };
  }

  let {
    tiles,
    layout,
    outline,
    characterOptions,
    tileCharacters,
    stretch = false,
    imageAspect,
    labels
  }: Props = $props();

  // A missing image shows a broken-image icon.
  const failed = new SvelteSet<string>();
  // A server-rendered image can fail before the error handler is attached.
  const failedBeforeHydration = (node: HTMLImageElement, key: string): void => {
    if (node.complete && node.naturalWidth === 0) failed.add(key);
  };

  // The characters switched off; a talk hides when every one of its characters is off.
  const notSelected = new SvelteSet<number>();
  const toggle = (id: number): void => {
    if (notSelected.has(id)) notSelected.delete(id);
    else notSelected.add(id);
  };
  const visibleTiles = $derived(
    tiles.filter((tile) => {
      const ids = tileCharacters?.[tile.key] ?? [];
      return ids.length === 0 || !ids.every((id) => notSelected.has(id));
    })
  );
  const gridClass = $derived(
    layout === "talk"
      ? "grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
      : "grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 md:grid-cols-4"
  );
</script>

{#snippet brokenImage(aspect: string | undefined)}
  <div
    class="cv-text-secondary flex w-full items-center justify-center"
    style:aspect-ratio={aspect}
    style:min-height={aspect ? undefined : "56px"}
  >
    <Icon icon="mdi:image-broken-variant" width="35" height="35" aria-hidden="true" />
  </div>
{/snippet}

{#if characterOptions}
  <div class="cv-paper-container" data-character-filter>
    <p class="cv-subtitle2">{labels.character}</p>
    <div class="flex flex-wrap gap-2 py-2">
      {#each characterOptions as option (option.id)}
        <Tooltip title={option.name} placement="top">
          <button
            type="button"
            class={[
              "cv-icon-button cv-icon-button--small",
              notSelected.has(option.id) ? "cv-icon-not-selected" : "cv-icon-selected"
            ]}
            aria-label={option.name}
            aria-pressed={!notSelected.has(option.id)}
            onclick={() => toggle(option.id)}
          >
            {#if option.avatarUrl}
              <img class="cv-avatar size-8" src={option.avatarUrl} alt="" loading="lazy" />
            {:else}
              <span class="cv-avatar size-8" aria-hidden="true">{option.name.slice(0, 1)}</span>
            {/if}
          </button>
        </Tooltip>
      {/each}
    </div>
    <div class="flex">
      <button type="button" class="cv-button" onclick={() => notSelected.clear()}>
        {labels.selectAll}
      </button>
      <button
        type="button"
        class="cv-button"
        onclick={() => {
          for (const option of characterOptions ?? []) notSelected.add(option.id);
        }}
      >
        {labels.clear}
      </button>
    </div>
  </div>
{/if}

{#if outline}
  <p class="cv-body2 cv-text-secondary mb-2">{outline}</p>
{/if}

{#if tiles.length === 0}
  <p class="cv-body1 cv-text-secondary">{labels.empty}</p>
{:else}
  <ul class={[gridClass, !stretch && "items-start"]} data-selector-tiles>
    {#each visibleTiles as tile (tile.key)}
      <li class={["cv-card story-select-card", stretch && "h-full"]}>
        <a
          class={[
            "story-select-link cv-link-plain flex flex-col",
            stretch && "h-full justify-between"
          ]}
          href={tile.href}
        >
          {#if tile.imageUrl !== undefined}
            <div class="cv-card-content">
              {#if tile.imageUrl && !failed.has(tile.key)}
                <img
                  class="block w-full object-cover"
                  style:aspect-ratio={imageAspect}
                  src={tile.imageUrl}
                  alt=""
                  loading="lazy"
                  onerror={() => failed.add(tile.key)}
                  use:failedBeforeHydration={tile.key}
                />
              {:else}
                {@render brokenImage(imageAspect)}
              {/if}
            </div>
          {:else if tile.iconUrl !== undefined}
            <div class="cv-card-content flex justify-center">
              {#if tile.iconUrl}
                <img class="block w-1/3" src={tile.iconUrl} alt="" loading="lazy" />
              {/if}
            </div>
          {/if}
          {#if tile.avatars}
            <div class="cv-card-content flex flex-wrap gap-2">
              {#each tile.avatars as avatar, index (index)}
                {#if avatar.url}
                  <img class="cv-avatar" src={avatar.url} alt="" loading="lazy" />
                {:else}
                  <span class="cv-avatar" aria-hidden="true">?</span>
                {/if}
              {/each}
              <span class="sr-only">{tile.key}</span>
            </div>
          {/if}
          {#if tile.title}
            <div class="cv-card-content">
              <ContentTrans
                original={tile.title}
                contentKey={tile.contentKey}
                class={["overflow-hidden", tile.iconUrl !== undefined && "text-center"]
                  .filter(Boolean)
                  .join(" ")}
              />
            </div>
          {/if}
        </a>
      </li>
    {/each}
  </ul>
{/if}

<style>
  /* A hairline border on hover, no overlay. */
  .story-select-card:hover {
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  /* Tiles off screen skip layout and paint until they come near the viewport. The link fills
     the card inside its clipped box, so nothing it paints is lost; `auto` keeps a tile's
     height once it has been shown. */
  .story-select-link {
    content-visibility: auto;
    contain-intrinsic-size: auto 220px;
  }
</style>

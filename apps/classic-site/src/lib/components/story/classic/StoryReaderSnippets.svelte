<script lang="ts" module>
  export interface ClassicStoryRow {
    kind: "background" | "bgm" | "se" | "talk" | "fullscreen-text" | "telop" | "movie";
    name?: string;
    body?: string;
    text?: string;
    imageUrl?: string;
    url?: string;
    urls?: string[];
    voiceUrls?: string[];
    fallbackUrl?: string;
    characterId?: number;
    /** Sound effect cues: a looping effect, or the cue that stops one. */
    loop?: boolean;
    stop?: boolean;
  }

  export interface StoryRowExtraLabels {
    seStop: string;
    seLoop: string;
    preview: {
      open: string;
      title: string;
      download: string;
      openInNewWindow: string;
      close: string;
    };
    bgm: {
      open: string;
      title: string;
      play: string;
      pause: string;
      seek: string;
      volume: string;
      download: string;
      unavailable: string;
      fetching: string;
      ready: string;
      failed: string;
      cancelled: string;
      cancel: string;
      close: string;
    };
  }
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { Component } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
  import { Tooltip } from "@platform/ui-classic";
  import AudioPlayButton from "./AudioPlayButton.svelte";

  interface Props {
    rows: ClassicStoryRow[];
    labels: {
      fullScreenText: string;
      telop: string;
      changeBackground: string;
      showBackground: string;
      movie: string;
      showMovie: string;
      bgm: string;
      se: string;
      noSound: string;
      play: string;
      stop: string;
      download: string;
    };
    /** Left out, rows render without the preview and BGM player dialogs. */
    extra?: StoryRowExtraLabels;
  }

  let { rows, labels, extra }: Props = $props();

  // The dialogs are not needed for the first paint: each loads on its first use.
  type PreviewDialog = Component<{
    open: boolean;
    src: string;
    alt: string;
    labels: StoryRowExtraLabels["preview"];
  }>;
  type BgmDialog = Component<{
    open: boolean;
    src: string;
    name: string;
    labels: StoryRowExtraLabels["bgm"];
  }>;
  let PreviewComponent = $state<PreviewDialog | null>(null);
  let BgmComponent = $state<BgmDialog | null>(null);
  let preview = $state<{ open: boolean; src: string; alt: string }>({
    open: false,
    src: "",
    alt: ""
  });
  let bgm = $state<{ open: boolean; src: string; name: string }>({
    open: false,
    src: "",
    name: ""
  });

  const openPreview = async (src: string, alt: string): Promise<void> => {
    PreviewComponent ??= (await import("./BackgroundPreviewDialog.svelte"))
      .default as PreviewDialog;
    preview = { open: true, src, alt };
  };
  const openBgm = async (src: string, name: string): Promise<void> => {
    BgmComponent ??= (await import("./BgmPlayerDialog.svelte")).default as BgmDialog;
    bgm = { open: true, src, name };
  };

  const opened = new SvelteSet<number>();
  const audioLabels = $derived({
    play: labels.play,
    stop: labels.stop,
    download: labels.download
  });
  // Rows without audio buttons give their column to the text.
  const wideText = (kind: ClassicStoryRow["kind"]): boolean =>
    kind === "telop" || kind === "background" || kind === "movie";
  // The silent track is labelled "No Sound" instead of offering playback.
  const isSilentBgm = (url: string | undefined): boolean => !!url?.endsWith("bgm00000.mp3");
</script>

{#snippet chip(label: string)}
  <span class="cv-chip"><span class="cv-chip__label">{label}</span></span>
{/snippet}

<div data-story-rows>
  {#each rows as row, index (index)}
    {@const voiceUrls =
      row.kind === "talk" || row.kind === "fullscreen-text"
        ? (row.voiceUrls ?? [])
        : row.kind === "bgm"
          ? isSilentBgm(row.url) || !row.url
            ? []
            : [row.url]
          : row.kind === "se" && !row.stop
            ? (row.urls ?? [])
            : []}
    <article
      class="cv-card my-3 grid grid-cols-12 items-center gap-y-2 py-3"
      data-row-kind={row.kind}
    >
      <div class="col-span-3 flex justify-center px-1 md:col-span-2 lg:col-span-1">
        {#if row.kind === "talk"}
          {@const avatarUrl = row.characterId ? localCharacterAvatarUrl(row.characterId) : null}
          <span class="cv-avatar">
            {#if avatarUrl}
              <img src={avatarUrl} alt="" loading="lazy" />
            {:else}
              <Icon icon="mdi:account" class="size-3/4" aria-hidden="true" />
            {/if}
          </span>
        {/if}
      </div>
      <div
        class={[
          "story-row-text flex min-w-0 flex-col items-start gap-2 px-1 md:col-span-9 lg:col-span-10",
          wideText(row.kind) ? "col-span-8" : "col-span-7"
        ]}
      >
        {#if row.kind === "talk"}
          {@render chip(row.name ?? "")}
          <p class="cv-body1">{row.body}</p>
        {:else if row.kind === "fullscreen-text"}
          {@render chip(labels.fullScreenText)}
          <p class="cv-body1">{row.text?.trimStart()}</p>
        {:else if row.kind === "telop"}
          {@render chip(labels.telop)}
          <p class="cv-body1">{row.text?.trimStart()}</p>
        {:else if row.kind === "background"}
          <span class="flex flex-wrap items-center gap-1">
            {@render chip(labels.changeBackground)}
            {#if extra && row.imageUrl}
              {@const src = row.imageUrl}
              <Tooltip title={extra.preview.open}>
                <button
                  type="button"
                  class="cv-icon-button cv-icon-button--small"
                  aria-label={extra.preview.open}
                  aria-haspopup="dialog"
                  data-background-preview-open
                  onclick={() => void openPreview(src, row.name ?? extra.preview.title)}
                >
                  <Icon icon="mdi:image-search-outline" class="size-5" aria-hidden="true" />
                </button>
              </Tooltip>
            {/if}
          </span>
          {#if opened.has(index) && row.imageUrl}
            <a href={row.imageUrl} target="_blank" rel="noopener noreferrer" class="block w-full">
              <img class="block w-full" src={row.imageUrl} alt={row.name ?? ""} />
            </a>
          {:else}
            <button
              type="button"
              class="cv-button cv-button--contained"
              onclick={() => opened.add(index)}
            >
              {labels.showBackground}
            </button>
          {/if}
        {:else if row.kind === "movie"}
          {@render chip(labels.movie)}
          {#if opened.has(index) && row.fallbackUrl}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video class="max-w-full" src={row.fallbackUrl} controls></video>
          {:else}
            <button
              type="button"
              class="cv-button cv-button--contained"
              onclick={() => opened.add(index)}
            >
              {labels.showMovie}
            </button>
          {/if}
        {:else if row.kind === "bgm"}
          <span class="flex flex-wrap items-center gap-1">
            {@render chip(labels.bgm)}
            {#if extra && row.url && !isSilentBgm(row.url)}
              {@const src = row.url}
              <Tooltip title={extra.bgm.open}>
                <button
                  type="button"
                  class="cv-icon-button cv-icon-button--small"
                  aria-label={extra.bgm.open}
                  aria-haspopup="dialog"
                  data-bgm-player-open
                  onclick={() => void openBgm(src, row.name ?? extra.bgm.title)}
                >
                  <Icon icon="mdi:playlist-music" class="size-5" aria-hidden="true" />
                </button>
              </Tooltip>
            {/if}
          </span>
          {#if isSilentBgm(row.url)}
            <p class="cv-body1">{labels.noSound}</p>
          {/if}
        {:else if row.kind === "se"}
          {#if row.stop && extra}
            {@render chip(extra.seStop)}
          {:else}
            <span class="flex flex-wrap items-center gap-1">
              {@render chip(labels.se)}
              {#if row.loop && extra}
                <Tooltip title={extra.seLoop}>
                  <span class="cv-text-secondary inline-flex" role="img" aria-label={extra.seLoop}>
                    <Icon icon="mdi:repeat" class="size-5" aria-hidden="true" />
                  </span>
                </Tooltip>
              {/if}
            </span>
          {/if}
        {/if}
      </div>
      {#if voiceUrls.length > 0}
        <div class="col-span-1 px-1">
          <AudioPlayButton
            urls={voiceUrls}
            labels={audioLabels}
            loop={row.kind === "se" && row.loop === true}
          />
        </div>
      {/if}
    </article>
  {/each}
</div>

{#if PreviewComponent && extra}
  <PreviewComponent
    bind:open={preview.open}
    src={preview.src}
    alt={preview.alt}
    labels={extra.preview}
  />
{/if}
{#if BgmComponent && extra}
  <BgmComponent bind:open={bgm.open} src={bgm.src} name={bgm.name} labels={extra.bgm} />
{/if}

<style>
  /* A row's text off screen skips layout and paint until it comes near the viewport (long
     scripts have hundreds of rows). It sits inside the card, so the card's shadow is not
     clipped; `auto` keeps the text's height once it has been shown. */
  .story-row-text {
    content-visibility: auto;
    contain-intrinsic-block-size: auto 4.5em;
  }
</style>

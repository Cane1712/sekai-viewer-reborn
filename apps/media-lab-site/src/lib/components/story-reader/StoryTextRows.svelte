<script lang="ts">
  import Icon from "@iconify/svelte";
  import { tick } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import {
    AudioPlayer,
    ImagePreviewDialog,
    ImagePreviewTrigger,
    PlaceholderImage,
    VoicePlayButton
  } from "@platform/ui-shell";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import { focusRing } from "./story-reader-classes";

  /**
   * Script-style (台本) rendering of flattened scenario rows. All labels are
   * resolved by the hosting route; rows carry fully resolved media URLs.
   */
  export interface StoryTextRowView {
    kind: "background" | "bgm" | "se" | "talk" | "fullscreen-text" | "telop" | "movie";
    name?: string;
    body?: string;
    imageUrl?: string;
    url?: string;
    urls?: string[];
    voiceUrls?: string[];
    fallbackUrl?: string;
    loop?: boolean;
    stop?: boolean;
    monologue?: boolean;
    text?: string;
    /** Speaker's game character id (1-26) for the local bust; mob/sub rows omit it. */
    characterId?: number;
  }

  interface Props {
    rows: StoryTextRowView[];
    labels: {
      voicePlay: string;
      voiceStop: string;
      voiceUnavailable: string;
      backgroundLabel: string;
      showBackground: string;
      bgmLabel: string;
      seLabel: string;
      seStopLabel: string;
      fullscreenLabel: string;
      movieLabel: string;
      previewClose: string;
      previewDownload: string;
      previewOpenInNewWindow: string;
      audioPlay: string;
      audioPause: string;
      audioDownload: string;
      audioDownloadClose: string;
      audioVolume: string;
      audioSeek: string;
      audioUnavailable: string;
      audioDownloadPreparing: string;
      audioDownloadFetchingAudio: string;
      audioDownloadFetchingCover: string;
      audioDownloadWritingMetadata: string;
      audioDownloadFinalizing: string;
      audioDownloadReady: string;
      audioDownloadFailed: string;
      audioDownloadCancelled: string;
    };
  }

  let { rows, labels }: Props = $props();

  let previewOpen = $state(false);
  let previewSrc = $state("");
  let previewAlt = $state("");

  // Background images stay unloaded until revealed row by row; the set holds
  // the indexes the user has explicitly expanded.
  const revealedBackgrounds = new SvelteSet<number>();
  let list: HTMLOListElement | undefined = $state();

  // The reveal button is replaced by the preview trigger; hand keyboard
  // focus over so it is not dropped to the document body.
  const revealBackground = async (index: number): Promise<void> => {
    revealedBackgrounds.add(index);
    await tick();
    list?.querySelector<HTMLButtonElement>(`[data-background-row="${index}"] button`)?.focus();
  };

  // Media and cue rows sit in a sunken inset aligned with the line text
  // column on wide screens.
  const mediaInset = "my-1 rounded-lg bg-(--archive-surface-sunken) md:ms-14";
  const talkBodyClass = (monologue: boolean | undefined): string =>
    monologue ? "italic text-(--archive-text-muted)" : "text-(--archive-text-strong)";

  const openBackgroundPreview = (row: StoryTextRowView): void => {
    if (!row.imageUrl) return;
    previewSrc = row.imageUrl;
    previewAlt = row.name ?? labels.backgroundLabel;
    previewOpen = true;
  };
</script>

<ol bind:this={list} class="flex flex-col gap-1">
  {#each rows as row, index (index)}
    <li>
      {#if row.kind === "talk"}
        {@const avatarUrl = row.characterId ? localCharacterAvatarUrl(row.characterId) : null}
        <article
          class="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-3 rounded-lg px-1 py-2 transition-colors duration-150 focus-within:bg-(--archive-surface-default) hover:bg-(--archive-surface-default) motion-reduce:transition-none md:grid-cols-[2.75rem_minmax(0,1fr)_auto] md:p-2.5"
        >
          <span
            class="relative flex size-9 items-center justify-center overflow-hidden rounded-full bg-(--archive-surface-sunken) text-(--archive-text-muted) md:size-11"
            aria-hidden="true"
          >
            {#if avatarUrl}
              <PlaceholderImage
                placeholder="parent"
                src={avatarUrl}
                alt=""
                loading="lazy"
                class="size-full object-cover object-top"
              />
            {:else}
              <Icon icon="mdi:account" class="size-5" />
            {/if}
          </span>
          <div class="flex min-w-0 flex-col gap-0.5">
            <p class="text-sm font-bold text-primary">{row.name}</p>
            <p class={`text-base/7 whitespace-pre-wrap ${talkBodyClass(row.monologue)}`}>
              {row.body}
            </p>
          </div>
          {#if row.voiceUrls && row.voiceUrls.length > 0}
            <VoicePlayButton
              sources={row.voiceUrls}
              playLabel={labels.voicePlay}
              stopLabel={labels.voiceStop}
              errorLabel={labels.voiceUnavailable}
            />
          {/if}
        </article>
      {:else if row.kind === "background"}
        <figure
          class={`${mediaInset} flex max-w-md items-center gap-3 p-2`}
          data-background-row={index}
        >
          {#if row.imageUrl && revealedBackgrounds.has(index)}
            <ImagePreviewTrigger
              src={row.imageUrl}
              alt={row.name ?? labels.backgroundLabel}
              ariaLabel={labels.backgroundLabel}
              buttonClass={`block aspect-video w-36 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-(--archive-surface-default) ${focusRing}`}
              imageClass="size-full object-cover"
              onclick={() => openBackgroundPreview(row)}
            />
            <figcaption class="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
              <Icon icon="mdi:image-outline" class="size-4 shrink-0" aria-hidden="true" />
              {labels.backgroundLabel}
            </figcaption>
          {:else}
            <figcaption class="contents">
              {#if row.imageUrl}
                <!-- Backgrounds stay unloaded until asked for (data saving):
                     the compact row itself is the reveal control. -->
                <button
                  type="button"
                  class={`flex min-h-11 w-full items-center gap-3 rounded-lg text-start transition-colors duration-150 hover:text-primary motion-reduce:transition-none ${focusRing}`}
                  onclick={() => void revealBackground(index)}
                >
                  <span
                    class="flex aspect-video w-36 shrink-0 items-center justify-center rounded-lg bg-(--archive-surface-default) text-(--archive-text-muted)"
                    aria-hidden="true"
                  >
                    <Icon icon="mdi:image-outline" class="size-6" />
                  </span>
                  <span class="flex min-w-0 flex-col">
                    <span class="text-sm font-semibold">{labels.backgroundLabel}</span>
                    <span class="text-xs text-(--archive-text-muted)">{labels.showBackground}</span>
                  </span>
                </button>
              {:else}
                <span class="flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold">
                  <Icon icon="mdi:image-outline" class="size-4 shrink-0" aria-hidden="true" />
                  {labels.backgroundLabel}
                </span>
              {/if}
            </figcaption>
          {/if}
        </figure>
      {:else if row.kind === "bgm"}
        <div class={`${mediaInset} max-w-xl p-3`}>
          <div class="flex items-center gap-1.5 text-(--archive-text-muted)">
            <Icon icon="mdi:music-note-outline" class="size-4" aria-hidden="true" />
            <span class="text-xs font-bold tracking-wide uppercase">{labels.bgmLabel}</span>
          </div>
          {#if row.url}
            <div class="mt-2">
              <AudioPlayer
                src={row.url}
                title={row.name ?? labels.bgmLabel}
                downloadProgressMessages={{
                  preparing: labels.audioDownloadPreparing,
                  fetchingAudio: labels.audioDownloadFetchingAudio,
                  fetchingCover: labels.audioDownloadFetchingCover,
                  writingMetadata: labels.audioDownloadWritingMetadata,
                  finalizing: labels.audioDownloadFinalizing,
                  ready: labels.audioDownloadReady,
                  failed: labels.audioDownloadFailed,
                  cancelled: labels.audioDownloadCancelled
                }}
                playLabel={labels.audioPlay}
                pauseLabel={labels.audioPause}
                downloadLabel={labels.audioDownload}
                downloadCloseLabel={labels.audioDownloadClose}
                volumeLabel={labels.audioVolume}
                seekLabel={labels.audioSeek}
                unavailableLabel={labels.audioUnavailable}
              />
            </div>
          {/if}
        </div>
      {:else if row.kind === "se"}
        <div class={`${mediaInset} flex min-h-11 max-w-md items-center gap-2 px-3 py-1`}>
          <Icon
            icon="mdi:music-note-outline"
            class="size-4 shrink-0 text-(--archive-text-muted)"
            aria-hidden="true"
          />
          <span class="grow text-sm text-(--archive-text-muted)">
            {row.stop === true ? labels.seStopLabel : labels.seLabel}
          </span>
          {#if row.urls && !row.stop && row.urls.length > 0}
            <VoicePlayButton
              sources={row.urls}
              loop={row.loop === true}
              playLabel={labels.voicePlay}
              stopLabel={labels.voiceStop}
              errorLabel={labels.voiceUnavailable}
            />
          {/if}
        </div>
      {:else if row.kind === "fullscreen-text"}
        <blockquote
          class="my-1.5 flex items-start justify-between gap-2 rounded-lg border-s-4 border-primary bg-primary/10 px-4 py-3 md:ms-14"
        >
          <div class="flex flex-col gap-1">
            <span class="text-xs font-bold tracking-wide text-(--archive-text-muted) uppercase">
              {labels.fullscreenLabel}
            </span>
            <p class="text-base/7 whitespace-pre-wrap text-(--archive-text-strong)">{row.text}</p>
          </div>
          {#if row.voiceUrls && row.voiceUrls.length > 0}
            <VoicePlayButton
              sources={row.voiceUrls}
              playLabel={labels.voicePlay}
              stopLabel={labels.voiceStop}
              errorLabel={labels.voiceUnavailable}
            />
          {/if}
        </blockquote>
      {:else if row.kind === "telop"}
        <p class="py-2 text-center text-sm/6 text-(--archive-text-muted)">{row.text}</p>
      {:else if row.kind === "movie"}
        <div class={`${mediaInset} flex min-h-11 max-w-md items-center gap-2 px-3 py-1`}>
          <Icon
            icon="mdi:movie-open-outline"
            class="size-4 shrink-0 text-(--archive-text-muted)"
            aria-hidden="true"
          />
          {#if row.fallbackUrl}
            <a
              class={`inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline ${focusRing}`}
              href={row.fallbackUrl}
              target="_blank"
              rel="noreferrer"
            >
              {labels.movieLabel}
            </a>
          {:else}
            <span class="text-sm text-(--archive-text-muted)">{labels.movieLabel}</span>
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ol>

<ImagePreviewDialog
  bind:open={previewOpen}
  src={previewSrc}
  alt={previewAlt}
  closeLabel={labels.previewClose}
  downloadLabel={labels.previewDownload}
  openInNewWindowLabel={labels.previewOpenInNewWindow}
/>

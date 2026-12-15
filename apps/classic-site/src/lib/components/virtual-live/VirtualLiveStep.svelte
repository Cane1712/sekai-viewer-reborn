<!-- One step of a virtual live's scenario: a song with its player, or an MC timeline loaded when
     first opened. -->
<script lang="ts" module>
  import type { AudioDownloadStageLabels } from "#classic/audio-download.svelte.js";

  export type VirtualLiveStepLabels = {
    title: string;
    vocal: string;
    unspawn: string;
    loading: string;
    error: string;
    retry: string;
    audio: { play: string; stop: string; download: string };
    player: {
      play: string;
      pause: string;
      mute: string;
      unmute: string;
      download: string;
      seek: string;
      volume: string;
      loadFailed: string;
    };
    stepOf: (type: string) => string;
    /** The tagged download's stage texts and failure message. */
    downloadStages: AudioDownloadStageLabels;
    downloadFailed: string;
    /** The full timeline: the accordion title and the panel's own strings. */
    timelineDetails: string;
    t: (key: string, fallback?: string) => string;
  };
</script>

<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { onDestroy } from "svelte";
  import { Accordion, getSnackbars } from "@platform/ui-classic";
  import {
    AudioDownload,
    audioDownloadStageText,
    musicDownloadQuery
  } from "#classic/audio-download.svelte.js";
  import AudioPlayButton from "#classic/components/classic/AudioPlayButton.svelte";
  import LinkNoDecoration from "#classic/components/classic/LinkNoDecoration.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import MusicAudioPlayer from "#classic/components/music/MusicAudioPlayer.svelte";
  import { getMusicLongPreviewAssetURL } from "#content/lib/assets/index.js";
  import type { MusicVocalCharacter } from "#content/lib/domain/music-detail.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
  import type { VirtualLiveSetlist } from "#content/lib/domain/virtual-live.js";
  import type {
    VirtualLiveTimelineDocument,
    VirtualLiveTimelineEvent
  } from "#content/lib/domain/virtual-live-timeline.js";

  type Props = {
    setlist: VirtualLiveSetlist;
    virtualLiveId: string;
    region: SupportedRegion;
    labels: VirtualLiveStepLabels;
  };

  let { setlist, virtualLiveId, region, labels }: Props = $props();

  const type = $derived(setlist.virtualLiveSetlistType ?? "");
  const isMc = $derived(type === "mc" || type === "mc_timeline");
  let expanded = $state(false);
  let timeline = $state.raw<{
    status: "idle" | "loading" | "ready" | "error";
    events: VirtualLiveTimelineEvent[];
    document: VirtualLiveTimelineDocument | null;
  }>({ status: "idle", events: [], document: null });
  // The full timeline is behind a collapsed accordion; its code loads when first opened.
  let detailsExpanded = $state(false);
  let detailsModule = $state<Promise<typeof import("./VirtualLiveTimelineDetails.svelte")> | null>(
    null
  );
  $effect(() => {
    if (detailsExpanded && !detailsModule) {
      detailsModule = import("./VirtualLiveTimelineDetails.svelte");
    }
  });

  const shownTypes = new Set(["spawn", "unspawn", "talk"]);
  const loadTimeline = async (): Promise<void> => {
    if (setlist.id === null) return;
    timeline = { status: "loading", events: [], document: null };
    try {
      const response = await fetch(
        resolve("/(classic)/virtual-live/[region]/[id]/timeline/[setlistId]", {
          region,
          id: virtualLiveId,
          setlistId: String(setlist.id)
        })
      );
      if (!response.ok) throw new Error("Timeline request failed.");
      const document = (await response.json()) as VirtualLiveTimelineDocument;
      timeline = {
        status: "ready",
        events: document.events.filter((event) => shownTypes.has(event.type)),
        document
      };
    } catch {
      timeline = { status: "error", events: [], document: null };
    }
  };

  $effect(() => {
    if (expanded && isMc && timeline.status === "idle") void loadTimeline();
  });

  const serifOf = (event: VirtualLiveTimelineEvent): string => {
    const serif = event.attributes?.serif;
    return typeof serif === "string" ? serif : "";
  };
  const attributeText = (event: VirtualLiveTimelineEvent, key: string): string | null => {
    const value = event.attributes?.[key];
    return typeof value === "string" && value ? value : null;
  };
  // The setlist type names only the id and unit of a singer, but the vocal is parsed by the
  // music parser, which also keeps the character type and the name as the region writes it.
  const singersOf = (characters: readonly { characterId: number; unit: string }[]) =>
    characters as readonly MusicVocalCharacter[];
  const musicAudioSrc = $derived(
    setlist.music?.vocal?.assetBundleName
      ? getMusicLongPreviewAssetURL(setlist.music.vocal.assetBundleName, setlist.music.assetRegion)
      : null
  );
  // The tagged download of this vocal's long version, with the progress stream under the player.
  const snackbars = getSnackbars();
  const audioDownload = new AudioDownload();
  onDestroy(audioDownload.dispose);
  const downloadStatus = $derived(
    audioDownload.detail ? audioDownloadStageText(audioDownload.detail, labels.downloadStages) : ""
  );
  const downloadAudio = async (): Promise<void> => {
    const music = setlist.music;
    if (!music?.vocal || audioDownload.active) return;
    const params = musicDownloadQuery({
      format: "mp3",
      vocalId: music.vocal.id,
      mode: "long",
      trim: false,
      spoiler: readSpoilerQuery(page.url.searchParams)
    });
    const song = { region: music.assetRegion, id: String(music.id) };
    const ok = await audioDownload.run(
      `${resolve("/(classic)/music/[region]/[id]/download", song)}?${params}`,
      resolve("/(classic)/music/[region]/[id]/download/progress", song),
      `${music.id}.mp3`
    );
    if (!ok) snackbars.enqueue(labels.downloadFailed, { variant: "error" });
  };
</script>

{#snippet characterChip(characterId: number | null, name: string | null)}
  <span class="cv-chip">
    {#if characterId !== null && characterIconURL(characterId)}
      <img
        class="cv-chip__avatar"
        src={characterIconURL(characterId)}
        alt=""
        aria-hidden="true"
        loading="lazy"
      />
    {/if}
    <span class="cv-chip__label">{name ?? ""}</span>
  </span>
{/snippet}

{#snippet costumeThumb(src: string | null)}
  <div class="col-span-6 md:col-span-1">
    {#if src}<img {src} alt="" class="block h-auto w-full" loading="lazy" />{/if}
  </div>
{/snippet}

<Accordion bind:expanded title={labels.stepOf(type)} headingLevel={3}>
  {#if type === "music" && setlist.music}
    {@const music = setlist.music}
    <div class="flex flex-wrap items-center justify-around gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="cv-body1 cv-text-secondary">{labels.title}</span>
        <LinkNoDecoration
          href={resolve("/(classic)/music/[region]/[id]", { region, id: String(music.id) })}
        >
          <span class="cv-body1"
            >{pageContentTransText(`music_titles:${music.id}`, music.title)}</span
          >
        </LinkNoDecoration>
      </div>
      {#if music.vocal && music.vocal.characters.length > 0}
        <div class="flex flex-wrap items-center gap-2">
          <span class="cv-body1 cv-text-secondary">{labels.vocal}</span>
          {#each singersOf(music.vocal.characters) as character, index (`${character.characterId}-${index}`)}
            {@const outside = character.characterType === "outside_character"}
            <span class="inline-flex items-center gap-1">
              {#if !outside && characterIconURL(character.characterId)}
                <img
                  src={characterIconURL(character.characterId)}
                  alt=""
                  class="size-8 rounded-full object-cover"
                  loading="lazy"
                />
              {/if}
              {#if character.name}
                <span class="cv-body1"
                  >{outside
                    ? character.name
                    : characterNameText(character.characterId, character.name)}</span
                >
              {/if}
            </span>
          {/each}
        </div>
      {/if}
      {#if musicAudioSrc}
        {@const src = musicAudioSrc}
        <div class="w-full">
          <MusicAudioPlayer
            {src}
            offset={music.fillerSec ?? 0}
            ondownload={music.vocal ? () => void downloadAudio() : undefined}
            downloading={audioDownload.active}
            downloadProgress={audioDownload.progress}
            {downloadStatus}
            labels={labels.player}
          />
        </div>
      {/if}
    </div>
  {:else if isMc}
    {#if timeline.status === "loading" || timeline.status === "idle"}
      <p class="cv-body2 cv-text-secondary">{labels.loading}</p>
    {:else if timeline.status === "error"}
      <p class="cv-body2">
        {labels.error}
        <button
          type="button"
          class="cv-button cv-button--primary"
          onclick={() => void loadTimeline()}
        >
          {labels.retry}
        </button>
      </p>
    {:else}
      <ol class="m-0 flex list-none flex-col gap-4 p-0">
        {#each timeline.events as event (event.sourceIndex)}
          <li class="cv-paper cv-paper--outlined">
            <div class="cv-container-content">
              <div class="grid grid-cols-12 items-center gap-2">
                {#if event.type === "spawn"}
                  <div class="col-span-12 md:col-span-4 lg:col-span-3">
                    {@render characterChip(event.gameCharacterId, event.displayName)}
                  </div>
                  {@render costumeThumb(attributeText(event, "headCostumeThumbnailUrl"))}
                  {@render costumeThumb(attributeText(event, "bodyCostumeThumbnailUrl"))}
                {:else if event.type === "unspawn"}
                  <div class="col-span-12 md:col-span-4 lg:col-span-3">
                    {@render characterChip(event.gameCharacterId, event.displayName)}
                  </div>
                  <p class="cv-body1 col-span-12 m-0 md:col-span-3">{labels.unspawn}</p>
                {:else}
                  <div class="col-span-10 flex flex-col gap-2 md:col-span-11">
                    <div>{@render characterChip(event.gameCharacterId, event.displayName)}</div>
                    <p class="cv-body1 m-0">{serifOf(event)}</p>
                  </div>
                  <div class="col-span-2 md:col-span-1">
                    {#if event.voiceUrl}
                      <AudioPlayButton
                        url={event.voiceUrl}
                        labels={labels.audio}
                        download={false}
                      />
                    {/if}
                  </div>
                {/if}
              </div>
            </div>
          </li>
        {/each}
      </ol>
      {#if timeline.document && timeline.document.events.length > 0}
        {@const timelineDocument = timeline.document}
        <div class="mt-4">
          <Accordion
            bind:expanded={detailsExpanded}
            title={labels.timelineDetails}
            headingLevel={4}
            outlined
          >
            {#if detailsModule}
              {#await detailsModule}
                <p class="cv-body2 cv-text-secondary">{labels.loading}</p>
              {:then module}
                <module.default
                  document={timelineDocument}
                  t={labels.t}
                  audioLabels={labels.audio}
                />
              {/await}
            {/if}
          </Accordion>
        </div>
      {/if}
    {/if}
  {/if}
</Accordion>

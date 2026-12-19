<script lang="ts">
  // The song layer's player (DESIGN.md › Player): one card for the chosen version, switching
  // between the full song and its short preview. The full song plays through the site's player,
  // so it keeps playing after the layer closes (choosing another version while it plays
  // switches at the same point); the preview plays here, and the two stop each other.
  import pauseIcon from "@iconify-icons/mdi/pause";
  import playIcon from "@iconify-icons/mdi/play";
  import playlistCheck from "@iconify-icons/mdi/playlist-check";
  import playlistPlus from "@iconify-icons/mdi/playlist-plus";
  import type { MusicVocal } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { claimAudio, releaseAudio } from "#lib/audio/exclusive.js";
  import { player } from "#lib/audio/player.svelte.js";
  import SeekBar from "#lib/audio/SeekBar.svelte";
  import { songTrack } from "#lib/audio/tracks.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { MusicDetailData } from "#lib/server/loaders/musics.js";
  import { inkOn } from "./song-labels.js";
  import { singersName, vocalKindName, vocalName } from "./vocal-label.js";

  let {
    data,
    vocal,
    length,
    preview,
    color,
    onversion
  }: {
    data: MusicDetailData;
    /** The version chosen in the layer. */
    vocal: MusicVocal | null;
    /** The song's length (without the lead-in), when known. */
    length: number | null;
    /** The chosen version's preview clip. */
    preview: string | null;
    /** The unit's color, for the play button. */
    color: string | undefined;
    /** Another version chosen. */
    onversion: (id: number) => void;
  } = $props();
  const text = useText();

  type Mode = "full" | "preview";
  let mode = $state<Mode>("full");

  // ---- full song: the site's player ----
  const track = $derived(
    songTrack(
      {
        region: data.region,
        id: data.music.id,
        title: data.music.title,
        assetBundleName: data.music.assetBundleName,
        assetServer: data.assetServer,
        fillerSec: data.music.fillerSec,
        vocals: data.vocals
      },
      (item, all) => vocalName(text(), item, all),
      vocal?.id
    )
  );
  const current = $derived(player.current?.id === track.id);
  const queued = $derived(player.isQueued(track.id));

  // Another version chosen while this song plays: it goes on in that version. Opening the
  // layer never changes what plays.
  let lastVocal = untrack(() => vocal?.id ?? null);
  $effect(() => {
    const id = vocal?.id ?? null;
    if (id === lastVocal) return;
    lastVocal = id;
    untrack(() => {
      if (id !== null && current) player.setVersion(track.id, String(id));
    });
  });

  const toggleQueue = (): void => {
    const index = player.state.items.findIndex((item) => item.id === track.id);
    if (index >= 0) player.remove(index);
    else player.queue(track);
  };

  // ---- preview: its own audio element ----
  let audio: HTMLAudioElement | undefined = $state();
  let clipPaused = $state(true);
  let clipTime = $state(0);
  let clipLength = $state(0);
  let clipFailed = $state(false);
  // From a tap on play until the sound starts (the file loads on first play), and on stalls.
  let clipBuffering = $state(false);
  $effect(() => {
    void preview;
    clipFailed = false;
    clipBuffering = false;
    clipTime = 0;
  });
  const owner = { stop: () => audio?.pause() };
  $effect(() => () => releaseAudio(owner));
  const playClip = (from?: number): void => {
    if (!audio || !preview) return;
    if (from !== undefined) audio.currentTime = from;
    clipBuffering = true;
    audio.play().catch(() => {
      clipBuffering = false;
      clipFailed = true;
    });
  };

  // ---- the controls, for the mode in view ----
  const full = $derived(mode === "full");
  const playing = $derived(full ? current && !player.paused : !clipPaused);
  const buffering = $derived(full ? current && player.buffering : clipBuffering);
  const failed = $derived(full ? current && player.failed : clipFailed || !preview);
  const time = $derived(full ? (current ? player.time : 0) : clipTime);
  const total = $derived(
    full ? (current && player.duration > 0 ? player.duration : (length ?? 0)) : clipLength
  );

  const toggle = (): void => {
    if (full) {
      if (current) player.toggle();
      else player.playNow(track);
    } else if (audio && !audio.paused) audio.pause();
    else playClip();
  };
  const seek = (seconds: number): void => {
    if (full) {
      if (current) player.seek(seconds);
      else player.playNow(track, seconds);
    } else playClip(seconds);
  };
  // Leaving the preview stops it; the full song plays on whatever the switch shows.
  const switchMode = (next: Mode): void => {
    if (next === "full") audio?.pause();
    mode = next;
  };

  // Every version in one row: its kind, or its singers where the song has more of that kind.
  const versionLabel = (item: MusicVocal): string =>
    data.vocals.filter((other) => other.kind === item.kind).length > 1
      ? singersName(text(), item)
      : vocalKindName(text(), item);

  // The versions sit above the card; the chosen one stays in view where the row scrolls.
  let versionRow: HTMLDivElement | undefined = $state();
  $effect(() => {
    void vocal?.id;
    const row = versionRow;
    const chosen = row?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!row || !chosen) return;
    const left = chosen.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + chosen.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = left - (row.clientWidth - chosen.offsetWidth) / 2;
  });

  const ink = $derived(color ? inkOn(color) : null);
</script>

{#if track.versions.length > 0}
  {#if data.vocals.length > 1}
    <div
      bind:this={versionRow}
      class="no-scrollbar flex gap-1.5 overflow-x-auto sm:flex-wrap"
      role="group"
      aria-label={text().t("song.version")}
    >
      {#each data.vocals as item (item.id)}
        <Chip pressed={item.id === vocal?.id} onclick={() => onversion(item.id)}
          >{versionLabel(item)}</Chip
        >
      {/each}
    </div>
  {/if}
  <div class="flex flex-col gap-2 border border-line bg-surf p-3">
    <Segmented
      label={text().t("song.playerMode")}
      options={[
        { value: "full", label: text().t("player.fullSong") },
        { value: "preview", label: text().t("song.preview.play") }
      ]}
      value={mode}
      onchange={switchMode}
    />
    <div class="flex items-center gap-3">
      <button
        type="button"
        class={[
          "chamfer press relative flex size-14 shrink-0 items-center justify-center overflow-hidden disabled:opacity-45",
          ink === "white" ? "text-white" : ink === "black" ? "text-black" : "bg-brand text-brand-fg"
        ]}
        style:background={color}
        aria-label={text().t(
          playing ? "player.pause" : full ? "player.playFull" : "song.preview.play"
        )}
        aria-busy={buffering}
        disabled={!full && (!preview || clipFailed)}
        use:hit
        onclick={toggle}
      >
        <Icon icon={playing ? pauseIcon : playIcon} size={30} />
        {#if buffering}
          <span class="nav-progress absolute inset-x-0 bottom-0 h-1" aria-hidden="true"></span>
        {/if}
      </button>
      <SeekBar {time} {total} onseek={seek} thick disabled={!full && !preview} />
      {#if full}
        <button
          type="button"
          class={[
            "press flex size-11 shrink-0 items-center justify-center disabled:opacity-45",
            queued ? "text-hi" : "hover:text-hi"
          ]}
          aria-label={text().t(queued ? "player.queued" : "player.addToQueue")}
          aria-pressed={queued}
          disabled={current}
          onclick={toggleQueue}
        >
          <Icon icon={queued ? playlistCheck : playlistPlus} size={22} />
        </button>
      {/if}
    </div>
    {#if failed}
      <p class="text-xs text-muted" role="status">
        {text().t(full ? "player.failed" : "song.preview.unavailable")}
      </p>
    {/if}
  </div>
  {#if preview}
    <audio
      bind:this={audio}
      bind:paused={clipPaused}
      bind:currentTime={clipTime}
      bind:duration={clipLength}
      src={preview}
      preload="none"
      onwaiting={() => (clipBuffering = !clipPaused)}
      onplay={() => claimAudio(owner)}
      onplaying={() => (clipBuffering = false)}
      onpause={() => {
        clipBuffering = false;
        releaseAudio(owner);
      }}
      onerror={() => {
        clipBuffering = false;
        clipFailed = true;
      }}
    ></audio>
  {/if}
{/if}

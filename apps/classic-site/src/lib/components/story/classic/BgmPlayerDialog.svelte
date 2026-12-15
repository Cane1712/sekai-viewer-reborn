<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy } from "svelte";
  import { Dialog } from "@platform/ui-classic";
  import {
    downloadWithProgress,
    fileNameOf,
    formatPlaybackTime,
    saveBlob
  } from "#classic/story/audio-download.js";

  interface Props {
    open: boolean;
    src: string;
    /** The cue name (`bgm00012`). */
    name: string;
    labels: {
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

  let { open = $bindable(), src, name, labels }: Props = $props();

  let audio: HTMLAudioElement | undefined = $state();
  let playing = $state(false);
  let current = $state(0);
  let duration = $state(0);
  let volume = $state(100);
  let failed = $state(false);

  let download = $state<{
    status: "idle" | "running" | "done" | "failed" | "cancelled";
    loaded: number;
    total: number | null;
  }>({ status: "idle", loaded: 0, total: null });
  let controller: AbortController | null = null;
  const percent = $derived(
    download.total ? Math.min(100, Math.round((download.loaded / download.total) * 100)) : null
  );

  $effect(() => {
    if (audio) audio.volume = volume / 100;
  });
  // Closing the dialog stops the music, as the row's own play button would.
  $effect(() => {
    if (!open) audio?.pause();
  });

  const toggle = (): void => {
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => (failed = true));
    else audio.pause();
  };

  const startDownload = async (): Promise<void> => {
    controller?.abort();
    const active = new AbortController();
    controller = active;
    download = { status: "running", loaded: 0, total: null };
    try {
      const blob = await downloadWithProgress(
        src,
        (loaded, total) => {
          if (controller === active) download = { status: "running", loaded, total };
        },
        { signal: active.signal }
      );
      if (controller !== active) return;
      saveBlob(blob, fileNameOf(src, `${name}.mp3`));
      download = { ...download, status: "done" };
    } catch {
      if (controller !== active) return;
      download = { ...download, status: active.signal.aborted ? "cancelled" : "failed" };
    } finally {
      if (controller === active) controller = null;
    }
  };

  const cancelDownload = (): void => {
    controller?.abort();
  };

  onDestroy(() => {
    controller?.abort();
    audio?.pause();
  });
</script>

<Dialog bind:open title={`${labels.title}: ${name}`} maxWidth="sm" fullWidth>
  <audio
    bind:this={audio}
    {src}
    preload="metadata"
    onplay={() => (playing = true)}
    onpause={() => (playing = false)}
    onended={() => (playing = false)}
    ontimeupdate={() => (current = audio?.currentTime ?? 0)}
    onloadedmetadata={() => (duration = audio?.duration ?? 0)}
    onerror={() => (failed = true)}
  ></audio>
  {#if failed}
    <div class="cv-alert cv-alert--error mb-2" role="alert">
      <div class="cv-alert__message">{labels.unavailable}</div>
    </div>
  {/if}
  <div class="flex items-center gap-3" data-bgm-player>
    <button
      type="button"
      class="cv-fab cv-fab--small shrink-0"
      aria-label={playing ? labels.pause : labels.play}
      aria-pressed={playing}
      disabled={failed}
      onclick={toggle}
    >
      <Icon icon={playing ? "mdi:pause" : "mdi:play"} aria-hidden="true" />
    </button>
    <input
      class="cv-slider min-w-0 grow"
      type="range"
      min="0"
      max={duration || 0}
      step="0.1"
      value={current}
      aria-label={labels.seek}
      aria-valuetext={`${formatPlaybackTime(current)} / ${formatPlaybackTime(duration)}`}
      disabled={!duration}
      style:--cv-slider-fill={`${duration ? (current / duration) * 100 : 0}%`}
      oninput={(event) => {
        const next = Number(event.currentTarget.value);
        current = next;
        if (audio) audio.currentTime = next;
      }}
    />
    <span class="cv-body2 cv-text-secondary shrink-0 tabular-nums">
      {formatPlaybackTime(current)} / {formatPlaybackTime(duration)}
    </span>
  </div>
  <label class="mt-2 flex items-center gap-2">
    <Icon icon="mdi:volume-low" class="size-6 shrink-0" aria-hidden="true" />
    <input
      class="cv-slider grow"
      type="range"
      min="0"
      max="100"
      bind:value={volume}
      aria-label={labels.volume}
      style:--cv-slider-fill={`${volume}%`}
    />
    <Icon icon="mdi:volume-high" class="size-6 shrink-0" aria-hidden="true" />
  </label>
  {#if download.status !== "idle"}
    <div class="mt-3" aria-live="polite">
      {#if download.status === "running"}
        <div
          class={["cv-linear-progress", percent === null && "cv-linear-progress--indeterminate"]}
          role="progressbar"
          aria-label={labels.fetching}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={percent ?? undefined}
        >
          {#if percent === null}
            <span class="cv-linear-progress__bar"></span><span class="cv-linear-progress__bar"
            ></span>
          {:else}
            <span class="cv-linear-progress__bar" style:transform={`translateX(${percent - 100}%)`}
            ></span>
          {/if}
        </div>
        <p class="cv-body2 cv-text-secondary mt-1">
          {labels.fetching}{percent === null ? "" : ` ${percent}%`}
        </p>
      {:else}
        <p class="cv-body2 cv-text-secondary">
          {download.status === "done"
            ? labels.ready
            : download.status === "cancelled"
              ? labels.cancelled
              : labels.failed}
        </p>
      {/if}
    </div>
  {/if}
  {#snippet actions()}
    {#if download.status === "running"}
      <button type="button" class="cv-button" onclick={cancelDownload}>{labels.cancel}</button>
    {:else}
      <button type="button" class="cv-button" onclick={() => void startDownload()}>
        <span class="cv-button__start-icon" aria-hidden="true"
          ><Icon icon="mdi:cloud-download" /></span
        >
        {labels.download}
      </button>
    {/if}
    <button type="button" class="cv-button" onclick={() => (open = false)}>{labels.close}</button>
  {/snippet}
</Dialog>

<!-- `offset` skips the first seconds ("Skip beginning silence"): the clock and the slider start
     after them. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { formatPlayerClock } from "#classic/music-audio-trim.js";

  type Props = {
    src: string;
    /** Seconds skipped at the start. */
    offset?: number;
    /** Called once the length is known, with the whole file's length in seconds. */
    onloaded?: (duration: number) => void;
    onplay?: () => void;
    onpause?: () => void;
    ondownload?: () => void;
    downloading?: boolean;
    /** The running download's progress (0-100) and stage, shown under the player. */
    downloadProgress?: number;
    downloadStatus?: string;
    labels: {
      play: string;
      pause: string;
      mute: string;
      unmute: string;
      download: string;
      seek: string;
      volume: string;
      loadFailed: string;
    };
  };

  let {
    src,
    offset = 0,
    onloaded,
    onplay,
    onpause,
    ondownload,
    downloading = false,
    downloadProgress = 0,
    downloadStatus = "",
    labels
  }: Props = $props();

  let audio = $state<HTMLAudioElement | null>(null);
  let duration = $state(0);
  let current = $state(0);
  let playing = $state(false);
  let muted = $state(false);
  let volume = $state(100);
  let failed = $state(false);

  const start = $derived(Math.max(0, offset));
  const total = $derived(Math.max(0, duration - start));
  const elapsed = $derived(Math.min(total, Math.max(0, current - start)));
  const progress = $derived(total > 0 ? (elapsed / total) * 100 : 0);

  // A new source or offset starts again from the (skipped) beginning.
  $effect(() => {
    const element = audio;
    void src;
    const skip = start;
    if (!element) return;
    element.pause();
    playing = false;
    failed = false;
    if (element.readyState >= 1) element.currentTime = skip;
  });

  $effect(() => {
    if (audio) audio.volume = volume / 100;
  });
  $effect(() => {
    if (audio) audio.muted = muted;
  });

  const onloadedmetadata = (): void => {
    if (!audio) return;
    duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    audio.currentTime = start;
    current = start;
    onloaded?.(duration);
  };

  const ontimeupdate = (): void => {
    if (audio) current = audio.currentTime;
  };

  const onended = (): void => {
    playing = false;
    if (audio) audio.currentTime = start;
    current = start;
  };

  const toggle = (): void => {
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    if (audio.currentTime < start) audio.currentTime = start;
    void audio.play().catch(() => {
      playing = false;
    });
  };

  const seek = (event: Event): void => {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    if (!audio || !Number.isFinite(value)) return;
    audio.currentTime = start + value;
    current = start + value;
  };
</script>

<div class="cv-paper cv-elevation-1">
  <div class="cv-container px-4 sm:px-6">
    <audio
      bind:this={audio}
      {src}
      preload="metadata"
      {onloadedmetadata}
      {ontimeupdate}
      {onended}
      onplay={() => {
        playing = true;
        onplay?.();
      }}
      onpause={() => {
        playing = false;
        onpause?.();
      }}
      onerror={() => (failed = true)}
    ></audio>
    <div class="flex items-center justify-between">
      <span class="cv-body1 w-1/6 md:w-1/12">{formatPlayerClock(elapsed)}</span>
      <div class="flex w-7/12 items-center md:w-9/12">
        <input
          class="cv-slider"
          type="range"
          min="0"
          max={total || 0}
          step="0.1"
          value={elapsed}
          style:--cv-slider-fill={`${progress}%`}
          aria-label={labels.seek}
          oninput={seek}
        />
      </div>
      <span class="cv-body1 w-1/6 md:w-1/12">{formatPlayerClock(total)}</span>
    </div>
    <div class="flex items-center justify-between">
      <div class="flex w-1/6 items-center md:w-1/12">
        {#if ondownload}
          <button
            type="button"
            class="cv-icon-button cv-icon-button--large"
            aria-label={labels.download}
            title={labels.download}
            disabled={downloading}
            aria-busy={downloading}
            onclick={ondownload}
          >
            {#if downloading}
              <span class="cv-circular-progress inline-block size-6" role="progressbar">
                <svg viewBox="22 22 44 44"
                  ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
                >
              </span>
            {:else}
              <Icon icon="mdi:cloud-download" width="24" height="24" aria-hidden="true" />
            {/if}
          </button>
        {/if}
      </div>
      <div class="flex w-1/6 items-center md:w-1/12">
        <button
          type="button"
          class="cv-icon-button cv-icon-button--large"
          aria-label={playing ? labels.pause : labels.play}
          title={playing ? labels.pause : labels.play}
          disabled={failed}
          onclick={toggle}
        >
          <Icon
            icon={playing ? "mdi:pause" : "mdi:play"}
            width="24"
            height="24"
            aria-hidden="true"
          />
        </button>
      </div>
      <div class="flex w-1/3 items-center justify-between md:w-1/4">
        <button
          type="button"
          class="cv-icon-button cv-icon-button--large"
          aria-label={muted ? labels.unmute : labels.mute}
          title={muted ? labels.unmute : labels.mute}
          aria-pressed={muted}
          onclick={() => (muted = !muted)}
        >
          <Icon
            icon={muted ? "mdi:volume-off" : "mdi:volume-high"}
            width="24"
            height="24"
            aria-hidden="true"
          />
        </button>
        <div class="flex w-7/12 items-center md:w-8/12">
          <input
            class="cv-slider"
            type="range"
            min="0"
            max="100"
            bind:value={volume}
            style:--cv-slider-fill={`${volume}%`}
            aria-label={labels.volume}
          />
        </div>
      </div>
    </div>
    {#if downloading && downloadStatus}
      <div class="flex items-center gap-2 pb-2" role="status">
        <div
          class="cv-linear-progress flex-1"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(downloadProgress)}
          aria-label={labels.download}
        >
          <div class="cv-linear-progress__bar" style:width="{downloadProgress}%"></div>
        </div>
        <span class="cv-caption cv-text-secondary">{downloadStatus}</span>
      </div>
    {/if}
    {#if failed}
      <p class="cv-body2 cv-color-error m-0 pb-2" role="alert">{labels.loadFailed}</p>
    {/if}
  </div>
</div>

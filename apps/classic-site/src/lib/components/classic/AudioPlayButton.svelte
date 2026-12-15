<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy } from "svelte";

  type Props = {
    url: string;
    labels: { play: string; stop: string; download: string };
    /** Leaves out the download fab. */
    download?: boolean;
  };

  let { url, labels, download = true }: Props = $props();

  let audio: HTMLAudioElement | null = null;
  let playing = $state(false);
  let loading = $state(false);

  const stop = (): void => {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    playing = false;
    loading = false;
  };

  const toggle = (): void => {
    if (playing) {
      stop();
      return;
    }
    if (!audio || audio.src !== new URL(url, location.href).href) {
      audio?.pause();
      audio = new Audio(url);
      audio.addEventListener("playing", () => {
        loading = false;
        playing = true;
      });
      audio.addEventListener("ended", () => (playing = false));
      audio.addEventListener("error", () => {
        loading = false;
        playing = false;
      });
    }
    loading = true;
    void audio.play().catch(() => {
      loading = false;
    });
  };

  // A new URL stops the old audio.
  $effect(() => {
    void url;
    return () => stop();
  });

  onDestroy(() => {
    audio?.pause();
    audio = null;
  });
</script>

<div class="flex gap-2">
  <button
    type="button"
    class="cv-fab cv-fab--small"
    aria-label={playing ? labels.stop : labels.play}
    title={playing ? labels.stop : labels.play}
    onclick={toggle}
  >
    {#if playing}
      <Icon icon="mdi:stop" width="24" height="24" aria-hidden="true" />
    {:else if loading}
      <span
        class="cv-circular-progress cv-circular-progress--inherit"
        style:width="1rem"
        style:height="1rem"
        role="progressbar"
        aria-label={labels.play}
      >
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
    {:else}
      <Icon icon="mdi:play" width="24" height="24" aria-hidden="true" />
    {/if}
  </button>
  {#if download}
    <a
      class="cv-fab cv-fab--small"
      href={url}
      download
      aria-label={labels.download}
      title={labels.download}
    >
      <Icon icon="mdi:cloud-download" width="24" height="24" aria-hidden="true" />
    </a>
  {/if}
</div>

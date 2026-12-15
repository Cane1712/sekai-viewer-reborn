<!-- Takes ordered URL candidates and falls through to the next one when a file is missing. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, untrack } from "svelte";

  interface Props {
    urls: string[];
    labels: { play: string; stop: string; download: string };
    /** A looping sound effect repeats until stopped. */
    loop?: boolean;
  }

  let { urls, labels, loop = false }: Props = $props();

  let audio: HTMLAudioElement | null = null;
  let status = $state<"idle" | "loading" | "playing">("idle");
  // The candidate that last loaded (or is being tried); the download link follows it.
  let urlIndex = $state(0);
  const downloadUrl = $derived(urls[urlIndex] ?? urls[0]);

  const stop = (): void => {
    audio?.pause();
    audio = null;
    status = "idle";
  };

  const playFrom = (index: number): void => {
    const url = urls[index];
    if (!url) {
      stop();
      return;
    }
    urlIndex = index;
    const element = new Audio(url);
    element.loop = loop;
    audio = element;
    element.addEventListener("playing", () => {
      if (audio === element) status = "playing";
    });
    element.addEventListener("ended", () => {
      if (audio === element) stop();
    });
    element.addEventListener("error", () => {
      if (audio === element) playFrom(index + 1);
    });
    status = "loading";
    void element.play().catch(() => {
      if (audio === element && element.error) playFrom(index + 1);
    });
  };

  const toggle = (): void => {
    if (status === "idle") playFrom(urlIndex);
    else stop();
  };

  // A reused button (the same row position in another story) stops the old sound and starts
  // its candidates from the first.
  const candidates = $derived(urls.join("\n"));
  $effect(() => {
    void candidates;
    untrack(() => {
      stop();
      urlIndex = 0;
    });
  });

  onDestroy(stop);
</script>

<div class="flex flex-wrap gap-2">
  <button
    type="button"
    class="cv-fab cv-fab--small shrink-0"
    aria-label={status === "idle" ? labels.play : labels.stop}
    aria-pressed={status !== "idle"}
    onclick={toggle}
  >
    {#if status === "playing"}
      <Icon icon="mdi:stop" aria-hidden="true" />
    {:else if status === "loading"}
      <span class="cv-circular-progress cv-circular-progress--inherit size-4" role="progressbar">
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
    {:else}
      <Icon icon="mdi:play" aria-hidden="true" />
    {/if}
  </button>
  {#if downloadUrl}
    <a
      class="cv-fab cv-fab--small shrink-0"
      href={downloadUrl}
      download
      aria-label={labels.download}
    >
      <Icon icon="mdi:cloud-download" aria-hidden="true" />
    </a>
  {/if}
</div>

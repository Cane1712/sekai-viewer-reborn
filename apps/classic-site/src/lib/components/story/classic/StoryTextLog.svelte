<!-- Sits inside the stage container so it stays visible in full screen. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { StoryDialogueLine } from "@platform/live2d-story-player";

  interface Props {
    lines: StoryDialogueLine[];
    labels: { textLog: string; textLogClose: string; textLogEmpty: string };
    onclose: () => void;
  }

  let { lines, labels, onclose }: Props = $props();

  let list: HTMLOListElement | undefined = $state();
  // Follow the newest line whenever the list grows.
  $effect(() => {
    void lines;
    if (list) list.scrollTop = list.scrollHeight;
  });
</script>

<section
  class="cv-paper cv-elevation-0 flex max-h-[40vh] min-h-0 flex-col"
  aria-label={labels.textLog}
  data-story-text-log
>
  <div class="flex items-center justify-between gap-2 px-4 py-1">
    <h2 class="cv-subtitle1">{labels.textLog}</h2>
    <button
      type="button"
      class="cv-icon-button"
      aria-label={labels.textLogClose}
      title={labels.textLogClose}
      onclick={onclose}
    >
      <Icon icon="mdi:close" class="size-6" aria-hidden="true" />
    </button>
  </div>
  <hr class="cv-divider" />
  {#if lines.length === 0}
    <p class="cv-body2 cv-text-secondary px-4 py-3">{labels.textLogEmpty}</p>
  {:else}
    <ol bind:this={list} class="cv-list min-h-0 list-none overflow-y-auto p-0">
      {#each lines as line, index (index)}
        <li class="cv-list-item cv-list-item--divider block">
          <p class="cv-caption cv-text-secondary">{line.speaker}</p>
          <p class="cv-body1 whitespace-pre-line">{line.text}</p>
          {#if line.translatedText}
            <p class="cv-body2 cv-text-secondary whitespace-pre-line">{line.translatedText}</p>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

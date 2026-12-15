<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { StoryNeighbors } from "#classic/story/story-neighbors.js";

  interface Props {
    neighbors: StoryNeighbors | undefined;
    hrefFor: (storyId: string) => string;
    labels: { nav: string; previous: string; next: string };
    class?: string;
  }

  let { neighbors, hrefFor, labels, class: className = "" }: Props = $props();
</script>

{#if neighbors && (neighbors.previous || neighbors.next)}
  <nav
    class={["flex items-stretch justify-between gap-2", className]}
    aria-label={labels.nav}
    data-episode-nav
  >
    {#if neighbors.previous}
      <a
        class="cv-button cv-button--outlined min-w-0 flex-[0_1_20rem]"
        href={hrefFor(neighbors.previous.storyId)}
        rel="prev"
        title={neighbors.previous.title || undefined}
      >
        <Icon icon="mdi:arrow-left" class="size-5 shrink-0" aria-hidden="true" />
        <span class="flex min-w-0 grow flex-col items-start text-start">
          <span>{labels.previous}</span>
          {#if neighbors.previous.title}
            <span class="cv-caption w-full truncate normal-case">{neighbors.previous.title}</span>
          {/if}
        </span>
      </a>
    {:else}
      <span></span>
    {/if}
    {#if neighbors.next}
      <a
        class="cv-button cv-button--outlined min-w-0 flex-[0_1_20rem]"
        href={hrefFor(neighbors.next.storyId)}
        rel="next"
        title={neighbors.next.title || undefined}
      >
        <span class="flex min-w-0 grow flex-col items-end text-end">
          <span>{labels.next}</span>
          {#if neighbors.next.title}
            <span class="cv-caption w-full truncate normal-case">{neighbors.next.title}</span>
          {/if}
        </span>
        <Icon icon="mdi:arrow-right" class="size-5 shrink-0" aria-hidden="true" />
      </a>
    {/if}
  </nav>
{/if}

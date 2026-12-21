<script lang="ts">
  import Empty from "#lib/components/content/Empty.svelte";
  // Event › Story (spec III.2.d): the event's episodes with the visitor's reading state; each
  // opens the reader as a layer.
  import { readingKey, storyPath } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import LayerLink from "../LayerLink.svelte";

  let { data }: { data: EventDetailData } = $props();
  const text = useText();

  const chapters = $derived(
    data.story.episodes.map((episode) => {
      const ref = { kind: "event" as const, id: data.event.id, no: episode.episodeNo };
      const progress = local.data.reading[readingKey(ref)];
      const percent =
        progress && progress.total > 0
          ? Math.min(100, Math.round((progress.line / progress.total) * 100))
          : 0;
      return {
        ...episode,
        href: storyPath(data.region, ref),
        state: progress?.read ? "read" : progress && percent > 0 ? "continue" : "new",
        percent
      };
    })
  );
</script>

{#if chapters.length === 0}
  <Empty dashed>
    {text().t("event.story.none")}
  </Empty>
{:else}
  <ul class="flex flex-col gap-px border border-line bg-line">
    {#each chapters as chapter (chapter.episodeNo)}
      <li>
        <LayerLink
          href={chapter.href}
          class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
        >
          <span class="w-8 shrink-0 font-mono text-lg font-black text-muted"
            >{String(chapter.episodeNo).padStart(2, "0")}</span
          >
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate font-bold">{chapter.title}</span>
            <span class="text-xs text-muted"
              >{text().f("event.story.chapter", { no: chapter.episodeNo })}</span
            >
          </span>
          <span
            class={[
              "shrink-0 text-xs font-bold",
              chapter.state === "continue" ? "text-hi" : "text-muted"
            ]}
          >
            {#if chapter.state === "read"}
              {text().t("event.story.read")}
            {:else if chapter.state === "continue"}
              ▶ {text().f("event.story.continue", { percent: chapter.percent })}
            {:else}
              ▶ {text().t("event.story.open")}
            {/if}
          </span>
        </LayerLink>
      </li>
    {/each}
  </ul>
{/if}

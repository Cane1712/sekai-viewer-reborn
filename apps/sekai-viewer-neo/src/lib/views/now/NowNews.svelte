<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Now › News: the game's newest notices on this server, each opening the game's own page in a
  // new tab; "All news" opens Library › News.
  import Section from "#lib/components/content/Section.svelte";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { NewsItem } from "#lib/server/loaders/news.js";
  import NewsTag from "../news/NewsTag.svelte";

  let { news }: { news: Promise<readonly NewsItem[] | null> } = $props();
  const text = useText();
</script>

{#snippet all()}
  <a href="/library?cat=news" class="text-xs font-bold text-hi hover:underline"
    >{text().t("now.news.all")}</a
  >
{/snippet}

<Section title={text().t("now.news.title")} action={all}>
  {#await news}
    <div class="lanes h-56 border border-line bg-surf" aria-busy="true"></div>
  {:then items}
    {#if items === null || items.length === 0}
      <Empty>
        {text().t(items === null ? "now.news.failed" : "content.empty")}
      </Empty>
    {:else}
      <RowList>
        {#each items as item (item.id)}
          <li>
            <svelte:element
              this={item.url ? "a" : "div"}
              href={item.url ?? undefined}
              target={item.url ? "_blank" : undefined}
              rel={item.url ? "noopener noreferrer" : undefined}
              class={[
                "flex min-h-12 items-center gap-3 bg-surf px-3 py-2",
                item.url && "hover:text-hi"
              ]}
            >
              <span class="w-11 shrink-0 font-mono text-xs text-muted"
                >{formatMonthDay(item.startAt, text().locale)}</span
              >
              <NewsTag tag={item.tag} class="hidden sm:block" />
              <span class="line-clamp-2 min-w-0 flex-1 text-sm font-bold">{item.title}</span>
              {#if item.url}
                <span class="sr-only">{text().t("news.opensNewTab")}</span>
                <span aria-hidden="true" class="shrink-0 text-muted">↗</span>
              {/if}
            </svelte:element>
          </li>
        {/each}
      </RowList>
    {/if}
  {/await}
</Section>

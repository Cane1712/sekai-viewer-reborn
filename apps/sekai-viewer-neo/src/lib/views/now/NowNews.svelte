<script lang="ts">
  // Now › News: the game's newest notices on this server. A game notice opens in the news layer,
  // a link to another site in a new tab; "All news" opens Library › News.
  import RowList from "#lib/components/content/RowList.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import { canFrameNews } from "#lib/news/news-frame.js";
  import { openFramed } from "#lib/news/open-news.js";
  import Section from "#lib/components/content/Section.svelte";
  import { formatMonthDay } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { NewsItem } from "#lib/server/loaders/news.js";
  import NewsTag from "../news/NewsTag.svelte";

  let { news }: { news: Promise<readonly NewsItem[] | null> } = $props();
  const text = useText();
</script>

{#snippet row(item: NewsItem)}
  <span class="w-11 shrink-0 font-mono text-xs text-muted"
    >{formatMonthDay(item.startAt, text().locale)}</span
  >
  <NewsTag tag={item.tag} class="hidden sm:block" />
  <span class="line-clamp-2 min-w-0 flex-1 text-sm font-bold">{item.title}</span>
  {#if canFrameNews(item.url)}
    <span aria-hidden="true" class="shrink-0 text-muted">›</span>
  {:else if item.url}
    <span class="sr-only">{text().t("news.opensNewTab")}</span>
    <span aria-hidden="true" class="shrink-0 text-muted">↗</span>
  {/if}
{/snippet}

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
            {#if item.url}
              <a
                href={item.url}
                target={canFrameNews(item.url) ? undefined : "_blank"}
                rel="noopener noreferrer"
                class={["flex min-h-12 items-center gap-3 bg-surf px-3 py-2", "hover:text-hi"]}
                onclick={(event) => openFramed(event, item)}
              >
                {@render row(item)}
              </a>
            {:else}
              <div class="flex min-h-12 items-center gap-3 bg-surf px-3 py-2">
                {@render row(item)}
              </div>
            {/if}
          </li>
        {/each}
      </RowList>
    {/if}
  {/await}
</Section>

<script lang="ts">
  // Library › News: the game's notices, newest first, by tag. A game notice opens in the news
  // layer, a link to another site in a new tab.
  import RowList from "#lib/components/content/RowList.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import { canFrameNews } from "#lib/news/news-frame.js";
  import { openFramed } from "#lib/news/open-news.js";
  import Chip from "#lib/components/content/Chip.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import type { NewsItem } from "#lib/server/loaders/news.js";
  import {
    extraHref,
    newsTagColor,
    newsTags,
    parseExtraQuery,
    type NewsQuery
  } from "../extra/extra-query.js";
  import NewsTag from "./NewsTag.svelte";

  let { data }: { data: Extract<ExtraPageData, { cat: "news" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "news"
      ? (parseExtraQuery("news", pending.searchParams) as NewsQuery)
      : data.query
  );
  const go = (change: Partial<NewsQuery>): void =>
    navigate(extraHref({ ...query, ...change }), { replace: true, reset: false });

  const period = (startAt: number, endAt: number | null): string =>
    endAt === null
      ? formatDate(startAt, text().locale)
      : `${formatDate(startAt, text().locale)} – ${formatDate(endAt, text().locale)}`;
</script>

{#snippet row(item: NewsItem)}
  <NewsTag tag={item.tag} />
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="line-clamp-2 font-bold">{item.title}</span>
    <span class="font-mono text-xs text-muted">{period(item.startAt, item.endAt)}</span>
  </span>
  {#if canFrameNews(item.url)}
    <span aria-hidden="true" class="shrink-0 text-muted">›</span>
  {:else if item.url}
    <span class="sr-only">{text().t("news.opensNewTab")}</span>
    <span aria-hidden="true" class="shrink-0 text-muted">↗</span>
  {/if}
{/snippet}

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("news.tags")}>
      <Chip pressed={query.tag === null} onclick={() => go({ tag: null })}
        >{text().t("news.tag.all")}</Chip
      >
      {#each newsTags as tag (tag)}
        <Chip
          pressed={query.tag === tag}
          dot={newsTagColor(tag)}
          onclick={() => go({ tag: query.tag === tag ? null : tag })}
          >{text().t(`news.tag.${tag}`)}</Chip
        >
      {/each}
    </div>
    <ListCount>{text().f("news.count", { count: data.page.total })}</ListCount>
  </div>

  <div data-results>
    {#if data.page.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <RowList>
        {#each data.page.items as item (item.id)}
          <li>
            {#if item.url}
              <a
                href={item.url}
                target={canFrameNews(item.url) ? undefined : "_blank"}
                rel="noopener noreferrer"
                class={["flex min-h-14 items-center gap-3 bg-surf px-4 py-2", "hover:text-hi"]}
                onclick={(event) => openFramed(event, item)}
              >
                {@render row(item)}
              </a>
            {:else}
              <div class="flex min-h-14 items-center gap-3 bg-surf px-4 py-2">
                {@render row(item)}
              </div>
            {/if}
          </li>
        {/each}
      </RowList>
    {/if}
  </div>
</div>

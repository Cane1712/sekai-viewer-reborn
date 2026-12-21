<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › News: the game's notices, newest first, by tag. A notice opens the game's own
  // page (or the site it names) in a new tab.
  import Chip from "#lib/components/content/Chip.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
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
            <svelte:element
              this={item.url ? "a" : "div"}
              href={item.url ?? undefined}
              target={item.url ? "_blank" : undefined}
              rel={item.url ? "noopener noreferrer" : undefined}
              class={[
                "flex min-h-14 items-center gap-3 bg-surf px-4 py-2",
                item.url && "hover:text-hi"
              ]}
            >
              <NewsTag tag={item.tag} />
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="line-clamp-2 font-bold">{item.title}</span>
                <span class="font-mono text-xs text-muted">{period(item.startAt, item.endAt)}</span>
              </span>
              {#if item.url}
                <span class="sr-only">{text().t("news.opensNewTab")}</span>
                <span aria-hidden="true" class="shrink-0 text-muted">↗</span>
              {/if}
            </svelte:element>
          </li>
        {/each}
      </RowList>
    {/if}
  </div>
</div>

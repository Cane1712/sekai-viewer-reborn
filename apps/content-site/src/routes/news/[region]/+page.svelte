<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import Icon from "@iconify/svelte";
  import { refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import {
    formatGameNewsPeriod,
    GAME_NEWS_PAGE_SIZE,
    gameNewsFilters,
    getGameNewsPage,
    getGameNewsPageCount,
    selectGameNews,
    type GameNewsFilter,
    type GameNewsPeriod
  } from "#lib/domain/game-news-list.js";
  import { openGameNewsTarget } from "#lib/game-news-navigation.js";
  import {
    GAME_NEWS_LIST_CLASS,
    GAME_NEWS_PAGINATION_CLASS,
    GAME_NEWS_ROW_BODY_CLASS,
    GAME_NEWS_ROW_CLASS,
    GAME_NEWS_ROW_TEXT_CLASS
  } from "#lib/styles/game-news-list.js";
  import type { GameNewsItem } from "#lib/server/game-news.js";
  import { tick, untrack } from "svelte";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import type { PageProps } from "./$types";
  import { getNewsRegionOptions } from "./region-options";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: PageProps = $props();
  const messages = $derived(
    resolveStreamingMessages(data.i18nMessages, ["common", "home", "error"])
  );
  const t = $derived(createI18nTranslator(data.uiLocale, messages));
  let selectedFilter = $state<GameNewsFilter>("all");
  let showSpoilers = $state(getContentDisplaySettings().showSpoilerContent);
  let page = $state(1);
  let iframeDialog = $state<HTMLDialogElement | null>(null);
  let iframeUrl = $state<string | null>(null);
  const filterLabel = (filter: GameNewsFilter) =>
    filter === "all" ? t("gameNews.tags.all", "All") : t(`gameNews.tags.${filter}`);
  const pageLabel = (current: number, total: number): string =>
    t("gameNews.pageLabel", "Page {page} of {total}")
      .replace("{page}", String(current))
      .replace("{total}", String(total));
  // SvelteKit keeps this component across region switches, so start each region on All.
  $effect(() => {
    void data.region;
    untrack(() => {
      selectedFilter = "all";
      page = 1;
    });
  });
  const period = (item: GameNewsItem): GameNewsPeriod | null =>
    formatGameNewsPeriod(
      item.startAt,
      item.endAt,
      data.uiLocale,
      dateTimeFormat,
      t("latestData.permanent", "Permanent")
    );
  const isoDate = (value: number): string => new Date(value).toISOString();
  const periodSeparator = " – ";
  const filterTabId = (filter: GameNewsFilter): string => `game-news-tab-${filter}`;
  const handleFilterKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, gameNewsFilters.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextFilter = gameNewsFilters[nextIndex]!;
    setFilter(nextFilter);
    document.getElementById(filterTabId(nextFilter))?.focus();
  };
  const setFilter = (filter: GameNewsFilter) => {
    selectedFilter = filter;
    page = 1;
  };
  const openInternal = (url: string): void => {
    iframeUrl = url;
    void tick().then(() => {
      if (iframeUrl === url && iframeDialog && !iframeDialog.open) iframeDialog.showModal();
    });
  };
  const openNewsTarget = (target: GameNewsItem["target"]): void => {
    openGameNewsTarget(target, openInternal);
  };
  const regionOptions = $derived(getNewsRegionOptions(supportedRegions, data.region));
</script>

<svelte:head
  ><title>{createPageTitle(`${t("gameNews.title")} ${regionLabels[data.region]}`)}</title
  ></svelte:head
>

<!-- The tag chip, then the title and period; the period drops under the title on phones. -->
{#snippet newsText(item: GameNewsItem)}
  {@const itemPeriod = period(item)}
  <span
    class={`badge badge-sm badge-soft w-full max-w-full justify-center truncate font-bold ${item.informationTag === "bug" ? "badge-warning" : "badge-primary"}`}
    >{t(`gameNews.tags.${item.informationTag}`)}</span
  >
  <span class={GAME_NEWS_ROW_TEXT_CLASS}>
    <span
      class="line-clamp-2 text-sm font-semibold text-(--archive-text-strong) sm:text-base"
      data-news-title>{item.title}</span
    >
    {#if itemPeriod}
      <span class="text-xs text-(--archive-text-muted) tabular-nums sm:text-end"
        ><time datetime={isoDate(item.startAt)}>{itemPeriod.start}</time
        >{#if itemPeriod.end !== null}{periodSeparator}{#if itemPeriod.endIsDate && item.endAt !== null}<time
              datetime={isoDate(item.endAt)}>{itemPeriod.end}</time
            >{:else}{itemPeriod.end}{/if}{/if}</span
      >
    {/if}
  </span>
{/snippet}

<section use:swipeRegion class="content-page-shell gap-4 pb-6">
  <PageHeader
    breadcrumbs={[
      { label: t("shared.shell.home"), href: resolve("/") },
      { label: t("gameNews.title") }
    ]}
  >
    {#snippet actions()}
      <RegionBadgeSwitch options={regionOptions} />
    {/snippet}
  </PageHeader>

  <h1 class="text-2xl font-bold text-(--archive-text-strong)">{t("gameNews.title")}</h1>

  <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
    <div
      class="tabs tabs-border min-w-0 flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle) sm:flex-1"
      role="tablist"
      aria-label={t("gameNews.tagsLabel")}
      data-swipe-region-skip
    >
      {#each gameNewsFilters as filter, index (filter)}
        <button
          id={filterTabId(filter)}
          type="button"
          class={`tab min-h-11 shrink-0 px-4 font-semibold ${selectedFilter === filter ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
          role="tab"
          aria-selected={selectedFilter === filter}
          aria-controls="game-news-results"
          tabindex={selectedFilter === filter ? 0 : -1}
          onclick={() => setFilter(filter)}
          onkeydown={(event) => handleFilterKeydown(event, index)}>{filterLabel(filter)}</button
        >
      {/each}
    </div>
    <label
      class="flex min-h-11 shrink-0 cursor-pointer items-center gap-3 self-end text-sm text-(--archive-text-muted)"
    >
      <input
        class="toggle toggle-primary toggle-sm"
        type="checkbox"
        bind:checked={showSpoilers}
        onchange={() => (page = 1)}
      />
      {t("gameNews.showSpoilers")}
    </label>
  </div>

  <div
    id="game-news-results"
    class="flex flex-col gap-4"
    role="tabpanel"
    tabindex="0"
    aria-labelledby={filterTabId(selectedFilter)}
  >
    {#await data.news}
      <span class="sr-only" role="status">{t("homeNews.loading", "Loading news...")}</span>
      <!-- The loaded list's geometry: ten rows (tag chip, title, period) and the pager. -->
      <div class="flex flex-col gap-4" aria-busy="true" aria-hidden="true">
        <ul class={GAME_NEWS_LIST_CLASS}>
          {#each Array.from({ length: GAME_NEWS_PAGE_SIZE }, (_, index) => index) as index (index)}
            <li class={GAME_NEWS_ROW_CLASS}>
              <div class={GAME_NEWS_ROW_BODY_CLASS}>
                <span class="skeleton h-5 w-full rounded-full"></span>
                <span class={GAME_NEWS_ROW_TEXT_CLASS}>
                  <span class="skeleton h-5 w-3/4 rounded sm:h-6"></span>
                  <span class="skeleton h-4 w-28 rounded"></span>
                </span>
              </div>
              <span class="size-11"></span>
            </li>
          {/each}
        </ul>
        <div class={GAME_NEWS_PAGINATION_CLASS}>
          <span class="skeleton h-11 w-28 rounded-field"></span>
          <span class="skeleton h-5 w-24 rounded"></span>
          <span class="skeleton h-11 w-24 rounded-field"></span>
        </div>
      </div>
    {:then news}
      {@const selectedItems =
        news.status === "ready" ? selectGameNews(news.items, selectedFilter, showSpoilers) : []}
      {@const totalPages = getGameNewsPageCount(selectedItems.length)}
      <!-- Clamped, so a shorter list (another region, or a refreshed one) never lands past its end. -->
      {@const currentPage = Math.min(page, totalPages)}
      {@const visibleItems = getGameNewsPage(selectedItems, currentPage)}
      {#if news.status === "unavailable"}
        <div class="content-card-shell rounded-2xl border p-8 text-center" role="status">
          <Icon
            icon="mdi:information-outline"
            class="mx-auto size-8 text-primary"
            aria-hidden="true"
          />
          <h2 class="mt-3 font-semibold">{t("gameNews.unavailableTitle")}</h2>
          <p class="mt-1 text-sm text-(--archive-text-muted)">
            {t("gameNews.unavailableDescription")}
          </p>
        </div>
      {:else if news.status === "error"}
        <div class="alert alert-error">
          <Icon icon="mdi:alert-circle-outline" class="size-5" aria-hidden="true" />{t(
            "gameNews.error"
          )}<button class="btn btn-sm min-h-11" type="button" onclick={() => void refreshAll()}
            >{t("shared.action.tryAgain")}</button
          >
        </div>
      {:else if visibleItems.length === 0}
        <div class="content-card-shell rounded-2xl border p-10 text-center" role="status">
          <Icon
            icon="mdi:information-outline"
            class="mx-auto size-8 text-(--archive-text-muted)"
            aria-hidden="true"
          />
          <p class="mt-3 text-(--archive-text-muted)">{t("gameNews.empty")}</p>
        </div>
      {:else}
        <ul class={GAME_NEWS_LIST_CLASS}>
          {#each visibleItems as item (item.id)}
            <li class={GAME_NEWS_ROW_CLASS}>
              {#if item.target.kind === "none"}
                <div class={GAME_NEWS_ROW_BODY_CLASS}>
                  {@render newsText(item)}
                </div>
              {:else}
                <!-- Internal articles open in the reader dialog; external ones in a new tab. -->
                <button
                  type="button"
                  class={`${GAME_NEWS_ROW_BODY_CLASS} cursor-pointer rounded-xl text-start outline-none transition-[background-color] duration-180 ease-out focus-visible:ring-2 focus-visible:ring-(--archive-focus-ring) focus-visible:ring-inset motion-reduce:transition-none [@media(hover:hover)]:hover:bg-primary/5`}
                  title={t(
                    item.target.kind === "internal"
                      ? "gameNews.openInternal"
                      : "gameNews.openExternal"
                  )}
                  onclick={() => openNewsTarget(item.target)}
                >
                  {@render newsText(item)}
                  <span class="sr-only"
                    >{item.target.kind === "internal"
                      ? t("gameNews.openInternal")
                      : `${t("gameNews.openExternal")} (${t("shared.shell.opensInNewWindow", "Opens in a new window")})`}</span
                  >
                </button>
                <a
                  class="btn btn-square btn-ghost btn-sm size-11 text-(--archive-text-muted)"
                  href={item.target.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${t("gameNews.openExternal")}: ${item.title} (${t("shared.shell.opensInNewWindow", "Opens in a new window")})`}
                  title={t("gameNews.openExternal")}
                >
                  <Icon icon="mdi:open-in-new" class="size-4" aria-hidden="true" />
                </a>
              {/if}
            </li>
          {/each}
        </ul>
        <nav class={GAME_NEWS_PAGINATION_CLASS} aria-label={t("gameNews.pagination")}>
          <button
            class="btn min-h-11"
            disabled={currentPage === 1}
            onclick={() => (page = currentPage - 1)}
            ><Icon icon="mdi:chevron-left" class="size-5 rtl:-scale-x-100" aria-hidden="true" />{t(
              "gameNews.previous"
            )}</button
          ><span class="text-sm text-(--archive-text-muted) tabular-nums"
            >{pageLabel(currentPage, totalPages)}</span
          ><button
            class="btn min-h-11"
            disabled={currentPage >= totalPages}
            onclick={() => (page = currentPage + 1)}
            >{t("gameNews.next")}<Icon
              icon="mdi:chevron-right"
              class="size-5 rtl:-scale-x-100"
              aria-hidden="true"
            /></button
          >
        </nav>
      {/if}
    {/await}
  </div>
</section>

{#if iframeUrl}
  <dialog
    bind:this={iframeDialog}
    class="modal"
    onclose={() => (iframeUrl = null)}
    onclick={(event) => event.target === iframeDialog && iframeDialog?.close()}
  >
    <div class="modal-box max-w-5xl p-2 sm:p-4">
      <iframe
        title={t("gameNews.internalFrameTitle")}
        src={iframeUrl}
        class="h-[75vh] w-full rounded-xl"
        sandbox="allow-scripts allow-forms allow-same-origin"
        referrerpolicy="no-referrer"
      ></iframe>
      <div class="modal-action">
        <button class="btn min-h-11" type="button" onclick={() => iframeDialog?.close()}
          >{t("shared.action.close")}</button
        >
      </div>
    </div>
  </dialog>
{/if}

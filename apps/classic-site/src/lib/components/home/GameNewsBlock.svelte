<!-- News not started yet is hidden unless the visitor shows spoilers. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Dialog, Tabs } from "@platform/ui-classic";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import { GAME_NEWS_TAGS, type GameNewsTag } from "#classic/domain/game-news.js";
  import type { GameNewsItem, GameNewsLoadResult } from "#content/lib/server/game-news.js";
  import { formatDisplayDateTime } from "#content/lib/time/date-time.js";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";

  type Props = {
    news: Promise<GameNewsLoadResult> | GameNewsLoadResult;
    t: I18nTranslator;
    uiLocale: string;
    showSpoiler: boolean;
    /** Prefix for element ids, unique on the page. */
    idPrefix?: string;
    pageSize?: number;
  };

  let { news, t, uiLocale, showSpoiler, idPrefix = "game-news", pageSize = 10 }: Props = $props();

  const dateTimeFormat = getDateTimeFormatContext();

  type SortField = "startAt" | "endAt";
  let tag = $state<string>("information");
  let sortField = $state<SortField>("startAt");
  let sortDirection = $state<"asc" | "desc">("desc");
  let page = $state(0);
  let dialogOpen = $state(false);
  let dialogItem = $state<GameNewsItem | null>(null);
  // Spoiler filtering compares against the time of the first render.
  const now = Date.now();

  const tabLabels: Record<GameNewsTag, string> = $derived({
    information: t("gameNewsTable.tab.information"),
    event: t("gameNewsTable.tab.event"),
    gacha: t("gameNewsTable.tab.gacha"),
    music: t("gameNewsTable.tab.music"),
    campaign: t("gameNewsTable.tab.campaign"),
    bug: t("gameNewsTable.tab.bug"),
    update: t("gameNewsTable.tab.update")
  });
  const tabs = $derived(GAME_NEWS_TAGS.map((value) => ({ value, label: tabLabels[value] })));

  const selectRows = (result: GameNewsLoadResult): GameNewsItem[] => {
    if (result.status !== "ready") return [];
    const direction = sortDirection === "asc" ? 1 : -1;
    return result.items
      .filter((item) => item.informationTag === tag && (showSpoiler || item.startAt < now))
      .sort((a, b) => ((a[sortField] ?? 0) - (b[sortField] ?? 0)) * direction);
  };

  const toggleSort = (field: SortField): void => {
    if (sortField === field) sortDirection = sortDirection === "asc" ? "desc" : "asc";
    else {
      sortField = field;
      sortDirection = "asc";
    }
    page = 0;
  };

  const openInternal = (item: GameNewsItem): void => {
    dialogItem = item;
    dialogOpen = true;
  };

  const ariaSort = (field: SortField): "ascending" | "descending" | "none" =>
    sortField === field ? (sortDirection === "asc" ? "ascending" : "descending") : "none";

  const rowsLabel = (from: number, to: number, count: number): string =>
    t("gameNewsTable.rows")
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{count}", String(count));
</script>

{#snippet sortHeader(field: SortField, label: string)}
  <th scope="col" aria-sort={ariaSort(field)} class="w-[200px] min-w-[200px]">
    <button
      type="button"
      class="inline-flex cursor-pointer items-center gap-1 font-medium"
      onclick={() => toggleSort(field)}
    >
      {label}
      <Icon
        icon={sortField === field && sortDirection === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
        class={sortField === field ? "size-4" : "size-4 opacity-0"}
        aria-hidden="true"
      />
    </button>
  </th>
{/snippet}

{#snippet message(text: string)}
  <tr>
    <td colspan="4" class="cv-cell--center cv-text-secondary h-[520px]"
      ><span role="status">{text}</span></td
    >
  </tr>
{/snippet}

<div class="cv-paper-container">
  <Tabs
    {tabs}
    bind:value={tag}
    onchange={() => (page = 0)}
    idPrefix={`${idPrefix}-tabs`}
    ariaLabel={t("gameNewsTable.categories")}
    variant="scrollable"
  />
</div>

<div
  class="cv-table-container cv-data-grid"
  role="tabpanel"
  id={`${idPrefix}-tabs-panel-${tag}`}
  aria-labelledby={`${idPrefix}-tabs-tab-${tag}`}
>
  <table class="cv-table cv-table--hover min-w-[700px] md:min-w-[1100px]">
    <thead>
      <tr>
        <th scope="col" class="w-[100px]">{t("gameNewsTable.action")}</th>
        {@render sortHeader("startAt", t("gameNewsTable.showFrom"))}
        <th scope="col" class="w-[150px] md:w-[600px]">{t("gameNewsTable.titleColumn")}</th>
        {@render sortHeader("endAt", t("gameNewsTable.showUntil"))}
      </tr>
    </thead>
    {#await news}
      <tbody aria-busy="true">
        {@render message(t("gameNewsTable.loading"))}
      </tbody>
    {:then result}
      {@const rows = selectRows(result)}
      {@const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))}
      {@const currentPage = Math.min(page, pageCount - 1)}
      {@const visible = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize)}
      <tbody>
        {#if result.status === "error"}
          {@render message(t("gameNewsTable.error"))}
        {:else if result.status === "unavailable"}
          {@render message(t("gameNewsTable.unavailable"))}
        {:else if visible.length === 0}
          {@render message(t("gameNewsTable.empty"))}
        {:else}
          {#each visible as item (item.id)}
            <tr>
              <td>
                {#if item.target.kind === "internal"}
                  <button
                    type="button"
                    class="cv-icon-button cv-icon-button--primary"
                    aria-label={`${t("gameNewsTable.open")}: ${item.title}`}
                    onclick={() => openInternal(item)}
                  >
                    <Icon icon="mdi:open-in-new" aria-hidden="true" />
                  </button>
                {:else if item.target.kind === "external"}
                  <a
                    class="cv-icon-button cv-icon-button--primary"
                    href={item.target.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${t("gameNewsTable.open")}: ${item.title} (${t("shared.shell.opensInNewWindow")})`}
                  >
                    <Icon icon="mdi:open-in-new" aria-hidden="true" />
                  </a>
                {/if}
              </td>
              <td class="whitespace-nowrap"
                >{formatDisplayDateTime(item.startAt, uiLocale, dateTimeFormat)}</td
              >
              <td>{item.title}</td>
              <td class="whitespace-nowrap"
                >{item.endAt === null
                  ? ""
                  : formatDisplayDateTime(item.endAt, uiLocale, dateTimeFormat)}</td
              >
            </tr>
          {/each}
        {/if}
      </tbody>
      {#if rows.length > 0}
        <tfoot>
          <tr>
            <td colspan="4" class="cv-cell--right">
              <nav
                class="inline-flex items-center gap-2"
                aria-label={t("gameNewsTable.pagination")}
              >
                <span class="cv-body2"
                  >{rowsLabel(
                    currentPage * pageSize + 1,
                    Math.min(rows.length, (currentPage + 1) * pageSize),
                    rows.length
                  )}</span
                >
                <button
                  type="button"
                  class="cv-icon-button"
                  aria-label={t("gameNewsTable.previousPage")}
                  disabled={currentPage === 0}
                  onclick={() => (page = currentPage - 1)}
                >
                  <Icon icon="mdi:chevron-left" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="cv-icon-button"
                  aria-label={t("gameNewsTable.nextPage")}
                  disabled={currentPage >= pageCount - 1}
                  onclick={() => (page = currentPage + 1)}
                >
                  <Icon icon="mdi:chevron-right" aria-hidden="true" />
                </button>
              </nav>
            </td>
          </tr>
        </tfoot>
      {/if}
    {:catch}
      <tbody>
        {@render message(t("gameNewsTable.error"))}
      </tbody>
    {/await}
  </table>
</div>

<Dialog bind:open={dialogOpen} title={dialogItem?.title ?? ""} maxWidth={false}>
  {#if dialogItem && dialogItem.target.kind === "internal"}
    <iframe
      title={dialogItem.title}
      src={dialogItem.target.url}
      class="block h-[480px] w-[300px] border-0 md:w-[600px]"
      sandbox="allow-scripts allow-forms allow-same-origin"
      referrerpolicy="no-referrer"
    ></iframe>
  {/if}
</Dialog>

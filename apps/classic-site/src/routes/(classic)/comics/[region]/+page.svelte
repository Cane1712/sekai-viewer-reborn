<script lang="ts">
  import "#classic/icons/routes/comics.js";
  import { goto, refreshAll } from "$app/navigation";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import {
    filterComicsByTitle,
    parseComicSortOrder,
    sortComicsById,
    type ComicItem
  } from "#content/lib/domain/comic.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import ComicPreviewDialog from "#classic/components/comic/ComicPreviewDialog.svelte";
  import ComicTile from "#classic/components/comic/ComicTile.svelte";
  import {
    comicLanguageLabels,
    comicLanguages,
    getComicLanguageImageURL,
    parseComicLanguage,
    type ComicLanguage
  } from "#classic/components/comic/comic-language.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  // The search, order and language live in the URL; the comics are filtered here, since the
  // loader returns them all.
  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const sortOrder = $derived(parseComicSortOrder(page.url.searchParams.get("sort_order")));
  const language = $derived(parseComicLanguage(page.url.searchParams.get("lang"), data.region));

  const list = new ClassicLocalList<ComicItem>({
    source: () => data.comics,
    view: (all) => sortComicsById(filterComicsByTitle(all, name), sortOrder),
    resetKey: () => `${name}:${sortOrder}`
  });

  /** The current URL with one parameter changed (dropped when `value` is null); back to page 1. */
  const withParam = (key: string, value: string | null): string => {
    const url = new URL(page.url.href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    url.searchParams.delete("page");
    return `${url.pathname}${url.search}`;
  };
  const navigate = (href: string): void => void goto(href, { reset: false });

  const selectLanguage = (next: ComicLanguage): void => {
    const url = new URL(page.url.href);
    url.searchParams.set("lang", next);
    void goto(`${url.pathname}${url.search}`, { reset: false });
  };

  const activeCount = $derived(name ? 1 : 0);
  let filterOpen = $state(false);
  const filterId = "comic-list-filter";

  let viewerOpen = $state(false);
  let viewerIndex = $state(0);
  const openComic = (comic: ComicItem): void => {
    viewerIndex = Math.max(0, list.filtered.indexOf(comic));
    viewerOpen = true;
  };

  // The credit line for the fan translations.
  type Credit = { href: string; icon: string; text: string };
  const credits: Partial<Record<ComicLanguage, { prefix?: string; links: Credit[] }>> = {
    fr: {
      prefix: "Yasito",
      links: [
        { href: "https://twitter.com/pjsekai_fra", icon: "mdi:twitter", text: "@pjsekai_fra" }
      ]
    },
    ru: {
      links: [
        { href: "https://vk.com/pjsekai_ru", icon: "mdi:vk", text: "Project SEKAI Russian Group" }
      ]
    },
    ua: {
      links: [
        {
          href: "https://www.youtube.com/channel/UCREl7H5eA6nqacplqY1rhhg",
          icon: "mdi:youtube",
          text: "Соняшниковий Секай"
        },
        { href: "https://t.me/sunflowersekai", icon: "mdi:telegram", text: "Соняшниковий Секай" }
      ]
    }
  };
  const credit = $derived(credits[language]);

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => name,
    (value) => navigate(withParam("name", value || null))
  );
</script>

<ClassicPage title={t("shared.nav.comic")} documentTitle={t("comic.documentTitle")}>
  <ListToolbar search={nameSearch} searchLabel={labels.search} clearLabel={labels.clearSearch}>
    {#snippet start()}
      <div class="cv-toggle-button-group" role="group" aria-label={t("comic.language")}>
        {#each comicLanguages as option (option)}
          <button
            type="button"
            class="cv-toggle-button"
            aria-pressed={option === language}
            onclick={() => {
              if (option !== language) selectLanguage(option);
            }}
          >
            <span class="cv-body1">{comicLanguageLabels[option]}</span>
          </button>
        {/each}
      </div>
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("comic.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        sortIcon
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.field.title}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={labels.search}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <SortSelectRow
      order={sortOrder}
      onorderchange={(order) => navigate(withParam("sort_order", order === "desc" ? "desc" : null))}
      {labels}
    />
    <FilterActions
      active={activeCount > 0}
      onreset={() => navigate(withParam("name", null))}
      {labels}
    />
  </FilterPanel>
  {#if credit}
    <div class="cv-alert cv-alert--info mb-2" role="note">
      <div class="cv-alert__icon" aria-hidden="true"><Icon icon="mdi:information-outline" /></div>
      <div class="cv-alert__message cv-body1">
        {t("comic.credit")}
        {#if credit.prefix}{credit.prefix} ({/if}{#each credit.links as link (link.href)}<a
            class="cv-link-plain inline-flex items-center gap-1 hover:underline"
            href={link.href}
            rel="noopener noreferrer"
            target="_blank"><Icon icon={link.icon} aria-hidden="true" />{link.text}</a
          >{/each}{#if credit.prefix}){/if}
      </div>
    </div>
  {/if}
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(comic) => comic.id ?? comic.assetbundleName ?? ""}
    columns={{ xs: 12, md: 4, lg: 3 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("comic.empty")}
    ariaLabel={t("comic.results")}
  >
    {#snippet item(comic)}
      <ComicTile
        {comic}
        imageSrc={getComicLanguageImageURL(comic.assetbundleName, language)}
        onOpen={() => openComic(comic)}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder centered />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

<ComicPreviewDialog
  bind:open={viewerOpen}
  bind:index={viewerIndex}
  comics={list.filtered}
  {language}
  labels={labels.viewer}
  openLabel={t("comic.previewOpenInNewWindow")}
/>

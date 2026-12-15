<script lang="ts">
  import "#classic/icons/routes/gachas.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { Switch } from "@platform/ui-classic";
  import { onMount, untrack } from "svelte";
  import { getGachaLogoAssetURL } from "#content/lib/assets/index.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import ActiveFilterBar, {
    type ActiveFilterChip
  } from "#classic/components/classic/ActiveFilterBar.svelte";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import DateRangeFilterRow from "#classic/components/classic/DateRangeFilterRow.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import IconFilterRow from "#classic/components/classic/IconFilterRow.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortToggle from "#classic/components/classic/SortToggle.svelte";
  import { characterFilterOptions, toggleValue } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import GachaGridCard from "#classic/components/gacha/GachaGridCard.svelte";
  import {
    GACHA_KINDS,
    GACHA_LIST_STATE_PARAMS,
    countGachaListFilters,
    resetGachaListFilters,
    toGachaListSearchParams,
    type GachaListEntry,
    type GachaListQuery,
    type GachaListSortBy
  } from "#classic/gacha-list-query.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    ONGOING_FIRST_PARAM,
    createDisplayFlagSync,
    keepExplicitOngoingFirst
  } from "#classic/list-display-flags.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const statusLabels = $derived({
    upcoming: t("gachaStatus.upcoming"),
    ongoing: t("gachaStatus.ongoing"),
    ended: t("gachaStatus.ended")
  });

  const listHref = $derived(resolve("/(classic)/gachas/[region]", { region: data.region }));
  const dataHref = $derived(resolve("/(classic)/gachas/[region]/data", { region: data.region }));
  const list = new ClassicRemoteList<GachaListEntry>({
    keyOf: (gacha) => gacha.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<GachaListEntry>(
        `${dataHref}?${toGachaListSearchParams(data.query, target)}`
      ),
    spoiler: () => data.query.spoiler
  });

  rememberListQuery({
    key: () => "content_site_gacha_list_query",
    params: GACHA_LIST_STATE_PARAMS
  });

  const listPath = (query: GachaListQuery): string => {
    const search = keepExplicitOngoingFirst(
      toGachaListSearchParams(query),
      page.url.searchParams,
      query.ongoingFirst
    ).toString();
    return `${listHref}${search ? `?${search}` : ""}`;
  };
  // A filter or sort change starts the list again from its first page.
  const navigateQuery = (overrides: Partial<GachaListQuery>): void => {
    void goto(listPath({ ...data.query, ...overrides }), { reset: false });
  };

  // The display settings live in the browser; the server orders and filters by the URL, so the
  // URL follows them. An `ongoing_first` written in the address wins for the visit and stays.
  const settings = getClassicSettings();
  const syncDisplayFlags = createDisplayFlagSync();
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
  $effect(() => {
    if (!mounted) return;
    const setting = {
      spoiler: settings.contentDisplay.showSpoilerContent,
      ongoingFirst: settings.contentDisplay.ongoingFirst
    };
    const url = page.url;
    untrack(() => {
      const target = syncDisplayFlags({
        explicitOngoingFirst: url.searchParams.has(ONGOING_FIRST_PARAM),
        query: data.query,
        setting
      });
      if (target)
        void goto(listPath({ ...data.query, ...target }), { replace: true, reset: false });
    });
  });

  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    return () => {
      active = false;
    };
  });
  const characterOptions = $derived(characterFilterOptions(characters));
  const kindOptions = $derived(
    GACHA_KINDS.map((kind) => ({ value: kind, label: t(`gacha.kind.${kind}`) }))
  );

  const activeCount = $derived(countGachaListFilters(data.query));
  const activeChips = $derived.by((): ActiveFilterChip[] => {
    const query = data.query;
    const chips: ActiveFilterChip[] = [];
    if (query.name) {
      chips.push({ key: "name", label: query.name, onremove: () => navigateQuery({ name: "" }) });
    }
    for (const kind of query.kinds) {
      chips.push({
        key: `kind:${kind}`,
        label: t(`gacha.kind.${kind}`),
        onremove: () => navigateQuery({ kinds: toggleValue(query.kinds, kind) })
      });
    }
    for (const id of query.pickupCharacters) {
      chips.push({
        key: `pickup:${id}`,
        label: characterOptions.find((option) => option.value === id)?.label ?? String(id),
        onremove: () => navigateQuery({ pickupCharacters: toggleValue(query.pickupCharacters, id) })
      });
    }
    if (query.startFrom !== null || query.startTo !== null) {
      chips.push({
        key: "start",
        label: `${t("gacha.filter.startAt")}: ${query.startFrom ?? ""} ~ ${query.startTo ?? ""}`,
        onremove: () => navigateQuery({ startFrom: null, startTo: null })
      });
    }
    if (query.ongoingOnly) {
      chips.push({
        key: "ongoing",
        label: t("gachaListFilterOngoing"),
        onremove: () => navigateQuery({ ongoingOnly: false })
      });
    }
    return chips;
  });
  const resetFilters = (): void => navigateQuery(resetGachaListFilters(data.query));

  const sortByOptions = $derived<{ value: GachaListSortBy; icon: string; label: string }[]>([
    { value: "id", icon: "mdi:pound", label: t("gacha.sort.id") },
    { value: "startAt", icon: "mdi:update", label: t("gacha.sort.startAt") },
    { value: "name", icon: "mdi:sort-alphabetical-variant", label: t("gacha.sort.name") }
  ]);

  let filterOpen = $state(false);
  const filterId = "gacha-list-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("shared.nav.gacha")} documentTitle={t("gacha.list.documentTitle")}>
  <ListToolbar
    search={nameSearch}
    searchLabel={t("gacha.filter.title")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      <SortToggle
        order={data.query.sortOrder}
        onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
        sortBy={data.query.sortBy}
        {sortByOptions}
        onsortbychange={(sortBy) => navigateQuery({ sortBy })}
        {labels}
      />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("gacha.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <ActiveFilterBar
    chips={activeChips}
    listLabel={t("listActiveFilters")}
    removeLabel={(label) => tf("listFilterRemove", { label })}
    clearAllLabel={t("listFilterClearAll")}
    onclearall={resetFilters}
  />
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={t("gacha.filter.title")}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={t("gacha.filter.title")}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <ChipFilterRow
      label={t("gacha.filter.kind")}
      options={kindOptions}
      selected={data.query.kinds}
      ontoggle={(kind) => navigateQuery({ kinds: toggleValue(data.query.kinds, kind) })}
    />
    <IconFilterRow
      label={t("gacha.filter.pickupCharacter")}
      align="start"
      options={characterOptions}
      selected={data.query.pickupCharacters}
      ontoggle={(id) =>
        navigateQuery({ pickupCharacters: toggleValue(data.query.pickupCharacters, id) })}
    />
    <DateRangeFilterRow
      label={t("gacha.filter.startAt")}
      from={data.query.startFrom}
      to={data.query.startTo}
      onchange={({ from, to }) => navigateQuery({ startFrom: from, startTo: to })}
      labels={{
        mode: t("classic.range.caption"),
        irrelevant: t("classic.range.irrelevant"),
        before: t("classic.range.before"),
        after: t("classic.range.after"),
        between: t("classic.range.between"),
        from: t("classic.range.from"),
        to: t("classic.range.to")
      }}
    />
    <FilterRow label={t("gachaListFilterOngoing")}>
      <Switch
        ariaLabel={t("gachaListFilterOngoing")}
        checked={data.query.ongoingOnly}
        onchange={(ongoingOnly: boolean) => navigateQuery({ ongoingOnly })}
      />
    </FilterRow>
    <FilterActions active={activeCount > 0} onreset={resetFilters} {labels} />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(gacha) => gacha.id}
    columns={{ xs: 12, sm: 6, md: 4, lg: 3 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("gacha.list.empty")}
    ariaLabel={t("gacha.list.results")}
  >
    {#snippet item(gacha)}
      <GachaGridCard
        name={gacha.name}
        contentKey={`gacha_name:${gacha.id}`}
        href={resolve("/(classic)/gacha/[region]/[id]", {
          region: data.region,
          id: String(gacha.id)
        })}
        logoSrc={gacha.assetbundleName
          ? getGachaLogoAssetURL(gacha.assetbundleName, data.region)
          : null}
        startAt={gacha.startAt}
        endAt={gacha.endAt}
        spoilerLabel={labels.spoiler}
        locale={text.locale}
        {statusLabels}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="45.71%" lines={["90%"]} />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

<script lang="ts">
  import "#classic/icons/routes/musics.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { Autocomplete, Select, Switch, TextField } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import { getMusicAssetServer, getMusicJacketAssetURL } from "#content/lib/assets/index.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { formatUnitFallbackLabel, unitCodeByMusicTag } from "#content/lib/domain/unit-profile.js";
  import { getCurrentListUrl } from "#content/lib/list-return.svelte.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import ActiveFilterBar, {
    type ActiveFilterChip
  } from "#classic/components/classic/ActiveFilterBar.svelte";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterChip from "#classic/components/classic/FilterChip.svelte";
  import FilterIconButton from "#classic/components/classic/FilterIconButton.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import ViewModeToggle from "#classic/components/classic/ViewModeToggle.svelte";
  import { characterIconURL, unitLogoURL } from "#classic/components/classic/filter-icons.js";
  import type { GridSizeOptions } from "#classic/components/classic/grid-size.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import MusicAgendaRow from "#classic/components/music/MusicAgendaRow.svelte";
  import MusicGridTile from "#classic/components/music/MusicGridTile.svelte";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import {
    clearMusicListFilters,
    countMusicListFilters,
    MUSIC_DIFFICULTIES,
    MUSIC_LEVEL_MAX,
    MUSIC_LEVEL_MIN,
    MUSIC_MV_TYPES,
    MUSIC_TAGS,
    musicTagLogoUnit,
    normalizeDateParam,
    toMusicListSearchParams,
    type MusicDifficultyName,
    type MusicListQueryState,
    type MusicListSortBy
  } from "#classic/music-list-query.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  type MusicListEntry = NonNullable<Awaited<PageData["catalogue"]>>["items"][number];
  type CreatorMeta = { composers: string[]; arrangers: string[]; lyricists: string[] };
  type OutsideCharacterOption = { id: number; name: string };

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const settings = getClassicSettings();
  const MUSIC_GRID_SIZE: GridSizeOptions = { xs: 12, sm: 6, md: 4, lg: 3 };
  const MUSIC_ROW_GRID_SIZE: GridSizeOptions = { xs: 12 };

  const listHref = $derived(resolve("/(classic)/musics/[region]", { region: data.region }));
  const dataHref = $derived(resolve("/(classic)/musics/[region]/data", { region: data.region }));
  const list = new ClassicRemoteList<MusicListEntry>({
    keyOf: (music) => music.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<MusicListEntry>(
        `${dataHref}?${toMusicListSearchParams(data.query, target)}`
      ),
    spoiler: () => data.query.spoiler
  });

  // The view has its own storage key below.
  rememberListQuery({
    key: () => "content_site_music_list_query",
    params: [
      "sort_by",
      "sort_order",
      "music_tag",
      "category",
      "composer",
      "arranger",
      "lyricist",
      "vocal_character",
      "outside_character"
    ],
    context: ["view"]
  });

  // The view is kept in the address (`?view=agenda`, changed through shallow routing) and in
  // localStorage.
  type MusicViewMode = "grid" | "agenda";
  const VIEW_STORAGE_KEY = "music-list-grid-view-type";
  const viewMode = $derived<MusicViewMode>(
    getCurrentListUrl().searchParams.get("view") === "agenda" ? "agenda" : "grid"
  );
  const setViewMode = (mode: MusicViewMode): void => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Private mode: the address still carries the view.
    }
    const url = new URL(getCurrentListUrl().href);
    if (mode === "grid") url.searchParams.delete("view");
    else url.searchParams.set("view", mode);
    void goto(url, { state: page.state, shallow: true, replace: true });
  };

  const listPath = (query: MusicListQueryState): string => {
    const search = toMusicListSearchParams(query);
    if (viewMode !== "grid") search.set("view", viewMode);
    const searchText = search.toString();
    return `${listHref}${searchText ? `?${searchText}` : ""}`;
  };
  // A filter or sort change starts the list again from its first page.
  const navigateQuery = (overrides: Partial<MusicListQueryState>): void => {
    void goto(listPath({ ...data.query, ...overrides }), { reset: false });
  };

  let mounted = $state(false);
  onMount(() => {
    mounted = true;
    if (!getCurrentListUrl().searchParams.has("view")) {
      let stored: string | null;
      try {
        stored = localStorage.getItem(VIEW_STORAGE_KEY);
      } catch {
        stored = null;
      }
      if (stored === "agenda") setViewMode("agenda");
    }
  });
  // The spoiler setting lives in the browser; the list follows it through `?spoiler=true`.
  $effect(() => {
    if (!mounted) return;
    const wanted = settings.contentDisplay.showSpoilerContent;
    if (wanted !== data.query.spoiler) {
      void goto(listPath({ ...data.query, spoiler: wanted }), { replace: true, reset: false });
    }
  });

  let characters = $state<MissionCharacterOption[]>([]);
  let unitNames = $state<Record<string, string>>({});
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    void Promise.resolve(data.unitProfiles).then((profiles) => {
      if (active) unitNames = profiles ?? {};
    });
    return () => {
      active = false;
    };
  });
  const characterName = (id: number): string => {
    const name = characters.find((character) => character.id === id)?.name;
    return name ? characterNameText(id, name) : `#${id}`;
  };

  // The Autocomplete options and the outside characters load when the panel first opens.
  let filterOpen = $state(false);
  // The filter guide is loaded on first use.
  let filterGuideRequested = $state(false);
  let filterGuideOpen = $state(false);
  const filterGuide = $derived({
    label: t("filterGuide.openLabel"),
    onclick: () => {
      filterGuideRequested = true;
      filterGuideOpen = true;
    }
  });
  const filterId = "music-list-filter";
  let filterMeta = $state<CreatorMeta | null>(null);
  let outsideCharacters = $state<OutsideCharacterOption[]>([]);
  let metaRequested = "";
  $effect(() => {
    if (!filterOpen) return;
    const key = `${data.region}|${data.query.spoiler}|${data.query.regionLimited}`;
    if (metaRequested === key) return;
    metaRequested = key;
    const search = new URLSearchParams({
      ...(data.query.spoiler ? { spoiler: "true" } : {}),
      ...(data.query.regionLimited ? { regionLimited: "true" } : {})
    });
    const metadataHref = resolve("/(classic)/musics/[region]/metadata", { region: data.region });
    void fetch(`${metadataHref}?${search}`)
      .then((response) => response.json())
      .then((body: { filterMeta?: CreatorMeta; outsideCharacters?: OutsideCharacterOption[] }) => {
        if (metaRequested !== key) return;
        filterMeta = body.filterMeta ?? null;
        outsideCharacters = body.outsideCharacters ?? [];
      })
      .catch(() => {
        if (metaRequested === key) metaRequested = "";
      });
  });

  const activeCount = $derived(countMusicListFilters(data.query));

  const tagLabel = (tag: string): string => {
    if (tag === "all" || tag === "other") return t(`music.tag.${tag}`);
    const unit = unitCodeByMusicTag[tag];
    return unit ? (unitNames[unit] ?? formatUnitFallbackLabel(unit)) : tag;
  };
  const selectedTag = $derived(data.query.tags[0] ?? "all");
  const toggleTag = (tag: string): void =>
    navigateQuery({ tags: tag === "all" || selectedTag === tag ? [] : [tag] });

  const mvTypeOptions = $derived(
    MUSIC_MV_TYPES.map((type) => ({ value: type, label: t(`music.categoryType.${type}`) }))
  );
  const categoryLabel = (category: string): string =>
    (MUSIC_MV_TYPES as readonly string[]).includes(category)
      ? t(`music.categoryType.${category}`)
      : category;
  const toggleIn = (values: readonly string[], value: string): string[] =>
    values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

  const creatorOptions = (values: readonly string[] | undefined) =>
    (values ?? []).map((value) => ({ value, label: value }));
  const creatorRows = $derived([
    {
      key: "composer" as const,
      label: t("music.composer"),
      options: creatorOptions(filterMeta?.composers)
    },
    {
      key: "arranger" as const,
      label: t("music.arranger"),
      options: creatorOptions(filterMeta?.arrangers)
    },
    {
      key: "lyricist" as const,
      label: t("music.lyricist"),
      options: creatorOptions(filterMeta?.lyricists)
    }
  ]);

  const difficultyLabel = (difficulty: string): string => {
    const key = `musicDifficulty.${difficulty}`;
    const label = t(key);
    return label === key ? difficulty : label;
  };
  const difficultyOptions = $derived([
    { value: "", label: t("music.filter.anyDifficulty") },
    ...MUSIC_DIFFICULTIES.map((difficulty) => ({
      value: difficulty,
      label: difficultyLabel(difficulty)
    }))
  ]);
  const levelOptions = $derived([
    { value: "", label: t("music.filter.anyLevel") },
    ...Array.from({ length: MUSIC_LEVEL_MAX - MUSIC_LEVEL_MIN + 1 }, (_, index) => {
      const level = String(MUSIC_LEVEL_MIN + index);
      return { value: level, label: level };
    })
  ]);
  const toLevel = (value: string): number | null => (value === "" ? null : Number(value));

  const activeChips = $derived.by((): ActiveFilterChip[] => {
    const query = data.query;
    const chips: ActiveFilterChip[] = [];
    const add = (key: string, label: string, onremove: () => void): void => {
      chips.push({ key, label, onremove });
    };
    for (const tag of query.tags) {
      add(`tag:${tag}`, tagLabel(tag), () =>
        navigateQuery({ tags: query.tags.filter((entry) => entry !== tag) })
      );
    }
    for (const category of query.categories) {
      add(`category:${category}`, categoryLabel(category), () =>
        navigateQuery({ categories: toggleIn(query.categories, category) })
      );
    }
    for (const id of query.vocalCharacter) {
      add(`vocal:${id}`, characterName(Number(id)), () =>
        navigateQuery({ vocalCharacter: toggleIn(query.vocalCharacter, id) })
      );
    }
    for (const id of query.outsideCharacter) {
      add(
        `outside:${id}`,
        outsideCharacters.find((character) => String(character.id) === id)?.name ??
          tf("music.outsideCharacter", { id }),
        () => navigateQuery({ outsideCharacter: toggleIn(query.outsideCharacter, id) })
      );
    }
    for (const row of creatorRows) {
      if (query[row.key]) {
        add(row.key, `${row.label}: ${query[row.key]}`, () => navigateQuery({ [row.key]: "" }));
      }
    }
    if (query.name) add("name", query.name, () => navigateQuery({ name: "" }));
    if (query.difficulty || query.levelMin !== null || query.levelMax !== null) {
      const levels =
        query.levelMin !== null || query.levelMax !== null
          ? ` ${query.levelMin ?? ""}~${query.levelMax ?? ""}`
          : "";
      add(
        "difficulty",
        `${query.difficulty ? difficultyLabel(query.difficulty) : t("music.filter.difficulty")}${levels}`,
        () => navigateQuery({ difficulty: "", levelMin: null, levelMax: null, hasAppend: false })
      );
    }
    if (query.level) {
      add("level", `${t("music.filter.difficulty")}: ${query.level}`, () =>
        navigateQuery({ level: "" })
      );
    }
    if (query.releasedFrom || query.releasedTo) {
      add(
        "released",
        `${t("music.filter.releaseDate")}: ${query.releasedFrom} ~ ${query.releasedTo}`,
        () => navigateQuery({ releasedFrom: "", releasedTo: "" })
      );
    }
    if (query.regionLimited) {
      add("regionLimited", t("musicListRegionLimitedOnlyLabel"), () =>
        navigateQuery({ regionLimited: false })
      );
    }
    return chips;
  });

  const sortByOptions = $derived<{ value: MusicListSortBy; label: string }[]>([
    { value: "id", label: t("music.sort.id") },
    { value: "publishedAt", label: t("music.sort.publishedAt") },
    { value: "title", label: t("music.sort.title") },
    ...MUSIC_DIFFICULTIES.map((difficulty) => ({
      value: difficulty,
      label: tf("music.sort.level", { difficulty: difficultyLabel(difficulty) })
    }))
  ]);

  const jacketSrc = (music: MusicListEntry): string | null =>
    music.assetBundleName
      ? getMusicJacketAssetURL(
          music.assetBundleName,
          getMusicAssetServer(data.region, music.availableRegions)
        )
      : null;
  const musicHref = (music: MusicListEntry): string =>
    resolve("/(classic)/music/[region]/[id]", { region: data.region, id: music.id });

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("shared.nav.music")} documentTitle={t("music.list.documentTitle")}>
  <ListToolbar
    search={nameSearch}
    searchLabel={t("music.filter.title")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      <ViewModeToggle
        value={viewMode}
        modes={["grid", "agenda"]}
        onchange={(mode) => setViewMode(mode === "agenda" ? "agenda" : "grid")}
        {labels}
      />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("music.count", { count: list.total })}</span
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
  <ActiveFilterBar
    chips={activeChips}
    listLabel={t("listActiveFilters")}
    removeLabel={(label) => tf("listFilterRemove", { label })}
    clearAllLabel={t("listFilterClearAll")}
    onclearall={() => navigateQuery(clearMusicListFilters(data.query))}
  />
  <FilterPanel open={filterOpen} id={filterId} guide={filterGuide} ariaLabel={labels.filter}>
    <FilterRow label={t("music.filter.tag")}>
      <div class="flex flex-wrap items-center gap-2" role="group">
        {#each MUSIC_TAGS as tag (tag)}
          {@const unit = musicTagLogoUnit(tag)}
          {#if unit}
            <FilterIconButton
              src={unitLogoURL(unit)}
              label={tagLabel(tag)}
              selected={selectedTag === tag}
              onclick={() => toggleTag(tag)}
            />
          {:else}
            <FilterChip
              label={tagLabel(tag)}
              selected={selectedTag === tag}
              onclick={() => toggleTag(tag)}
            />
          {/if}
        {/each}
      </div>
    </FilterRow>
    <ChipFilterRow
      label={t("music.filter.mvType")}
      options={mvTypeOptions}
      selected={data.query.categories}
      ontoggle={(type) => navigateQuery({ categories: toggleIn(data.query.categories, type) })}
    />
    <FilterRow label={labels.field.character} align="start">
      <div class="flex flex-wrap items-center gap-2" role="group">
        {#each characters as character (character.id)}
          <FilterIconButton
            src={characterIconURL(character.id)}
            label={characterName(character.id)}
            selected={data.query.vocalCharacter.includes(String(character.id))}
            onclick={() =>
              navigateQuery({
                vocalCharacter: toggleIn(data.query.vocalCharacter, String(character.id))
              })}
          />
        {/each}
        {#each outsideCharacters as character (character.id)}
          <FilterChip
            label={character.name}
            selected={data.query.outsideCharacter.includes(String(character.id))}
            onclick={() =>
              navigateQuery({
                outsideCharacter: toggleIn(data.query.outsideCharacter, String(character.id))
              })}
          />
        {/each}
      </div>
    </FilterRow>
    {#each creatorRows as row (row.key)}
      <FilterRow label={row.label}>
        <div class="w-[200px] max-w-full">
          <Autocomplete
            value={data.query[row.key] || null}
            options={row.options}
            label={row.label}
            hideLabel
            size="small"
            fullWidth
            noOptionsText={t("music.filter.noOptions")}
            clearLabel={t("music.filter.clear")}
            openLabel={t("music.filter.open")}
            closeLabel={t("music.filter.close")}
            onchange={(value) => navigateQuery({ [row.key]: value ?? "" })}
          />
        </div>
      </FilterRow>
    {/each}
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={t("music.filter.title")}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={t("music.filter.title")}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <FilterRow label={t("music.filter.difficulty")}>
      <div class="flex flex-wrap gap-2">
        <div class="min-w-[140px]">
          <Select
            label={t("music.filter.difficulty")}
            value={data.query.difficulty}
            options={difficultyOptions}
            size="small"
            onchange={(value: string) =>
              navigateQuery({
                difficulty: (MUSIC_DIFFICULTIES as readonly string[]).includes(value)
                  ? (value as MusicDifficultyName)
                  : "",
                hasAppend: false
              })}
          />
        </div>
        <div class="min-w-[110px]">
          <Select
            label={t("music.filter.levelMin")}
            value={data.query.levelMin === null ? "" : String(data.query.levelMin)}
            options={levelOptions}
            size="small"
            onchange={(value: string) => {
              const levelMin = toLevel(value);
              const levelMax = data.query.levelMax;
              navigateQuery(
                levelMin !== null && levelMax !== null && levelMin > levelMax
                  ? { levelMin, levelMax: levelMin }
                  : { levelMin }
              );
            }}
          />
        </div>
        <div class="min-w-[110px]">
          <Select
            label={t("music.filter.levelMax")}
            value={data.query.levelMax === null ? "" : String(data.query.levelMax)}
            options={levelOptions}
            size="small"
            onchange={(value: string) => {
              const levelMax = toLevel(value);
              const levelMin = data.query.levelMin;
              navigateQuery(
                levelMin !== null && levelMax !== null && levelMin > levelMax
                  ? { levelMin: levelMax, levelMax }
                  : { levelMax }
              );
            }}
          />
        </div>
      </div>
    </FilterRow>
    <FilterRow label={t("music.filter.releaseDate")}>
      <div class="flex flex-wrap gap-2">
        <TextField
          type="date"
          size="small"
          label={t("music.filter.releasedFrom")}
          value={data.query.releasedFrom}
          max={data.query.releasedTo || undefined}
          onchange={(event: Event) =>
            navigateQuery({
              releasedFrom: normalizeDateParam((event.currentTarget as HTMLInputElement).value)
            })}
        />
        <TextField
          type="date"
          size="small"
          label={t("music.filter.releasedTo")}
          value={data.query.releasedTo}
          min={data.query.releasedFrom || undefined}
          onchange={(event: Event) =>
            navigateQuery({
              releasedTo: normalizeDateParam((event.currentTarget as HTMLInputElement).value)
            })}
        />
      </div>
    </FilterRow>
    {#if data.region !== "jp"}
      <FilterRow label={t("music.filter.regionLimited")}>
        <Switch
          checked={data.query.regionLimited}
          ariaLabel={t("musicListRegionLimitedOnlyLabel")}
          label={t("musicListRegionLimitedOnlyLabel")}
          onchange={(regionLimited) => navigateQuery({ regionLimited })}
        />
      </FilterRow>
    {/if}
    <SortSelectRow
      order={data.query.sortOrder}
      onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
      sortBy={data.query.sortBy}
      {sortByOptions}
      onsortbychange={(sortBy) => navigateQuery({ sortBy })}
      {labels}
    />
    <FilterActions
      active={activeCount > 0}
      onapply={() => (filterOpen = false)}
      onreset={() => navigateQuery(clearMusicListFilters(data.query))}
      {labels}
    />
  </FilterPanel>
  {#await data.regionDataNotReady then notReady}
    {#if notReady}
      <div class="cv-alert cv-alert--warning my-2" role="status">
        <div class="cv-alert__message">{t("musicListRegionDataNotReady")}</div>
      </div>
    {/if}
  {/await}
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(music) => music.id}
    columns={viewMode === "agenda" ? MUSIC_ROW_GRID_SIZE : MUSIC_GRID_SIZE}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("music.list.empty")}
    ariaLabel={t("music.list.results")}
  >
    {#snippet item(music)}
      {#if viewMode === "agenda"}
        <MusicAgendaRow
          href={musicHref(music)}
          title={music.title}
          contentKey={`music_titles:${music.id}`}
          jacketSrc={jacketSrc(music)}
          publishedAt={music.publishedAt}
          difficultyLevels={music.difficultyLevels}
          categoryLabels={music.categories.map(categoryLabel)}
          vocals={music.vocals}
          spoilerLabel={labels.spoiler}
          {characterName}
          outsideCharacterFallback={(id) => tf("music.outsideCharacter", { id })}
        />
      {:else}
        <MusicGridTile
          href={musicHref(music)}
          title={music.title}
          contentKey={`music_titles:${music.id}`}
          jacketSrc={jacketSrc(music)}
          publishedAt={music.publishedAt}
          categoryLabels={music.categories.map(categoryLabel)}
          spoilerLabel={labels.spoiler}
          regionLimitedLabel={music.regionLimited ? t("musicRegionLimitedLabel") : null}
        />
      {/if}
    {/snippet}
    {#snippet placeholder()}
      {#if viewMode === "agenda"}
        <div class="cv-paper cv-elevation-1 mx-auto block p-[4%] md:max-w-[80%] md:p-[2%]">
          <div class="grid grid-cols-12 items-center gap-2">
            <div class="col-span-3 sm:col-span-2 md:col-span-1">
              <div class="cv-skeleton cv-skeleton--rectangular size-24"></div>
            </div>
            <div class="col-span-3 sm:col-span-2">
              <span class="cv-skeleton cv-skeleton--text cv-body1 block w-3/5"></span>
            </div>
            <div class="col-span-4 sm:col-span-3">
              <span class="cv-skeleton cv-skeleton--text cv-body1 block w-3/5"></span>
            </div>
            <div class="col-span-2">
              <span class="cv-skeleton cv-skeleton--text cv-body1 block w-3/5"></span>
            </div>
          </div>
        </div>
      {:else}
        <CardPlaceholder ratio="100%" lines={["90%", "40%"]} />
      {/if}
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

{#if filterGuideRequested}
  {#await import("#classic/components/classic/FilterGuideDialog.svelte") then { default: FilterGuideDialog }}
    <FilterGuideDialog bind:open={filterGuideOpen} list="musics" {t} />
  {/await}
{/if}

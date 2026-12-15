<script lang="ts">
  import "#classic/icons/routes/events.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { Radio, TextField } from "@platform/ui-classic";
  import { untrack } from "svelte";
  import { getEventLogoAssetURL } from "#content/lib/assets/index.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import { getContentDisplaySettings } from "#content/lib/settings/content-display.js";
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
  import SortToggle from "#classic/components/classic/SortToggle.svelte";
  import {
    attributeFilterOptions,
    characterFilterOptions,
    toggleValue,
    unitFilterOptions
  } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import EventGridCard from "#classic/components/event/EventGridCard.svelte";
  import {
    countEventListFilters,
    DEFAULT_EVENT_LIST_QUERY,
    EVENT_FILTER_UNITS,
    EVENT_SUPPORT_UNITS,
    EVENT_TYPES,
    toEventListSearchParams,
    type EventListEntry,
    type EventListQuery,
    type InclExcl,
    type ListSortBy
  } from "#classic/event-list-query.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    createDisplayFlagSync,
    keepExplicitOngoingFirst,
    ONGOING_FIRST_PARAM
  } from "#classic/list-display-flags.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const statusLabels = $derived({
    upcoming: t("eventStatus.upcoming"),
    ongoing: t("eventStatus.ongoing"),
    ended: t("eventStatus.ended")
  });
  const labels = $derived(createClassicLabels(t, tf));
  const display = (() => {
    try {
      return getContentDisplaySettings();
    } catch {
      return undefined;
    }
  })();

  const dataHref = $derived(resolve("/(classic)/events/[region]/data", { region: data.region }));
  const list = new ClassicRemoteList<EventListEntry>({
    keyOf: (event) => event.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<EventListEntry>(
        `${dataHref}?${toEventListSearchParams(data.query, target)}`
      ),
    spoiler: () => data.query.spoiler
  });

  rememberListQuery({
    key: () => "content_site_event_list_query",
    params: [
      "sort_by",
      "sort_order",
      "name",
      "event_type",
      "start_from",
      "start_to",
      "unit_type",
      "unit",
      "key_story",
      "event_music",
      "bonus_attr",
      "bonus_character",
      "support_unit"
    ]
  });

  const listPath = (query: EventListQuery): string => {
    const search = keepExplicitOngoingFirst(
      toEventListSearchParams(query),
      page.url.searchParams,
      query.ongoingFirst
    ).toString();
    return `${resolve("/(classic)/events/[region]", { region: data.region })}${search ? `?${search}` : ""}`;
  };
  // A filter or sort change starts the list again from its first page.
  const navigateQuery = (overrides: Partial<EventListQuery>): void => {
    void goto(listPath({ ...data.query, ...overrides }), { reset: false });
  };

  // The display settings live in the browser; the server orders and filters by the URL, so the
  // URL follows them. An `ongoing_first` written in the address wins for the visit and stays
  // (`list-display-flags.ts`). The URL is tracked too, so a query restored from memory, which
  // replaces the URL, gets the flags again.
  const syncDisplayFlags = createDisplayFlagSync();
  $effect(() => {
    if (!display) return;
    const setting = { spoiler: display.showSpoilerContent, ongoingFirst: display.ongoingFirst };
    const url = page.url;
    untrack(() => {
      const target = syncDisplayFlags({
        explicitOngoingFirst: url.searchParams.has(ONGOING_FIRST_PARAM),
        query: data.query,
        setting
      });
      if (!target) return;
      void goto(listPath({ ...data.query, ...target }), {
        replace: true,
        reset: false
      });
    });
  });

  let characters = $state<MissionCharacterOption[]>([]);
  let units = $state<{ unit: string; name: string }[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    void Promise.resolve(data.units).then((items) => {
      if (active) units = items ?? [];
    });
    return () => {
      active = false;
    };
  });

  const unitName = (unit: string): string =>
    units.find((entry) => entry.unit === unit)?.name ?? unit;
  const characterOptions = $derived(characterFilterOptions(characters));
  const unitOptions = $derived(
    unitFilterOptions(EVENT_FILTER_UNITS.map((unit) => ({ unit, name: unitName(unit) })))
  );
  const supportUnitOptions = $derived(
    unitFilterOptions(EVENT_SUPPORT_UNITS.map((unit) => ({ unit, name: unitName(unit) })))
  );
  const attributeOptions = $derived(
    attributeFilterOptions({
      cute: t("cute"),
      mysterious: t("mysterious"),
      cool: t("cool"),
      happy: t("happy"),
      pure: t("pure")
    })
  );
  const typeLabel = (type: string | null): string =>
    type && (EVENT_TYPES as readonly string[]).includes(type) ? t(`event.type.${type}`) : "";
  const typeOptions = $derived(
    EVENT_TYPES.map((type) => ({ value: type, label: typeLabel(type) }))
  );

  // The filter panel edits a draft; Apply puts it in the URL and closes the panel.
  type Draft = Omit<EventListQuery, "sortBy" | "sortOrder" | "spoiler" | "ongoingFirst">;
  const toDraft = (query: EventListQuery): Draft => ({
    name: query.name,
    eventTypes: [...query.eventTypes],
    startFrom: query.startFrom,
    startTo: query.startTo,
    unitType: query.unitType,
    units: [...query.units],
    keyStory: query.keyStory,
    eventMusic: query.eventMusic,
    bonusAttrs: [...query.bonusAttrs],
    bonusCharacters: [...query.bonusCharacters],
    supportUnits: [...query.supportUnits]
  });
  let draft = $derived<Draft>(toDraft(data.query));
  const editDraft = (patch: Partial<Draft>): void => {
    draft = { ...draft, ...patch };
  };
  const draftChanged = $derived(JSON.stringify(draft) !== JSON.stringify(toDraft(data.query)));
  const draftNotEmpty = $derived(
    countEventListFilters({ ...DEFAULT_EVENT_LIST_QUERY, ...draft }) > 0
  );
  const activeCount = $derived(countEventListFilters(data.query));
  const activeChips = $derived.by((): ActiveFilterChip[] => {
    const query = data.query;
    const chips: ActiveFilterChip[] = [];
    function many<V>(
      key: string,
      values: readonly V[],
      label: (value: V) => string,
      remove: (rest: V[]) => Partial<EventListQuery>
    ): void {
      for (const value of values) {
        chips.push({
          key: `${key}:${String(value)}`,
          label: label(value),
          onremove: () => navigateQuery(remove(values.filter((other) => other !== value)))
        });
      }
    }
    function optionLabel<V>(options: readonly { value: V; label: string }[], value: V): string {
      return options.find((option) => option.value === value)?.label ?? String(value);
    }
    if (query.name) {
      chips.push({ key: "name", label: query.name, onremove: () => navigateQuery({ name: "" }) });
    }
    many("type", query.eventTypes, typeLabel, (eventTypes) => ({ eventTypes }));
    if (query.startFrom !== null || query.startTo !== null) {
      chips.push({
        key: "start",
        label: `${t("event.filter.startAt")}: ${query.startFrom ?? ""} ~ ${query.startTo ?? ""}`,
        onremove: () => navigateQuery({ startFrom: null, startTo: null })
      });
    }
    if (query.unitType) {
      chips.push({
        key: "unitType",
        label: optionLabel(unitTypeOptions, query.unitType),
        onremove: () => navigateQuery({ unitType: null })
      });
    }
    many("unit", query.units, unitName, (units) => ({ units }));
    for (const [key, value, caption] of [
      ["keyStory", query.keyStory, t("event.filter.keyStory")],
      ["eventMusic", query.eventMusic, t("event.filter.newlyWrittenSong")]
    ] as const) {
      if (value !== "both") {
        chips.push({
          key,
          label: `${caption}: ${optionLabel(inclExclOptions, value)}`,
          onremove: () => navigateQuery({ [key]: "both" })
        });
      }
    }
    many(
      "attr",
      query.bonusAttrs,
      (attr) => optionLabel(attributeOptions, attr),
      (bonusAttrs) => ({ bonusAttrs })
    );
    many(
      "character",
      query.bonusCharacters,
      (id) => optionLabel(characterOptions, id),
      (bonusCharacters) => ({ bonusCharacters })
    );
    many("supportUnit", query.supportUnits, unitName, (supportUnits) => ({ supportUnits }));
    return chips;
  });

  let filterOpen = $state(false);
  const filterId = "event-list-filter";

  const apply = (): void => {
    const next = { ...draft };
    // A support unit only narrows Virtual Singer bonuses.
    if (!next.bonusCharacters.some((id) => id >= 21)) next.supportUnits = [];
    filterOpen = false;
    navigateQuery(next);
  };

  const sortByOptions = $derived<{ value: ListSortBy; icon: string; label: string }[]>([
    { value: "id", icon: "mdi:pound", label: t("event.sort.id") },
    { value: "startAt", icon: "mdi:update", label: t("event.sort.startAt") },
    { value: "name", icon: "mdi:sort-alphabetical-variant", label: t("event.sort.name") }
  ]);

  const inclExclOptions = $derived<{ value: InclExcl; label: string }[]>([
    { value: "both", label: t("event.filter.both") },
    { value: "incl", label: t("event.filter.incl") },
    { value: "excl", label: t("event.filter.excl") }
  ]);
  const unitTypeOptions = $derived([
    { value: "", label: t("event.filter.both") },
    { value: "event", label: t("event.filter.unitType.event") },
    { value: "eventStory", label: t("event.filter.unitType.eventStory") },
    { value: "eventStoryMain", label: t("event.filter.unitType.eventStoryMain") }
  ]);

  // The toolbar's search (lg and up) applies the title as it is typed; the filter panel's title
  // field (phones) stays part of the draft.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

{#snippet radioRow(
  label: string,
  name: string,
  options: { value: string; label: string }[],
  value: string,
  onchange: (value: string) => void
)}
  <FilterRow {label} labelSpan={2}>
    <div class="flex flex-wrap" role="radiogroup" aria-label={label}>
      {#each options as option (option.value)}
        <Radio
          {name}
          value={option.value}
          label={option.label}
          checked={value === option.value}
          onchange={() => onchange(option.value)}
        />
      {/each}
    </div>
  </FilterRow>
{/snippet}

<ClassicPage title={t("shared.nav.event")} documentTitle={t("event.list.documentTitle")}>
  <ListToolbar
    search={nameSearch}
    searchLabel={t("event.filter.title")}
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
          >{tf("event.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <!-- Game news, which the drawer does not list. -->
      <a
        href={resolve("/(classic)/news/[region]", { region: data.region })}
        class="cv-icon-button"
        aria-label={t("homePage.gameNews")}
        title={t("homePage.gameNews")}
      >
        <Icon icon="mdi:newspaper-variant-outline" width="24" height="24" aria-hidden="true" />
      </a>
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
    onclearall={() => navigateQuery(toDraft(DEFAULT_EVENT_LIST_QUERY))}
  />
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <!-- From lg up the search is in the toolbar row, where it applies as it is typed. -->
    <div class="lg:hidden">
      <FilterRow label={t("event.filter.title")} labelSpan={2}>
        <div class="max-w-xs" style:min-width="200px">
          <TextField
            value={draft.name}
            size="small"
            fullWidth
            aria-label={t("event.filter.title")}
            oninput={(event: Event) =>
              editDraft({ name: (event.currentTarget as HTMLInputElement).value })}
            onkeydown={(event: KeyboardEvent) => {
              if (event.key === "Enter") apply();
            }}
          />
        </div>
      </FilterRow>
    </div>
    <ChipFilterRow
      label={t("event.filter.type")}
      labelSpan={2}
      options={typeOptions}
      selected={draft.eventTypes}
      ontoggle={(type) => editDraft({ eventTypes: toggleValue(draft.eventTypes, type) })}
    />
    <DateRangeFilterRow
      label={t("event.filter.startAt")}
      labelSpan={2}
      from={draft.startFrom}
      to={draft.startTo}
      onchange={({ from, to }) => editDraft({ startFrom: from, startTo: to })}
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
    {@render radioRow(
      t("event.filter.unitType.caption"),
      "event-unit-type",
      unitTypeOptions,
      draft.unitType ?? "",
      (value) => editDraft({ unitType: (value || null) as Draft["unitType"] })
    )}
    <IconFilterRow
      label={t("event.filter.unit")}
      labelSpan={2}
      options={unitOptions}
      selected={draft.units}
      ontoggle={(unit) => editDraft({ units: toggleValue(draft.units, unit) })}
    />
    {@render radioRow(
      t("event.filter.keyStory"),
      "event-key-story",
      inclExclOptions,
      draft.keyStory,
      (value) => editDraft({ keyStory: value as InclExcl })
    )}
    {@render radioRow(
      t("event.filter.newlyWrittenSong"),
      "event-music",
      inclExclOptions,
      draft.eventMusic,
      (value) => editDraft({ eventMusic: value as InclExcl })
    )}
    <IconFilterRow
      label={t("event.filter.boostAttribute")}
      labelSpan={2}
      options={attributeOptions}
      selected={draft.bonusAttrs}
      ontoggle={(attr) => editDraft({ bonusAttrs: toggleValue(draft.bonusAttrs, attr) })}
    />
    <IconFilterRow
      label={t("event.filter.boostCharacters")}
      labelSpan={2}
      align="start"
      options={characterOptions}
      selected={draft.bonusCharacters}
      ontoggle={(id) => editDraft({ bonusCharacters: toggleValue(draft.bonusCharacters, id) })}
    />
    {#if draft.bonusCharacters.some((id) => id >= 21)}
      <IconFilterRow
        label={t("event.filter.supportUnit")}
        labelSpan={2}
        options={supportUnitOptions}
        selected={draft.supportUnits}
        ontoggle={(unit) => editDraft({ supportUnits: toggleValue(draft.supportUnits, unit) })}
      />
    {/if}
    <FilterActions
      onapply={apply}
      onreset={() => (draft = toDraft(data.query))}
      active={draftChanged}
      labels={{ apply: labels.apply, reset: t("event.filter.resetChanges") }}
    >
      {#snippet extra()}
        <button
          type="button"
          class="cv-button cv-button--contained cv-button--secondary"
          disabled={!draftNotEmpty}
          onclick={() => (draft = toDraft(DEFAULT_EVENT_LIST_QUERY))}
        >
          <span class="cv-button__start-icon" aria-hidden="true"
            ><Icon icon="mdi:notification-clear-all" /></span
          >
          {t("event.filter.clear")}
        </button>
      {/snippet}
    </FilterActions>
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(event) => event.id}
    columns={{ xs: 12, sm: 6, md: 4, lg: 3 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("event.list.empty")}
    ariaLabel={t("event.list.results")}
  >
    {#snippet item(event)}
      <EventGridCard
        name={event.name}
        contentKey={`event_name:${event.id}`}
        href={resolve("/(classic)/event/[region]/[id]", {
          region: data.region,
          id: String(event.id)
        })}
        logoSrc={event.assetbundleName
          ? getEventLogoAssetURL(event.assetbundleName, data.region)
          : null}
        typeLabel={typeLabel(event.eventType)}
        startAt={event.startAt}
        aggregateAt={event.aggregateAt}
        spoilerLabel={labels.spoiler}
        locale={text.locale}
        {statusLabels}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="50%" lines={["90%", "40%"]} />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

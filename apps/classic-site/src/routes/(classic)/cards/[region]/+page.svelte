<script lang="ts">
  import "#classic/icons/routes/cards.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { Dialog, Select, Switch } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import {
    DEFAULT_CARD_LIST_VIEW_MODE,
    getCardListViewFromSearchParams,
    type CardListViewMode
  } from "#content/lib/card-list-view.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import { UNIT_CODE_ORDER, formatUnitFallbackLabel } from "#content/lib/domain/unit-profile.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import {
    CARD_LIST_RARITIES,
    CARD_LIST_SKILLS,
    CARD_LIST_STATE_PARAMS,
    CARD_LIST_SUPPLY_TYPES,
    CARD_LIST_SUPPORT_UNITS,
    countCardListFilters,
    resetCardListFilters,
    toCardListSearchParams,
    type CardListQueryState,
    type CardListSortBy
  } from "#classic/card-list-query.js";
  import CardListTile from "#classic/components/card/CardListTile.svelte";
  import ActiveFilterBar, {
    type ActiveFilterChip
  } from "#classic/components/classic/ActiveFilterBar.svelte";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import IconFilterRow from "#classic/components/classic/IconFilterRow.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import ViewModeToggle from "#classic/components/classic/ViewModeToggle.svelte";
  import {
    attributeFilterOptions,
    characterFilterOptions,
    rarityStarURL,
    toggleValue,
    unitFilterOptions,
    type IconFilterOption
  } from "#classic/components/classic/filter-icons.js";
  import type { GridSizeOptions } from "#classic/components/classic/grid-size.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  type CardListItem = NonNullable<Awaited<PageData["catalogue"]>>["items"][number];

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const listHref = $derived(resolve("/(classic)/cards/[region]", { region: data.region }));
  const dataHref = $derived(resolve("/(classic)/cards/[region]/data", { region: data.region }));

  const list = new ClassicRemoteList<CardListItem>({
    keyOf: (card) => card.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<CardListItem>(`${dataHref}?${toCardListSearchParams(data.query, target)}`),
    spoiler: () => data.query.spoiler
  });

  let characters = $state<MissionCharacterOption[]>([]);
  let unitNames = $state<Record<string, string>>({});
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    void Promise.resolve(data.unitNames).then((names) => {
      if (active) unitNames = names ?? {};
    });
    return () => {
      active = false;
    };
  });

  const characterNameById = $derived(
    new Map(characters.map((chara) => [chara.id, characterNameText(chara.id, chara.name)]))
  );
  const characterOptions = $derived(characterFilterOptions(characters));
  const unitName = (unit: string): string => unitNames[unit] ?? formatUnitFallbackLabel(unit);
  const unitOptions = $derived(
    unitFilterOptions(UNIT_CODE_ORDER.map((unit) => ({ unit, name: unitName(unit) })))
  );
  const supportUnitOptions = $derived<IconFilterOption<string>[]>(
    unitFilterOptions(
      CARD_LIST_SUPPORT_UNITS.map((unit) => ({
        unit,
        name: unitName(unit === "none" ? "piapro" : unit)
      }))
    )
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
  const skillOptions = $derived(
    CARD_LIST_SKILLS.map((skill) => ({ value: skill, label: t(`card.skill.${skill}`) }))
  );
  const rarityOptions = $derived(
    CARD_LIST_RARITIES.map((rarity) => ({ value: rarity, label: t(`cardRarity.${rarity}`) }))
  );
  const supplyOptions = $derived(
    CARD_LIST_SUPPLY_TYPES.map((type) => ({ value: type, label: t(`card.supply.${type}`) }))
  );
  const sortByOptions = $derived<{ value: CardListSortBy; label: string }[]>([
    { value: "id", label: labels.field.id },
    { value: "rarity", label: labels.field.rarity },
    { value: "releaseAt", label: labels.field.startAt },
    { value: "power", label: t("card.power") },
    { value: "prefix", label: t("card.sort.prefix") }
  ]);

  const viewMode = $derived<CardListViewMode>(
    getCardListViewFromSearchParams(page.url.searchParams) ?? DEFAULT_CARD_LIST_VIEW_MODE
  );
  const gridSizes: Record<CardListViewMode, GridSizeOptions> = {
    grid: { xs: 12, sm: 6, md: 4, lg: 3 },
    agenda: { xs: 12, md: 6 },
    comfy: { xs: 12, sm: 6, md: 3 }
  };

  const listPath = (query: CardListQueryState, view: CardListViewMode = viewMode): string => {
    const params = toCardListSearchParams(query);
    if (view !== DEFAULT_CARD_LIST_VIEW_MODE) params.set("view", view);
    const search = params.toString();
    return `${listHref}${search ? `?${search}` : ""}`;
  };
  // The filter panel's selections are pending until Apply. Changes made outside it
  // (search, removing an active filter chip, the event bonus) go to the URL at once, each on
  // top of the last so no quick click is lost. A changed query starts the list again.
  const draft = new QueryDraft<CardListQueryState>(
    () => data.query,
    (query) => goto(listPath(query), { reset: false })
  );
  const navigateQuery = draft.commit;
  const pending = $derived(draft.current);
  const changeView = (view: CardListViewMode): void => {
    void goto(listPath(draft.committed, view), { reset: false });
  };

  const activeCount = $derived(countCardListFilters(draft.committed));
  type ChipListKey = "unit" | "skill" | "type" | "attr" | "rarity" | "supportUnit";
  const activeChips = $derived.by((): ActiveFilterChip[] => {
    const query = draft.committed;
    const chips: ActiveFilterChip[] = [];
    const optionLabel = (options: readonly { value: string; label: string }[], value: string) =>
      options.find((option) => option.value === value)?.label ?? value;
    const many = (key: ChipListKey, label: (value: string) => string): void => {
      for (const value of query[key]) {
        chips.push({
          key: `${key}:${value}`,
          label: label(value),
          onremove: () =>
            navigateQuery(
              key === "unit"
                ? unitToggle(draft.committed, value)
                : { [key]: draft.committed[key].filter((other) => other !== value) }
            )
        });
      }
    };
    if (query.name) {
      chips.push({ key: "name", label: query.name, onremove: () => navigateQuery({ name: "" }) });
    }
    many("unit", unitName);
    for (const id of query.character) {
      chips.push({
        key: `character:${id}`,
        label: characterNameById.get(Number(id)) ?? id,
        onremove: () => navigateQuery(characterToggle(draft.committed, Number(id)))
      });
    }
    many("supportUnit", (unit) =>
      optionLabel(
        supportUnitOptions.map((option) => ({ value: option.value, label: option.label })),
        unit
      )
    );
    many("attr", (attr) => optionLabel(attributeOptions, attr));
    many("skill", (skill) => optionLabel(skillOptions, skill));
    many("rarity", (rarity) => optionLabel(rarityOptions, rarity));
    many("type", (type) => optionLabel(supplyOptions, type));
    if (query.has3dmvCutIn) {
      chips.push({
        key: "cutIn",
        label: t("card.specialCutIn"),
        onremove: () => navigateQuery({ has3dmvCutIn: false })
      });
    }
    return chips;
  });

  // Choosing a unit selects (or clears) all of its characters.
  const unitToggle = (base: CardListQueryState, unit: string): Partial<CardListQueryState> => {
    const members = characters
      .filter((chara) => chara.unit === unit)
      .map((chara) => String(chara.id));
    return base.unit.includes(unit)
      ? {
          unit: base.unit.filter((entry) => entry !== unit),
          character: base.character.filter((id) => !members.includes(id))
        }
      : {
          unit: [...base.unit, unit],
          character: [...new Set([...base.character, ...members])]
        };
  };
  const characterToggle = (base: CardListQueryState, id: number): Partial<CardListQueryState> => {
    const character = toggleValue(base.character.map(Number), id).map(String);
    // The support unit row only applies while a Virtual Singer is chosen.
    const keepSupport = character.some((value) => Number(value) >= 21);
    return { character, supportUnit: keepSupport ? base.supportUnit : [] };
  };
  const toggleUnit = (unit: string): void => draft.stage(unitToggle(draft.current, unit));
  const selectedCharacters = $derived(pending.character.map(Number));
  const toggleCharacter = (id: number): void => draft.stage(characterToggle(draft.current, id));
  const showSupportUnits = $derived(selectedCharacters.some((id) => id >= 21));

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
  const filterId = "card-list-filter";

  // "Apply Event Bonuses" takes the chosen event's 50% bonus attribute and characters.
  type EventOption = { id: number; name: string };
  let eventDialogOpen = $state(false);
  let eventOptions = $state<EventOption[] | null>(null);
  let eventId = $state<string>("");
  let eventBusy = $state(false);
  let eventError = $state(false);
  const eventHref = $derived(
    resolve("/(classic)/cards/[region]/event-bonus", { region: data.region })
  );
  // The events and a bonus request in flight belong to one region: another region closes the
  // dialog and starts it afresh, and a late answer for the previous one is dropped.
  $effect(() => {
    void data.region;
    eventDialogOpen = false;
    eventOptions = null;
    eventId = "";
    eventBusy = false;
    eventError = false;
  });
  const openEventDialog = async (): Promise<void> => {
    eventDialogOpen = true;
    if (eventOptions) return;
    const region = data.region;
    eventError = false;
    try {
      const response = await fetch(eventHref);
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { events: EventOption[]; currentId: number | null };
      if (region !== data.region) return;
      eventOptions = body.events;
      eventId = String(body.currentId ?? body.events[0]?.id ?? "");
    } catch {
      if (region === data.region) eventError = true;
    }
  };
  const applyEventBonus = async (): Promise<void> => {
    if (!eventId) return;
    const region = data.region;
    eventBusy = true;
    eventError = false;
    try {
      const response = await fetch(`${eventHref}?event=${encodeURIComponent(eventId)}`);
      if (!response.ok) throw new Error(String(response.status));
      const bonus = (await response.json()) as {
        attr: string | null;
        characterIds: number[];
        supportUnits: string[];
      };
      if (region !== data.region) return;
      eventDialogOpen = false;
      filterOpen = false;
      draft.stage({
        rarity: [],
        attr: bonus.attr ? [...new Set([...draft.current.attr, bonus.attr])] : draft.current.attr,
        character: bonus.characterIds.map(String),
        unit: [],
        supportUnit: bonus.supportUnits
      });
      draft.apply();
    } catch {
      if (region === data.region) eventError = true;
    } finally {
      if (region === data.region) eventBusy = false;
    }
  };

  // The last list state is remembered; a bare `/cards/<region>` opens with it.
  rememberListQuery({
    key: () => "content_site_card_list_query",
    params: CARD_LIST_STATE_PARAMS
  });
  const settings = getClassicSettings();
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
  // The spoiler setting decides whether unreleased cards are listed.
  $effect(() => {
    if (!mounted) return;
    const wanted = settings.contentDisplay.showSpoilerContent;
    if (wanted !== data.query.spoiler) {
      void goto(listPath({ ...data.query, spoiler: wanted }), {
        replace: true,
        reset: false
      });
    }
  });

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("shared.nav.card")} documentTitle={t("card.documentTitle")}>
  <ListToolbar search={nameSearch} searchLabel={labels.field.title} clearLabel={labels.clearSearch}>
    {#snippet start()}
      <ViewModeToggle value={viewMode} onchange={changeView} {labels} />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("card.count", { count: list.total })}</span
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
    onclearall={() => navigateQuery(resetCardListFilters(draft.committed))}
  />
  <FilterPanel open={filterOpen} id={filterId} guide={filterGuide} ariaLabel={labels.filter}>
    <IconFilterRow
      label={labels.field.unit}
      options={unitOptions}
      selected={pending.unit}
      ontoggle={toggleUnit}
    />
    <IconFilterRow
      label={labels.field.character}
      options={characterOptions}
      selected={selectedCharacters}
      ontoggle={toggleCharacter}
      align="start"
    />
    <IconFilterRow
      label={labels.field.attribute}
      options={attributeOptions}
      selected={pending.attr}
      ontoggle={(attr) => draft.stage({ attr: toggleValue(draft.current.attr, attr) })}
    />
    {#if showSupportUnits}
      <IconFilterRow
        label={labels.field.supportUnit}
        options={supportUnitOptions}
        selected={pending.supportUnit}
        ontoggle={(unit) =>
          draft.stage({ supportUnit: toggleValue(draft.current.supportUnit, unit) })}
      />
    {/if}
    <ChipFilterRow
      label={t("card.skill")}
      options={skillOptions}
      selected={pending.skill}
      ontoggle={(skill) => draft.stage({ skill: toggleValue(draft.current.skill, skill) })}
    />
    <ChipFilterRow
      label={labels.field.rarity}
      options={rarityOptions}
      selected={pending.rarity}
      ontoggle={(rarity) => draft.stage({ rarity: toggleValue(draft.current.rarity, rarity) })}
    >
      {#snippet chip(option)}
        {@const birthday = option.value === "rarity_birthday"}
        {@const count = birthday ? 1 : Number(option.value.slice(-1))}
        <span class="flex items-center">
          {#each Array.from({ length: count }, (_, index) => index) as index (index)}
            <img
              src={rarityStarURL(birthday ? "birthday" : count >= 3 ? "afterTraining" : "normal")}
              alt=""
              height="16"
              class="h-4 w-auto"
            />
          {/each}
        </span>
      {/snippet}
    </ChipFilterRow>
    <ChipFilterRow
      label={t("card.supplyType")}
      options={supplyOptions}
      selected={pending.type}
      ontoggle={(type) => draft.stage({ type: toggleValue(draft.current.type, type) })}
    />
    <FilterRow label={t("card.specialCutIn")} labelSpan={2}>
      <Switch
        checked={pending.has3dmvCutIn}
        ariaLabel={t("card.specialCutIn")}
        onchange={(checked: boolean) => draft.stage({ has3dmvCutIn: checked })}
      />
    </FilterRow>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.field.title}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={labels.field.title}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <SortSelectRow
      order={pending.sortOrder}
      onorderchange={(sortOrder) => draft.stage({ sortOrder })}
      sortBy={pending.sortBy}
      {sortByOptions}
      onsortbychange={(sortBy) => draft.stage({ sortBy })}
      {labels}
    />
    <FilterActions
      active={countCardListFilters(pending) > 0}
      onapply={() => {
        draft.apply();
        filterOpen = false;
      }}
      onreset={() => {
        // The selections reset pending; the search, applied as you type, at once.
        const { name: _name, ...filters } = resetCardListFilters(draft.current);
        draft.stage(filters);
        if (draft.committed.name) navigateQuery({ name: "" });
      }}
      {labels}
    >
      {#snippet extra()}
        <button
          type="button"
          class="cv-button cv-button--contained cv-button--primary"
          aria-haspopup="dialog"
          onclick={() => void openEventDialog()}
        >
          {t("card.applyEventFilter")}
        </button>
      {/snippet}
    </FilterActions>
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(card) => card.id}
    columns={gridSizes[viewMode]}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("cardListEmpty")}
    ariaLabel={t("card.results")}
  >
    {#snippet item(card)}
      <CardListTile
        {card}
        view={viewMode}
        href={resolve("/(classic)/card/[region]/[id]", { region: data.region, id: card.id })}
        characterName={(card.characterId !== null
          ? characterNameById.get(card.characterId)
          : null) ??
          card.characterName ??
          ""}
        spoilerLabel={labels.spoiler}
        thumbLabels={{ normal: t("card.normal"), trained: t("card.trained") }}
      />
    {/snippet}
    {#snippet placeholder()}
      {#if viewMode === "grid"}
        <CardPlaceholder ratio="56.25%" lines={["90%", "30%"]} />
      {:else}
        <CardPlaceholder ratio={viewMode === "agenda" ? "20%" : "33%"} lines={["70%", "30%"]} />
      {/if}
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

{#if filterGuideRequested}
  {#await import("#classic/components/classic/FilterGuideDialog.svelte") then { default: FilterGuideDialog }}
    <FilterGuideDialog bind:open={filterGuideOpen} list="cards" {t} />
  {/await}
{/if}

<Dialog bind:open={eventDialogOpen} title={t("card.applyEventFilter")} maxWidth="xs" fullWidth>
  {#if eventOptions === null && !eventError}
    <p class="cv-body2">{labels.loading}</p>
  {:else if eventOptions}
    <div class="flex items-center gap-2 pt-2">
      <div class="min-w-0 flex-1">
        <Select
          label={t("card.event")}
          bind:value={eventId}
          options={eventOptions.map((event) => ({ value: String(event.id), label: event.name }))}
          fullWidth
        />
      </div>
      <button
        type="button"
        class="cv-icon-button cv-icon-button--primary"
        aria-label={labels.apply}
        title={labels.apply}
        disabled={!eventId || eventBusy}
        onclick={() => void applyEventBonus()}
      >
        <Icon icon="mdi:check" width="24" height="24" aria-hidden="true" />
      </button>
    </div>
  {/if}
  {#if eventError}
    <p class="cv-body2 cv-color-error" role="alert">{labels.loadError}</p>
  {/if}
</Dialog>

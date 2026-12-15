<!-- The state lives in the URL query and the server applies it; this panel only navigates. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { onDestroy } from "svelte";
  import { Collapse, Select, Switch, TextField, Tooltip } from "@platform/ui-classic";
  import type { SelectorFilterState } from "#classic/story/classic-story.js";
  import {
    activeCardFilterCount,
    activeEventFilterCount,
    cardFilterEntries,
    defaultCardFilter,
    defaultEventFilter,
    eventFilterEntries,
    SELECTOR_CARD_ATTRS,
    SELECTOR_CARD_RARITIES,
    SELECTOR_CARD_SKILLS,
    SELECTOR_EVENT_TYPES,
    selectorSearch,
    toggleFilterValue,
    type CardSelectorFilter,
    type EventSelectorFilter,
    type SelectorSortOrder
  } from "#classic/story/selector-filter.js";

  interface Props {
    filterState: SelectorFilterState;
    /** "N events" / "N cards" beside the filter button. */
    countText?: string;
    labels: {
      filter: string;
      search: string;
      sort: string;
      sortOrder: string;
      sortBy: string;
      ascending: string;
      descending: string;
      reset: string;
      eventType: string;
      unit: string;
      mixedUnit: string;
      rarity: string;
      attribute: string;
      skill: string;
      eventSortBy: { id: string; startAt: string };
      cardSortBy: { id: string; releaseAt: string };
      eventTypes: Record<string, string>;
      rarityBirthday: string;
      attrs: Record<string, string>;
      skills: Record<string, string>;
      /** The row is left out without it. */
      showUnreleased?: string;
    };
  }

  let { filterState: fs, countText, labels }: Props = $props();

  const panelId = $props.id();
  let open = $state(false);

  const activeCount = $derived(
    fs.kind === "event" ? activeEventFilterCount(fs.value) : activeCardFilterCount(fs.value)
  );
  const isDefault = $derived(
    activeCount === 0 &&
      (fs.kind === "event"
        ? fs.value.sortBy === defaultEventFilter().sortBy &&
          fs.value.sortOrder === defaultEventFilter().sortOrder
        : fs.value.sortBy === defaultCardFilter().sortBy &&
          fs.value.sortOrder === defaultCardFilter().sortOrder)
  );

  const navigate = (entries: [string, string][]): void => {
    const search = selectorSearch(page.url.searchParams, entries);
    void goto(`${page.url.pathname}${search}`, { reset: false });
  };

  const setEvent = (patch: Partial<EventSelectorFilter>): void => {
    if (fs.kind !== "event") return;
    navigate(eventFilterEntries({ ...fs.value, ...patch }));
  };
  const setCard = (patch: Partial<CardSelectorFilter>): void => {
    if (fs.kind !== "card") return;
    navigate(cardFilterEntries({ ...fs.value, ...patch }));
  };
  const reset = (): void => navigate([]);

  // The search box reports after typing pauses for 500 ms, or on Enter.
  let text = $derived(fs.value.q);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const commitSearch = (): void => {
    clearTimeout(timer);
    if (text.trim() === fs.value.q) return;
    if (fs.kind === "event") setEvent({ q: text.trim() });
    else setCard({ q: text.trim() });
  };
  onDestroy(() => clearTimeout(timer));

  const orderOptions = $derived([
    { value: "asc", label: labels.ascending },
    { value: "desc", label: labels.descending }
  ]);
  const sortByOptions = $derived(
    fs.kind === "event"
      ? [
          { value: "id", label: labels.eventSortBy.id },
          { value: "startAt", label: labels.eventSortBy.startAt }
        ]
      : [
          { value: "id", label: labels.cardSortBy.id },
          { value: "releaseAt", label: labels.cardSortBy.releaseAt }
        ]
  );
  const setOrder = (value: string): void => {
    const sortOrder: SelectorSortOrder = value === "asc" ? "asc" : "desc";
    if (fs.kind === "event") setEvent({ sortOrder });
    else setCard({ sortOrder });
  };
  const setSortBy = (value: string): void => {
    if (fs.kind === "event") setEvent({ sortBy: value === "startAt" ? "startAt" : "id" });
    else setCard({ sortBy: value === "releaseAt" ? "releaseAt" : "id" });
  };

  const rarityLabel = (value: string): string =>
    value === "rarity_birthday" ? labels.rarityBirthday : `${value.replace("rarity_", "")}★`;
</script>

{#snippet row(label: string, labelId: string, options: import("svelte").Snippet)}
  <div class="grid grid-cols-12 items-center gap-2">
    <div class="col-span-12 md:col-span-2">
      <span id={labelId} class="cv-body1 block md:text-right">{label}</span>
    </div>
    <div class="col-span-12 min-w-0 md:col-span-10">
      {@render options()}
    </div>
  </div>
{/snippet}

{#snippet chips(
  labelId: string,
  values: readonly string[],
  selected: readonly string[],
  labelOf: (value: string) => string,
  ontoggle: (value: string) => void
)}
  <div class="flex flex-wrap gap-2" role="group" aria-labelledby={labelId}>
    {#each values as value (value)}
      <button
        type="button"
        class={["cv-chip cv-chip--clickable", selected.includes(value) && "cv-chip--primary"]}
        aria-pressed={selected.includes(value)}
        onclick={() => ontoggle(value)}
      >
        <span class="cv-chip__label">{labelOf(value)}</span>
      </button>
    {/each}
  </div>
{/snippet}

<div class="mb-2 flex flex-wrap items-center justify-between gap-2" data-selector-toolbar>
  <p class="cv-body2 cv-text-secondary" aria-live="polite">{countText ?? ""}</p>
  <span class="cv-badge">
    <button
      type="button"
      class="cv-toggle-button cv-toggle-button--primary"
      aria-pressed={open}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={labels.filter}
      title={labels.filter}
      onclick={() => (open = !open)}
    >
      <Icon
        icon={open ? "mdi:filter" : "mdi:filter-outline"}
        width="24"
        height="24"
        aria-hidden="true"
      />
      <Icon icon="mdi:sort-variant" width="24" height="24" aria-hidden="true" />
    </button>
    <span
      class={[
        "cv-badge__badge cv-badge__badge--secondary cv-badge__badge--dot",
        activeCount === 0 && "cv-badge__badge--invisible"
      ]}
      aria-hidden="true"
      data-filter-badge
    ></span>
  </span>
</div>

<Collapse {open} id={panelId}>
  <div
    class="cv-paper-container mb-2"
    role="region"
    aria-label={labels.filter}
    data-selector-filter
  >
    <div class="flex flex-col gap-4">
      {#snippet searchField()}
        <div class="max-w-md">
          <TextField
            bind:value={text}
            size="small"
            fullWidth
            type="search"
            aria-labelledby={`${panelId}-search`}
            oninput={() => {
              clearTimeout(timer);
              timer = setTimeout(commitSearch, 500);
            }}
            onkeydown={(event: KeyboardEvent) => {
              if (event.key === "Enter") commitSearch();
            }}
          />
        </div>
      {/snippet}
      {@render row(labels.search, `${panelId}-search`, searchField)}

      {#if fs.kind === "event"}
        {@const value = fs.value}
        {#snippet eventTypes()}
          {@render chips(
            `${panelId}-type`,
            SELECTOR_EVENT_TYPES,
            value.eventTypes,
            (type) => labels.eventTypes[type] ?? type,
            (type) => setEvent({ eventTypes: toggleFilterValue(value.eventTypes, type) })
          )}
        {/snippet}
        {@render row(labels.eventType, `${panelId}-type`, eventTypes)}
        {#snippet units()}
          <div
            class="flex flex-wrap items-center gap-2"
            role="group"
            aria-labelledby={`${panelId}-unit`}
          >
            {#if fs.kind === "event"}
              {#each fs.unitOptions as option (option.value)}
                <Tooltip title={option.label} placement="top">
                  <button
                    type="button"
                    class={[
                      "cv-icon-button cv-icon-button--small",
                      value.units.includes(option.value)
                        ? "cv-icon-selected"
                        : "cv-icon-not-selected"
                    ]}
                    aria-pressed={value.units.includes(option.value)}
                    aria-label={option.label}
                    onclick={() =>
                      setEvent({ units: toggleFilterValue(value.units, option.value) })}
                  >
                    <span class="cv-avatar cv-avatar--square size-8 bg-transparent">
                      {#if option.src}
                        <img
                          src={option.src}
                          alt=""
                          class="size-full object-contain"
                          loading="lazy"
                          decoding="async"
                        />
                      {:else}
                        <span aria-hidden="true">{option.label.slice(0, 1)}</span>
                      {/if}
                    </span>
                  </button>
                </Tooltip>
              {/each}
            {/if}
            <button
              type="button"
              class={[
                "cv-chip cv-chip--clickable",
                value.units.includes("mixed") && "cv-chip--primary"
              ]}
              aria-pressed={value.units.includes("mixed")}
              onclick={() => setEvent({ units: toggleFilterValue(value.units, "mixed") })}
            >
              <span class="cv-chip__label">{labels.mixedUnit}</span>
            </button>
          </div>
        {/snippet}
        {@render row(labels.unit, `${panelId}-unit`, units)}
      {:else}
        {@const value = fs.value}
        {#snippet rarities()}
          {@render chips(
            `${panelId}-rarity`,
            SELECTOR_CARD_RARITIES,
            value.rarities,
            rarityLabel,
            (rarity) => setCard({ rarities: toggleFilterValue(value.rarities, rarity) })
          )}
        {/snippet}
        {@render row(labels.rarity, `${panelId}-rarity`, rarities)}
        {#snippet attrs()}
          {@render chips(
            `${panelId}-attr`,
            SELECTOR_CARD_ATTRS,
            value.attrs,
            (attr) => labels.attrs[attr] ?? attr,
            (attr) => setCard({ attrs: toggleFilterValue(value.attrs, attr) })
          )}
        {/snippet}
        {@render row(labels.attribute, `${panelId}-attr`, attrs)}
        {#snippet skills()}
          {@render chips(
            `${panelId}-skill`,
            SELECTOR_CARD_SKILLS,
            value.skills,
            (skill) => labels.skills[skill] ?? skill,
            (skill) => setCard({ skills: toggleFilterValue(value.skills, skill) })
          )}
        {/snippet}
        {@render row(labels.skill, `${panelId}-skill`, skills)}
        {#if labels.showUnreleased}
          {@const showUnreleasedLabel = labels.showUnreleased}
          {#snippet unreleased()}
            <Switch
              checked={value.unreleased}
              ariaLabel={showUnreleasedLabel}
              onchange={(checked) => setCard({ unreleased: checked })}
            />
          {/snippet}
          {@render row(labels.showUnreleased, `${panelId}-unreleased`, unreleased)}
        {/if}
      {/if}

      {#snippet sortSelects()}
        <div class="flex flex-wrap gap-2" role="group" aria-labelledby={`${panelId}-sort`}>
          <div class="min-w-[100px]">
            <Select
              label={labels.sortOrder}
              value={fs.value.sortOrder}
              options={orderOptions}
              size="small"
              onchange={setOrder}
            />
          </div>
          <div class="min-w-[100px]">
            <Select
              label={labels.sortBy}
              value={fs.value.sortBy}
              options={sortByOptions}
              size="small"
              onchange={setSortBy}
            />
          </div>
        </div>
      {/snippet}
      {@render row(labels.sort, `${panelId}-sort`, sortSelects)}

      <div class="grid grid-cols-12 items-center gap-2">
        <div class="hidden md:col-span-2 md:block"></div>
        <div class="col-span-12 flex flex-wrap gap-2 md:col-span-10">
          <button
            type="button"
            class="cv-button cv-button--contained cv-button--secondary"
            disabled={isDefault}
            onclick={reset}
          >
            <span class="cv-button__start-icon" aria-hidden="true"
              ><Icon icon="mdi:rotate-left" /></span
            >
            {labels.reset}
          </button>
        </div>
      </div>
    </div>
  </div>
</Collapse>

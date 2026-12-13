<script lang="ts">
  import Icon from "@iconify/svelte";
  import AssetImage from "@platform/ui-shell/asset-image";
  import { tick } from "svelte";
  import { SvelteMap, SvelteURLSearchParams } from "svelte/reactivity";
  import { BannerListCard, LIST_CARD_ID_CLASS, UnitIconBadge } from "@platform/ui-shell";
  import { useRegionSelection } from "#lib/region-selection.svelte.js";
  import PickerLoadMore from "./PickerLoadMore.svelte";
  import PickerSearch from "./PickerSearch.svelte";
  import PickerSegments from "./PickerSegments.svelte";
  import PickerStatus from "./PickerStatus.svelte";
  import StoryEpisodeRow from "./StoryEpisodeRow.svelte";
  import StoryPickerHead from "./StoryPickerHead.svelte";
  import { panelClass, placeholderClass, segmentClass, segmentGroupClass } from "./picker-styles";
  import {
    nextSortState,
    pickerMetaLine,
    type SortOrder,
    type StoryEventCardView,
    type StoryEventEpisodeView,
    type StoryOpener,
    type StoryPickerLabels,
    type StoryUnitOption
  } from "./story-picker-view";

  /**
   * Event story picker: a paginated event card list (server-side sort, name,
   * event type, and unit filters, mirroring the content-site event list;
   * wheel or swipe loads the next page) that drills down into the episodes
   * of one event, loaded from the event-stories sub-route on open.
   */
  let {
    labels,
    query = $bindable(""),
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    query?: string;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const EVENT_PAGE_DEBOUNCE_MS = 300;
  const EVENT_TYPES = ["marathon", "cheerful_carnival", "world_bloom"] as const;
  const ALL_TYPES = "all";

  const regionSelection = useRegionSelection();
  const normalizedQuery = $derived(query.trim().toLowerCase());

  let events = $state<StoryEventCardView[]>([]);
  // True until the first page answers, so no empty state flashes before it.
  let loading = $state(true);
  let eventTotal = $state<number | null>(null);
  // Second level: null episodes means "not loaded yet".
  let selectedEventEpisodes = $state<StoryEventEpisodeView[] | null>(null);
  let episodeLoadFailed = $state(false);
  let episodeLoadSeq = 0;
  const eventEpisodesCache = new SvelteMap<number, StoryEventEpisodeView[]>();
  let eventUnitOptions = $state<StoryUnitOption[]>([]);
  let eventPage = $state(1);
  let eventHasNext = $state(false);
  let eventListLoadingMore = $state(false);
  let eventListFailed = $state(false);
  let selectedEventId = $state<number | null>(null);
  let eventSortBy = $state<"startAt" | "id">("startAt");
  let eventSortOrder = $state<SortOrder>("desc");
  let eventTypeFilter = $state<string | null>(null);
  let eventUnitFilter = $state<string | null>(null);
  let eventLoadSeq = 0;

  $effect(() => {
    // A region change drops the drill-down, the filters, and the sort. The
    // component stays mounted across region switches, so this is not redundant.
    void regionSelection.primary;
    selectedEventId = null;
    selectedEventEpisodes = null;
    episodeLoadFailed = false;
    eventEpisodesCache.clear();
    eventTypeFilter = null;
    eventUnitFilter = null;
    eventSortBy = "startAt";
    eventSortOrder = "desc";
  });

  const fetchEventList = async (page: number, append: boolean): Promise<void> => {
    const seq = ++eventLoadSeq;
    if (append) {
      eventListLoadingMore = true;
    } else {
      loading = true;
      eventListFailed = false;
      eventTotal = null;
    }
    try {
      const params = new SvelteURLSearchParams({
        page: String(page),
        sort_by: eventSortBy,
        sort_order: eventSortOrder
      });
      if (normalizedQuery) params.set("name", normalizedQuery);
      if (eventTypeFilter) params.set("event_type", eventTypeFilter);
      if (eventUnitFilter) params.set("unit", eventUnitFilter);
      const response = await fetch(
        `/story-reader/api/stories/${regionSelection.primary}/event?${params.toString()}`
      );
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as {
        events?: StoryEventCardView[];
        unitOptions?: StoryUnitOption[];
        pagination?: { page?: number; hasNext?: boolean; total?: number | null };
      };
      if (seq !== eventLoadSeq) return;

      events = append ? [...events, ...(payload.events ?? [])] : (payload.events ?? []);

      eventUnitOptions = payload.unitOptions ?? [];
      eventPage = payload.pagination?.page ?? page;
      eventHasNext = payload.pagination?.hasNext === true;
      eventTotal = payload.pagination?.total ?? null;
      eventListFailed = false;
    } catch {
      if (seq !== eventLoadSeq) return;
      eventListFailed = true;
      if (!append) {
        events = [];
        eventTotal = null;
      }
    } finally {
      if (seq === eventLoadSeq) {
        loading = false;
        eventListLoadingMore = false;
      }
    }
  };

  $effect(() => {
    // Debounced first page: any region / filter / sort / name change reloads
    // the paginated event list from scratch.
    void regionSelection.primary;
    void normalizedQuery;
    void eventSortBy;
    void eventSortOrder;
    void eventTypeFilter;
    void eventUnitFilter;
    const timer = setTimeout(() => {
      void fetchEventList(1, false);
    }, EVENT_PAGE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  /** Loads the next event page; used by the sentinel row. */
  const loadMoreEvents = (): void => {
    if (eventListLoadingMore || loading || !eventHasNext) return;
    void fetchEventList(eventPage + 1, true);
  };

  const selectedEventEntry = $derived(
    selectedEventId === null
      ? null
      : (events.find((event) => event.eventId === selectedEventId) ?? null)
  );

  const fetchEventEpisodes = async (region: string, eventId: number): Promise<void> => {
    const seq = ++episodeLoadSeq;
    selectedEventEpisodes = null;
    episodeLoadFailed = false;
    try {
      const response = await fetch(`/story-reader/api/stories/${region}/event-stories/${eventId}`);
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as { episodes?: StoryEventEpisodeView[] };
      if (seq !== episodeLoadSeq) return;
      selectedEventEpisodes = payload.episodes ?? [];
      eventEpisodesCache.set(eventId, selectedEventEpisodes);
    } catch {
      if (seq !== episodeLoadSeq) return;
      episodeLoadFailed = true;
    }
  };

  let eventHeading: HTMLHeadingElement | null = $state(null);
  let eventList: HTMLUListElement | null = $state(null);

  /** Moves focus to the event heading once the episode level renders. */
  const focusEventHeading = async (): Promise<void> => {
    await tick();
    eventHeading?.focus();
  };

  /** Returns to the event list and puts focus back on the event's tile. */
  const backToEvents = async (): Promise<void> => {
    const eventId = selectedEventId;
    selectedEventId = null;
    await tick();
    eventList?.querySelector<HTMLElement>(`[data-event-id="${String(eventId)}"] button`)?.focus();
  };

  const openEvent = (event: StoryEventCardView): void => {
    selectedEventId = event.eventId;
    void focusEventHeading();
    const cached = eventEpisodesCache.get(event.eventId);
    if (cached) {
      selectedEventEpisodes = cached;
      episodeLoadFailed = false;
      return;
    }
    void fetchEventEpisodes(regionSelection.primary, event.eventId);
  };

  const retryEventEpisodes = (): void => {
    if (selectedEventId === null) return;
    void fetchEventEpisodes(regionSelection.primary, selectedEventId);
  };

  const eventTypeLabels = $derived<Record<string, string>>({
    marathon: labels.eventTypeMarathon,
    cheerful_carnival: labels.eventTypeCheerfulCarnival,
    world_bloom: labels.eventTypeWorldBloom
  });
  const eventTypeLabel = (value: string): string => eventTypeLabels[value] ?? value;

  const typeOptions = $derived([
    { value: ALL_TYPES, label: labels.eventTypeAll },
    ...EVENT_TYPES.map((type) => ({ value: type, label: eventTypeLabel(type) }))
  ]);
  const sortOptions = $derived([
    { value: "startAt", label: labels.sortByStartAt },
    { value: "id", label: labels.sortById }
  ]);

  const selectEventType = (value: string): void => {
    eventTypeFilter = value === ALL_TYPES || eventTypeFilter === value ? null : value;
  };

  const toggleEventUnitFilter = (value: string): void => {
    eventUnitFilter = eventUnitFilter === value ? null : value;
  };

  const toggleEventSort = (target: string): void => {
    const next = nextSortState(
      { by: eventSortBy, order: eventSortOrder },
      target === "id" ? "id" : "startAt"
    );
    eventSortBy = next.by;
    eventSortOrder = next.order;
  };

  const unitLabel = (unit: string | null): string | null => {
    if (!unit) return null;
    if (unit === "none") return labels.mixedUnit;
    return eventUnitOptions.find((option) => option.value === unit)?.label ?? null;
  };

  const metaLine = $derived(
    pickerMetaLine(
      labels.regionName(regionSelection.primary),
      eventTotal === null ? null : labels.eventCount(eventTotal)
    )
  );

  const selectedEventMeta = $derived.by(() => {
    if (selectedEventId === null) return "";
    const parts = [`#${selectedEventId}`];
    const unit = unitLabel(selectedEventEntry?.unit ?? null);
    if (unit) parts.push(unit);
    if (selectedEventEpisodes) parts.push(labels.episodeCount(selectedEventEpisodes.length));
    return parts.join(" · ");
  });

  // The event list grid, shared by the loaded list and its loading placeholder.
  const EVENT_GRID_CLASS = "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3";
</script>

{#snippet banner(url: string | null, className: string)}
  {#if url}
    <!-- AssetImage keeps a neutral placeholder when the banner is missing. -->
    <AssetImage
      src={url}
      alt=""
      loadMode="visible"
      buttonClass={`block overflow-hidden bg-(--archive-surface-sunken) text-(--archive-text-muted) ${className}`}
      imageClass="size-full object-cover"
    />
  {:else}
    <div class={`${placeholderClass} ${className}`}>
      <Icon icon="mdi:image-outline" class="size-8" aria-hidden="true" />
    </div>
  {/if}
{/snippet}

{#if selectedEventId !== null}
  <StoryPickerHead
    eyebrow={labels.storyReader}
    breadcrumbLabel={labels.breadcrumb}
    back={{ label: labels.backToEvents, onclick: () => void backToEvents() }}
    current={selectedEventEntry?.name ?? `#${selectedEventId}`}
  />
  <section
    class={`grid items-center gap-4 p-3.5 sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-5 ${panelClass}`}
  >
    {@render banner(selectedEventEntry?.bannerUrl ?? null, "aspect-61/26 w-full rounded-xl")}
    <div class="min-w-0">
      {#if selectedEventEntry?.eventType}
        <span class="badge badge-soft badge-primary">
          {eventTypeLabel(selectedEventEntry.eventType)}
        </span>
      {/if}
      <h1
        bind:this={eventHeading}
        tabindex="-1"
        class="mt-1.5 text-2xl font-bold tracking-tight text-(--archive-text-strong)"
        data-i18n-keep
      >
        {selectedEventEntry?.name ?? `#${selectedEventId}`}
      </h1>
      <p class="mt-1 text-sm text-(--archive-text-muted) tabular-nums">{selectedEventMeta}</p>
    </div>
  </section>
  {#if episodeLoadFailed}
    <PickerStatus
      kind="error"
      text={labels.loadFailed}
      retryLabel={labels.retry}
      onretry={retryEventEpisodes}
    />
  {:else if selectedEventEpisodes === null}
    <PickerStatus kind="loading" text={labels.loading} />
  {:else if selectedEventEpisodes.length === 0}
    <PickerStatus kind="empty" text={labels.empty} />
  {:else}
    <ul class="grid gap-2.5 md:grid-cols-2" role="list">
      {#each selectedEventEpisodes as episode (episode.storyId)}
        <li class="min-w-0">
          <StoryEpisodeRow
            href={storyHref(episode.storyId)}
            onclick={(event) => onOpenStory(event, episode.storyId)}
            imageUrl={episode.bannerUrl ?? selectedEventEntry?.bannerUrl ?? null}
            eyebrow={labels.episodeNumber(episode.sublabel)}
            title={episode.label}
          />
        </li>
      {/each}
    </ul>
  {/if}
{:else}
  <StoryPickerHead
    eyebrow={labels.storyReader}
    breadcrumbLabel={labels.breadcrumb}
    title={labels.open}
    meta={metaLine}
  />
  <div class="flex flex-wrap items-center gap-2.5">
    <PickerSearch bind:value={query} label={labels.search} class="min-w-55 flex-1" />
    <PickerSegments
      label={labels.sortBy}
      options={sortOptions}
      selected={eventSortBy}
      direction={eventSortOrder}
      directionLabels={{ asc: labels.sortAscending, desc: labels.sortDescending }}
      onselect={toggleEventSort}
    />
    <PickerSegments
      label={labels.filterEventType}
      options={typeOptions}
      selected={eventTypeFilter ?? ALL_TYPES}
      onselect={selectEventType}
    />
  </div>
  <div class="flex min-w-0 items-center gap-3">
    <span
      class="shrink-0 text-xs font-bold tracking-wide text-(--archive-text-muted)"
      aria-hidden="true">{labels.filterUnit}</span
    >
    <!-- The group keeps `shrink-0`; this wrapper lets it narrow and scroll beside the label. -->
    <div class="min-w-0">
      <div class={segmentGroupClass} role="group" aria-label={labels.filterUnit}>
        {#each eventUnitOptions as option (`unit:${option.value}`)}
          {@const active = eventUnitFilter === option.value}
          <button
            type="button"
            title={option.label}
            aria-label={option.label}
            aria-pressed={active}
            class={`${segmentClass(active)} min-w-11 px-1`}
            onclick={() => toggleEventUnitFilter(option.value)}
          >
            <UnitIconBadge unit={option.value} fallbackLabel={option.label} />
          </button>
        {/each}
        <button
          type="button"
          aria-pressed={eventUnitFilter === "mixed"}
          class={segmentClass(eventUnitFilter === "mixed")}
          onclick={() => toggleEventUnitFilter("mixed")}
        >
          {labels.mixedUnit}
        </button>
      </div>
    </div>
  </div>

  {#if events.length > 0}
    <div class="relative" aria-busy={loading}>
      <ul bind:this={eventList} class={EVENT_GRID_CLASS} role="list">
        {#each events as event (event.eventId)}
          {@const eventUnitLabel = unitLabel(event.unit)}
          <li class="min-w-0" data-event-id={event.eventId}>
            {#snippet eventUnitBadge()}
              <UnitIconBadge unit={event.unit ?? ""} variant="sm" />
              {#if eventUnitLabel}<span class="sr-only">{eventUnitLabel}</span>{/if}
            {/snippet}
            <BannerListCard
              bannerSrc={event.bannerUrl}
              bannerFallbackSrc={event.logoUrl ?? undefined}
              bannerClass="aspect-61/26"
              title={event.name}
              idText={`#${event.eventId}`}
              meta={[
                labels.eventPeriod(event.startAt, event.endAt),
                event.eventType ? eventTypeLabel(event.eventType) : null
              ]}
              trailing={event.unit && event.unit !== "none" ? eventUnitBadge : undefined}
              onclick={() => openEvent(event)}
            />
          </li>
        {/each}
      </ul>
      {#if loading}
        <div
          class="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-(--archive-surface-canvas)/70"
          role="status"
        >
          <span class="loading loading-spinner loading-md" aria-hidden="true"></span>
          <span class="sr-only">{labels.loading}</span>
        </div>
      {/if}
    </div>
  {:else if loading}
    <!-- The event list's grid and BannerListCard shape: the banner, then the ID line and the
         title and meta rows (as on the content site's event list). -->
    <div>
      <p role="status" class="sr-only">{labels.loading}</p>
      <div class={EVENT_GRID_CLASS} aria-busy="true" aria-hidden="true">
        {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
          <div class={`flex flex-col overflow-hidden ${panelClass}`}>
            <div class="skeleton aspect-61/26 rounded-none"></div>
            <div class="flex flex-col gap-1 p-3">
              <div class={`skeleton h-lh w-12 rounded ${LIST_CARD_ID_CLASS}`}></div>
              <div class="flex h-7 items-center">
                <div class="skeleton h-4 w-3/4 rounded"></div>
              </div>
              <div class="flex h-5 items-center">
                <div class="skeleton h-3 w-1/2 rounded"></div>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else if eventListFailed}
    <PickerStatus
      kind="error"
      text={labels.loadFailed}
      retryLabel={labels.retry}
      onretry={() => void fetchEventList(1, false)}
    />
  {:else}
    <PickerStatus
      kind="empty"
      text={normalizedQuery || eventTypeFilter !== null || eventUnitFilter !== null
        ? labels.noMatch
        : labels.empty}
    />
  {/if}

  <PickerLoadMore
    hasNext={eventHasNext}
    hasItems={events.length > 0}
    loadingMore={eventListLoadingMore}
    onloadmore={loadMoreEvents}
    {labels}
  />
{/if}

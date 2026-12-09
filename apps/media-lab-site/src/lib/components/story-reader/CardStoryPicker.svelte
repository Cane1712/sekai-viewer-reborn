<script lang="ts">
  import Icon from "@iconify/svelte";
  import { SvelteURLSearchParams } from "svelte/reactivity";
  import {
    CARD_LIST_GRID_CLASS,
    CARD_LIST_TILE_COPY_CLASS,
    CARD_LIST_TILE_META_PLACEHOLDER_CLASS,
    LIST_CARD_ID_CLASS,
    CARD_LIST_TILE_TITLE_CLASS,
    CardListTile,
    UnitIconBadge
  } from "@platform/ui-shell";
  import { useRegionSelection } from "#lib/region-selection.svelte.js";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import PickerLoadMore from "./PickerLoadMore.svelte";
  import PickerSearch from "./PickerSearch.svelte";
  import PickerSegments from "./PickerSegments.svelte";
  import PickerStatus from "./PickerStatus.svelte";
  import StoryPickerHead from "./StoryPickerHead.svelte";
  import { focusRing, panelClass } from "./picker-styles";
  import {
    copyCardFilters,
    countActiveCardFilters,
    emptyCardFilters,
    nextSortState,
    pickerMetaLine,
    toggleValue,
    type CardFilterState,
    type SortOrder,
    type StoryCardEntry,
    type StoryPickerLabels,
    type StoryUnitOption
  } from "./story-picker-view";

  /**
   * Card story picker: a paginated card list with the content-site card
   * filter dialog (sort, multi-select units / characters / skills / types /
   * attributes / rarities / support units, 3DMV cut-in, spoiler) applied
   * server-side; wheel or swipe loads the next page. Cards use the site's
   * card list tile and grid. A card opens a dialog that lists its episodes
   * in full; a modified click follows the link to its first episode.
   */
  let {
    labels,
    query = $bindable(""),
    storyHref,
    requestStory
  }: {
    labels: StoryPickerLabels;
    query?: string;
    /** Text-reader URL of a story, for the tile links. */
    storyHref: (storyId: string) => string;
    requestStory: (storyId: string) => void;
  } = $props();

  const CARD_PAGE_DEBOUNCE_MS = 300;
  const CARD_SKILL_OPTIONS = [
    "score_up",
    "judgment_up",
    "life_recovery",
    "perfect_score_up",
    "life_score_up"
  ];
  const CARD_TYPE_OPTIONS = [
    "normal",
    "birthday",
    "term_limited",
    "colorful_festival_limited",
    "bloom_festival_limited",
    "unit_event_limited",
    "collaboration_limited"
  ];
  const CARD_ATTR_OPTIONS = ["cute", "mysterious", "cool", "happy", "pure"];
  const CARD_RARITY_OPTIONS = ["rarity_1", "rarity_2", "rarity_3", "rarity_4", "rarity_birthday"];
  const CARD_SUPPORT_UNIT_OPTIONS = [
    "none",
    "idol",
    "light_sound",
    "street",
    "theme_park",
    "school_refusal"
  ];

  const regionSelection = useRegionSelection();
  const normalizedQuery = $derived(query.trim().toLowerCase());

  let cards = $state<StoryCardEntry[]>([]);
  // True until the first page answers, so no empty state flashes before it.
  let loading = $state(true);
  let cardTotal = $state<number | null>(null);
  let cardUnitOptions = $state<StoryUnitOption[]>([]);
  let cardCharacterOptions = $state<StoryUnitOption[]>([]);
  let cardPage = $state(1);
  let cardHasNext = $state(false);
  let cardListLoadingMore = $state(false);
  let cardListFailed = $state(false);
  let cardSortBy = $state<"releaseAt" | "id">("releaseAt");
  let cardSortOrder = $state<SortOrder>("desc");
  let filters = $state<CardFilterState>(emptyCardFilters());
  let cardLoadSeq = 0;
  let cardFilterDialog: HTMLDialogElement | null = $state(null);
  let cardFilterDraft = $state<CardFilterState>(emptyCardFilters());

  $effect(() => {
    // A region change drops the loaded cards, the filters, and the sort. The
    // component stays mounted across region switches, so this is not redundant.
    void regionSelection.primary;
    cards = [];
    filters = emptyCardFilters();
    cardSortBy = "releaseAt";
    cardSortOrder = "desc";
  });

  const fetchCardList = async (page: number, append: boolean): Promise<void> => {
    const seq = ++cardLoadSeq;
    if (append) {
      cardListLoadingMore = true;
    } else {
      loading = true;
      cardListFailed = false;
      cardTotal = null;
    }
    try {
      const params = new SvelteURLSearchParams({
        page: String(page),
        sort_by: cardSortBy,
        sort_order: cardSortOrder,
        spoiler: String(filters.showUnreleased)
      });
      if (normalizedQuery) params.set("name", normalizedQuery);
      if (filters.units.length > 0) params.set("unit", filters.units.join(","));
      if (filters.characters.length > 0) params.set("character", filters.characters.join(","));
      if (filters.skills.length > 0) params.set("skill", filters.skills.join(","));
      if (filters.types.length > 0) params.set("type", filters.types.join(","));
      if (filters.attrs.length > 0) params.set("attr", filters.attrs.join(","));
      if (filters.rarities.length > 0) params.set("rarity", filters.rarities.join(","));
      if (filters.supportUnits.length > 0)
        params.set("support_unit", filters.supportUnits.join(","));
      if (filters.has3dmvCutIn) params.set("has_3dmv_cut_in", "true");
      const response = await fetch(
        `/story-reader/api/stories/${regionSelection.primary}/card?${params.toString()}`
      );
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as {
        cards?: StoryCardEntry[];
        unitOptions?: StoryUnitOption[];
        characterOptions?: StoryUnitOption[];
        pagination?: { page?: number; hasNext?: boolean; total?: number | null };
      };
      if (seq !== cardLoadSeq) return;

      cards = append ? [...cards, ...(payload.cards ?? [])] : (payload.cards ?? []);

      cardUnitOptions = payload.unitOptions ?? [];
      cardCharacterOptions = payload.characterOptions ?? [];
      cardPage = payload.pagination?.page ?? page;
      cardHasNext = payload.pagination?.hasNext === true;
      cardTotal = payload.pagination?.total ?? null;
      cardListFailed = false;
    } catch {
      if (seq !== cardLoadSeq) return;
      cardListFailed = true;
      if (!append) {
        cards = [];
        cardTotal = null;
      }
    } finally {
      if (seq === cardLoadSeq) {
        loading = false;
        cardListLoadingMore = false;
      }
    }
  };

  $effect(() => {
    // Debounced first page: any region / filter / sort / name change reloads
    // the paginated card list from scratch.
    void regionSelection.primary;
    void normalizedQuery;
    void cardSortBy;
    void cardSortOrder;
    void filters;
    const timer = setTimeout(() => {
      void fetchCardList(1, false);
    }, CARD_PAGE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  /** Loads the next card page; used by the sentinel row. */
  const loadMoreCards = (): void => {
    if (cardListLoadingMore || loading || !cardHasNext) return;
    void fetchCardList(cardPage + 1, true);
  };

  const sortOptions = $derived([
    { value: "releaseAt", label: labels.cardSortByReleaseAt },
    { value: "id", label: labels.cardSortById }
  ]);

  const toggleCardSort = (target: string): void => {
    const next = nextSortState(
      { by: cardSortBy, order: cardSortOrder },
      target === "id" ? "id" : "releaseAt"
    );
    cardSortBy = next.by;
    cardSortOrder = next.order;
  };

  const activeFilterCount = $derived(countActiveCardFilters(filters));

  const openCardFilterDialog = (): void => {
    cardFilterDraft = copyCardFilters(filters);
    cardFilterDialog?.showModal();
  };

  const applyCardFilters = (): void => {
    filters = copyCardFilters(cardFilterDraft);
    cardFilterDialog?.close();
  };

  const clearCardFilters = (): void => {
    cardFilterDraft = emptyCardFilters();
  };

  const formatCardOptionLabel = (value: string): string =>
    value
      .replaceAll("_", " ")
      .split(" ")
      .filter((segment) => segment.length > 0)
      .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
      .join(" ");

  const cardRarityLabel = (value: string): string =>
    value === "rarity_birthday" ? "BD" : `${value.replace("rarity_", "")}*`;

  const supportUnitLabel = (value: string): string =>
    formatCardOptionLabel(value === "none" ? "piapro" : value);

  const unitLabel = (unit: string): string =>
    cardUnitOptions.find((option) => option.value === unit)?.label ?? formatCardOptionLabel(unit);

  /**
   * Link name in the site's card list format: title and ID, then the rarity,
   * attribute, and units that the tile only shows as icons.
   */
  const cardLinkLabel = (card: StoryCardEntry): string =>
    [
      `${card.cardName} #${card.cardId}`,
      card.rarityType ? cardRarityLabel(card.rarityType) : null,
      card.attr ? formatCardOptionLabel(card.attr) : null,
      card.unit ? unitLabel(card.unit) : null,
      card.supportUnit ? `${labels.filterSupportUnit}: ${unitLabel(card.supportUnit)}` : null
    ]
      .filter(Boolean)
      .join(", ");

  // A card without episodes has nothing to open (the server already drops them).
  const listedCards = $derived(cards.filter((card) => card.episodes.length > 0));

  type DraftListKey =
    "units" | "characters" | "skills" | "types" | "attrs" | "rarities" | "supportUnits";

  const toggleDraft = (key: DraftListKey, value: string): void => {
    cardFilterDraft[key] = toggleValue(cardFilterDraft[key], value);
    // Support units only apply to Virtual Singer cards.
    if (key === "units" && !cardFilterDraft.units.includes("piapro")) {
      cardFilterDraft.supportUnits = [];
    }
  };

  const chipClass = (active: boolean): string =>
    `btn min-h-11 rounded-full ${active ? "btn-primary border-transparent" : "btn-ghost border-(--archive-border-subtle) text-(--archive-text-default)"} ${focusRing}`;

  const metaLine = $derived(
    pickerMetaLine(
      labels.regionName(regionSelection.primary),
      cardTotal === null ? null : labels.cardCount(cardTotal)
    )
  );

  // Card tiles open a dialog that lists the card's episodes in full
  // instead of truncating story links on the tile itself.
  let episodeDialog = $state<HTMLDialogElement | null>(null);
  let episodePickerCard = $state<StoryCardEntry | null>(null);

  const openCardEpisodes = (event: MouseEvent, card: StoryCardEntry): void => {
    // Modified or middle clicks keep the browser's own link behavior.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    episodePickerCard = card;
    episodeDialog?.showModal();
  };

  const chooseCardEpisode = (storyId: string): void => {
    episodeDialog?.close();
    requestStory(storyId);
  };
</script>

{#snippet chipSection(
  title: string,
  key: DraftListKey,
  options: readonly { value: string; label: string }[]
)}
  <section class="flex flex-col gap-2">
    <h4 class="text-sm font-semibold text-(--archive-text-strong)">{title}</h4>
    <div class="flex flex-wrap gap-2">
      {#each options as option (`${key}:${option.value}`)}
        {@const active = cardFilterDraft[key].includes(option.value)}
        <button
          type="button"
          aria-pressed={active}
          class={chipClass(active)}
          onclick={() => toggleDraft(key, option.value)}>{option.label}</button
        >
      {/each}
    </div>
  </section>
{/snippet}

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
    selected={cardSortBy}
    direction={cardSortOrder}
    directionLabels={{ asc: labels.sortAscending, desc: labels.sortDescending }}
    onselect={toggleCardSort}
  />
  <button
    type="button"
    class={`btn min-h-11 border-(--archive-border-subtle) bg-transparent ${focusRing}`}
    onclick={openCardFilterDialog}
  >
    <Icon icon="mdi:funnel" class="size-4" aria-hidden="true" />
    {labels.filterOpen}
    {#if activeFilterCount > 0}
      <span class="badge badge-sm badge-primary tabular-nums">{activeFilterCount}</span>
    {/if}
  </button>
</div>

{#if cards.length > 0}
  <div class="relative" aria-busy={loading}>
    <!-- Same tile and grid as the site's card list. -->
    <ul class={CARD_LIST_GRID_CLASS} role="list">
      {#each listedCards as card (card.cardId)}
        <li class="min-w-0">
          <CardListTile
            href={storyHref(card.episodes[0].storyId)}
            ariaLabel={cardLinkLabel(card)}
            linkAttributes={{ "aria-haspopup": "dialog" }}
            onclick={(event) => openCardEpisodes(event, card)}
            title={card.cardName}
            imageAlt={card.cardName}
            rarityType={card.rarityType ?? null}
            attr={card.attr ?? null}
            initialSpecialTrainingStatus={card.initialSpecialTrainingStatus ?? null}
            normalArt={card.normalArt}
            trainedArt={card.trainedArt}
            characterId={card.characterId ?? null}
            characterName={card.characterName ?? ""}
            characterAvatarSrc={card.characterId === undefined
              ? null
              : localCharacterAvatarUrl(card.characterId)}
            unit={card.unit ?? null}
            supportUnit={card.supportUnit ?? null}
            idText={`#${card.cardId}`}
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
  <!-- The card list's grid and CardListTile shape: 16:9 art, the ID line, the title line,
       and the character row (as on the content site's card list). -->
  <div>
    <p role="status" class="sr-only">{labels.loading}</p>
    <div class={CARD_LIST_GRID_CLASS} aria-busy="true" aria-hidden="true">
      {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
        <div class={`overflow-hidden ${panelClass}`}>
          <div class="skeleton aspect-video w-full rounded-none"></div>
          <div class={CARD_LIST_TILE_COPY_CLASS}>
            <div class={`skeleton h-lh w-12 rounded ${LIST_CARD_ID_CLASS}`}></div>
            <div class={`skeleton h-lh w-3/4 rounded ${CARD_LIST_TILE_TITLE_CLASS}`}></div>
            <div class={`skeleton ${CARD_LIST_TILE_META_PLACEHOLDER_CLASS}`}></div>
          </div>
        </div>
      {/each}
    </div>
  </div>
{:else if cardListFailed}
  <PickerStatus
    kind="error"
    text={labels.loadFailed}
    retryLabel={labels.retry}
    onretry={() => void fetchCardList(1, false)}
  />
{:else}
  <PickerStatus
    kind="empty"
    text={activeFilterCount > 0 || normalizedQuery ? labels.noMatch : labels.empty}
  />
{/if}

<PickerLoadMore
  hasNext={cardHasNext}
  hasItems={cards.length > 0}
  loadingMore={cardListLoadingMore}
  onloadmore={loadMoreCards}
  {labels}
/>

<dialog class="modal" bind:this={cardFilterDialog} aria-labelledby="card-filter-dialog-title">
  <div
    class="modal-box max-w-xl rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-overlay)"
  >
    <h3 id="card-filter-dialog-title" class="text-lg font-bold text-(--archive-text-strong)">
      {labels.filterOpen}
    </h3>
    <div class="mt-4 flex flex-col gap-5">
      {#if cardUnitOptions.length > 0}
        <section class="flex flex-col gap-2">
          <h4 class="text-sm font-semibold text-(--archive-text-strong)">{labels.filterUnit}</h4>
          <div class="flex flex-wrap gap-2">
            {#each cardUnitOptions as option (`unit:${option.value}`)}
              {@const active = cardFilterDraft.units.includes(option.value)}
              <button
                type="button"
                title={option.label}
                aria-label={option.label}
                aria-pressed={active}
                class={`${chipClass(active)} size-11 p-0`}
                onclick={() => toggleDraft("units", option.value)}
              >
                <UnitIconBadge unit={option.value} fallbackLabel={option.label} />
              </button>
            {/each}
          </div>
        </section>
      {/if}
      {@render chipSection(
        labels.filterCardType,
        "types",
        CARD_TYPE_OPTIONS.map((value) => ({ value, label: formatCardOptionLabel(value) }))
      )}
      {@render chipSection(
        labels.filterRarity,
        "rarities",
        CARD_RARITY_OPTIONS.map((value) => ({ value, label: cardRarityLabel(value) }))
      )}
      {@render chipSection(
        labels.filterAttr,
        "attrs",
        CARD_ATTR_OPTIONS.map((value) => ({ value, label: formatCardOptionLabel(value) }))
      )}
      {@render chipSection(labels.filterCharacter, "characters", cardCharacterOptions)}
      {@render chipSection(
        labels.filterSkill,
        "skills",
        CARD_SKILL_OPTIONS.map((value) => ({ value, label: formatCardOptionLabel(value) }))
      )}
      {#if cardFilterDraft.units.includes("piapro")}
        {@render chipSection(
          labels.filterSupportUnit,
          "supportUnits",
          CARD_SUPPORT_UNIT_OPTIONS.map((value) => ({ value, label: supportUnitLabel(value) }))
        )}
      {/if}
      <section class="flex flex-col">
        <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            class="checkbox checkbox-sm checkbox-primary"
            bind:checked={cardFilterDraft.has3dmvCutIn}
          />
          {labels.filter3dmvCutIn}
        </label>
        <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            class="checkbox checkbox-sm checkbox-primary"
            bind:checked={cardFilterDraft.showUnreleased}
          />
          {labels.showUnreleased}
        </label>
      </section>
    </div>
    <div class="modal-action">
      <button
        type="button"
        class={`btn btn-ghost min-h-11 ${focusRing}`}
        onclick={clearCardFilters}
      >
        {labels.filterClear}
      </button>
      <button
        type="button"
        class={`btn btn-primary min-h-11 ${focusRing}`}
        onclick={applyCardFilters}
      >
        {labels.filterApply}
      </button>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button aria-label={labels.cancel}></button>
  </form>
</dialog>

<dialog
  bind:this={episodeDialog}
  class="modal"
  aria-labelledby="card-episode-dialog-title"
  onclose={() => (episodePickerCard = null)}
>
  <div
    class="modal-box max-w-sm rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-overlay)"
  >
    <h3 id="card-episode-dialog-title" class="text-lg font-bold text-(--archive-text-strong)">
      {episodePickerCard?.cardName ?? ""}
    </h3>
    {#if episodePickerCard?.characterName}
      <p class="mt-1 text-sm text-(--archive-text-muted)">{episodePickerCard.characterName}</p>
    {/if}
    <div class="mt-4 grid gap-2">
      {#each episodePickerCard?.episodes ?? [] as episode (episode.storyId)}
        <button
          type="button"
          class={`flex min-h-11 items-center gap-3 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-default) px-3 py-2 text-start transition-colors duration-150 hover:border-primary/50 motion-reduce:transition-none ${focusRing}`}
          onclick={() => chooseCardEpisode(episode.storyId)}
        >
          <Icon
            icon="mdi:script-text-outline"
            class="size-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span class="text-sm text-(--archive-text-default)">{episode.label}</span>
        </button>
      {/each}
    </div>
    <div class="modal-action">
      <form method="dialog">
        <button class={`btn btn-ghost min-h-11 ${focusRing}`}>{labels.cancel}</button>
      </form>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button aria-label={labels.cancel}></button>
  </form>
</dialog>

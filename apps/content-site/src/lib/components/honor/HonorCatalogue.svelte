<script lang="ts">
  import { tick, type ComponentProps } from "svelte";
  import Icon from "@iconify/svelte";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import HonorSummary from "./HonorSummary.svelte";
  import HonorArtwork from "./HonorArtwork.svelte";
  import { defaultBondsHonorView, type BondsHonorView } from "#lib/domain/honor.js";
  import type { CatalogueHonorDegree } from "#lib/honor-degree.js";
  import type { HonorDegreeAssetResolver } from "@platform/ui-shell";

  export type HonorCatalogueGroup = {
    key: string;
    name: string;
    degree?: CatalogueHonorDegree;
    countLabel: string;
    /** The group's category, on the All tab only. */
    typeLabel?: string | null;
    /** The highest level of the group's titles, such as "Max level 41". */
    maxLevelLabel?: string | null;
    /** A Bonds pair's display options, which its members' `degreeFor` apply. */
    bondsView?: {
      words: { id: number; name: string; description: string | null }[];
      /** The Virtual Singer's own outfit and the partner's unit outfit, when both exist. */
      outfit: { defaultLabel: string; unitLabel: string } | null;
    };
    members: {
      key: string;
      name: string;
      variantLabel?: string;
      degree: CatalogueHonorDegree;
      degreeFor?: (view: BondsHonorView) => CatalogueHonorDegree;
      levels: { label: string; description: string | null }[];
    }[];
  };
  let {
    items,
    catalogueKey,
    countLabel = null,
    imageUnavailableLabel,
    levelsLabel,
    closeLabel = "Close",
    honorTypes = [],
    selectedHonorType = null,
    categoryLabel,
    getHonorTypeLabel,
    onHonorTypeChange,
    sortOrder = "asc",
    sortOrderLabel,
    sortAscendingLabel,
    sortDescendingLabel,
    onSortOrderChange,
    hasNext = false,
    isLoadingMore = false,
    loadingMoreLabel,
    loadMoreError = null,
    onLoadMore,
    onRetryLoadMore,
    resolveAsset,
    bondsViewLabels = {
      options: "Display",
      word: "Word",
      outfit: "Virtual Singer outfit",
      swapSides: "Swap sides"
    },
    ...frame
  }: Omit<
    ComponentProps<typeof CatalogueFrame>,
    "children" | "empty" | "loadingPlaceholder" | "controls" | "pageIdentity"
  > & {
    items: HonorCatalogueGroup[];
    catalogueKey: string;
    /** Under the page title, such as the number of matching title groups. */
    countLabel?: string | null;
    imageUnavailableLabel: string;
    levelsLabel: string;
    closeLabel?: string;
    honorTypes?: string[];
    selectedHonorType?: string | null;
    categoryLabel?: string;
    getHonorTypeLabel?: (honorType: string | null) => string;
    onHonorTypeChange?: (honorType: string | null) => void;
    sortOrder?: "asc" | "desc";
    sortOrderLabel?: string;
    sortAscendingLabel?: string;
    sortDescendingLabel?: string;
    onSortOrderChange?: (sortOrder: "asc" | "desc") => void;
    hasNext?: boolean;
    isLoadingMore?: boolean;
    loadingMoreLabel?: string;
    loadMoreError?: string | null;
    onLoadMore?: () => void;
    onRetryLoadMore?: () => void;
    resolveAsset: HonorDegreeAssetResolver;
    bondsViewLabels?: { options: string; word: string; outfit: string; swapSides: string };
  } = $props();

  let dialog: HTMLDialogElement | null = $state(null);
  let activeGroupKey = $state<string | null>(null);
  let lastTrigger: HTMLButtonElement | null = null;
  let sentinel: HTMLDivElement | null = $state(null);
  let previousCatalogueKey = $state<string | null>(null);
  const activeGroup = $derived(items.find((group) => group.key === activeGroupKey) ?? null);
  // How the open Bonds pair is shown; each pair opens with the game's defaults.
  let bondsView = $state<BondsHonorView>({ ...defaultBondsHonorView });
  const selectedWord = $derived(
    activeGroup?.bondsView?.words.find((word) => word.id === bondsView.wordId) ??
      activeGroup?.bondsView?.words[0] ??
      null
  );
  // The selected category keeps its tab until the list of categories arrives, so the results
  // tabpanel has a tab to name it while it loads. Once loaded, a category the list lacks (a
  // stale `honor_type` in the URL) loses its tab and the panel goes back to its own label.
  const categoryTypes = $derived([
    ...new Set(
      [...honorTypes, frame.status === "loading" ? (selectedHonorType ?? "") : ""].filter(
        (honorType) => honorType.trim().length > 0
      )
    )
  ]);
  const selectedTabShown = $derived(
    selectedHonorType === null || categoryTypes.includes(selectedHonorType)
  );
  const dialogId = $derived(`honor-group-dialog-${catalogueKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`);
  const dialogTitleId = $derived(`${dialogId}-title`);
  const resultsId = $derived(`${dialogId}-results`);
  const showCategories = $derived(Boolean(categoryLabel && getHonorTypeLabel && onHonorTypeChange));
  const showSort = $derived(
    Boolean(onSortOrderChange && sortOrderLabel && sortAscendingLabel && sortDescendingLabel)
  );
  const categoryOptions = $derived([null, ...categoryTypes]);
  const categoryTabId = (honorType: string | null): string =>
    `honor-category-tab-${(honorType ?? "all").replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  // Arrow keys, Home, and End choose the neighbouring category at once; the navigation keeps
  // focus, so focus follows the chosen tab.
  const handleCategoryKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, categoryOptions.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const next = categoryOptions[nextIndex] ?? null;
    onHonorTypeChange?.(next);
    document.getElementById(categoryTabId(next))?.focus();
  };
  const getMetaLabels = (group: HonorCatalogueGroup): string[] =>
    [group.typeLabel, group.countLabel, group.maxLevelLabel].filter((label): label is string =>
      Boolean(label)
    );

  const restoreFocus = (trigger: HTMLButtonElement | null): void => {
    void tick().then(() => {
      if (trigger?.isConnected) trigger.focus();
    });
  };

  const handleDialogClose = (): void => {
    const trigger = lastTrigger;
    lastTrigger = null;
    activeGroupKey = null;
    restoreFocus(trigger);
  };

  const closeDialog = (): void => {
    if (!dialog) {
      if (activeGroupKey !== null) handleDialogClose();
      return;
    }

    if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
      return;
    }

    if (dialog.open) dialog.removeAttribute("open");
    handleDialogClose();
  };

  const openDialog = async (event: MouseEvent, group: HonorCatalogueGroup): Promise<void> => {
    if (!dialog) return;

    lastTrigger = event.currentTarget as HTMLButtonElement;
    activeGroupKey = group.key;
    bondsView = { ...defaultBondsHonorView };
    await tick();
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
  };

  $effect(() => {
    if (previousCatalogueKey === null) {
      previousCatalogueKey = catalogueKey;
      return;
    }
    if (catalogueKey === previousCatalogueKey) return;
    previousCatalogueKey = catalogueKey;
    closeDialog();
  });

  $effect(() => {
    if (
      !sentinel ||
      !hasNext ||
      isLoadingMore ||
      loadMoreError ||
      !onLoadMore ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore?.();
      },
      { rootMargin: "240px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  });
</script>

{#snippet identity(group: HonorCatalogueGroup)}
  <HonorSummary
    name={group.name}
    degree={group.degree}
    {resolveAsset}
    {imageUnavailableLabel}
    compact
  />
  <p
    class="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-(--archive-text-muted) tabular-nums"
  >
    <span class="min-w-0 wrap-anywhere"
      >{[group.typeLabel, group.countLabel].filter(Boolean).join(" · ")}</span
    >
    {#if group.maxLevelLabel}<span class="shrink-0">{group.maxLevelLabel}</span>{/if}
  </p>
{/snippet}

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{frame.labels.title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
  {#if showCategories && getHonorTypeLabel}
    <div
      role="tablist"
      aria-label={categoryLabel}
      class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
      data-swipe-region-skip
    >
      {#each categoryOptions as honorType, index (honorType ?? "all")}
        {@const active = selectedHonorType === honorType}
        <button
          id={categoryTabId(honorType)}
          type="button"
          role="tab"
          aria-selected={active}
          aria-controls={resultsId}
          tabindex={active || (!selectedTabShown && honorType === null) ? 0 : -1}
          class={`tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
          onclick={() => onHonorTypeChange?.(honorType)}
          onkeydown={(event) => handleCategoryKeydown(event, index)}
        >
          {getHonorTypeLabel(honorType)}
        </button>
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet bondsViewControls(options: NonNullable<HonorCatalogueGroup["bondsView"]>)}
  <fieldset
    class="fieldset mb-4 gap-3 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-sunken) p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
  >
    <legend class="fieldset-legend text-sm font-medium">{bondsViewLabels.options}</legend>
    {#if options.words.length > 0}
      <div class="flex min-w-0 flex-col gap-1 sm:col-span-2">
        <span id={`${dialogId}-word`} class="text-sm font-medium text-(--archive-text-default)">
          {bondsViewLabels.word}
        </span>
        <!-- A pair has at most five words, so they fit as choices. -->
        <div
          class="flex flex-wrap gap-2"
          role="radiogroup"
          aria-labelledby={`${dialogId}-word`}
          aria-describedby={selectedWord?.description ? `${dialogId}-word-note` : undefined}
        >
          {#each options.words as word (word.id)}
            {@const checked = selectedWord?.id === word.id}
            <label
              class="btn touch-target h-auto min-h-11 whitespace-normal wrap-anywhere has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary {checked
                ? 'btn-primary'
                : 'btn-outline border-primary text-primary'}"
            >
              <input
                type="radio"
                class="sr-only"
                name={`${dialogId}-word`}
                {checked}
                onchange={() => {
                  bondsView = { ...bondsView, wordId: word.id };
                }}
              />
              {word.name}
            </label>
          {/each}
        </div>
        {#if selectedWord?.description}
          <p id={`${dialogId}-word-note`} class="text-xs wrap-anywhere text-(--archive-text-muted)">
            {selectedWord.description}
          </p>
        {/if}
      </div>
    {/if}
    {#if options.outfit}
      <div class="flex min-w-0 flex-col gap-1">
        <span id={`${dialogId}-outfit`} class="text-sm font-medium text-(--archive-text-default)">
          {bondsViewLabels.outfit}
        </span>
        <!-- Unit names can be long, so the choices stack on phones. -->
        <div
          class="join join-vertical w-full sm:join-horizontal sm:w-auto"
          role="radiogroup"
          aria-labelledby={`${dialogId}-outfit`}
        >
          {#each [false, true] as unitVirtualSinger (unitVirtualSinger)}
            {@const checked = bondsView.unitVirtualSinger === unitVirtualSinger}
            <label
              class="join-item btn touch-target h-auto min-h-11 whitespace-normal has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary {checked
                ? 'btn-primary'
                : 'btn-outline border-primary text-primary'}"
            >
              <input
                type="radio"
                class="sr-only"
                name={`${dialogId}-outfit`}
                {checked}
                onchange={() => {
                  bondsView = { ...bondsView, unitVirtualSinger };
                }}
              />
              {unitVirtualSinger ? options.outfit.unitLabel : options.outfit.defaultLabel}
            </label>
          {/each}
        </div>
      </div>
    {/if}
    <label
      class="flex items-center gap-3 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-raised) px-3 py-2 {options.outfit
        ? ''
        : 'sm:col-span-2 sm:justify-self-start'}"
    >
      <span class="text-sm font-medium text-(--archive-text-default)"
        >{bondsViewLabels.swapSides}</span
      >
      <input
        type="checkbox"
        class="toggle toggle-primary shrink-0"
        checked={bondsView.reverse}
        onchange={(event) => {
          bondsView = { ...bondsView, reverse: event.currentTarget.checked };
        }}
      />
    </label>
  </fieldset>
{/snippet}

{#snippet members(group: HonorCatalogueGroup)}
  <ul class="min-w-0 divide-y divide-(--archive-border-subtle)">
    {#each group.members as member (member.key)}
      {@const label = member.variantLabel ?? member.name}
      <li class="min-w-0 space-y-3 py-4 first:pt-0 last:pb-0">
        {#if group.members.length > 1 || label !== group.name}
          <h3 class="font-semibold wrap-anywhere text-(--archive-text-strong)">{label}</h3>
        {/if}
        {#if group.members.length > 1}
          <HonorArtwork
            degree={member.degreeFor?.(bondsView) ?? member.degree}
            {resolveAsset}
            label={member.name}
            {imageUnavailableLabel}
          />
        {/if}
        {#if member.levels.length}
          <dl aria-label={levelsLabel} class="space-y-3 text-sm">
            {#each member.levels as level, index (index)}
              <div class="grid min-w-0 gap-1 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-3">
                <dt class="font-semibold wrap-anywhere text-(--archive-text-default)">
                  {level.label}
                </dt>
                {#if level.description}
                  <dd class="whitespace-pre-line wrap-anywhere text-(--archive-text-muted)">
                    {level.description}
                  </dd>
                {/if}
              </div>
            {/each}
          </dl>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet controls()}
  <div data-swipe-region-skip>
    <fieldset
      aria-label={sortOrderLabel}
      class="flex min-w-0 flex-row flex-wrap items-center gap-2 text-sm font-semibold"
    >
      <div class="join shrink-0" role="group" aria-label={sortOrderLabel}>
        <ListToolbarButton
          icon="mdi:numeric"
          label={sortOrderLabel ?? ""}
          ariaLabel={`${sortOrderLabel}: ${sortOrder === "asc" ? sortDescendingLabel : sortAscendingLabel}`}
          title={`${sortOrderLabel}: ${sortOrder === "asc" ? sortDescendingLabel : sortAscendingLabel}`}
          sortIndicatorIcon={sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
          class="join-item btn-primary size-11"
          onclick={() => onSortOrderChange?.(sortOrder === "asc" ? "desc" : "asc")}
        />
      </div>
    </fieldset>
  </div>
{/snippet}

<CatalogueFrame
  {...frame}
  resetKey={catalogueKey}
  empty={false}
  controls={showSort ? controls : undefined}
  inlineSearch
  {pageIdentity}
  {resultsId}
  resultsLabelledBy={showCategories && selectedTabShown
    ? categoryTabId(selectedHonorType)
    : undefined}
  resultsLabel={frame.resultsLabel ?? frame.labels.title}
>
  {#snippet loadingPlaceholder()}
    <div class="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class="content-card-shell min-h-32 rounded-2xl p-4">
          <div class="aspect-19/4 w-full max-w-95 rounded-lg bg-(--archive-surface-sunken)"></div>
          <div class="mt-3 h-4 w-3/4 rounded bg-(--archive-surface-sunken)"></div>
          <div class="mt-2 h-3 w-1/2 rounded bg-(--archive-surface-sunken)"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  {#key catalogueKey}
    {#if items.length === 0}
      <p
        class="flex min-h-48 items-center justify-center p-4 text-center text-(--archive-text-muted)"
        role="status"
      >
        {frame.labels.empty}
      </p>
    {:else}
      <div class="grid min-w-0 items-start gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {#each items as group (group.key)}
          <button
            type="button"
            class="content-card-shell block min-w-0 cursor-pointer rounded-2xl p-4 text-start outline-none transition-[transform,border-color,background-color,box-shadow] duration-180 hover-lift hover:border-primary/35 hover:bg-(--archive-surface-raised) hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
            aria-haspopup="dialog"
            aria-controls={dialogId}
            aria-expanded={activeGroupKey === group.key}
            aria-label={[group.name, ...getMetaLabels(group)].join(", ")}
            onclick={(event) => void openDialog(event, group)}
          >
            {@render identity(group)}
          </button>
        {/each}
      </div>

      {#if loadMoreError}
        <div
          class="mt-5 flex flex-col items-center justify-center gap-3 p-4 text-center"
          role="status"
        >
          <p class="text-sm text-error">{loadMoreError}</p>
          {#if onRetryLoadMore}
            <button type="button" class="btn touch-target" onclick={onRetryLoadMore}>
              {frame.labels.retry}
            </button>
          {/if}
        </div>
      {:else if hasNext}
        <div
          bind:this={sentinel}
          class="flex min-h-20 items-center justify-center gap-3 p-4 text-sm text-(--archive-text-muted)"
          role="status"
          aria-live="polite"
        >
          {#if isLoadingMore}
            <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
            <span>{loadingMoreLabel}</span>
          {:else}
            <span>{loadingMoreLabel}</span>
          {/if}
        </div>
      {/if}

      <dialog
        bind:this={dialog}
        id={dialogId}
        class="modal"
        aria-labelledby={dialogTitleId}
        onclose={handleDialogClose}
        onkeydown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeDialog();
          }
        }}
        onclick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
      >
        <div
          class="modal-box flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-lg flex-col overflow-hidden p-0 sm:w-[calc(100%-2rem)]"
        >
          {#if activeGroup}
            <header
              class="flex shrink-0 items-start justify-between gap-4 border-b border-(--archive-border-subtle) p-4 sm:p-5"
            >
              <div class="min-w-0">
                <h2
                  id={dialogTitleId}
                  class="wrap-anywhere text-xl font-bold text-(--archive-text-strong)"
                >
                  {activeGroup.name}
                </h2>
                <p class="mt-1 text-sm text-(--archive-text-muted)">{activeGroup.countLabel}</p>
              </div>
              <button
                type="button"
                class="btn btn-circle btn-ghost btn-sm touch-target shrink-0"
                aria-label={closeLabel}
                title={closeLabel}
                onclick={closeDialog}
              >
                <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
              </button>
            </header>
            <div class="min-h-0 overflow-y-auto p-4 sm:p-5">
              {#if activeGroup.bondsView}
                {@render bondsViewControls(activeGroup.bondsView)}
              {/if}
              {@render members(activeGroup)}
            </div>
          {/if}
        </div>
        <form
          method="dialog"
          class="modal-backdrop"
          onsubmit={(event) => {
            event.preventDefault();
            closeDialog();
          }}
        >
          <button type="submit" aria-label={closeLabel}></button>
        </form>
      </dialog>
    {/if}
  {/key}
</CatalogueFrame>
